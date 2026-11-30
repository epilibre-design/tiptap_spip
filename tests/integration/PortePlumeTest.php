<?php

declare(strict_types=1);

/**
 * Bouton « Mode visuel » déclaré dans les barres du vrai porte-plume
 * (tiptap_spip_porte_plume_barre_pre_charger, spec 2026-11-30) : en fin de chaque barre, avec une
 * action qui n'insère rien, et son icône.
 */
final class PortePlumeTest extends SiteTestCase {
	protected function setUp(): void {
		parent::setUp();
		if (!function_exists('porte_plume_creer_json_markitup')) {
			include_spip('porte_plume_fonctions');
		}
		if (!function_exists('porte_plume_creer_json_markitup')) {
			$this->markTestSkipped('porte-plume absent');
		}
	}

	/** Définitions JS des barres, décodées : nom de barre → markupSet. */
	private function barres(): array {
		$js = porte_plume_creer_json_markitup();
		preg_match_all('/barre_outils_(\w+) = (\{.*?\n\})/s', $js, $m, PREG_SET_ORDER);
		$barres = [];
		foreach ($m as [, $nom, $json]) {
			// fonctions JS laissées telles quelles par le porte-plume : remplacées pour décoder le JSON
			$decode = json_decode(preg_replace('/: (function\s*\(.*?\})(,?\n)/s', ': "fonction"$2', $json), true);
			$this->assertIsArray($decode, "barre $nom : JSON illisible");
			$barres[$nom] = $decode['markupSet'];
		}

		return $barres;
	}

	public function testBoutonEnFinDeChaqueBarre(): void {
		$barres = $this->barres();
		foreach (['edition', 'forum', 'vide'] as $nom) {
			$this->assertArrayHasKey($nom, $barres);
			$dernier = end($barres[$nom]);
			$this->assertStringContainsString('outil_tiptap_spip_visuel', $dernier['className'], "barre $nom");
			$this->assertSame(_T('tiptap_spip:mode_visuel'), $dernier['name']);
			$this->assertSame('fonction', $dernier['beforeInsert']);
			// rien à insérer : ni ouverture, ni remplacement, ni sélection élargie
			foreach (['openWith', 'closeWith', 'replaceWith', 'placeHolder', 'selectionType', 'key'] as $cle) {
				$this->assertArrayNotHasKey($cle, $dernier, "barre $nom : $cle");
			}
		}
	}

	public function testActionEmetLEvenementApresLeTraitementDeMarkitup(): void {
		$js = porte_plume_creer_json_markitup();
		$this->assertStringContainsString("setTimeout(function() { t.dispatchEvent(new CustomEvent('tiptap_spip:visuel')); }, 0)", $js);
	}

	public function testIcone(): void {
		$css = barre_outils_css_icones();
		$this->assertMatchesRegularExpression('/\.markItUp \.outil_tiptap_spip_visuel>a>em \{background-image:url\([^)]*tiptap_spip_visuel\.svg\)/', $css);
	}
}
