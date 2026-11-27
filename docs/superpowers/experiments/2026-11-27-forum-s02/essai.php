<?php
// Essai local jetable de S02, exclusivement sur une installation de test : crée des fixtures SQL et
// des PNG, appelle forum_insert_base(). Le prototype (options.php) remplace mes_options pour ce seul
// processus ; les caches de plugins et de pipelines sont écrits dans <caches>, pas dans tmp/ du site.
//
//   php essai.php <racine du site> <caches> setup|render|previsu|insert|cleanup <fixture.json>
//   TTS_S02_FILTRE=0 : sans le filtre au rendu (référence).
[$script, $root, $caches, $phase, $fixturePath] = $argv;
$root = rtrim(realpath($root), '/');
// SPIP 5 (var/state/plugins.php) : pipelines par le plugin tts_test, caches du site (voir RESULTATS.md)
$spip5 = is_file("$root/var/state/plugins.php");
if (!$spip5) {
	@mkdir($caches, 0777, true);
	$caches = realpath($caches) . '/' . bin2hex(random_bytes(4)) . '-';
	foreach (['_CACHE_PLUGINS_OPT' => 'opt.php', '_CACHE_PLUGINS_PATH' => 'path.php', '_CACHE_PLUGINS_FCT' => 'fct.php', '_CACHE_PIPELINES' => 'pipelines.php', '_CACHE_CHEMIN' => 'chemin.txt'] as $c => $f) {
		define($c, $caches . $f);
	}
	// _NOM_CONFIG est cherché dans <racine>/config/ : chemin relatif vers options.php
	define('_NOM_CONFIG', str_repeat('../', substr_count($root . '/config', '/')) . ltrim(__DIR__, '/') . '/options');
}
$_SERVER['REMOTE_ADDR'] = '127.0.0.1';
$_SERVER['HTTP_USER_AGENT'] = 'tts-s02';
$_SERVER['HTTP_HOST'] = 'localhost';
require dirname(__DIR__, 4) . '/tests/charger_spip.php';
tiptap_spip_charger_spip($root);
include_spip('base/abstract_sql');
if ($spip5) {
	require_once __DIR__ . '/spip5_tts_test.php';
}
if (!function_exists('tts_s02_filtrer')) {
	fwrite(STDERR, "options.php non chargé (_FILE_OPTIONS=" . _FILE_OPTIONS . ")\n");
	exit(1);
}

// TTS_S02_FORCER=1 : pose le filtre directement dans le traitement, quand l'ordre des plugins place le
// pipeline du prototype avant celui de forum (constaté sur SPIP 5 avec tts_test)
if (getenv('TTS_S02_FORCER') === '1') {
	include_spip('public/interfaces');
	if (!str_contains($GLOBALS['table_des_traitements']['TEXTE']['forums'], 'tts_s02_filtrer')) {
		$GLOBALS['table_des_traitements'] = tts_s02_declarer_tables_interfaces(['table_des_traitements' => $GLOBALS['table_des_traitements']])['table_des_traitements'];
	}
}

const X = 900001;
const Y = 900002;
$png = base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==');

if ($phase === 'setup') {
	$s = bin2hex(random_bytes(4));
	$rub = sql_insertq('spip_rubriques', ['titre' => "TTS S02 $s", 'statut' => 'publie', 'id_secteur' => 0, 'lang' => 'fr']);
	sql_updateq('spip_rubriques', ['id_secteur' => $rub], 'id_rubrique=' . (int) $rub);
	$article = sql_insertq('spip_articles', ['titre' => "TTS S02 $s", 'id_rubrique' => $rub, 'id_secteur' => $rub, 'statut' => 'publie', 'date' => date('Y-m-d H:i:s'), 'lang' => 'fr', 'accepter_forum' => 'pos']);
	@mkdir(_DIR_IMG . 'png', 0777, true);
	$docs = $fichiers = [];
	foreach (['D1', 'D2', 'D3', 'D4', 'D5', 'D6'] as $nom) {
		$fichier = "png/tts-s02-$s-$nom.png";
		file_put_contents(_DIR_IMG . $fichier, $png);
		$docs[$nom] = (int) sql_insertq('spip_documents', ['extension' => 'png', 'titre' => "TTS S02 $nom", 'fichier' => $fichier, 'taille' => strlen($png), 'largeur' => 1, 'hauteur' => 1, 'media' => 'image', 'mode' => 'document', 'distant' => 'non', 'statut' => 'publie', 'date' => date('Y-m-d H:i:s')]);
		$fichiers[$nom] = $fichier;
	}
	// D1 : lié au message M1 ; D2, D5, D6 : en attente de X ; D3 : lié à l'article seul ; D4 : en attente de Y
	$liens = [['D2', 'forum', -X], ['D3', 'article', $article], ['D4', 'forum', -Y], ['D5', 'forum', -X], ['D6', 'forum', -X]];
	$d = $docs;
	// variantes reconnues par le collecteur de SPIP : espace, tabulation, retour à la ligne, majuscules
	$texte_m1 = "A <doc{$d['D1']}> B <img{$d['D1']}|left> C <doc{$d['D3']}> D <doc{$d['D2']}> E <code><doc{$d['D3']}></code> F <emb{$d['D3']}>"
		. " G <doc {$d['D3']}> H <img\t{$d['D3']}> I <emb\n{$d['D3']}> J <DOC{$d['D3']}> K <doc {$d['D1']}>";
	$m1 = (int) sql_insertq('spip_forum', ['titre' => "TTS S02 $s", 'texte' => $texte_m1, 'objet' => 'article', 'id_objet' => $article, 'statut' => 'publie', 'date_heure' => date('Y-m-d H:i:s')]);
	sql_updateq('spip_forum', ['id_thread' => $m1], 'id_forum=' . $m1);
	$liens[] = ['D1', 'forum', $m1];
	foreach ($liens as [$nom, $objet, $id]) {
		sql_insertq('spip_documents_liens', ['id_document' => $docs[$nom], 'objet' => $objet, 'id_objet' => $id, 'vu' => 'oui']);
	}
	file_put_contents($fixturePath, json_encode(compact('s', 'rub', 'article', 'docs', 'fichiers', 'm1', 'texte_m1') + ['forums' => [$m1], 'fonds' => []]));
	echo json_encode(['phase' => 'setup', 'docs' => $docs, 'm1' => $m1]), "\n";
	exit;
}

$f = json_decode(file_get_contents($fixturePath), true);
$d = $f['docs'];
$sauver = static function () use (&$f, $fixturePath) {
	file_put_contents($fixturePath, json_encode($f));
};
/** Pour chaque document : rendu en image, ou raccourci laissé littéral. */
$constat = static function (string $html, array $noms) use ($f, $d): array {
	$r = [];
	foreach ($noms as $nom) {
		$r[$nom] = ['image' => str_contains($html, $f['fichiers'][$nom]), 'litteral' => preg_match_all('/(?:&lt;|&amp;lt;|<)(?:doc|img|emb)\s*' . $d[$nom] . '\b/i', $html)];
	}
	return $r;
};
$rendre_boucle = static function (int $id_forum) use ($root, &$f, $sauver): string {
	$fond = 'tts_s02_' . $f['s'] . '_' . bin2hex(random_bytes(3));
	file_put_contents("$root/$fond.html", '#CACHE{0}<BOUCLE_m(FORUMS){id_forum}{statut==.*}>#TEXTE</BOUCLE_m>');
	$f['fonds'][] = $fond;
	$sauver();
	include_spip('public/assembler');
	return recuperer_fond($fond, ['id_forum' => $id_forum]);
};
$version = defined('_SPIP_VERSION_ID') ? _SPIP_VERSION_ID : ($GLOBALS['spip_version_branche'] ?? '?');
$sortie = static function (array $out) use ($root, $version, $phase) {
	echo json_encode(['site' => basename($root), 'version' => $version, 'phase' => $phase, 'filtre' => getenv('TTS_S02_FILTRE') !== '0'] + $out + ['journal' => $GLOBALS['tts_s02_journal']], JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE), "\n";
};

if ($phase === 'render') {
	// M1 enregistré : seul D1 (lié à M1) doit être rendu ; D3 (article), D2 (attente de X) neutralisés
	$GLOBALS['visiteur_session'] = ['id_auteur' => X, 'statut' => '6forum'];
	$html = $rendre_boucle($f['m1']);
	// M2 : uniquement des variantes avec espace (le test rapide ne peut pas s'appuyer sur un autre raccourci)
	if (empty($f['m2'])) {
		$f['m2'] = (int) sql_insertq('spip_forum', ['titre' => 'TTS S02 variantes', 'texte' => "A <doc {$d['D3']}> B <img\t{$d['D4']}> C <emb\n{$d['D3']}>", 'objet' => 'article', 'id_objet' => $f['article'], 'statut' => 'publie', 'date_heure' => date('Y-m-d H:i:s')]);
		$f['forums'][] = $f['m2'];
		$sauver();
	}
	$html2 = $rendre_boucle($f['m2']);
	$sortie(['message' => $constat($html, ['D1', 'D2', 'D3']), 'message_variantes_seules' => $constat($html2, ['D3', 'D4'])]);
	exit;
}

if ($phase === 'previsu') {
	include_spip('public/assembler');
	include_spip('public/parametrer');
	include_spip('formulaires/forum');
	// inc/session vide $GLOBALS['visiteur_session'] à son chargement : le charger avant la session fictive
	include_spip('inc/session');
	$texte = "P <doc{$d['D2']}> Q <doc{$d['D3']}> R <doc{$d['D4']}> S <code><doc{$d['D2']}></code> T <img{$d['D5']}>"
		. " U <doc {$d['D3']}> V <img\t{$d['D4']}> W <emb\n{$d['D3']}> Z <doc {$d['D5']}>";
	$r = [];
	foreach (['membre_X' => ['id_auteur' => X, 'statut' => '6forum'], 'anonyme' => []] as $qui => $session) {
		$GLOBALS['visiteur_session'] = $session;
		$html = inclure_previsu($texte, 'TTS S02', '', '', [], [], 'article', $f['article'], 0);
		$r[$qui] = $constat($html, ['D2', 'D3', 'D4', 'D5']);
		$seules = inclure_previsu("U <doc {$d['D3']}> V <img\t{$d['D4']}> W <emb\n{$d['D3']}> Z <doc {$d['D5']}>", 'TTS S02', '', '', [], [], 'article', $f['article'], 0);
		$r[$qui . '_variantes_seules'] = $constat($seules, ['D3', 'D4', 'D5']);
	}
	$sortie(['previsu' => $r]);
	exit;
}

if ($phase === 'insert') {
	include_spip('inc/forum_insert');
	include_spip('inc/session');
	$GLOBALS['visiteur_session'] = ['id_auteur' => X, 'statut' => '6forum', 'nom' => 'TTS X', 'email' => ''];
	$texte = "Nouveau <doc{$d['D2']}> et <code><doc{$d['D6']}></code> et <doc{$d['D4']}>";
	$id = (int) forum_insert_base(['titre' => 'TTS S02 insert', 'texte' => $texte, 'auteur' => 'TTS X', 'email_auteur' => '', 'nom_site' => '', 'url_site' => ''], 0, 'article', $f['article'], 'publie');
	$f['forums'][] = $id;
	$sauver();
	$apres_insertion = ['lies_message' => tts_s02_lies('forum', $id), 'attente_X' => tts_s02_lies('forum', -X), 'attente_Y' => tts_s02_lies('forum', -Y)];
	$vu = sql_getfetsel('vu', 'spip_documents_liens', ['id_document=' . $d['D2'], "objet='forum'", 'id_objet=' . $id]);
	// modification ultérieure (modération par Y) : ne doit rien rattacher
	$GLOBALS['visiteur_session'] = ['id_auteur' => Y, 'statut' => '0minirezo'];
	include_spip('action/editer_forum');
	revision_forum($id, ['texte' => $texte . " <doc{$d['D5']}>"]);
	$apres_modif = ['lies_message' => tts_s02_lies('forum', $id), 'attente_X' => tts_s02_lies('forum', -X)];
	$GLOBALS['visiteur_session'] = [];
	$html = $rendre_boucle($id);
	$sortie(['id_forum' => $id, 'apres_insertion' => $apres_insertion, 'vu_D2' => $vu, 'apres_modification' => $apres_modif, 'rendu' => $constat($html, ['D2', 'D4', 'D5', 'D6'])]);
	exit;
}

if ($phase === 'q05') {
	// Q05 : un message par cas, D1 lié au message, D3 lié à l'article seul. Pour chaque champ rendu, on
	// constate quels documents s'affichent ; « reconnus » est la reconnaissance commune du prototype.
	$GLOBALS['visiteur_session'] = [];
	$a = $d['D1'];
	$b = $d['D3'];
	$cas = [
		'simple' => "<doc$a> <doc$b>",
		'majuscules' => "<DOC$a> <Img$b>",
		'espace' => "<doc $a> <doc $b>",
		'nbsp' => "<doc\u{a0}$b>",
		'zwsp' => "<doc\u{200b}$b> <\u{200b}doc$b>",
		'cadre_permis' => "<cadre><doc$a></cadre>",
		'jointure_html' => "<do<html></html>c$b>",
		'jointure_code' => "<doc<code></code>$b>",
		// D5 lié au message, avec <docD3> dans son titre et son descriptif (titre tiré d'un nom de fichier)
		'titre_document' => "<doc{$d['D5']}|legende>",
		'zero_initial' => "<doc0$b>",
		'parametres' => "<doc$a|left|lien=https://example.org> <doc$b|center>",
		'autofermant' => "<doc$b />",
		'id_en_parametre' => "<doc$a|id_document=$b>",
		'id_en_parametre_seul' => "<doc|id_document=$b>",
		'id_en_parametre_court' => "<doc$a|id=$b>",
		'modele_dans_parametre' => "<doc$a|<doc$b>>",
		'lien_autour' => "[<doc$b>->https://example.org]",
		'lien_vers_document' => "[voir->doc$b]",
		'note' => "Texte[[note <doc$b>]]",
		'multi' => "<multi>[fr]<doc$b>[en]x</multi>",
		'quote' => "<quote><doc$b></quote>",
		'gras' => "{{<doc$b>}}",
		'code' => "<code><doc$b></code>",
		'code_attribut' => "<code class=\"php\"><doc$b></code>",
		'code_non_ferme' => "<code><doc$b>",
		'cadre' => "<cadre><doc$b></cadre>",
		'html' => "<html><doc$b></html>",
		'pre' => "<pre><doc$b></pre>",
		'script' => "<script><doc$b></script>",
		'backticks' => "`<doc$b>`",
		'backticks_permis' => "`<doc$a>`",
		'entite' => "&lt;doc$b>",
		'double_chevron' => "<<doc$b>>",
		'long' => str_repeat('x', 8100) . " <doc$b> <doc$a>",
	];
	$fond = 'tts_s02_' . $f['s'] . '_q05_' . bin2hex(random_bytes(3));
	file_put_contents("$root/$fond.html", '#CACHE{0}<BOUCLE_m(FORUMS){id_forum}{statut==.*}>@@TITRE@@#TITRE@@TEXTE@@#TEXTE@@NOTES@@#NOTES@@INTRODUCTION@@#INTRODUCTION@@NOM_SITE@@#NOM_SITE@@FIN@@</BOUCLE_m>');
	$f['fonds'][] = $fond;
	$f['q05'] ??= [];
	$sauver();
	include_spip('public/assembler');
	$noms = array_flip($d);
	$r = [];
	foreach ($cas as $nom => $texte) {
		// le même texte dans le titre et le nom du site (champs traités par typo() dans le contexte forum)
		if (empty($f['q05'][$nom])) {
			$id = (int) sql_insertq('spip_forum', ['titre' => mb_substr($texte, -250), 'texte' => $texte, 'nom_site' => mb_substr($texte, -250), 'objet' => 'article', 'id_objet' => $f['article'], 'statut' => 'publie', 'date_heure' => date('Y-m-d H:i:s')]);
			sql_insertq('spip_documents_liens', ['id_document' => $a, 'objet' => 'forum', 'id_objet' => $id, 'vu' => 'oui']);
			if ($nom === 'titre_document') {
				sql_insertq('spip_documents_liens', ['id_document' => $d['D5'], 'objet' => 'forum', 'id_objet' => $id, 'vu' => 'oui']);
				sql_updateq('spip_documents', ['titre' => "<doc$b>", 'descriptif' => "<doc$b>"], 'id_document=' . $d['D5']);
			}
			$f['q05'][$nom] = $id;
			$f['forums'][] = $id;
			$sauver();
		}
		$html = recuperer_fond($fond, ['id_forum' => $f['q05'][$nom]]);
		preg_match_all('/@@([A-Z_]+)@@(.*?)(?=@@[A-Z_]+@@)/s', $html, $m, PREG_SET_ORDER);
		$champs = [];
		foreach ($m as [, $champ, $contenu]) {
			$rendus = array_keys(array_filter(['D1' => $f['fichiers']['D1'], 'D3' => $f['fichiers']['D3'], 'D5' => $f['fichiers']['D5']], static fn ($fichier) => str_contains($contenu, $fichier)));
			if ($rendus) {
				$champs[$champ] = $rendus;
			}
		}
		$texte_rendu = '';
		foreach ($m as [, $champ, $contenu]) {
			if ($champ === 'TEXTE') {
				$texte_rendu = trim(preg_replace('/\s+/', ' ', strip_tags($contenu)));
			}
		}
		$r[$nom] = ['reconnus' => array_map(static fn ($id) => $noms[$id] ?? $id, tts_s02_documents($texte)), 'rendus' => $champs, 'u200b_restant' => str_contains($html, "\u{200b}") && !str_contains($texte, "\u{200b}"), 'texte' => mb_substr($texte_rendu, -90)];
	}
	$sortie(['q05' => $r]);
	exit;
}

if ($phase === 'cout') {
	// fil de 200 messages, un sur deux avec <docD1> ; messages supprimés à la fin de la phase
	$ids = [];
	for ($i = 0; $i < 200; $i++) {
		$texte = $i % 2 ? "Message $i <doc{$d['D1']}> fin" : "Message $i sans modèle, avec du *texte* et un [lien->https://example.org].";
		$ids[] = $id = (int) sql_insertq('spip_forum', ['titre' => "TTS S02 coût $i", 'texte' => $texte, 'objet' => 'article', 'id_objet' => $f['article'], 'statut' => 'publie', 'date_heure' => date('Y-m-d H:i:s')]);
		if ($i % 2) {
			// D1 lié à chaque message qui le cite : même rendu avec ou sans filtre
			sql_insertq('spip_documents_liens', ['id_document' => $d['D1'], 'objet' => 'forum', 'id_objet' => $id, 'vu' => 'oui']);
		}
	}
	$f['forums'] = array_merge($f['forums'], $ids);
	$sauver();
	$fond = 'tts_s02_' . $f['s'] . '_cout_' . bin2hex(random_bytes(3));
	file_put_contents("$root/$fond.html", '#CACHE{0}<BOUCLE_m(FORUMS){id_objet}{objet=article}{statut==.*}{par id_forum}>#TEXTE</BOUCLE_m>');
	$f['fonds'][] = $fond;
	$sauver();
	include_spip('public/assembler');
	recuperer_fond($fond, ['id_objet' => $f['article']]); // compilation hors mesure
	$mesures = [];
	for ($n = 0; $n < 5; $n++) {
		$t = microtime(true);
		recuperer_fond($fond, ['id_objet' => $f['article']]);
		$mesures[] = round((microtime(true) - $t) * 1000, 1);
	}
	$filtres = count(array_filter($GLOBALS['tts_s02_journal'], static fn ($e) => $e['quoi'] === 'filtre'));
	$GLOBALS['tts_s02_journal'] = [];
	foreach ($ids as $id) {
		sql_delete('spip_forum', 'id_forum=' . $id);
		sql_delete('spip_documents_liens', ["objet='forum'", 'id_objet=' . $id]);
	}
	$sortie(['messages' => count($ids), 'appels_filtre' => $filtres, 'ms' => $mesures, 'mediane_ms' => (function ($m) { sort($m); return $m[2]; })($mesures)]);
	exit;
}

if ($phase === 'cleanup') {
	foreach ($f['docs'] as $nom => $id) {
		sql_delete('spip_documents_liens', 'id_document=' . (int) $id);
		sql_delete('spip_documents', 'id_document=' . (int) $id);
		@unlink(_DIR_IMG . $f['fichiers'][$nom]);
	}
	foreach ($f['forums'] as $id) {
		sql_delete('spip_forum', 'id_forum=' . (int) $id);
	}
	sql_delete('spip_articles', 'id_article=' . (int) $f['article']);
	sql_delete('spip_rubriques', 'id_rubrique=' . (int) $f['rub']);
	foreach ($f['fonds'] as $fond) {
		@unlink("$root/$fond.html");
	}
	$ids = implode(',', array_map('intval', $f['docs']));
	echo json_encode(['phase' => 'cleanup', 'documents_restants' => (int) sql_countsel('spip_documents', "id_document IN ($ids)"), 'forums_restants' => (int) sql_countsel('spip_forum', 'id_forum IN (' . implode(',', array_map('intval', $f['forums'])) . ')')]), "\n";
	exit;
}
fwrite(STDERR, "phase inconnue : $phase\n");
exit(1);
