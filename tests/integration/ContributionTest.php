<?php

declare(strict_types=1);

/** Formulaire de services en contexte de contribution, fonctions CVT appelées directement. */
final class ContributionTest extends SiteTestCase {
	private int $article = 0;
	private int $membre = 0;

	protected function setUp(): void {
		parent::setUp();
		include_spip('formulaires/tiptap_spip');
		include_spip('inc/tiptap_spip_forum_attente');
		include_spip('inc/securiser_action');
		$this->article = $this->article('pos');
		$this->membre = $this->membre();
		$this->connecter($this->membre);
		foreach (['operation', 'modele', 'envoi', 'cle_ajouter_document'] as $cle) {
			set_request($cle, null);
		}
	}

	private function args(?int $id_auteur = null): array {
		return ['article', $this->article, 'texte', 'forum', 0, $id_auteur ?? $this->membre];
	}

	private function deposer(int $id_auteur): int {
		$r = tiptap_spip_forum_creer($this->fichier($this->image(), 'photo.png'), $id_auteur, bin2hex(random_bytes(16)), 2.0);
		$this->assertIsArray($r);
		$this->suivre($r['id_document']);
		return $r['id_document'];
	}

	public function testChargerAnnonceLeDepotDuForum(): void {
		$v = formulaires_tiptap_spip_charger_dist(...$this->args());
		$this->assertIsArray($v);
		$this->assertContains('png', $v['_depot']['documents']);
		$this->assertNotContains('svg', $v['_depot']['documents']);
	}

	public function testChargerRefuse(): void {
		$this->assertFalse(formulaires_tiptap_spip_charger_dist(...$this->args($this->membre + 1)), 'autre membre que celui du contexte');
		$this->deconnecter();
		$this->assertFalse(formulaires_tiptap_spip_charger_dist(...$this->args()), 'déconnexion après ouverture');
		$this->connecter($this->membre);
		$this->meta('creer_htaccess', 'oui');
		$this->assertFalse(formulaires_tiptap_spip_charger_dist(...$this->args()));
		$this->meta('creer_htaccess', null);
		$this->assertFalse(formulaires_tiptap_spip_charger_dist('article', $this->article, 'texte', 'autre', 0, $this->membre), 'contribution inconnue');
		$this->assertFalse(formulaires_tiptap_spip_charger_dist('article', $this->article(), 'texte', '', 0, 0), 'contexte éditorial : droit de modifier l’article exigé');
	}

	public function testOperationsLimitees(): void {
		foreach (['titre_lien', 'rechercher', 'glossaire', 'idiomes', ''] as $operation) {
			set_request('operation', $operation);
			$this->assertArrayHasKey('operation', formulaires_tiptap_spip_verifier_dist(...$this->args()), $operation);
		}
	}

	public function testApercuDesSeulsDocumentsEnAttenteDuMembre(): void {
		$p = $this->deposer($this->membre);
		$autre = $this->deposer($this->membre());
		$article_doc = $this->deposer($this->membre);
		sql_delete('spip_documents_liens', 'id_document=' . $article_doc);
		sql_insertq('spip_documents_liens', ['id_document' => $article_doc, 'objet' => 'article', 'id_objet' => $this->article, 'vu' => 'non']);
		set_request('operation', 'previsu_modele');
		set_request('modele', "<doc$p>");
		$this->assertSame([], formulaires_tiptap_spip_verifier_dist(...$this->args()));
		$html = json_decode(formulaires_tiptap_spip_traiter_dist(...$this->args())['message_ok'], true)['resultat'];
		$fichier = basename((string) sql_getfetsel('fichier', 'spip_documents', 'id_document=' . $p));
		$this->assertStringContainsString($fichier, $html);
		$refus = [];
		foreach (["<doc$autre>", "<doc$article_doc>", '<doc999999999>', '<article1>', "<doc$p|id=$autre>", "<doc$p> <doc$p>", "<doc$p|legende|titre=<article1>>"] as $modele) {
			set_request('modele', $modele);
			$refus[$modele] = formulaires_tiptap_spip_verifier_dist(...$this->args());
		}
		// même réponse pour tous les refus : rien ne dit si le document existe
		$this->assertCount(1, array_unique(array_map('serialize', $refus)));
		$this->assertArrayHasKey('modele', reset($refus));
	}

	public function testDepotRefuseSansCleNativeOuIdentifiantDEnvoi(): void {
		set_request('operation', 'deposer_document');
		set_request('envoi', bin2hex(random_bytes(16)));
		set_request('cle_ajouter_document', 'fausse');
		$this->assertSame(_T('tiptap_spip:erreur_depot_indisponible'), formulaires_tiptap_spip_verifier_dist(...$this->args())['message_erreur'] ?? null);
		set_request('cle_ajouter_document', calculer_cle_action('ajouter-document-article-' . $this->article));
		set_request('envoi', 'pas-un-identifiant');
		$this->assertSame(_T('tiptap_spip:erreur_depot_envoi'), formulaires_tiptap_spip_verifier_dist(...$this->args())['message_erreur'] ?? null);
		set_request('envoi', bin2hex(random_bytes(16)));
		$_FILES = [];
		$this->assertSame(_T('tiptap_spip:erreur_depot_fichier'), formulaires_tiptap_spip_verifier_dist(...$this->args())['message_erreur'] ?? null, 'clé et envoi acceptés : contrôle du fichier');
	}

	public function testContexteForumDeclarePourUnMembreSeulement(): void {
		$c = tiptap_spip_contexte_formulaire('forum', ['article', $this->article, 0], []);
		$this->assertSame(['texte'], $c['champs']);
		$this->assertSame('forum', $c['contribution']);
		$this->assertSame($this->membre, $c['id_auteur']);
		$this->assertSame('forum', $c['barre']);
		$this->deconnecter();
		$this->assertNull(tiptap_spip_contexte_formulaire('forum', ['article', $this->article, 0], []), 'anonyme : rien d’équipé');
		$this->connecter($this->membre);
		$this->assertNull(tiptap_spip_contexte_formulaire('forum', ['article', $this->article('non'), 0], []), 'forum fermé');
	}
}
