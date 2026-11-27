<?php
// Prototype jetable de S02, chargé à la place de mes_options par essai.php (constante _NOM_CONFIG).
// Ce n'est pas l'implémentation : il sert à vérifier les points d'intervention sur un vrai SPIP.
if (!defined('_ECRIRE_INC_VERSION')) {
	return;
}

$GLOBALS['tts_s02_journal'] ??= [];

// SPIP 4.4 : « || » place ces fonctions après celles des plugins (pipeline_matrice_precompile insère
// avant « || »). SPIP 5 ignore cette globale : les pipelines passent par tts_test (voir RESULTATS.md).
if (!class_exists(\Spip\Framework\Spip::class)) foreach (['declarer_tables_interfaces', 'modeles_publics_autorises', 'pre_boucle', 'post_insertion', 'post_edition', 'recuperer_fond'] as $p) {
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
	// Tous les champs de forums traités dans le contexte forum : TEXTE et NOTES par propre(), mais aussi
	// TITRE et NOM_SITE par typo(), qui calcule aussi les modèles (constaté en Q05). Le filtre se place
	// juste avant propre()/typo(), après interdit_html() (qui retire les U+200B en 4.4.23) ; le
	// nettoyage enveloppe le tout. $SP n'existe que dans le code compilé d'une boucle.
	foreach ($interfaces['table_des_traitements'] as $champ => &$par_table) {
		$t = &$par_table['forums'];
		if (is_string($t) && str_contains($t, 'interdit_html(%s)') && !str_contains($t, 'tts_s02_filtrer')) {
			$t = 'tts_s02_nettoyer(' . str_replace('interdit_html(%s)', 'tts_s02_filtrer(interdit_html(%s), isset($SP) ? ($Pile[$SP] ?? []) : null)', $t) . ')';
		}
		unset($t);
	}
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

/**
 * Document désigné par une occurrence du collecteur, ou null : identifiant absent ou non numérique, ou
 * paramètre `id` / `id_…`, qui remplace l'identifiant dans le contexte du modèle (inclure_modele() fusionne
 * les paramètres après `id` : `<doc1|id=3>` affiche le document 3, constaté en Q05).
 */
function tts_s02_designe(array $m): ?int {
	if (!ctype_digit((string) $m['id'])) {
		return null;
	}
	foreach (explode('|', (string) $m['params']) as $p) {
		$cle = strtolower(trim(explode('=', $p, 2)[0]));
		if ($cle === 'id' || str_starts_with($cle, 'id_')) {
			return null;
		}
	}
	return (int) $m['id'];
}

/**
 * Documents (doc, img, emb) désignés par un texte : reconnaissance commune (Q05). Collecteur de SPIP sur
 * le texte brut, sans masquer le code : chaque traitement (propre, typo, plugins) masque des blocs
 * différents ; un raccourci en code compte comme les autres, et c'est le rendu qui l'affiche littéral.
 */
function tts_s02_documents(string $texte): array {
	$ids = [];
	foreach ((new Spip\Texte\Collecteur\Modeles())->collecter($texte) as $m) {
		if (in_array(strtolower($m['type']), TTS_S02_MODELES, true) && ($id = tts_s02_designe($m)) !== null) {
			$ids[] = $id;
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
	// garde à l'inclusion (tts_s02_recuperer_fond) : posée pour tout champ, même sans raccourci visible,
	// car un raccourci peut n'apparaître qu'au traitement (`<do<html></html>c3>`, constaté en Q05)
	$GLOBALS['tts_s02_garde'][] = ['ligne' => $ligne, 'session' => (int) ($GLOBALS['visiteur_session']['id_auteur'] ?? 0), 'permis' => null];
	if (getenv('TTS_S02_TEXTE') === '0' || !is_string($texte) || $texte === '') {
		return $texte;
	}
	// test rapide plus large que le collecteur (`<doc 123>`, tabulation, retour à la ligne, majuscules) :
	// il ne sert qu'à éviter la requête, le collecteur décide
	if (!preg_match('/<(?:doc|img|emb)/i', $texte)) {
		return $texte;
	}
	$permis = tts_s02_permis();
	$mode = $ligne === null ? 'previsu' : (($ligne['id_forum'] ?? 0) > 0 ? 'boucle' : 'boucle_sans_id');
	tts_s02_noter('filtre', ['permis' => $permis, 'mode' => $mode, 'id_forum' => $ligne['id_forum'] ?? null, 'cles_ligne' => $ligne === null ? null : array_keys($ligne)]);
	// même technique que neutraliser_modeles_publics() en 4.4.23 : « < » suivi de U+200B n'est plus un
	// modèle, y compris dans un bloc de code ; tts_s02_nettoyer() le rend en « &lt; » après le traitement
	return (new Spip\Texte\Collecteur\Modeles())->remplacer($texte, static function (string $brut, array $m) use ($permis): ?string {
		if (!in_array(strtolower($m['type']), TTS_S02_MODELES, true)) {
			return null;
		}
		$id = tts_s02_designe($m);
		return $id !== null && in_array($id, $permis, true) ? null : "<\u{200b}" . substr($brut, 1);
	});
}

/** Documents permis pour le champ en cours de traitement : liés au message, ou en attente du membre en prévisualisation. */
function tts_s02_permis(): array {
	$i = array_key_last($GLOBALS['tts_s02_garde'] ?? []);
	if ($i === null) {
		return [];
	}
	$g = &$GLOBALS['tts_s02_garde'][$i];
	if ($g['permis'] === null) {
		if ($g['ligne'] === null) {
			$g['permis'] = $g['session'] > 0 ? tts_s02_lies('forum', -$g['session']) : [];
		} else {
			$id_forum = (int) ($g['ligne']['id_forum'] ?? 0);
			$g['permis'] = $id_forum > 0 ? tts_s02_lies('forum', $id_forum) : [];
		}
	}
	return $g['permis'];
}

/**
 * Garde à l'inclusion : pendant le traitement d'un champ de forum, tout modèle de document calculé, à
 * toute profondeur (titre d'un document qui contient `<doc3>`…), doit désigner un document permis,
 * par `id` comme par `id_document`. Sinon son rendu est remplacé par le raccourci littéral.
 */
function tts_s02_recuperer_fond($flux) {
	if (empty($GLOBALS['tts_s02_garde']) || !preg_match(',^modeles/(document|doc|img|emb|image|video|audio|file)(_|$),', (string) ($flux['args']['fond'] ?? ''))) {
		return $flux;
	}
	$c = $flux['args']['contexte'] ?? [];
	$ids = array_filter([$c['id'] ?? null, $c['id_document'] ?? null], static fn ($v) => $v !== null && $v !== '');
	$permis = tts_s02_permis();
	foreach ($ids as $id) {
		if (!ctype_digit((string) $id) || !in_array((int) $id, $permis, true)) {
			tts_s02_noter('garde', ['fond' => $flux['args']['fond'], 'id' => $id]);
			$flux['data']['texte'] = '&lt;doc' . spip_htmlspecialchars((string) $id) . '&gt;';
			break;
		}
	}
	return $flux;
}

/**
 * Après le traitement : retire la garde du champ et rend la marque, devenue « &lt;U+200B » dans le code
 * ou restée « <U+200B » ailleurs, en « &lt; ».
 */
function tts_s02_nettoyer($html) {
	array_pop($GLOBALS['tts_s02_garde']);
	return is_string($html) && str_contains($html, "\u{200b}") ? str_replace(["&lt;\u{200b}", "&amp;lt;\u{200b}", "<\u{200b}"], ['&lt;', '&amp;lt;', '&lt;'], $html) : $html;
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
