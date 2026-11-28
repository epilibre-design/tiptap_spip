<?php

/**
 * Tâche horaire du dépôt en forum (spec dépôt en forum, « Nettoyage ») : reprise des documents en
 * attente qu'un message désigne, suppression après 48 heures, épuration des tables d'envois.
 */

if (!defined('_ECRIRE_INC_VERSION')) {
	return;
}

function genie_tiptap_spip_forum_nettoyer_dist($t) {
	include_spip('inc/tiptap_spip_forum_attente');
	foreach (tiptap_spip_forum_auteurs_a_entretenir() as $id_auteur) {
		tiptap_spip_forum_entretenir($id_auteur, time());
	}
	return 1;
}
