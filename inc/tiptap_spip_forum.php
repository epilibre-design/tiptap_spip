<?php

/**
 * Dépôt de fichiers dans les forums publics (spec dépôt en forum) : disponibilité pour un membre,
 * formats acceptés (Q02), contrôle du type réel des images et annonce au JS.
 */

if (!defined('_ECRIRE_INC_VERSION')) {
	return;
}

include_spip('inc/tiptap_spip_config');
include_spip('inc/tiptap_spip_depot');

/**
 * Formats actifs, jamais acceptés d'un membre même si le forum les autorise (décision Q02) : SVG,
 * HTML, XML et JavaScript, sous leurs extensions courantes.
 */
const TIPTAP_SPIP_FORUM_EXTENSIONS_ACTIVES = ['svg', 'svgz', 'html', 'htm', 'xhtml', 'xht', 'shtml', 'xml', 'xsl', 'xslt', 'rss', 'atom', 'js', 'mjs'];

/** Image refusée au-delà de 40 mégapixels (largeur × hauteur lues sur le fichier reçu, Q02). */
const TIPTAP_SPIP_FORUM_PIXELS_MAX = 40_000_000;

/**
 * Extensions déposables dans un forum : celles du forum (ou, pour « * », tous les types
 * envoyables), corrigées comme par Médias, limitées aux types envoyables, moins les formats actifs.
 *
 * @param string[] $forum  forum_documents_acceptes(), ou ['*']
 * @param string[] $envoyables  tiptap_spip_documents_extensions()
 * @param callable(string): string $corriger  corriger_extension()
 * @return string[]
 */
function tiptap_spip_forum_filtrer_extensions(array $forum, array $envoyables, callable $corriger): array {
	$liste = in_array('*', $forum, true)
		? $envoyables
		: array_map(static fn ($e) => $corriger(strtolower((string) $e)), $forum);
	return array_values(array_unique(array_diff(array_intersect($liste, $envoyables), TIPTAP_SPIP_FORUM_EXTENSIONS_ACTIVES)));
}

/** @return string[] extensions déposables dans les forums du site */
function tiptap_spip_forum_extensions(): array {
	include_spip('inc/documents');
	include_spip('formulaires/forum');
	$etoile = trim((string) ($GLOBALS['meta']['formats_documents_forum'] ?? '')) === '*';
	return tiptap_spip_forum_filtrer_extensions($etoile ? ['*'] : forum_documents_acceptes(), tiptap_spip_documents_extensions(), 'corriger_extension');
}

/**
 * Le dépôt est-il disponible pour le membre en session, sur ce support et ce parent (spec dépôt en
 * forum, « Disponibilité ») : membre connecté, Tiptap public actif, Médias et forum actifs, méta
 * creer_htaccess différente de oui, forum ouvert sur un objet publié, au moins un format.
 */
function tiptap_spip_forum_disponible(string $objet, int $id_objet, int $id_forum): bool {
	if ((int) ($GLOBALS['visiteur_session']['id_auteur'] ?? 0) <= 0 || $objet === '' || $id_objet <= 0 || $id_forum < 0) {
		return false;
	}
	if (tiptap_spip_config()['public'] !== 'oui' || !test_plugin_actif('medias') || !test_plugin_actif('forum')) {
		return false;
	}
	// exclusion provisoire de la 1.7.0 (S03) : l'aperçu du membre fabriquerait une adresse signée valable pour tous
	if (($GLOBALS['meta']['creer_htaccess'] ?? '') === 'oui') {
		return false;
	}
	include_spip('inc/forum');
	$titre = function_exists('forum_recuperer_titre') ? 'forum_recuperer_titre' : 'forum_recuperer_titre_dist';
	if (!$titre($objet, $id_objet, $id_forum) || controler_forum($objet, $id_objet) === 'non') {
		return false;
	}
	return (bool) tiptap_spip_forum_extensions();
}

/**
 * Annonce du dépôt au JS pour ce forum, null s'il est indisponible : images collables et documents
 * limités aux formats du forum.
 */
function tiptap_spip_forum_depot(string $objet, int $id_objet, int $id_forum): ?array {
	if (!tiptap_spip_forum_disponible($objet, $id_objet, $id_forum)) {
		return null;
	}
	$documents = tiptap_spip_forum_extensions();
	return tiptap_spip_depot_annonce($documents, array_intersect_key(tiptap_spip_images_types(), array_flip($documents)));
}

/**
 * Type réel et taille d'une image reçue, lus par la fonction même que Médias appelle avant de
 * renommer un fichier (renseigner_taille_dimension_image() : métadonnées de l'extension ou de son
 * média, donc spip_getimagesize(), qui reconnaît aussi le SVG, puis pipeline renseigner_document).
 * Un type détecté doit être celui de l'extension corrigée, sinon Médias renommerait le fichier et
 * contournerait les formats du forum (SVG nommé .bmp) ; et 40 mégapixels au plus. Sans type
 * détecté, Médias garde l'extension : rien à contrôler ici.
 *
 * @return ?string  message d'erreur, null si accepté
 */
function tiptap_spip_forum_controler_image(string $chemin, string $extension): ?string {
	include_spip('inc/renseigner_document');
	$infos = renseigner_taille_dimension_image($chemin, $extension);
	if (!is_array($infos)) {
		return _T('tiptap_spip:erreur_depot_fichier');
	}
	$reel = (string) ($infos['type_image'] ?? '');
	if ($reel !== '' && $reel !== $extension) {
		return _T('tiptap_spip:erreur_depot_type');
	}
	if ((int) ($infos['largeur'] ?? 0) * (int) ($infos['hauteur'] ?? 0) > TIPTAP_SPIP_FORUM_PIXELS_MAX) {
		return _T('tiptap_spip:erreur_depot_pixels');
	}
	return null;
}
