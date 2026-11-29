<?php

declare(strict_types=1);

use PHPUnit\Framework\TestCase;

require_once dirname(__DIR__, 2) . '/tiptap_spip_fonctions.php';
require_once dirname(__DIR__, 2) . '/formulaires/configurer_tiptap_spip.php';

// glossaires nommés du site
function glossaire_wikipedia() {
}

function glossaire_mots() {
}

final class ConfigurerTest extends TestCase
{
	protected function setUp(): void {
		test_reset_globals();
	}

	public function testChargerLaConfigurationEtLesChoixPossibles(): void {
		$GLOBALS['_test_config']['tiptap_spip'] = ['crayons' => 'oui', 'champs' => ['article' => ['texte']]];
		$valeurs = formulaires_configurer_tiptap_spip_charger_dist();

		$this->assertSame('non', $valeurs['public']);
		$this->assertSame('oui', $valeurs['crayons']);
		$this->assertSame('oui', $valeurs['coller_images']);
		$this->assertSame('visual', $valeurs['mode']);
		$this->assertSame([2, 3, 4], $valeurs['niveaux']);
		$this->assertSame(['article' => ['texte'], 'auteur' => ['bio'], 'syndic_article' => []], $valeurs['champs']);
		$this->assertSame(['mots', 'wikipedia'], $valeurs['glossaires']);
		// objets sans champ candidat : pas proposés
		$this->assertSame(['article', 'auteur'], array_keys($valeurs['_objets']));
		$this->assertSame('public:articles', $valeurs['_objets']['article']['titre']);
		$this->assertSame(['descriptif' => 'tiptap_spip:champ_descriptif', 'chapo' => 'tiptap_spip:champ_chapo', 'texte' => 'tiptap_spip:champ_texte', 'ps' => 'tiptap_spip:champ_ps'], $valeurs['_objets']['article']['champs']);
		$this->assertSame([2, 3, 4, 5, 6], $valeurs['_niveaux']);
		$this->assertSame(['mots', 'wikipedia'], $valeurs['_glossaires']);
		$this->assertSame(2, $valeurs['_intertitre']);
		$this->assertSame('tiptap_spip:cfg_niveaux_explication', $valeurs['_niveaux_explication']);
	}

	public function testChargerAvecDesIntertitresHierarchiques(): void {
		$GLOBALS['_test_plugins'][] = 'typoenluminee';
		$GLOBALS['_test_config']['bte/titraille3open'] = '<p>';
		$valeurs = formulaires_configurer_tiptap_spip_charger_dist();

		$this->assertSame([3, 4, 6], $valeurs['niveaux']);
		$this->assertSame(3, $valeurs['_intertitre']);
		$this->assertSame(
			'tiptap_spip:cfg_niveaux_explication_intertitres ' . json_encode(['raccourcis' => implode(', ', [
				'{{{…}}} : tiptap_spip:outil_titre_niveau {"niveau":3}',
				'{{{**…}}} : tiptap_spip:outil_titre_niveau {"niveau":4}',
				'{{{****…}}} : tiptap_spip:outil_titre_niveau {"niveau":6}',
			])]),
			$valeurs['_niveaux_explication']
		);
	}

	public function testVerifierRefuseLesValeursHorsListe(): void {
		$GLOBALS['_test_request'] = ['mode' => 'source', 'niveaux' => ['2', '5'], 'champs' => ['article' => ['texte']], 'glossaires' => ['mots']];
		$this->assertSame([], formulaires_configurer_tiptap_spip_verifier_dist());

		$GLOBALS['_test_request'] = ['mode' => 'autre', 'niveaux' => [], 'champs' => ['article' => ['titre'], 'forum' => ['texte']], 'glossaires' => ['inconnu']];
		$this->assertSame(
			['mode', 'niveaux', 'champs', 'glossaires'],
			array_keys(formulaires_configurer_tiptap_spip_verifier_dist())
		);
		$GLOBALS['_test_request']['niveaux'] = ['1', '3'];
		$this->assertArrayHasKey('niveaux', formulaires_configurer_tiptap_spip_verifier_dist());
	}

	public function testTraiterEcritLaMeta(): void {
		$GLOBALS['_test_request'] = ['public' => 'oui', 'mode' => 'source', 'niveaux' => ['2', '5'], 'champs' => ['article' => ['texte', 'ps']]];
		$retour = formulaires_configurer_tiptap_spip_traiter_dist();

		$this->assertSame('config_info_enregistree', $retour['message_ok']);
		$this->assertTrue($retour['editable']);
		// objet sans case cochée : aucun champ ; glossaires sans case cochée : aucun glossaire nommé
		$this->assertSame(
			['public' => 'oui', 'crayons' => 'non', 'coller_images' => 'non', 'mode' => 'source', 'niveaux' => [2, 5], 'champs' => ['article' => ['texte', 'ps'], 'auteur' => []], 'glossaires' => [], 'boutons_desactives' => ['prive' => [], 'public' => [], 'forum' => []]],
			$GLOBALS['_test_config']['tiptap_spip']
		);
		$this->assertSame(['texte', 'ps'], tiptap_spip_champs('article'));
	}

	/** Barres du plugin, plus un composant tiers ajouté par le pipeline (exemple FAQ). */
	private function barresAvecFaq(): void {
		$GLOBALS['_test_chemins']['prive/javascript/tiptap_spip/src/ui/barres.json'] = dirname(__DIR__, 2) . '/prive/javascript/tiptap_spip/src/ui/barres.json';
		$GLOBALS['_test_pipelines']['tiptap_spip_toolbars'] = static function ($flux) {
			$flux['data']['edition'][] = 'faq';
			$flux['data']['forum'][] = ['composant' => 'faq', 'option' => 1];
			return $flux;
		};
		$GLOBALS['_test_pipelines']['tiptap_spip_i18n'] = static function ($flux) {
			$flux['data']['faq'] = 'FAQ';
			return $flux;
		};
	}

	public function testBoutonsProposesAvecLeursLibelles(): void {
		$this->barresAvecFaq();
		$boutons = tiptap_spip_boutons_configurables();

		$this->assertSame(['annuler', 'retablir', 'titre'], array_slice(array_keys($boutons), 0, 3));
		$this->assertNotContains('|', array_keys($boutons));
		$this->assertSame('tiptap_spip:ajouter_image', $boutons['ajouterImage']);
		$this->assertSame('tiptap_spip:gras', $boutons['gras']);
		$this->assertSame('tiptap_spip:mode_source', $boutons['source']);
		// composant tiers : libellé du pipeline tiptap_spip_i18n
		$this->assertSame('FAQ', $boutons['faq']);
	}

	public function testChaqueComposantDuCoeurALeLibelleDeSonInterface(): void {
		$racine = dirname(__DIR__, 2);
		$barres = json_decode((string) file_get_contents($racine . '/prive/javascript/tiptap_spip/src/ui/barres.json'), true);
		$noms = array_unique(array_diff(array_merge(...array_values($barres)), ['|']));
		$this->assertSame([], array_values(array_diff($noms, array_keys(TIPTAP_SPIP_LIBELLES_BOUTONS))));
		$fr = include $racine . '/lang/tiptap_spip_fr.php';
		$en = include $racine . '/lang/tiptap_spip_en.php';
		foreach (TIPTAP_SPIP_LIBELLES_BOUTONS as $nom => $cle) {
			$this->assertArrayHasKey($cle, $fr, $nom);
			$this->assertArrayHasKey($cle, $en, $nom);
		}
	}

	public function testChargerLesBoutonsAffichesParEspace(): void {
		$this->barresAvecFaq();
		$GLOBALS['_test_config']['tiptap_spip'] = ['boutons_desactives' => ['prive' => ['emoji', 'faq'], 'forum' => ['source']]];
		$valeurs = formulaires_configurer_tiptap_spip_charger_dist();

		$this->assertNotContains('emoji', $valeurs['boutons']['prive']);
		$this->assertNotContains('faq', $valeurs['boutons']['prive']);
		$this->assertContains('emoji', $valeurs['boutons']['forum']);
		$this->assertNotContains('source', $valeurs['boutons']['forum']);
		$this->assertSame(array_keys($valeurs['_boutons']), $valeurs['boutons']['public']);
		$this->assertSame(['prive', 'public', 'forum'], $valeurs['_espaces']);
		$this->assertSame(['gras', 'italique', 'source'], $valeurs['_boutons_fixes']['prive']);
	}

	public function testVerifierLesBoutons(): void {
		$this->barresAvecFaq();
		$base = ['mode' => 'visual', 'niveaux' => ['2']];
		$GLOBALS['_test_request'] = $base + ['boutons' => ['prive' => ['gras', 'faq'], 'forum' => []]];
		$this->assertSame([], formulaires_configurer_tiptap_spip_verifier_dist());
		$GLOBALS['_test_request'] = $base + ['boutons' => ['prive' => ['inconnu']]];
		$this->assertArrayHasKey('boutons', formulaires_configurer_tiptap_spip_verifier_dist());
		$GLOBALS['_test_request'] = $base + ['boutons' => ['ailleurs' => ['gras']]];
		$this->assertArrayHasKey('boutons', formulaires_configurer_tiptap_spip_verifier_dist());
	}

	public function testTraiterEnregistreLesBoutonsDesactives(): void {
		$this->barresAvecFaq();
		$proposes = array_keys(tiptap_spip_boutons_configurables());
		$tous = static fn (string ...$sauf) => array_values(array_diff($proposes, $sauf));
		$GLOBALS['_test_request'] = ['mode' => 'visual', 'niveaux' => ['2'], 'boutons_envoyes' => 'oui', 'boutons' => [
			// gras décoché par une requête forgée : bouton fixe, ignoré
			'prive' => $tous('emoji', 'gras', 'source'),
			'public' => $tous('modele'),
		]];
		formulaires_configurer_tiptap_spip_traiter_dist();

		$desactives = $GLOBALS['_test_config']['tiptap_spip']['boutons_desactives'];
		$this->assertSame(['emoji'], $desactives['prive']);
		$this->assertSame(['modele'], $desactives['public']);
		// forum sans case cochée : tous les boutons réglables retirés
		$this->assertSame($tous('gras', 'italique'), $desactives['forum']);
	}

	public function testTraiterGardeLesBoutonsDUnPluginDesactive(): void {
		$this->barresAvecFaq();
		$GLOBALS['_test_config']['tiptap_spip'] = ['boutons_desactives' => ['prive' => ['faq']]];
		// plugin FAQ désactivé : son bouton n'est plus proposé
		unset($GLOBALS['_test_pipelines']['tiptap_spip_toolbars']);
		$proposes = array_keys(tiptap_spip_boutons_configurables());
		$GLOBALS['_test_request'] = ['mode' => 'visual', 'niveaux' => ['2'], 'boutons_envoyes' => 'oui', 'boutons' => array_fill_keys(['prive', 'public', 'forum'], $proposes)];
		formulaires_configurer_tiptap_spip_traiter_dist();

		$this->assertSame(['faq'], $GLOBALS['_test_config']['tiptap_spip']['boutons_desactives']['prive']);
		// plugin réactivé : le bouton reste désactivé
		$this->barresAvecFaq();
		$this->assertNotContains('faq', formulaires_configurer_tiptap_spip_charger_dist()['boutons']['prive']);
	}

	public function testTraiterSansLeTableauDesBoutonsGardeLeReglage(): void {
		$GLOBALS['_test_config']['tiptap_spip'] = ['boutons_desactives' => ['forum' => ['emoji']]];
		$GLOBALS['_test_request'] = ['mode' => 'visual', 'niveaux' => ['2']];
		formulaires_configurer_tiptap_spip_traiter_dist();

		$this->assertSame(['emoji'], $GLOBALS['_test_config']['tiptap_spip']['boutons_desactives']['forum']);
	}

	public function testTraiterCollerImagesCoche(): void {
		$GLOBALS['_test_request'] = ['coller_images' => 'oui', 'mode' => 'visual', 'niveaux' => ['2']];
		formulaires_configurer_tiptap_spip_traiter_dist();

		$this->assertSame('oui', $GLOBALS['_test_config']['tiptap_spip']['coller_images']);
	}

}
