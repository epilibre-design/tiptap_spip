<?php

declare(strict_types=1);

final class NettoyageTest extends SiteTestCase {
	private int $article = 0;
	private int $membre = 0;

	protected function setUp(): void {
		parent::setUp();
		include_spip('inc/tiptap_spip_forum_attente');
		$this->article = $this->article();
		$this->membre = $this->membre();
		$this->connecter($this->membre);
	}

	private function deposer(): int {
		$r = tiptap_spip_forum_creer($this->fichier($this->image(600, 400), 'photo.png'), $this->membre, bin2hex(random_bytes(16)), 2.0);
		$this->assertIsArray($r);
		$this->suivre($r['id_document']);
		return $r['id_document'];
	}

	private function vieillir(int $id_document, int $secondes): void {
		$date = date('Y-m-d H:i:s', time() - $secondes);
		sql_updateq('spip_documents', ['date' => $date, 'maj' => $date], 'id_document=' . $id_document);
	}

	private function existe(int $id_document): bool {
		return (bool) sql_countsel('spip_documents', 'id_document=' . $id_document);
	}

	public function testRepriseAuPlusAncienMessageQuiLeDesigne(): void {
		$p = $this->deposer();
		$this->vieillir($p, 3600);
		$ancien = $this->message($this->article, $this->membre, 'avant le document', 'publie', ['date_heure' => date('Y-m-d H:i:s', time() - 7200)]);
		$premier = $this->message($this->article, $this->membre, "<doc$p>", 'publie', ['date_heure' => date('Y-m-d H:i:s', time() - 1800)]);
		$second = $this->message($this->article, $this->membre, "<doc$p>", 'publie', ['date_heure' => date('Y-m-d H:i:s', time() - 600)]);
		$autre = $this->message($this->article, $this->membre(), "<doc$p>");
		$r = tiptap_spip_forum_entretenir($this->membre, time());
		$this->assertSame([$p], $r['repris']);
		$this->assertSame(['forum:' . $premier], $this->liens($p));
		$this->assertSame('publie', sql_getfetsel('statut', 'spip_documents', 'id_document=' . $p));
	}

	public function testSuppressionApres48HeuresSeulementDesDocumentsEnAttente(): void {
		$vieux = $this->deposer();
		$recent = $this->deposer();
		$rattache = $this->deposer();
		$message = $this->message($this->article, $this->membre, 'x');
		tiptap_spip_forum_lier($rattache, $message, $this->membre);
		foreach ([$vieux, $rattache] as $d) {
			$this->vieillir($d, 49 * 3600);
		}
		$this->vieillir($recent, 47 * 3600);
		$ailleurs = $this->deposer();
		sql_insertq('spip_documents_liens', ['id_document' => $ailleurs, 'objet' => 'article', 'id_objet' => $this->article, 'vu' => 'non']);
		$this->vieillir($ailleurs, 49 * 3600);
		$fichier = get_spip_doc((string) sql_getfetsel('fichier', 'spip_documents', 'id_document=' . $vieux));
		$r = tiptap_spip_forum_entretenir($this->membre, time());
		$this->assertSame([$vieux], $r['supprimes']);
		$this->assertFalse($this->existe($vieux));
		$this->assertFileDoesNotExist($fichier);
		$this->assertTrue($this->existe($recent));
		$this->assertTrue($this->existe($rattache), 'rattaché : jamais supprimé');
		$this->assertTrue($this->existe($ailleurs), 'lié ailleurs : jamais supprimé');
		$this->assertFalse(autoriser('supprimer', 'document', $recent), 'exception retirée');
	}

	public function testRattachementEntreSelectionEtSuppressionPreserveLeDocument(): void {
		// le rattachement prend le verrou : le nettoyage, qui le prend aussi, ne peut pas
		// supprimer un document rattaché entre sa sélection et sa suppression (essai S04, G)
		$p = $this->deposer();
		$this->vieillir($p, 49 * 3600);
		$message = $this->message($this->article, $this->membre, "<doc$p>", 'publie', ['date_heure' => date('Y-m-d H:i:s', time() - 60)]);
		$verrou = tiptap_spip_forum_verrou($this->membre, 0.0);
		try {
			$this->assertNull(tiptap_spip_forum_entretenir($this->membre, time()), 'verrou occupé : rien fait');
			tiptap_spip_forum_lier($p, $message, $this->membre);
		} finally {
			tiptap_spip_forum_liberer($verrou);
		}
		tiptap_spip_forum_entretenir($this->membre, time());
		$this->assertTrue($this->existe($p));
		$this->assertSame(['forum:' . $message], $this->liens($p));
	}

	/**
	 * Refus de toute liaison d'un document à un message (forum, id positif), le temps de $faire :
	 * déclencheur SQLite temporaire, propre à la connexion du test.
	 */
	private function sansLiaisonAuMessage(callable $faire) {
		$pdo = $GLOBALS['connexions'][0]['link'] ?? null;
		if (!$pdo instanceof PDO || $pdo->getAttribute(PDO::ATTR_DRIVER_NAME) !== 'sqlite') {
			$this->markTestSkipped('site jetable SQLite requis');
		}
		$pdo->exec("CREATE TEMP TRIGGER tts_refus_liaison BEFORE INSERT ON spip_documents_liens WHEN NEW.objet = 'forum' AND NEW.id_objet > 0 BEGIN SELECT RAISE(ABORT, 'tts'); END");
		try {
			return $faire();
		} finally {
			$pdo->exec('DROP TRIGGER IF EXISTS tts_refus_liaison');
		}
	}

	public function testEchecDeLiaisonALaRepriseDocumentGardeEnAttente(): void {
		$p = $this->deposer();
		$this->vieillir($p, 3600);
		$message = $this->message($this->article, $this->membre, "<doc$p>", 'publie', ['date_heure' => date('Y-m-d H:i:s', time() - 60)]);
		$r = $this->sansLiaisonAuMessage(fn () => tiptap_spip_forum_entretenir($this->membre, time()));
		$this->assertSame([], $r['repris']);
		$this->assertSame(['forum:' . (-$this->membre)], $this->liens($p));
		$this->assertSame([$p], tiptap_spip_forum_entretenir($this->membre, time())['repris']);
		$this->assertSame(['forum:' . $message], $this->liens($p));
	}

	public function testTableDEnvoisEpuree(): void {
		$p = $this->deposer();
		$this->vieillir($p, 49 * 3600);
		$this->assertCount(1, tiptap_spip_forum_envois($this->membre));
		tiptap_spip_forum_entretenir($this->membre, time());
		$this->assertSame([], tiptap_spip_forum_envois($this->membre));
		$this->assertContains($this->membre, tiptap_spip_forum_auteurs_a_entretenir(), 'table d’envois encore présente : membre à entretenir');
	}

	public function testVignettesPurgeesALaSuppression(): void {
		$p = $this->deposer();
		$fichier = (string) sql_getfetsel('fichier', 'spip_documents', 'id_document=' . $p);
		include_spip('inc/filtres_images_mini');
		// réglage habituel d'un site configuré, absent d'un site jetable (essai S03)
		$this->meta('image_process', $GLOBALS['meta']['image_process'] ?? 'gd2');
		$img = image_reduire(get_spip_doc($fichier), 300);
		$vignette = preg_replace(',^(\.\./)+,', '', explode('?', (string) extraire_attribut($img, 'src'))[0]);
		$this->assertFileExists(_DIR_RACINE . $vignette, 'vignette calculée');
		$this->assertStringContainsString('cache-vignettes', $vignette);
		$this->assertTrue(tiptap_spip_forum_supprimer($p));
		$this->assertFileDoesNotExist(_DIR_RACINE . $vignette);
	}

	public function testRotationPuisSuppressionNeLaisseAucunFichier(): void {
		// rotation native de Médias : le document passe à X-<aléa>-r90.png, l'original X-<aléa>.png
		// reste dans IMG/ pour les rotations suivantes, chaque version a ses réductions
		$p = $this->deposer();
		include_spip('inc/filtres_images_mini');
		include_spip('action/tourner');
		$this->meta('image_process', $GLOBALS['meta']['image_process'] ?? 'gd2');
		$reduire = static function (int $id): string {
			$img = image_reduire(get_spip_doc((string) sql_getfetsel('fichier', 'spip_documents', 'id_document=' . $id)), 300);
			return _DIR_RACINE . preg_replace(',^(\.\./)+,', '', explode('?', (string) extraire_attribut($img, 'src'))[0]);
		};
		$original = get_spip_doc((string) sql_getfetsel('fichier', 'spip_documents', 'id_document=' . $p));
		$fichiers = [$original, $reduire($p)];
		try {
			action_tourner_post($p, 90);
			$this->assertMatchesRegularExpression('/-[0-9a-f]{16}-r90\.png$/', (string) sql_getfetsel('fichier', 'spip_documents', 'id_document=' . $p));
			$fichiers[] = $reduire($p);
			action_tourner_post($p, 90);
			$tourne = get_spip_doc((string) sql_getfetsel('fichier', 'spip_documents', 'id_document=' . $p));
			$this->assertMatchesRegularExpression('/-[0-9a-f]{16}-r180\.png$/', $tourne);
			$fichiers[] = $tourne;
			$fichiers[] = $reduire($p);
			foreach ($fichiers as $f) {
				$this->assertFileExists($f);
			}
			$this->assertTrue(tiptap_spip_forum_supprimer($p));
			foreach ($fichiers as $f) {
				$this->assertFileDoesNotExist($f);
			}
		} finally {
			foreach ($fichiers as $f) {
				@unlink($f);
			}
		}
	}

	public function testVignettesDUnDocumentOrdinaireNonTouchees(): void {
		$this->assertSame(0, tiptap_spip_forum_purger_vignettes('png/photo.png'));
	}

	public function testTacheDeclaree(): void {
		$this->assertArrayHasKey('tiptap_spip_forum_nettoyer', pipeline('taches_generales_cron', []));
		include_spip('genie/tiptap_spip_forum_nettoyer');
		$this->assertSame(1, genie_tiptap_spip_forum_nettoyer_dist(time()));
	}
}
