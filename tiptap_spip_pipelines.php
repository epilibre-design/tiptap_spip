<?php

/**
 * Pipelines du plugin Éditeur visuel pour SPIP.
 */

if (!defined('_ECRIRE_INC_VERSION')) {
	return;
}

include_spip('inc/tiptap_spip_config');
include_spip('inc/tiptap_spip_forum_rendu');

/**
 * Feuilles de style et module de lancement de l'éditeur, à insérer dans le <head>.
 *
 * La configuration est calculée à chaque page, avec `prive` dans son contexte : le même squelette sert
 * l'espace privé et le site public sans partager son cache. Elle n'est pas dans
 * prive/javascript/_inits/ : SPIP 5 en fait un fichier statique, gardé tant que son cache dure (la
 * configuration du plugin n'y serait pas reprise) et chargé dans les deux espaces.
 *
 * Elle est posée dans le module, avant le lancement : en SPIP 5, window.spipConfig est remplacé par
 * le module d'initialisation de SPIP, qui passe avant ce module.
 */
function tiptap_spip_head(bool $prive): string {
	$config = recuperer_fond('prive/javascript/tiptap_spip_config.js', ['prive' => $prive ? 'oui' : 'non']);
	$lib = find_in_path('prive/javascript/tiptap_spip.min.js') ?: find_in_path('prive/javascript/tiptap_spip.js');
	if (!$config || !$lib) {
		return '';
	}
	$head = '';
	foreach (['css/tiptap_spip.css', 'css/tiptap_spip_contenu.css'] as $feuille) {
		if ($css = find_in_path($feuille)) {
			$head .= '<link rel="stylesheet" href="' . timestamp($css) . '" type="text/css" />' . "\n";
		}
	}
	// SPIP 5 : bundle et onAjaxLoad par l'importmap, le bundle étant alors le même module que celui
	// qu'importent les plugins tiers (spec 07) ; SPIP 4 : URL du bundle, onAjaxLoad global
	$imports = tiptap_spip_spip5()
		? "import { onAjaxLoad } from 'ajaxCallback.js';\n"
			. "import { chargerExtensions, tiptap_spip_init } from 'tiptap_spip.js';\n"
		: "import { chargerExtensions, tiptap_spip_init } from '" . protocole_implicite(url_absolue(timestamp($lib))) . "';\n";
	// extensions des plugins tiers (pipeline tiptap_spip_extensions) importées avant le lancement
	$head .= "<script type=\"module\">\n"
		. $imports
		. trim($config) . "\n"
		. "await chargerExtensions();\n"
		. "tiptap_spip_init();\n"
		. "onAjaxLoad(function () { tiptap_spip_init(this); });\n"
		. "</script>\n";

	return $head;
}

/**
 * Espace privé.
 */
function tiptap_spip_header_prive($flux) {
	return $flux . tiptap_spip_head(true);
}

/**
 * Site public : si la configuration active les formulaires publics ou les crayons (spec 02 §6),
 * réglages indépendants ; le lancement JS n'équipe que ce qui est activé (config JS public, crayons).
 */
function tiptap_spip_insert_head($flux) {
	$config = tiptap_spip_config();
	if ($config['public'] !== 'oui' && $config['crayons'] !== 'oui') {
		return $flux;
	}
	return $flux . tiptap_spip_head(false);
}

/**
 * Classes d'alignement (text-center…) : l'espace privé ne les définit pas, ni tous les squelettes
 * (#26). Chargées dans les deux espaces, que l'éditeur y soit actif ou non, car le contenu aligné
 * s'affiche partout.
 */
function tiptap_spip_css_alignements(): string {
	$css = find_in_path('css/tiptap_spip_alignements.css');

	return $css ? '<link rel="stylesheet" href="' . timestamp($css) . '" type="text/css" />' . "\n" : '';
}

/**
 * Bouton « Mode visuel » du porte-plume (tiptap_spip_porte_plume_barre_pre_charger) : déclaré dans
 * des barres partagées par tous les textareas de la page, il n'est affiché que dans le porte-plume
 * d'un éditeur (.tts-porte-plume). Règle chargée partout où le porte-plume peut l'être.
 */
function tiptap_spip_css_porte_plume(): string {
	$css = find_in_path('css/tiptap_spip_porte_plume.css');

	return $css ? '<link rel="stylesheet" href="' . timestamp($css) . '" type="text/css" />' . "\n" : '';
}

function tiptap_spip_header_prive_css($flux) {
	return $flux . tiptap_spip_css_alignements() . tiptap_spip_css_porte_plume();
}

function tiptap_spip_insert_head_css($flux) {
	return $flux . tiptap_spip_css_alignements() . tiptap_spip_css_porte_plume();
}

/** Classe du bouton « Mode visuel » dans les barres du porte-plume (et de son icône). */
const TIPTAP_SPIP_PP_BOUTON = 'outil_tiptap_spip_visuel';

/**
 * Porte-plume en mode source (docs/superpowers/specs/2026-11-30-porte-plume-mode-source-design.md) :
 * bouton « Mode visuel » ajouté à la fin de chaque barre (edition, forum, vide et celles des autres
 * plugins), par l'API du porte-plume. Son action ne déclare aucun texte à insérer : `beforeInsert`
 * programme l'événement tiptap_spip:visuel sur le textarea, après la fin du traitement de markItUp,
 * et l'éditeur de ce textarea revient au visuel. Hors éditeur, personne n'écoute l'événement et le
 * bouton est masqué (css/tiptap_spip_porte_plume.css).
 *
 * @param array<string, object> $barres  barres du porte-plume (Barre_outils)
 * @return array<string, object>
 */
function tiptap_spip_porte_plume_barre_pre_charger($barres) {
	$bouton = [
		'id' => 'tiptap_spip_visuel',
		'name' => _T('tiptap_spip:mode_visuel'),
		'className' => TIPTAP_SPIP_PP_BOUTON,
		'beforeInsert' => "function(h) { var t = h.textarea; setTimeout(function() { t.dispatchEvent(new CustomEvent('tiptap_spip:visuel')); }, 0); }",
		'display' => true,
	];
	foreach ($barres as $barre) {
		if (!is_object($barre) || !isset($barre->markupSet) || !is_array($barre->markupSet)) {
			continue;
		}
		$dernier = end($barre->markupSet);
		if (is_array($dernier) && !empty($dernier['id'])) {
			$barre->ajouterApres($dernier['id'], $bouton);
		} else {
			// barre vide (markupSet sans élément) : rien après quoi ajouter
			$barre->markupSet[] = $barre->verif_params('tiptap_spip_visuel', $bouton);
		}
	}

	return $barres;
}

/** Icône du bouton « Mode visuel » : crayon (Remix Icon pencil-line, Apache-2.0). */
function tiptap_spip_porte_plume_lien_classe_vers_icone($flux) {
	$flux[TIPTAP_SPIP_PP_BOUTON] = 'tiptap_spip_visuel.svg';

	return $flux;
}

/**
 * SPIP 5 : déclare le bundle dans l'importmap, pour le lancement (tiptap_spip_head) et les plugins
 * tiers qui l'importent.
 */
function tiptap_spip_importmap($flux) {
	$flux['data'][] = 'tiptap_spip.js';

	return $flux;
}

/**
 * Contextes des formulaires autres que editer_* qui embarquent l'éditeur (spec 02 §6) : nom du
 * formulaire → fonction qui, à partir des arguments de la balise et du contexte du formulaire,
 * renvoie ['objet' => …, 'id_objet' => …, 'champs' => [...]] (objet vide : mode sans objet), ou
 * null pour ne rien équiper. Les plugins complètent la liste par le pipeline tiptap_spip_contextes.
 *
 * @return array<string, callable>
 */
function tiptap_spip_contextes(): array {
	$contextes = [
		// réglages d'identité du site : descriptif du site, sans objet
		'configurer_identite' => static fn () => ['objet' => '', 'id_objet' => 0, 'champs' => ['descriptif_site']],
		// forums publics (spec dépôt en forum) : membre connecté, dépôt disponible ; arguments de
		// #FORMULAIRE_FORUM : objet, id_objet, id_forum (parent)
		'forum' => static function (array $args): ?array {
			$id_auteur = (int) ($GLOBALS['visiteur_session']['id_auteur'] ?? 0);
			$objet = (string) ($args[0] ?? '');
			$id_objet = (int) ($args[1] ?? 0);
			$id_forum = (int) ($args[2] ?? 0);
			if ($id_auteur <= 0) {
				return null;
			}
			include_spip('inc/tiptap_spip_forum');
			if (!tiptap_spip_forum_disponible($objet, $id_objet, $id_forum)) {
				return null;
			}
			return ['objet' => $objet, 'id_objet' => $id_objet, 'champs' => ['texte'], 'contribution' => 'forum', 'id_parent' => $id_forum, 'id_auteur' => $id_auteur, 'barre' => 'forum'];
		},
	];
	return pipeline('tiptap_spip_contextes', $contextes) ?: $contextes;
}

/**
 * Contexte de l'éditeur pour un formulaire : formulaires d'objet (editer_<objet>), ou déclarés par
 * tiptap_spip_contextes.
 *
 * Un formulaire d'objet n'est pris en charge que pour un objet éditable ; ses champs sont ceux de la
 * configuration, éventuellement aucun.
 *
 * contribution : contexte de contribution du formulaire de services (spec dépôt en forum), vide pour
 * l'édition d'un objet ; barre : barre d'outils posée par marquer.
 *
 * @return array{objet: string, id_objet: int, champs: string[], marquer: bool, contribution: string, id_parent: int, id_auteur: int, barre: string}|null
 *         marquer : poser data-tts-toolbar sur les textareas des champs (le lancement JS ne les
 *         reconnaît pas seul) ; sinon (formulaires d'objet), data-tts-champs sur le formulaire :
 *         seuls ces champs sont équipés
 */
function tiptap_spip_contexte_formulaire(string $form, array $args, array $contexte): ?array {
	if (str_starts_with($form, 'editer_')) {
		// formulaires d'objet (editer_objet) : SPIP transmet ['type' => objet, 'id' => id] comme args
		$objet = (string) ($args['type'] ?? substr($form, 7));
		$champs = tiptap_spip_champs($objet);
		if ($champs === null) {
			return null;
		}
		$id_objet = intval($args['id'] ?? $args[0] ?? 0);
		return ['objet' => $objet, 'id_objet' => max(0, $id_objet), 'champs' => $champs, 'marquer' => false, 'contribution' => '', 'id_parent' => 0, 'id_auteur' => 0, 'barre' => 'minimale'];
	}
	$declares = tiptap_spip_contextes();
	if (!isset($declares[$form]) || !is_callable($declares[$form])) {
		return null;
	}
	$c = $declares[$form]($args, $contexte);
	if (!is_array($c) || empty($c['champs'])) {
		return null;
	}
	return [
		'objet' => (string) ($c['objet'] ?? ''),
		'id_objet' => max(0, intval($c['id_objet'] ?? 0)),
		'champs' => array_values(array_map('strval', $c['champs'])),
		'marquer' => true,
		'contribution' => (string) ($c['contribution'] ?? ''),
		'id_parent' => max(0, intval($c['id_parent'] ?? 0)),
		'id_auteur' => max(0, intval($c['id_auteur'] ?? 0)),
		'barre' => preg_match('/^\w+$/', (string) ($c['barre'] ?? '')) ? (string) $c['barre'] : 'minimale',
	];
}

/**
 * Ajoute après le </form> d'un formulaire équipé (editer_<objet>, ou déclaré par
 * tiptap_spip_contextes) les formulaires de services de l'éditeur, un par champ, reliés au
 * formulaire par un identifiant d'instance aléatoire (spec 02 §5 « Intégration ») : deux formulaires
 * d'édition du même objet dans une page gardent chacun leurs services.
 */
function tiptap_spip_formulaire_fond($flux) {
	$form = $flux['args']['form'] ?? '';
	if ($form === 'tiptap_spip' || !str_contains($flux['data'], '<form')) {
		return $flux;
	}
	$c = tiptap_spip_contexte_formulaire($form, (array) ($flux['args']['args'] ?? []), (array) ($flux['args']['contexte'] ?? []));
	if (!$c) {
		return $flux;
	}
	$services = '';
	foreach ($c['champs'] as $champ) {
		$services .= recuperer_fond('inclure/tiptap_spip_services', [
			'objet' => $c['objet'],
			'id_objet' => $c['id_objet'],
			'champ' => $champ,
			'contribution' => $c['contribution'],
			'id_parent' => $c['id_parent'],
			'id_auteur' => $c['id_auteur'],
		]);
	}
	// formulaire d'objet : le lancement JS n'équipe que les champs configurés
	$champs = $c['marquer'] ? '' : ' data-tts-champs="' . htmlspecialchars(implode(' ', $c['champs'])) . '"';
	if (trim($services) === '') {
		if ($champs !== '') {
			$flux['data'] = preg_replace('/<form\b/i', '<form' . $champs, $flux['data'], 1);
		}
		return $flux;
	}
	$instance = 'tts-' . bin2hex(random_bytes(6));
	$data = preg_replace('/<form\b/i', '<form data-tts-instance="' . $instance . '"' . $champs, $flux['data'], 1);
	if ($c['marquer']) {
		foreach ($c['champs'] as $champ) {
			$data = preg_replace(
				'/<textarea\b(?![^>]*\bdata-tts-toolbar=)(?=[^>]*\bname=([\'"])' . preg_quote($champ, '/') . '\1)/i',
				'<textarea data-tts-toolbar="' . $c['barre'] . '"',
				$data
			);
		}
	}
	$flux['data'] = $data . str_replace('data-tts-instance=""', 'data-tts-instance="' . $instance . '"', $services);

	return $flux;
}

/** Déclaration des autorisations. */
function tiptap_spip_autoriser() {
}

/**
 * Prévisualiser un modèle sans objet (réglages…) : accès à l'espace privé, ou administrateur non
 * restreint dans le site public (comme le porte-plume et markdown_editor).
 */
function autoriser_tiptapspipmodele_previsualiser_dist($faire, $type, $id, $qui, $opt) {
	return test_espace_prive()
		? (($qui['statut'] ?? '') === '0minirezo' || ($qui['statut'] ?? '') === '1comite')
		: (($qui['statut'] ?? '') === '0minirezo' && empty($qui['restreint']));
}

/**
 * Traitements des champs de forums (TEXTE, NOTES, TITRE, NOM_SITE) : filtre et nettoyage autour de
 * interdit_html(%s), forme commune à SPIP 4.4.23, 4.4.31 et 5 (spec dépôt en forum). forum affecte
 * ces traitements dans ce même pipeline : paquet.xml déclare utilise forum pour passer après lui.
 */
function tiptap_spip_declarer_tables_interfaces($interfaces) {
	foreach ($interfaces['table_des_traitements'] as &$par_table) {
		if (is_array($par_table) && is_string($par_table['forums'] ?? null)) {
			$par_table['forums'] = tiptap_spip_forum_traitement($par_table['forums']);
		}
	}
	unset($par_table);
	return $interfaces;
}

/** Une boucle FORUMS ne sélectionne que les champs utilisés : le filtre a besoin de id_forum. */
function tiptap_spip_pre_boucle($boucle) {
	if ($boucle->type_requete === 'forums') {
		$champ = $boucle->id_table . '.id_forum';
		if (!in_array($champ, $boucle->select, true)) {
			$boucle->select[] = $champ;
		}
	}
	return $boucle;
}

/** doc, img et emb autorisés dans le contexte forum ; filtre et garde décident du document. */
function tiptap_spip_modeles_publics_autorises($flux) {
	if (($flux['args']['contexte'] ?? $flux['contexte'] ?? '') !== 'forum') {
		return $flux;
	}
	// forme du flux selon la version : data/modeles, ou modeles à la racine
	if (isset($flux['data']['modeles'])) {
		$flux['data']['modeles'] = array_values(array_unique(array_merge($flux['data']['modeles'], TIPTAP_SPIP_FORUM_MODELES)));
	} else {
		$flux['modeles'] = array_values(array_unique(array_merge($flux['modeles'] ?? [], TIPTAP_SPIP_FORUM_MODELES)));
	}
	return $flux;
}

/** Garde à l'inclusion des modèles de document (spec dépôt en forum). */
function tiptap_spip_recuperer_fond($flux) {
	return tiptap_spip_forum_garder($flux);
}

/**
 * Nouveau message de forum : noté pour son post_edition. forum_insert_base() crée le message
 * (post_insertion, texte encore vide), puis enregistre son contenu (post_edition), puis notifie
 * (essai S02, SPIP 4.4.21 à 5).
 */
function tiptap_spip_post_insertion($flux) {
	if (($flux['args']['table'] ?? '') === 'spip_forum') {
		$GLOBALS['tiptap_spip_forum_nouveaux'][(int) $flux['args']['id_objet']] = true;
	}
	return $flux;
}

/**
 * Rattachement des documents en attente au message créé dans la même requête, si le membre en
 * session en est l'auteur. Une modification ultérieure (modération…) ne rattache rien. Le message
 * n'échoue jamais : sans verrou dans le délai, la tâche périodique reprendra ses documents.
 */
function tiptap_spip_post_edition($flux) {
	if (($flux['args']['table'] ?? '') === 'spip_forum') {
		$id_forum = (int) ($flux['args']['id_objet'] ?? 0);
		if (!empty($GLOBALS['tiptap_spip_forum_nouveaux'][$id_forum])) {
			unset($GLOBALS['tiptap_spip_forum_nouveaux'][$id_forum]);
			$session = (int) ($GLOBALS['visiteur_session']['id_auteur'] ?? 0);
			$ligne = sql_fetsel('texte, id_auteur', 'spip_forum', 'id_forum=' . $id_forum);
			if ($session > 0 && $ligne && (int) $ligne['id_auteur'] === $session) {
				include_spip('inc/tiptap_spip_forum_attente');
				tiptap_spip_forum_rattacher($id_forum, $session, (string) $ligne['texte'], TIPTAP_SPIP_FORUM_VERROU_RATTACHEMENT);
			}
		}
	}
	// document supprimé (par la tâche ou par un administrateur) : ses réductions aussi
	if (($flux['args']['action'] ?? '') === 'supprimer_document' && is_array($flux['args']['document'] ?? null)) {
		include_spip('inc/tiptap_spip_forum_attente');
		tiptap_spip_forum_purger_vignettes((string) ($flux['args']['document']['fichier'] ?? ''));
	}
	return $flux;
}

/** Tâche horaire du dépôt en forum. */
function tiptap_spip_taches_generales_cron($taches) {
	$taches['tiptap_spip_forum_nettoyer'] = 3600;
	return $taches;
}
