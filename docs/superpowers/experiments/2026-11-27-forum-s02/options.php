<?php
// Prototype jetable de S02, chargé à la place de mes_options par essai.php (constante _NOM_CONFIG).
// Ce n'est pas l'implémentation : il sert à vérifier les points d'intervention sur un vrai SPIP.
if (!defined('_ECRIRE_INC_VERSION')) {
	return;
}

$GLOBALS['tts_s02_journal'] ??= [];

// SPIP 4.4 : « || » place ces fonctions après celles des plugins (pipeline_matrice_precompile insère
// avant « || »). SPIP 5 ignore cette globale : les pipelines passent par tts_test (voir RESULTATS.md).
if (!class_exists(\Spip\Framework\Spip::class)) foreach (['declarer_tables_interfaces', 'modeles_publics_autorises', 'pre_boucle', 'post_insertion', 'post_edition'] as $p) {
	$GLOBALS['spip_pipeline'][$p] = ($GLOBALS['spip_pipeline'][$p] ?? '') . '||tts_s02_' . $p;
}

const TTS_S02_MODELES = ['doc', 'img', 'emb'];

function tts_s02_noter(string $quoi, array $detail = []): void {
	$GLOBALS['tts_s02_journal'][] = ['quoi' => $quoi] + $detail;
}

function tts_s02_declarer_tables_interfaces($interfaces) {
	if (getenv('TTS_S02_FILTRE') === '0') {
		return $interfaces;
	}
	// $SP n'existe que dans le code compilé d'une boucle ; appliquer_traitement_champ() n'en a pas
	$t = &$interfaces['table_des_traitements']['TEXTE']['forums'];
	$t = str_replace('%s', 'tts_s02_filtrer(%s, isset($SP) ? ($Pile[$SP] ?? []) : null)', $t);
	return $interfaces;
}

/** Une boucle FORUMS ne sélectionne que les champs utilisés : le filtre a besoin de id_forum. */
function tts_s02_pre_boucle($boucle) {
	if (getenv('TTS_S02_SELECT') !== '0' && $boucle->type_requete === 'forums') {
		$champ = $boucle->id_table . '.id_forum';
		if (!in_array($champ, $boucle->select, true)) {
			$boucle->select[] = $champ;
		}
	}
	return $boucle;
}

function tts_s02_modeles_publics_autorises($flux) {
	if (($flux['args']['contexte'] ?? $flux['contexte'] ?? '') === 'forum') {
		if (isset($flux['data']['modeles'])) {
			$flux['data']['modeles'] = array_merge($flux['data']['modeles'], TTS_S02_MODELES);
		} else {
			$flux['modeles'] = array_merge($flux['modeles'] ?? [], TTS_S02_MODELES);
		}
	}
	return $flux;
}

/** Documents (doc, img, emb) d'un texte hors <code>, <cadre>, <html>… : reconnaissance commune (Q05). */
function tts_s02_documents(string $texte): array {
	include_spip('inc/texte');
	$masque = echappe_html($texte, 'TTSS02', true);
	$ids = [];
	foreach ((new Spip\Texte\Collecteur\Modeles())->collecter($masque) as $m) {
		if (in_array(strtolower($m['type']), TTS_S02_MODELES, true) && ctype_digit((string) $m['id'])) {
			$ids[] = (int) $m['id'];
		}
	}
	return array_values(array_unique($ids));
}

/** Documents liés à un objet. */
function tts_s02_lies(string $objet, int $id_objet): array {
	return array_map('intval', array_column(sql_allfetsel('id_document', 'spip_documents_liens', ['objet=' . sql_quote($objet), 'id_objet=' . $id_objet]), 'id_document'));
}

/**
 * Filtre au rendu : neutralise doc/img/emb non autorisés avant propre().
 * $ligne : ligne de la boucle FORUMS ; null hors boucle (prévisualisation native).
 */
function tts_s02_filtrer($texte, ?array $ligne) {
	if (!is_string($texte) || $texte === '') {
		return $texte;
	}
	// test rapide plus large que le collecteur (`<doc 123>`, tabulation, retour à la ligne, majuscules) :
	// il ne sert qu'à éviter la requête, le collecteur décide
	if (!preg_match('/<(?:doc|img|emb)/i', $texte)) {
		return $texte;
	}
	if ($ligne === null) {
		$id_auteur = (int) ($GLOBALS['visiteur_session']['id_auteur'] ?? 0);
		$permis = $id_auteur > 0 ? tts_s02_lies('forum', -$id_auteur) : [];
		$mode = 'previsu';
	} else {
		$id_forum = (int) ($ligne['id_forum'] ?? 0);
		$permis = $id_forum > 0 ? tts_s02_lies('forum', $id_forum) : [];
		$mode = $id_forum > 0 ? 'boucle' : 'boucle_sans_id';
	}
	tts_s02_noter('filtre', ['mode' => $mode, 'id_forum' => $ligne['id_forum'] ?? null, 'cles_ligne' => $ligne === null ? null : array_keys($ligne)]);
	include_spip('inc/texte');
	$masque = echappe_html($texte, 'TTSS02', true);
	$masque = (new Spip\Texte\Collecteur\Modeles())->remplacer($masque, static function (string $brut, array $m) use ($permis): ?string {
		if (!in_array(strtolower($m['type']), TTS_S02_MODELES, true)) {
			return null;
		}
		return ctype_digit((string) $m['id']) && in_array((int) $m['id'], $permis, true) ? null : '&lt;' . substr($brut, 1);
	});
	return echappe_retour($masque, 'TTSS02');
}

function tts_s02_post_insertion($flux) {
	if (($flux['args']['table'] ?? '') === 'spip_forum') {
		$GLOBALS['tts_s02_nouveaux'][(int) $flux['args']['id_objet']] = true;
		$texte = sql_getfetsel('texte', 'spip_forum', 'id_forum=' . (int) $flux['args']['id_objet']);
		tts_s02_noter('post_insertion', ['id_forum' => (int) $flux['args']['id_objet'], 'texte_en_base' => (string) $texte]);
	}
	return $flux;
}

function tts_s02_post_edition($flux) {
	if (($flux['args']['table'] ?? '') !== 'spip_forum') {
		return $flux;
	}
	$id_forum = (int) $flux['args']['id_objet'];
	$ligne = sql_fetsel('texte, id_auteur', 'spip_forum', 'id_forum=' . $id_forum);
	$session = (int) ($GLOBALS['visiteur_session']['id_auteur'] ?? 0);
	$nouveau = !empty($GLOBALS['tts_s02_nouveaux'][$id_forum]);
	$rattaches = [];
	if ($nouveau && $session > 0 && (int) $ligne['id_auteur'] === $session) {
		unset($GLOBALS['tts_s02_nouveaux'][$id_forum]);
		$attente = tts_s02_lies('forum', -$session);
		include_spip('action/editer_liens');
		foreach (array_intersect(tts_s02_documents((string) $ligne['texte']), $attente) as $id_document) {
			objet_associer(['document' => $id_document], ['forum' => $id_forum], ['vu' => 'oui']);
			sql_delete('spip_documents_liens', ['id_document=' . $id_document, "objet='forum'", 'id_objet=' . (-$session)]);
			$rattaches[] = $id_document;
		}
	}
	tts_s02_noter('post_edition', ['id_forum' => $id_forum, 'action' => $flux['args']['action'] ?? null, 'nouveau' => $nouveau, 'texte_en_base' => (string) $ligne['texte'], 'rattaches' => $rattaches]);
	return $flux;
}

/** Surcharge de la notification : constate l'état des liaisons au moment où elle part. */
function inc_notifications($quoi, $id = 0, $options = []) {
	tts_s02_noter('notification', ['quoi' => $quoi, 'id_forum' => (int) $id, 'lies' => tts_s02_lies('forum', (int) $id)]);
}
