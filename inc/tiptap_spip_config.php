<?php

/**
 * Configuration du plugin (méta tiptap_spip, page configurer_tiptap_spip) et champs équipés.
 */

if (!defined('_ECRIRE_INC_VERSION')) {
	return;
}

/** Options d'encodage JSON : aucun < > & ' " littéral, donc ni </script> ni balise dans un bloc JSON. */
const TIPTAP_SPIP_JSON = JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT | JSON_UNESCAPED_UNICODE;

/** Niveaux d'intertitres possibles (spec 03 §3) et proposés par défaut. */
const TIPTAP_SPIP_NIVEAUX = [2, 3, 4, 5, 6];
const TIPTAP_SPIP_NIVEAUX_DEFAUT = [2, 3, 4];

/**
 * Espaces réglés séparément pour les boutons de la barre : espace privé, site public, forums du site
 * public (src/hosts/contexte.js, espaceDuTextarea()).
 */
const TIPTAP_SPIP_ESPACES = ['prive', 'public', 'forum'];

/** Boutons jamais retirés, par espace (miroir de BOUTONS_FIXES, src/editor/boutons.js). */
const TIPTAP_SPIP_BOUTONS_FIXES = [
	'prive' => ['gras', 'italique', 'source'],
	'public' => ['gras', 'italique'],
	'forum' => ['gras', 'italique'],
];

/** Balises par défaut des intertitres d'Enluminures typographiques (typoenluminee_pre_propre()). */
const TIPTAP_SPIP_TYPOENLUMINEE = [1 => '<h3 class="spip">', 2 => '<h4 class="spip">', 3 => '<h5 class="spip">', 4 => '<h6 class="spip">', 5 => '<strong class="spip titraille5">'];

/**
 * Intertitres hiérarchiques `{{{*…}}}` … `{{{*****…}}}` (`{{{…}}}` vaut `{{{*…}}}`) : niveau du titre
 * h2 à h6 que donne chaque nombre d'étoiles (1 à 5), null pour un autre rendu ; null sans plugin qui
 * les rend.
 * - Enluminures typographiques : balises de sa configuration (bte/titrailleNopen), ou des globales
 *   debut_intertitre, debut_intertitre_2… si config_intertitre est posée. Il l'emporte sur le
 *   suivant : il remplace les raccourcis avant TextWheel (pipeline pre_propre).
 * - Intertitres hiérarchiques (porte_plume_intertitres) : niveau de la globale debut_intertitre
 *   (h2 sinon), plus une étoile par niveau.
 *
 * @return ?array<int, ?int>
 */
function tiptap_spip_intertitres(): ?array {
	$niveau = static fn ($n) => $n >= 2 && $n <= 6 ? $n : null;
	$table = [];
	if (test_plugin_actif('typoenluminee')) {
		include_spip('inc/config');
		foreach (TIPTAP_SPIP_TYPOENLUMINEE as $k => $defaut) {
			$balise = isset($GLOBALS['config_intertitre'])
				? ($GLOBALS['debut_intertitre' . ($k > 1 ? "_$k" : '')] ?? $defaut)
				: lire_config("bte/titraille{$k}open", $defaut);
			$table[$k] = preg_match('/^\s*<h([1-6])\b/i', (string) $balise, $m) ? $niveau((int) $m[1]) : null;
		}
		return $table;
	}
	if (test_plugin_actif('porte_plume_intertitres')) {
		$base = preg_match('/[h](\d)/s', (string) ($GLOBALS['debut_intertitre'] ?? ''), $m) ? (int) $m[1] : 2;
		for ($k = 1; $k <= 5; $k++) {
			$table[$k] = $niveau($base + $k - 1);
		}
		return $table;
	}
	return null;
}

/**
 * Niveaux de titres proposés par défaut : ceux des intertitres hiérarchiques, sinon 2 à 4.
 *
 * @return int[]
 */
function tiptap_spip_niveaux_defaut(): array {
	$niveaux = array_values(array_intersect(TIPTAP_SPIP_NIVEAUX, (array) tiptap_spip_intertitres()));
	return $niveaux ?: TIPTAP_SPIP_NIVEAUX_DEFAUT;
}

/**
 * SPIP 5 ou plus récent.
 */
function tiptap_spip_spip5(): bool {
	return (int) substr($GLOBALS['spip_version_branche'] ?? '4', 0, 1) >= 5;
}

/**
 * Configuration lue dans la méta tiptap_spip, chaque valeur absente ou invalide remplacée par son
 * défaut. `champs` (objet → champs équipés) et `glossaires` (glossaires nommés proposés) valent
 * null tant qu'ils n'ont pas été choisis : tous les candidats. `boutons_desactives` : boutons retirés
 * de la barre, par espace (TIPTAP_SPIP_ESPACES), sans les boutons fixes de l'espace.
 *
 * @return array{public: string, crayons: string, coller_images: string, mode: string, niveaux: int[], champs: ?array, glossaires: ?string[], boutons_desactives: array<string, string[]>}
 */
function tiptap_spip_config(): array {
	include_spip('inc/config');
	$meta = lire_config('tiptap_spip', []);
	$meta = is_array($meta) ? $meta : [];
	$noms = static fn ($liste) => array_values(array_filter((array) $liste, static fn ($n) => is_string($n) && preg_match('/^\w+$/', $n)));
	$niveaux = array_values(array_intersect(TIPTAP_SPIP_NIVEAUX, array_map('intval', (array) ($meta['niveaux'] ?? []))));
	$champs = null;
	if (is_array($meta['champs'] ?? null)) {
		$champs = [];
		foreach ($meta['champs'] as $objet => $liste) {
			if (is_string($objet) && preg_match('/^\w+$/', $objet)) {
				$champs[$objet] = $noms($liste);
			}
		}
	}
	return [
		'public' => ($meta['public'] ?? '') === 'oui' ? 'oui' : 'non',
		'crayons' => ($meta['crayons'] ?? '') === 'oui' ? 'oui' : 'non',
		// collage d'images (spec 10 §6) : actif sauf s'il a été décoché
		'coller_images' => ($meta['coller_images'] ?? '') === 'non' ? 'non' : 'oui',
		'mode' => ($meta['mode'] ?? '') === 'source' ? 'source' : 'visual',
		'niveaux' => $niveaux ?: tiptap_spip_niveaux_defaut(),
		'champs' => $champs,
		'glossaires' => is_array($meta['glossaires'] ?? null) ? $noms($meta['glossaires']) : null,
		'boutons_desactives' => tiptap_spip_boutons_desactives_normalises($meta['boutons_desactives'] ?? null),
	];
}

/**
 * Boutons désactivés par espace : une liste par espace connu (vide par défaut), noms \w+ sans
 * doublon, sans les boutons fixes de l'espace. Un nom qui ne correspond plus à aucun bouton (plugin
 * tiers désactivé) est gardé.
 *
 * @return array<string, string[]>
 */
function tiptap_spip_boutons_desactives_normalises($valeur): array {
	$valeur = is_array($valeur) ? $valeur : [];
	$resultat = [];
	foreach (TIPTAP_SPIP_ESPACES as $espace) {
		$noms = array_filter((array) ($valeur[$espace] ?? []), static fn ($n) => is_string($n) && preg_match('/^\w+$/', $n));
		$resultat[$espace] = array_values(array_diff(array_unique($noms), TIPTAP_SPIP_BOUTONS_FIXES[$espace]));
	}
	return $resultat;
}

/**
 * Champs que l'éditeur peut équiper, par objet éditable : ses champs éditables rendus par propre()
 * (traitement propre à sa table, sinon le traitement général), comme texte, chapo, ps, descriptif ou
 * bio. Les champs passés par typo() (titre, nom_site…) n'acceptent pas les raccourcis de blocs.
 *
 * @return array<string, string[]>
 */
function tiptap_spip_champs_candidats(): array {
	include_spip('base/objets');
	include_spip('public/interfaces');
	$traitements = $GLOBALS['table_des_traitements'] ?? [];
	$candidats = [];
	foreach (lister_tables_objets_sql() as $desc) {
		if (!in_array($desc['editable'] ?? false, ['oui', true], true) || empty($desc['type'])) {
			continue;
		}
		$candidats[$desc['type']] = array_values(array_filter(
			(array) ($desc['champs_editables'] ?? []),
			static function ($champ) use ($traitements, $desc) {
				$t = (array) ($traitements[strtoupper((string) $champ)] ?? []);
				return str_contains((string) ($t[$desc['table_objet'] ?? ''] ?? $t[0] ?? ''), 'propre(');
			}
		));
	}
	return $candidats;
}

/**
 * Champs équipés de l'éditeur pour un objet : ceux choisis dans la configuration parmi ses
 * candidats, tous ses candidats tant que rien n'a été choisi pour lui. null pour un objet que SPIP ne
 * déclare pas éditable.
 *
 * @return ?string[]
 */
function tiptap_spip_champs(string $objet): ?array {
	$candidats = tiptap_spip_champs_candidats()[$objet] ?? null;
	$choisis = tiptap_spip_config()['champs'][$objet] ?? null;
	if ($candidats === null || $choisis === null) {
		return $candidats;
	}
	return array_values(array_intersect($candidats, $choisis));
}

/**
 * Champs équipés de chaque objet éditable.
 *
 * @return array<string, string[]>
 */
function tiptap_spip_champs_par_objet(): array {
	$champs = [];
	foreach (array_keys(tiptap_spip_champs_candidats()) as $objet) {
		$champs[$objet] = tiptap_spip_champs($objet);
	}
	return $champs;
}

/**
 * Filtre pour la configuration JS : réglages utiles au navigateur, en JSON insérable dans un
 * <script>. La valeur filtrée est le contexte `prive` du fond (oui par défaut) : les boutons
 * désactivés envoyés sont ceux de l'espace privé, ou ceux du site public et des forums.
 */
function tiptap_spip_config_js($prive = 'oui'): string {
	$config = tiptap_spip_config();
	$espaces = ($prive ?? 'oui') === 'non' ? ['public', 'forum'] : ['prive'];
	return (string) json_encode([
		'public' => $config['public'] === 'oui',
		'crayons' => $config['crayons'] === 'oui',
		'autobr' => !defined('_AUTOBR') || (bool) _AUTOBR,
		'mode' => $config['mode'],
		'niveaux' => $config['niveaux'],
		'intertitres' => tiptap_spip_intertitres(),
		'champs' => (object) tiptap_spip_champs_par_objet(),
		'multilingue' => tiptap_spip_multilingue(),
		'langues' => tiptap_spip_langues(),
		'boutonsDesactives' => (object) array_intersect_key($config['boutons_desactives'], array_flip($espaces)),
		'porte_plume' => tiptap_spip_porte_plume(),
	], TIPTAP_SPIP_JSON);
}

/**
 * Réglages du porte-plume que son script lit côté serveur (porte_plume_start.js.html), pour poser
 * sa barre en mode source comme il l'aurait fait : pose automatique sur les champs texte
 * (_PORTE_PLUME_INSERER_AUTO_NAME_TEXTE, vraie par défaut) et barre des forums (méta
 * forums_afficher_barre, affichée sauf à « non »).
 *
 * @return array{auto_texte: bool, forum: bool}
 */
function tiptap_spip_porte_plume(): array {
	return [
		'auto_texte' => !defined('_PORTE_PLUME_INSERER_AUTO_NAME_TEXTE') || (bool) _PORTE_PLUME_INSERER_AUTO_NAME_TEXTE,
		'forum' => ($GLOBALS['meta']['forums_afficher_barre'] ?? '') !== 'non',
	];
}

/**
 * Site multilingue : plus d'une langue cochée dans la configuration du multilinguisme
 * (méta langues_multilingue).
 */
function tiptap_spip_multilingue(): bool {
	return count(tiptap_spip_langues()) > 1;
}

/**
 * Langues proposées dans le popover des multis : celles cochées dans la configuration du
 * multilinguisme, sinon la langue du site. Code et nom de chaque langue. Sans les codes que SPIP
 * ne lit pas comme marqueur de multi (Collecteur\Multis : ber_tam_tfng, sh_latn, sh_cyrl).
 *
 * @return list<array{code: string, nom: string}>
 */
function tiptap_spip_langues(): array {
	$codes = array_values(array_unique(array_filter(
		array_map('trim', explode(',', $GLOBALS['meta']['langues_multilingue'] ?? '')),
		fn($code) => (bool) preg_match('/^[a-z]{2,3}(_[a-z]{2,3})?(_[a-z]{2,3})?$/', $code)
	)));
	if (!$codes && !empty($GLOBALS['meta']['langue_site'])) {
		$codes = [$GLOBALS['meta']['langue_site']];
	}
	include_spip('inc/lang');
	// traduire_nom_langue() rend des entités (fran&#231;ais) : texte brut pour le navigateur
	return array_map(
		fn($code) => ['code' => $code, 'nom' => html_entity_decode((string) traduire_nom_langue($code), ENT_QUOTES | ENT_HTML5, 'UTF-8')],
		$codes
	);
}
