<?php
// Essai local jetable, exclusivement sur une installation de test : crée des fixtures SQL et un PNG.
// Aucun téléversement ni implémentation du futur service. Voir RESULTATS.md pour le nettoyage.
$root = $argv[1];
$phase = $argv[2];
$fixturePath = $argv[3];
if (($argv[4] ?? '') === 'doc') {
    define('_MODELES_PUBLICS_AUTORISES', ['forum' => ['doc']]);
}
$_SERVER['REMOTE_ADDR'] = '127.0.0.1';
$_SERVER['HTTP_USER_AGENT'] = 'tts-forum-render-spike';
$_SERVER['HTTP_HOST'] = 'localhost';
require dirname(__DIR__, 4) . '/tests/charger_spip.php';
tiptap_spip_charger_spip($root);
include_spip('base/abstract_sql');
include_spip('inc/config');
if ($phase === 'setup') {
    $suffix = bin2hex(random_bytes(5));
    $rub = sql_insertq('spip_rubriques', ['titre' => 'TTS spike ' . $suffix, 'statut' => 'publie', 'id_secteur' => 0, 'lang' => 'fr']);
    sql_updateq('spip_rubriques', ['id_secteur' => $rub], 'id_rubrique=' . (int) $rub);
    $article = sql_insertq('spip_articles', ['titre' => 'TTS spike ' . $suffix, 'id_rubrique' => $rub, 'id_secteur' => $rub, 'statut' => 'publie', 'date' => date('Y-m-d H:i:s'), 'lang' => 'fr', 'accepter_forum' => 'pos']);
    $file = 'png/tts-forum-spike-' . $suffix . '.png';
    @mkdir(_DIR_IMG . 'png', 0777, true);
    file_put_contents(_DIR_IMG . $file, base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='));
    $doc = sql_insertq('spip_documents', ['extension' => 'png', 'titre' => 'TTS spike', 'fichier' => $file, 'taille' => filesize(_DIR_IMG . $file), 'largeur' => 1, 'hauteur' => 1, 'media' => 'image', 'mode' => 'document', 'distant' => 'non', 'statut' => 'publie', 'date' => date('Y-m-d H:i:s')]);
    $texte = 'Avant <doc' . $doc . '> après.';
    $forum = sql_insertq('spip_forum', ['titre' => 'TTS spike ' . $suffix, 'texte' => $texte, 'objet' => 'article', 'id_objet' => $article, 'statut' => 'publie', 'date_heure' => date('Y-m-d H:i:s')]);
    sql_updateq('spip_forum', ['id_thread' => $forum], 'id_forum=' . (int) $forum);
    sql_insertq('spip_documents_liens', ['id_document' => $doc, 'objet' => 'forum', 'id_objet' => $forum, 'vu' => 'oui']);
    $fond = 'tts_forum_spike_' . $suffix;
    file_put_contents($root . '/' . $fond . '.html', '#CACHE{0}<BOUCLE_test(FORUMS){id_forum}{statut=publie}>#TEXTE</BOUCLE_test>');
    $f = compact('suffix', 'rub', 'article', 'doc', 'forum', 'file', 'texte', 'fond');
    file_put_contents($fixturePath, json_encode($f));
    echo json_encode(['phase' => 'setup', 'fixture' => $fixturePath]), "\n";
    exit;
}
$f = json_decode(file_get_contents($fixturePath), true);
if ($phase === 'cleanup') {
    sql_delete('spip_documents_liens', 'id_document=' . (int) $f['doc']);
    sql_delete('spip_documents', 'id_document=' . (int) $f['doc']);
    sql_delete('spip_forum', 'id_forum=' . (int) $f['forum']);
    sql_delete('spip_articles', 'id_article=' . (int) $f['article']);
    sql_delete('spip_rubriques', 'id_rubrique=' . (int) $f['rub']);
    @unlink(_DIR_IMG . $f['file']);
    @unlink($root . '/' . $f['fond'] . '.html');
    echo json_encode(['phase' => 'cleanup', 'remaining_document' => (int) sql_countsel('spip_documents', 'id_document=' . (int) $f['doc']), 'remaining_forum' => (int) sql_countsel('spip_forum', 'id_forum=' . (int) $f['forum'])]), "\n";
    exit;
}
if ($phase === 'pending') {
    sql_delete('spip_documents_liens', 'id_document=' . (int) $f['doc']);
    sql_updateq('spip_documents', ['statut' => 'prepa'], 'id_document=' . (int) $f['doc']);
}
if ($phase === 'safehtml') {
    $f['texte'] .= '<script>window.__tts_spike_attack=1</script>';
    sql_updateq('spip_forum', ['texte' => $f['texte']], 'id_forum=' . (int) $f['forum']);
}
$GLOBALS['visiteur_session'] = [];
include_spip('public/assembler');
include_spip('public/parametrer');
include_spip('formulaires/forum');
$public = recuperer_fond($f['fond'], ['id_forum' => $f['forum']]);
$preview = inclure_previsu($f['texte'], 'TTS spike', '', '', [], [], 'article', $f['article'], 0);
$checks = static fn ($html) => ['image' => strpos($html, $f['file']) !== false && stripos($html, '<img') !== false, 'literal_doc' => preg_match('/(?:&lt;|<)doc' . $f['doc'] . '(?:&gt;|>)/', $html) === 1];
$version = defined('_SPIP_VERSION_ID') ? _SPIP_VERSION_ID : ($GLOBALS['spip_version_branche'] ?? 'unknown');
$out = ['root' => basename($root), 'phase' => $phase, 'php' => PHP_VERSION, 'version' => $version, 'policy' => ($argv[4] ?? 'default'), 'allowlist_api' => function_exists('modeles_publics_autorises'), 'public' => $checks($public), 'preview' => $checks($preview), 'attack_executable' => (bool) preg_match('/<script[^>]*>[^<]*__tts_spike_attack/i', $public . $preview)];
file_put_contents($fixturePath . '.' . ($argv[4] ?? 'default') . '.public.html', $public);
file_put_contents($fixturePath . '.' . ($argv[4] ?? 'default') . '.preview.html', $preview);
echo json_encode($out, JSON_UNESCAPED_SLASHES), "\n";
