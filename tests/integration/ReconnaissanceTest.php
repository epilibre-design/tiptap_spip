<?php

declare(strict_types=1);

use PHPUnit\Framework\Attributes\DataProvider;

final class ReconnaissanceTest extends SiteTestCase {
	protected function setUp(): void {
		parent::setUp();
		include_spip('inc/tiptap_spip_forum_modeles');
	}

	public static function cas(): array {
		$a = 11;
		$b = 33;
		return [
			'simple' => ["<doc$a> <doc$b>", [$a, $b]],
			'majuscules' => ["<DOC$a> <Img$b>", [$a, $b]],
			'espace' => ["<doc $a> <doc $b>", [$a, $b]],
			'tabulation_retour' => ["<img\t$a> <emb\n$b>", [$a, $b]],
			'nbsp' => ["<doc\u{a0}$b>", []],
			'zwsp' => ["<doc\u{200b}$b> <\u{200b}doc$b>", []],
			'cadre_permis' => ["<cadre><doc$a></cadre>", [$a]],
			'jointure_html' => ["<do<html></html>c$b>", []],
			'jointure_code' => ["<doc<code></code>$b>", []],
			'titre_document' => ['<doc55|legende>', [55]],
			'zero_initial' => ["<doc0$b>", [$b]],
			'parametres' => ["<doc$a|left|lien=https://example.org> <doc$b|center>", [$a, $b]],
			'autofermant' => ["<doc$b />", [$b]],
			'id_en_parametre' => ["<doc$a|id_document=$b>", []],
			'id_en_parametre_seul' => ["<doc|id_document=$b>", []],
			'id_en_parametre_court' => ["<doc$a|id=$b>", []],
			'id_majuscule' => ["<doc$a| ID =$b>", []],
			// « < » dans les paramètres : l'occurrence ne désigne rien
			'modele_dans_parametre' => ["<doc$a|<doc$b>>", []],
			'modele_dans_titre' => ["<doc$a|legende|titre=<article1>>", []],
			'html_dans_parametre' => ["<doc$a|titre=<b>x</b>>", []],
			'lien_autour' => ["[<doc$b>->https://example.org]", [$b]],
			'lien_vers_document' => ["[voir->doc$b]", []],
			'note' => ["Texte[[note <doc$b>]]", [$b]],
			'multi' => ["<multi>[fr]<doc$b>[en]x</multi>", [$b]],
			'quote' => ["<quote><doc$b></quote>", [$b]],
			'gras' => ["{{<doc$b>}}", [$b]],
			'code' => ["<code><doc$b></code>", [$b]],
			'code_attribut' => ["<code class=\"php\"><doc$b></code>", [$b]],
			'code_non_ferme' => ["<code><doc$b>", [$b]],
			'cadre' => ["<cadre><doc$b></cadre>", [$b]],
			'html' => ["<html><doc$b></html>", [$b]],
			'pre' => ["<pre><doc$b></pre>", [$b]],
			'script' => ["<script><doc$b></script>", [$b]],
			'backticks' => ["`<doc$b>`", [$b]],
			'entite' => ["&lt;doc$b>", []],
			'double_chevron' => ["<<doc$b>>", [$b]],
			'autre_modele' => ["<article$b> <docx$b>", []],
			'doublon' => ["<doc$a> <img$a>", [$a]],
			'long' => [str_repeat('x', 8100) . " <doc$b> <doc$a>", [$b, $a]],
		];
	}

	#[DataProvider('cas')]
	public function testDocumentsDesignes(string $texte, array $attendus): void {
		$this->assertSame($attendus, tiptap_spip_forum_documents($texte));
	}

	#[DataProvider('cas')]
	public function testNeutralisationCoherenteAvecLaReconnaissance(string $texte, array $attendus): void {
		// rien de permis : plus aucun document désigné ; tout permis : mêmes documents, et texte
		// inchangé sauf les occurrences qui ne désignent rien (paramètre id, « < » dans les
		// paramètres), toujours neutralisées
		$this->assertSame([], tiptap_spip_forum_documents(tiptap_spip_forum_neutraliser($texte, [])));
		$neutralise = tiptap_spip_forum_neutraliser($texte, $attendus);
		$this->assertSame($attendus, tiptap_spip_forum_documents($neutralise));
		if (in_array($this->dataName(), ['id_en_parametre', 'id_en_parametre_seul', 'id_en_parametre_court', 'id_majuscule', 'modele_dans_parametre', 'modele_dans_titre', 'html_dans_parametre'], true)) {
			$this->assertNotSame($texte, $neutralise);
		} else {
			$this->assertSame($texte, $neutralise);
		}
	}

	public function testNeutralisationDesModelesImbriques(): void {
		// neutraliser l'occurrence extérieure ne doit pas découvrir l'intérieure
		$this->assertSame("<\u{200b}doc11|<\u{200b}doc33>>", tiptap_spip_forum_neutraliser('<doc11|<doc33>>', []));
		$this->assertSame("<\u{200b}doc11|<doc22>>", tiptap_spip_forum_neutraliser('<doc11|<doc22>>', [22]));
		$this->assertSame([], tiptap_spip_forum_documents(tiptap_spip_forum_neutraliser('<doc1|<doc2|<doc3>>>', [])));
	}

	public function testNeutralisationBorneeDesImbricationsProfondes(): void {
		// 2 048 niveaux en 16 Kio : un passage par niveau prenait près d'une minute
		$texte = str_repeat('<doc11|', 2048) . '<doc33>' . str_repeat('>', 2048);
		$debut = microtime(true);
		$neutralise = tiptap_spip_forum_neutraliser($texte, [33]);
		$this->assertLessThan(2.0, microtime(true) - $debut);
		$this->assertSame([], tiptap_spip_forum_documents($neutralise));
		$this->assertSame(2049, substr_count($neutralise, "<\u{200b}"));
		// au-delà des passages, un document permis est neutralisé lui aussi
		$this->assertSame("<\u{200b}doc22> <\u{200b}doc1|<\u{200b}doc2|<\u{200b}doc3|<\u{200b}doc4>>>>", tiptap_spip_forum_neutraliser('<doc22> <doc1|<doc2|<doc3|<doc4>>>>', [22]));
	}

	public function testNeutralisationParMarque(): void {
		$this->assertSame("<doc11> <\u{200b}doc33|center>", tiptap_spip_forum_neutraliser('<doc11> <doc33|center>', [11]));
		$this->assertSame("<\u{200b}doc11|id=11>", tiptap_spip_forum_neutraliser('<doc11|id=11>', [11]));
		$this->assertSame('<article3>', tiptap_spip_forum_neutraliser('<article3>', []));
	}

	public function testModeleSeul(): void {
		$this->assertSame(12, tiptap_spip_forum_modele_seul('<doc12>'));
		$this->assertSame(12, tiptap_spip_forum_modele_seul('<img12|left>'));
		$this->assertNull(tiptap_spip_forum_modele_seul('<doc12> '));
		$this->assertNull(tiptap_spip_forum_modele_seul('<doc12><doc13>'));
		$this->assertNull(tiptap_spip_forum_modele_seul('<doc12|id=13>'));
		$this->assertNull(tiptap_spip_forum_modele_seul('<article12>'));
		$this->assertNull(tiptap_spip_forum_modele_seul('x<doc12>'));
	}
}
