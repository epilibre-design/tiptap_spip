<?php

/**
 * Rendu des modèles de document dans les forums (spec dépôt en forum, « Rendu public ») : doc, img
 * et emb sont autorisés dans le contexte forum, mais seuls s'affichent les documents liés au message
 * et, dans la prévisualisation native, ceux en attente du membre en session.
 *
 * Deux protections : un filtre, placé autour de interdit_html() dans chaque traitement de la table
 * forums, neutralise les raccourcis non permis avant propre() ou typo() ; une garde dans
 * recuperer_fond contrôle tout modèle calculé pendant ce traitement, à toute profondeur (bloc vide
 * qui recolle un raccourci, titre de document qui en contient un). C'est la garde qui
 * garantit la règle ; le filtre donne l'affichage exact et évite le calcul.
 */

if (!defined('_ECRIRE_INC_VERSION')) {
	return;
}

include_spip('inc/tiptap_spip_forum_modeles');

/** Squelettes des modèles qui affichent un document, contrôlés par la garde. */
const TIPTAP_SPIP_FORUM_FONDS_DOCUMENT = ',^modeles/(document|doc|img|emb|image|video|audio|file)(_|$),';

/** @return int[] documents liés à un objet */
function tiptap_spip_forum_lies(string $objet, int $id_objet): array {
	include_spip('base/abstract_sql');
	return array_map('intval', array_column(sql_allfetsel('id_document', 'spip_documents_liens', ['objet=' . sql_quote($objet), 'id_objet=' . $id_objet]), 'id_document'));
}

/**
 * Documents en attente d'un membre : liés en forum / -id_auteur et à rien d'autre.
 *
 * @return int[]
 */
function tiptap_spip_forum_en_attente_ids(int $id_auteur): array {
	if ($id_auteur <= 0) {
		return [];
	}
	$ids = tiptap_spip_forum_lies('forum', -$id_auteur);
	if (!$ids) {
		return [];
	}
	$comptes = sql_allfetsel('id_document, COUNT(*) AS n', 'spip_documents_liens', sql_in('id_document', $ids), 'id_document');
	return array_values(array_map('intval', array_column(array_filter($comptes, static fn ($c) => (int) $c['n'] === 1), 'id_document')));
}

/**
 * Traitement de la table forums réécrit : filtre autour de interdit_html(%s), nettoyage autour du
 * tout. $SP n'existe que dans le code compilé d'une boucle : la ligne de la boucle, ou null dans
 * appliquer_traitement_champ() (prévisualisation native).
 */
function tiptap_spip_forum_traitement(string $traitement): string {
	if (!str_contains($traitement, 'interdit_html(%s)') || str_contains($traitement, 'tiptap_spip_forum_filtrer')) {
		return $traitement;
	}
	return 'tiptap_spip_forum_nettoyer(' . str_replace('interdit_html(%s)', 'tiptap_spip_forum_filtrer(interdit_html(%s), isset($SP) ? ($Pile[$SP] ?? []) : null)', $traitement) . ')';
}

/**
 * Filtre au rendu d'un champ de forum. Pose toujours la garde du champ, même sans raccourci visible :
 * un raccourci peut n'apparaître qu'au traitement (<do<html></html>c3>, essai Q05).
 *
 * @param mixed $texte
 * @param ?array $ligne  ligne de la boucle FORUMS ; null hors boucle (prévisualisation native)
 * @return mixed
 */
function tiptap_spip_forum_filtrer($texte, ?array $ligne) {
	$GLOBALS['tiptap_spip_forum_gardes'][] = ['ligne' => $ligne, 'session' => (int) ($GLOBALS['visiteur_session']['id_auteur'] ?? 0), 'permis' => null];
	if (!is_string($texte) || !preg_match('/<(?:doc|img|emb)/i', $texte)) {
		return $texte;
	}
	return tiptap_spip_forum_neutraliser($texte, tiptap_spip_forum_permis());
}

/**
 * Documents permis pour le champ en cours : liés au message, ou en attente du membre en session
 * dans la prévisualisation. Calculés une fois par champ, à la demande.
 *
 * @return int[]
 */
function tiptap_spip_forum_permis(): array {
	$i = array_key_last($GLOBALS['tiptap_spip_forum_gardes'] ?? []);
	if ($i === null) {
		return [];
	}
	$garde = &$GLOBALS['tiptap_spip_forum_gardes'][$i];
	if ($garde['permis'] === null) {
		if ($garde['ligne'] === null) {
			$garde['permis'] = tiptap_spip_forum_en_attente_ids($garde['session']);
		} else {
			$id_forum = (int) ($garde['ligne']['id_forum'] ?? 0);
			$garde['permis'] = $id_forum > 0 ? tiptap_spip_forum_lies('forum', $id_forum) : [];
		}
	}
	return $garde['permis'];
}

/**
 * Modèle autre qu'un document autorisé par SPIP dans un texte de forum (politique des modèles
 * publics) ; $nom est celui du squelette, éventuellement suivi d'un sous-type (<article1|mots> :
 * article_mots), dont le type du raccourci est alors un préfixe. SPIP 4.4.23 n'a pas
 * modele_autorise_dans_texte() : même règle, lue sur ses listes.
 */
function tiptap_spip_forum_modele_autorise(string $nom): bool {
	include_spip('inc/modeles');
	$types = [$nom];
	for ($i = strpos($nom, '_'); $i !== false; $i = strpos($nom, '_', $i + 1)) {
		$types[] = substr($nom, 0, $i);
	}
	foreach ($types as $type) {
		if (function_exists('modele_autorise_dans_texte')) {
			if (modele_autorise_dans_texte($type, ['contexte_public' => 'forum'])) {
				return true;
			}
		} elseif (function_exists('modeles_publics_autorises')) {
			$interdits = function_exists('modeles_publics_interdits') ? modeles_publics_interdits() : ['formulaire'];
			if (!in_array($type, $interdits, true) && in_array($type, modeles_publics_autorises('forum'), true)) {
				return true;
			}
		}
	}
	return false;
}

/**
 * Garde à l'inclusion (pipeline recuperer_fond) : pendant le traitement d'un champ de forum, à toute
 * profondeur, un modèle de document dont id ou id_document n'est pas permis, ou tout autre modèle
 * que SPIP n'autorise pas dans un forum, est remplacé par son raccourci littéral.
 */
function tiptap_spip_forum_garder(array $flux): array {
	$fond = (string) ($flux['args']['fond'] ?? '');
	if (empty($GLOBALS['tiptap_spip_forum_gardes']) || !str_starts_with($fond, 'modeles/')) {
		return $flux;
	}
	if (!preg_match(TIPTAP_SPIP_FORUM_FONDS_DOCUMENT, $fond)) {
		$nom = strtolower(substr($fond, strlen('modeles/')));
		if (!tiptap_spip_forum_modele_autorise($nom)) {
			$flux['data']['texte'] = '&lt;' . spip_htmlspecialchars($nom) . '&gt;';
		}
		return $flux;
	}
	$contexte = $flux['args']['contexte'] ?? [];
	$permis = tiptap_spip_forum_permis();
	foreach (['id', 'id_document'] as $cle) {
		$id = $contexte[$cle] ?? null;
		if ($id === null || $id === '') {
			continue;
		}
		if (!ctype_digit((string) $id) || !in_array((int) $id, $permis, true)) {
			$flux['data']['texte'] = '&lt;doc' . spip_htmlspecialchars((string) $id) . '&gt;';
			break;
		}
	}
	return $flux;
}

/**
 * Après le traitement : retire la garde du champ et rend la marque du filtre (« &lt;U+200B » dans le
 * code, « <U+200B » ailleurs) en « &lt; ».
 *
 * @param mixed $html
 * @return mixed
 */
function tiptap_spip_forum_nettoyer($html) {
	array_pop($GLOBALS['tiptap_spip_forum_gardes']);
	return is_string($html) && str_contains($html, "\u{200b}")
		? str_replace(["&lt;\u{200b}", "&amp;lt;\u{200b}", "<\u{200b}"], ['&lt;', '&amp;lt;', '&lt;'], $html)
		: $html;
}
