<?php

/**
 * Reconnaissance commune des modèles de document d'un texte de forum (spec dépôt en forum, Q05) :
 * l'aperçu, le rattachement et le rendu reconnaissent les mêmes raccourcis, ceux que le collecteur de
 * SPIP trouve dans le texte brut. Rien n'est masqué avant lecture : propre(), typo() et les plugins ne
 * protègent pas les mêmes blocs, et un raccourci cité en code compte comme les autres.
 */

if (!defined('_ECRIRE_INC_VERSION')) {
	return;
}

/** Modèles qui affichent un document. */
const TIPTAP_SPIP_FORUM_MODELES = ['doc', 'img', 'emb'];

/** Passages de neutralisation avant le marquage de tous les modèles de document. */
const TIPTAP_SPIP_FORUM_PASSAGES = 3;

/**
 * Document désigné par une occurrence du collecteur, ou null : autre modèle, identifiant non
 * numérique, paramètre id / id_… (inclure_modele() les fusionne après l'identifiant :
 * <doc1|id=3> affiche le document 3), ou « < » dans les paramètres. Clé lue comme
 * creer_contexte_de_modele(), sans la casse.
 *
 * @param array{type: string, id: mixed, params: mixed} $occurrence
 */
function tiptap_spip_forum_designe(array $occurrence): ?int {
	if (!in_array(strtolower((string) $occurrence['type']), TIPTAP_SPIP_FORUM_MODELES, true) || !ctype_digit((string) $occurrence['id'])) {
		return null;
	}
	if (str_contains((string) ($occurrence['params'] ?? ''), '<')) {
		return null;
	}
	foreach (explode('|', (string) ($occurrence['params'] ?? '')) as $parametre) {
		$cle = strtolower(trim(explode('=', $parametre, 2)[0]));
		if ($cle === 'id' || str_starts_with($cle, 'id_')) {
			return null;
		}
	}
	return (int) $occurrence['id'];
}

/**
 * Documents désignés par un texte, dans l'ordre, sans doublon.
 *
 * @return int[]
 */
function tiptap_spip_forum_documents(string $texte): array {
	// test rapide plus large que le collecteur : il évite le calcul, le collecteur décide
	if ($texte === '' || !preg_match('/<(?:doc|img|emb)/i', $texte)) {
		return [];
	}
	$ids = [];
	foreach ((new \Spip\Texte\Collecteur\Modeles())->collecter($texte) as $occurrence) {
		if (($id = tiptap_spip_forum_designe($occurrence)) !== null) {
			$ids[] = $id;
		}
	}
	return array_values(array_unique($ids));
}

/**
 * Neutralise les occurrences doc, img et emb qui ne désignent pas un document de $permis : « < »
 * suivi de U+200B n'est plus un modèle, y compris dans un bloc de code (technique de
 * neutraliser_modeles_publics(), SPIP 4.4.23) ; tiptap_spip_forum_nettoyer() rend la marque en
 * « &lt; » après le traitement.
 *
 * @param int[] $permis
 */
function tiptap_spip_forum_neutraliser(string $texte, array $permis): string {
	if ($texte === '' || !preg_match('/<(?:doc|img|emb)/i', $texte)) {
		return $texte;
	}
	$collecteur = new \Spip\Texte\Collecteur\Modeles();
	$marquer = static function (string $brut, array $occurrence) use ($permis): ?string {
		if (!in_array(strtolower((string) $occurrence['type']), TIPTAP_SPIP_FORUM_MODELES, true)) {
			return null;
		}
		$id = tiptap_spip_forum_designe($occurrence);
		return $id !== null && in_array($id, $permis, true) ? null : "<\u{200b}" . substr($brut, 1);
	};
	// neutraliser <doc1|<doc2>> découvre <doc2> : on répète, mais chaque passage relit tout le texte
	// et n'en découvre qu'un niveau ; au-delà de quelques niveaux, tout « < » suivi de doc, img ou emb
	// est marqué, en temps linéaire (aucun modèle de document ne subsiste, même permis)
	for ($passage = 0; $passage < TIPTAP_SPIP_FORUM_PASSAGES; $passage++) {
		$avant = $texte;
		$texte = $collecteur->remplacer($texte, $marquer);
		if ($texte === $avant) {
			return $texte;
		}
	}
	return preg_replace('/<(?=doc|img|emb)/i', "<\u{200b}", $texte);
}

/** Document désigné si $modele est exactement une occurrence de modèle de document, sinon null. */
function tiptap_spip_forum_modele_seul(string $modele): ?int {
	$occurrences = (new \Spip\Texte\Collecteur\Modeles())->collecter($modele);
	if (count($occurrences) !== 1) {
		return null;
	}
	$occurrence = reset($occurrences);
	return ($occurrence['raw'] ?? null) === $modele ? tiptap_spip_forum_designe($occurrence) : null;
}
