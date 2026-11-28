<?php

/**
 * Un dépôt dans son propre processus, pour les essais de concurrence (AttenteTest), sur le site
 * jetable TTS_SITE : php deposer.php <id_auteur> <envoi> <image source> [attente du verrou, s]
 * Écrit {"id_document": …} ou {"erreur": …}.
 */

[, $id_auteur, $envoi, $source] = $argv;
$attente = (float) ($argv[4] ?? 10);
$_SERVER['REMOTE_ADDR'] = '127.0.0.1';
$_SERVER['HTTP_HOST'] = 'localhost';
$_SERVER['HTTP_USER_AGENT'] = 'tts-integration';
require dirname(__DIR__, 2) . '/charger_spip.php';
tiptap_spip_charger_spip((string) realpath((string) getenv('TTS_SITE')));
foreach (['inc/session', 'base/abstract_sql', 'inc/charsets', 'inc/filtres', 'inc/autoriser', 'inc/documents', 'inc/tiptap_spip_forum_attente'] as $f) {
	include_spip($f);
}
$GLOBALS['visiteur_session'] = ['id_auteur' => (int) $id_auteur, 'statut' => '6forum'];
$tmp = tempnam(sys_get_temp_dir(), 'tts');
copy($source, $tmp);
$r = tiptap_spip_forum_creer(['name' => 'photo.png', 'tmp_name' => $tmp, 'error' => UPLOAD_ERR_OK, 'size' => filesize($tmp)], (int) $id_auteur, $envoi, $attente);
@unlink($tmp);
echo json_encode(is_array($r) ? $r : ['erreur' => $r]), "\n";
