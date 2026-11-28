<?php

declare(strict_types=1);

final class AttenteTest extends SiteTestCase {
	private int $membre = 0;

	protected function setUp(): void {
		parent::setUp();
		include_spip('inc/tiptap_spip_forum_attente');
		$this->membre = $this->membre();
		$this->connecter($this->membre);
	}

	private static function envoi(): string {
		return bin2hex(random_bytes(16));
	}

	/** @return array{id_document: int, raccourci: string}|string */
	private function deposer(string $nom = 'photo.png', ?string $envoi = null, float $attente = 2.0) {
		$r = tiptap_spip_forum_creer($this->fichier($this->image(), $nom), $this->membre, $envoi ?? self::envoi(), $attente);
		if (is_array($r)) {
			$this->suivre($r['id_document']);
		}
		return $r;
	}

	public function testCreationEnAttenteNomNonDevinableExceptionRetiree(): void {
		$r = $this->deposer('Photo de Vacances.png');
		$this->assertIsArray($r, is_string($r) ? $r : '');
		$this->assertSame('doc' . $r['id_document'], $r['raccourci']);
		$this->assertSame(['forum:' . (-$this->membre)], $this->liens($r['id_document']));
		$doc = sql_fetsel('fichier, titre, mode, statut', 'spip_documents', 'id_document=' . $r['id_document']);
		$this->assertMatchesRegularExpression('/-[0-9a-f]{16}\.png$/', $doc['fichier']);
		$this->assertDoesNotMatchRegularExpression('/[0-9a-f]{16}/', (string) $doc['titre'], 'aléa absent du titre');
		$this->assertSame('document', $doc['mode']);
		$this->assertSame('prop', $doc['statut']);
		$this->assertFalse(autoriser('joindredocument', 'forum', -$this->membre), 'exception retirée');
	}

	public function testExceptionRetireeApresErreurDeMedias(): void {
		// fichier source absent : Médias rend une erreur (une extension inconnue ne suffit pas, Médias
		// zippe le fichier si le format zip est envoyable) ; erreur rendue, exception retirée
		$absent = sys_get_temp_dir() . '/tts-absent-' . bin2hex(random_bytes(4));
		$r = tiptap_spip_forum_creer(['name' => 'x.png', 'tmp_name' => $absent, 'error' => UPLOAD_ERR_OK, 'size' => 0, 'type' => ''], $this->membre, self::envoi(), 2.0);
		if (is_array($r)) {
			$this->suivre($r['id_document']);
		}
		$this->assertIsString($r);
		$this->assertFalse(autoriser('joindredocument', 'forum', -$this->membre));
		$this->assertSame([], tiptap_spip_forum_en_attente_ids($this->membre));
	}

	public function testMemeEnvoiMemeDocument(): void {
		$envoi = self::envoi();
		$a = $this->deposer('a.png', $envoi);
		$b = $this->deposer('b.png', $envoi);
		$this->assertSame($a, $b);
		$this->assertCount(1, tiptap_spip_forum_en_attente_ids($this->membre));
	}

	public function testVerrouOccupeRefusSansDocument(): void {
		$verrou = tiptap_spip_forum_verrou($this->membre, 0.0);
		$this->assertNotNull($verrou);
		try {
			$debut = microtime(true);
			$r = $this->deposer('a.png', null, 0.3);
			$this->assertSame(_T('tiptap_spip:erreur_depot_occupe'), $r);
			$this->assertGreaterThanOrEqual(0.3, microtime(true) - $debut);
		} finally {
			tiptap_spip_forum_liberer($verrou);
		}
		$this->assertSame([], tiptap_spip_forum_en_attente_ids($this->membre));
		$this->assertIsArray($this->deposer('b.png'), 'verrou libéré');
	}

	public function testQuotaEnAttente(): void {
		for ($i = 0; $i < 10; $i++) {
			$r = $this->deposer("p$i.png");
			$this->assertIsArray($r);
			// hors de la minute glissante : seul le quota en attente doit jouer
			sql_updateq('spip_documents', ['date' => date('Y-m-d H:i:s', time() - 120)], 'id_document=' . $r['id_document']);
		}
		$this->assertSame(_T('tiptap_spip:erreur_depot_quota_attente'), $this->deposer('p10.png'));
		$this->assertCount(10, tiptap_spip_forum_en_attente_ids($this->membre));
	}

	public function testQuotaMinute(): void {
		for ($i = 0; $i < 10; $i++) {
			$this->assertIsArray($this->deposer("p$i.png"));
		}
		$this->assertSame(_T('tiptap_spip:erreur_depot_quota_minute'), $this->deposer('p10.png'));
	}

	public function testQuotaJourCompteLesDocumentsRattaches(): void {
		$article = $this->article();
		$message = $this->message($article, $this->membre, 'x');
		$r = $this->deposer();
		// rattaché à un message du membre, de 100 Mio déclarés : le budget de 24 h est épuisé
		sql_delete('spip_documents_liens', ['id_document=' . $r['id_document']]);
		sql_insertq('spip_documents_liens', ['id_document' => $r['id_document'], 'objet' => 'forum', 'id_objet' => $message, 'vu' => 'oui']);
		sql_updateq('spip_documents', ['taille' => 100 * 1024 * 1024, 'date' => date('Y-m-d H:i:s', time() - 3600)], 'id_document=' . $r['id_document']);
		$c = tiptap_spip_forum_consommation($this->membre, time());
		$this->assertSame([], $c['attente']);
		$this->assertSame([100 * 1024 * 1024], $c['jour']);
		$this->assertSame(_T('tiptap_spip:erreur_depot_quota_jour'), $this->deposer());
		// hors de la fenêtre de 24 h : plus compté
		sql_updateq('spip_documents', ['date' => date('Y-m-d H:i:s', time() - 90000)], 'id_document=' . $r['id_document']);
		$this->assertIsArray($this->deposer());
	}

	public function testTrenteDepotsSimultanesDixCrees(): void {
		$source = $this->image();
		$script = TTS_DEPOT . '/tests/integration/bin/deposer.php';
		$env = ['TTS_SITE' => (string) getenv('TTS_SITE')] + getenv();
		$processus = [];
		for ($i = 0; $i < 30; $i++) {
			$p = proc_open([PHP_BINARY, $script, (string) $this->membre, self::envoi(), $source, '30'], [1 => ['pipe', 'w'], 2 => ['pipe', 'w']], $tubes, null, $env);
			$processus[] = [$p, $tubes];
		}
		$crees = $refus = [];
		foreach ($processus as [$p, $tubes]) {
			$sortie = stream_get_contents($tubes[1]);
			$erreurs = stream_get_contents($tubes[2]);
			proc_close($p);
			$r = json_decode(trim((string) $sortie), true);
			$this->assertIsArray($r, "sortie illisible : $sortie $erreurs");
			if (isset($r['id_document'])) {
				$crees[] = (int) $r['id_document'];
				$this->suivre((int) $r['id_document']);
			} else {
				$refus[] = $r['erreur'];
			}
		}
		$this->assertCount(10, $crees);
		$this->assertCount(20, $refus);
		// verrou attendu 30 s : les refus sont des quotas, jamais un verrou occupé
		$this->assertNotContains(_T('tiptap_spip:erreur_depot_occupe'), $refus);
		$this->assertCount(10, tiptap_spip_forum_en_attente_ids($this->membre));
	}
}
