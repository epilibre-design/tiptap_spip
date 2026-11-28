<?php

declare(strict_types=1);

/**
 * Rendu des messages de forum (spec dépôt en forum, « Rendu public ») : squelette temporaire à la
 * racine du site, comme l'essai S02. A : document lié au message ; B : document de l'article seul ;
 * P : document en attente du membre ; Q : document en attente d'un autre membre.
 */
final class RenduTest extends SiteTestCase {
	private string $fond = '';
	private array $d = [];
	private int $article = 0;
	private int $membre = 0;

	protected function setUp(): void {
		parent::setUp();
		$this->article = $this->article();
		$this->membre = $this->membre();
		$autre = $this->membre();
		foreach (['A' => ['article', $this->article], 'B' => ['article', $this->article], 'P' => ['forum', -$this->membre], 'Q' => ['forum', -$autre]] as $nom => [$objet, $id]) {
			$this->d[$nom] = $this->document($objet, $id, "tts-rendu-$nom");
		}
		$this->fond = 'tts_rendu_' . bin2hex(random_bytes(4));
		file_put_contents(_DIR_RACINE . $this->fond . '.html', '#CACHE{0}<BOUCLE_m(FORUMS){id_forum}{statut==.*}>@@TITRE@@#TITRE@@TEXTE@@#TEXTE@@NOTES@@#NOTES@@NOM_SITE@@#NOM_SITE@@FIN@@</BOUCLE_m>');
	}

	protected function tearDown(): void {
		@unlink(_DIR_RACINE . $this->fond . '.html');
		parent::tearDown();
	}

	/** Image créée par Médias et liée à $objet / $id (sans passer par le service). */
	private function document(string $objet, int $id, string $nom): int {
		$ajouter = charger_fonction('ajouter_documents', 'action');
		autoriser_exception('joindredocument', $objet, $id);
		$r = $ajouter('new', [['tmp_name' => $this->image(), 'name' => "$nom.png", 'titrer' => false]], $objet, $id, 'document');
		autoriser_exception('joindredocument', $objet, $id, false);
		$doc = (int) reset($r);
		$this->assertGreaterThan(0, $doc, 'document créé par Médias');
		$this->suivre($doc);
		return $doc;
	}

	private function fichierDe(string $nom): string {
		return basename((string) sql_getfetsel('fichier', 'spip_documents', 'id_document=' . $this->d[$nom]));
	}

	/** Documents affichés par champ du message rendu. */
	private function rendre(int $id_forum): array {
		$html = recuperer_fond($this->fond, ['id_forum' => $id_forum]);
		preg_match_all('/@@([A-Z_]+)@@(.*?)(?=@@[A-Z_]+@@)/s', $html, $m, PREG_SET_ORDER);
		$r = [];
		foreach ($m as [, $champ, $contenu]) {
			$this->assertStringNotContainsString("\u{200b}", $contenu, "marque résiduelle dans $champ");
			$r[$champ] = array_keys(array_filter(['A' => 0, 'B' => 0, 'P' => 0, 'Q' => 0], fn ($v, $nom) => str_contains($contenu, $this->fichierDe($nom)), ARRAY_FILTER_USE_BOTH));
		}
		return $r;
	}

	private function lierAuMessage(int $id_forum, string $nom): void {
		sql_insertq('spip_documents_liens', ['id_document' => $this->d[$nom], 'objet' => 'forum', 'id_objet' => $id_forum, 'vu' => 'oui']);
	}

	public function testTraitementsDesForumsReecrits(): void {
		include_spip('public/interfaces');
		foreach (['TEXTE', 'TITRE', 'NOTES', 'NOM_SITE'] as $champ) {
			$t = (string) ($GLOBALS['table_des_traitements'][$champ]['forums'] ?? '');
			$this->assertStringStartsWith('tiptap_spip_forum_nettoyer(', $t, $champ);
			$this->assertStringContainsString('tiptap_spip_forum_filtrer(interdit_html(%s)', $t, $champ);
			$this->assertSame($t, tiptap_spip_forum_traitement($t), "$champ : réécriture idempotente");
		}
	}

	public function testMessageAfficheSeulementSesDocuments(): void {
		$texte = "<doc{$this->d['A']}> <doc{$this->d['B']}> <doc{$this->d['P']}> <doc{$this->d['Q']}>";
		$id = $this->message($this->article, $this->membre, $texte, 'publie', ['titre' => $texte, 'nom_site' => $texte]);
		$this->lierAuMessage($id, 'A');
		foreach ([[], ['id_auteur' => $this->membre, 'statut' => '6forum']] as $session) {
			$GLOBALS['visiteur_session'] = $session;
			$r = $this->rendre($id);
			$this->assertSame(['A'], $r['TEXTE']);
			$this->assertSame(['A'], $r['TITRE']);
			$this->assertSame(['A'], $r['NOM_SITE']);
		}
		$this->assertSame($texte, sql_getfetsel('texte', 'spip_forum', 'id_forum=' . $id), 'texte enregistré inchangé');
	}

	public function testRaccourciNonPermisAfficheTelQuel(): void {
		$b = $this->d['B'];
		$id = $this->message($this->article, $this->membre, "x <doc$b|center> y <code><doc$b></code>");
		$html = recuperer_fond($this->fond, ['id_forum' => $id]);
		// raccourci affiché tel qu'écrit, paramètres compris (« > » peut rester tel quel)
		$this->assertMatchesRegularExpression('/&lt;doc' . $b . '\|center(&gt;|>)/', $html);
		$this->assertStringNotContainsString($this->fichierDe('B'), $html);
	}

	public function testNotes(): void {
		$id = $this->message($this->article, $this->membre, "Texte[[note <doc{$this->d['B']}> <doc{$this->d['A']}>]]");
		$this->lierAuMessage($id, 'A');
		$r = $this->rendre($id);
		$this->assertSame(['A'], array_values(array_unique(array_merge($r['TEXTE'], $r['NOTES']))));
	}

	public function testGardeBlocsVidesEtParametreId(): void {
		$b = $this->d['B'];
		$a = $this->d['A'];
		foreach (["<do<html></html>c$b>", "<doc<code></code>$b>", "<doc$a|id=$b>", "<doc$a|id_document=$b>", "<doc|id_document=$b>", "<cadre><doc$b></cadre>"] as $texte) {
			$id = $this->message($this->article, $this->membre, $texte, 'publie', ['titre' => $texte]);
			$this->lierAuMessage($id, 'A');
			$r = $this->rendre($id);
			$this->assertNotContains('B', $r['TEXTE'], $texte);
			$this->assertNotContains('B', $r['TITRE'], $texte);
		}
	}

	public function testGardeSeuleSansFiltre(): void {
		// garde au calcul des modèles : un document non permis n'est jamais calculé, même si le
		// filtre sur le texte le laissait passer
		$GLOBALS['tiptap_spip_forum_gardes'] = [['ligne' => ['id_forum' => 0], 'session' => 0, 'permis' => []]];
		try {
			$flux = tiptap_spip_forum_garder(['args' => ['fond' => 'modeles/doc', 'contexte' => ['id' => (string) $this->d['B']]], 'data' => ['texte' => '<img src="x">']]);
			$this->assertSame('&lt;doc' . $this->d['B'] . '&gt;', $flux['data']['texte']);
			$flux = tiptap_spip_forum_garder(['args' => ['fond' => 'modeles/image', 'contexte' => ['id_document' => (string) $this->d['B']]], 'data' => ['texte' => '<img src="x">']]);
			$this->assertSame('&lt;doc' . $this->d['B'] . '&gt;', $flux['data']['texte']);
			// tout autre modèle, à toute profondeur : seulement s'il est autorisé par SPIP dans un forum
			$flux = tiptap_spip_forum_garder(['args' => ['fond' => 'modeles/article', 'contexte' => ['id' => '1']], 'data' => ['texte' => 'x']]);
			$this->assertSame('&lt;article&gt;', $flux['data']['texte'], 'modèle non autorisé dans les forums');
			$flux = tiptap_spip_forum_garder(['args' => ['fond' => 'modeles/article_mots', 'contexte' => ['id' => '1']], 'data' => ['texte' => 'x']]);
			$this->assertSame('&lt;article_mots&gt;', $flux['data']['texte'], 'sous-type d’un modèle non autorisé');
			$flux = tiptap_spip_forum_garder(['args' => ['fond' => 'inclure/entete', 'contexte' => []], 'data' => ['texte' => 'x']]);
			$this->assertSame('x', $flux['data']['texte'], 'squelette hors modeles/ non concerné');
		} finally {
			$GLOBALS['tiptap_spip_forum_gardes'] = [];
		}
		$flux = tiptap_spip_forum_garder(['args' => ['fond' => 'modeles/doc', 'contexte' => ['id' => (string) $this->d['B']]], 'data' => ['texte' => 'x']]);
		$this->assertSame('x', $flux['data']['texte'], 'hors traitement de forum : rien');
	}

	public function testModeleNonAutoriseJamaisCalcule(): void {
		// aucun modèle non autorisé n'est calculé, à toute profondeur
		$dossier = _DIR_RACINE . 'squelettes-dist/modeles';
		$nom = 'tts_sonde_' . strtr(bin2hex(random_bytes(4)), '0123456789', 'abcdefghij');
		file_put_contents("$dossier/$nom.html", 'MARQUEUR_MODELE_ARBITRAIRE');
		try {
			$this->assertNotFalse(trouve_modele($nom), 'modèle témoin trouvé par SPIP');
			$a = $this->d['A'];
			foreach (["<doc$a|legende|titre=<{$nom}1>>", "<doc$a|titre=<{$nom}1>>", "<{$nom}1>"] as $texte) {
				$id = $this->message($this->article, $this->membre, $texte, 'publie', ['titre' => $texte]);
				$this->lierAuMessage($id, 'A');
				$html = recuperer_fond($this->fond, ['id_forum' => $id]);
				$this->assertStringNotContainsString('MARQUEUR_MODELE_ARBITRAIRE', $html, $texte);
			}
			// garde seule (filtre contourné) : le modèle témoin n'est pas calculé dans un traitement
			$GLOBALS['tiptap_spip_forum_gardes'] = [['ligne' => ['id_forum' => 0], 'session' => 0, 'permis' => []]];
			try {
				$this->assertStringNotContainsString('MARQUEUR_MODELE_ARBITRAIRE', propre("<{$nom}1>"));
			} finally {
				$GLOBALS['tiptap_spip_forum_gardes'] = [];
			}
		} finally {
			@unlink("$dossier/$nom.html");
		}
	}

	public function testDocumentPermisDontLeTitreContientUnRaccourci(): void {
		sql_updateq('spip_documents', ['titre' => '<doc' . $this->d['B'] . '>', 'descriptif' => '<doc' . $this->d['B'] . '>'], 'id_document=' . $this->d['A']);
		$id = $this->message($this->article, $this->membre, '<doc' . $this->d['A'] . '|legende>');
		$this->lierAuMessage($id, 'A');
		$this->assertSame(['A'], $this->rendre($id)['TEXTE']);
	}

	public function testPrevisualisationNative(): void {
		include_spip('formulaires/forum');
		$texte = "<doc{$this->d['P']}> <doc{$this->d['Q']}> <doc{$this->d['B']}>";
		$this->connecter($this->membre);
		$html = inclure_previsu($texte, 'Titre', '', '', [], [], 'article', $this->article, 0);
		$this->assertStringContainsString($this->fichierDe('P'), $html);
		$this->assertStringNotContainsString($this->fichierDe('Q'), $html);
		$this->assertStringNotContainsString($this->fichierDe('B'), $html);
		$this->deconnecter();
		$html = inclure_previsu($texte, 'Titre', '', '', [], [], 'article', $this->article, 0);
		$this->assertStringNotContainsString($this->fichierDe('P'), $html, 'anonyme : rien');
	}
}
