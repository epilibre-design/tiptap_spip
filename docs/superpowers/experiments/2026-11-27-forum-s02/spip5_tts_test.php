<?php
// Branchement jetable du prototype sur le plugin de test tts_test d'un site SPIP 5 (voir RESULTATS.md).
require_once __DIR__ . '/options.php';
function tts_test_declarer_tables_interfaces($f) { return tts_s02_declarer_tables_interfaces($f); }
function tts_test_modeles_publics_autorises($f) { return tts_s02_modeles_publics_autorises($f); }
function tts_test_pre_boucle($f) { return tts_s02_pre_boucle($f); }
function tts_test_post_insertion($f) { return tts_s02_post_insertion($f); }
function tts_test_post_edition($f) { return tts_s02_post_edition($f); }
function tts_test_recuperer_fond($f) { return tts_s02_recuperer_fond($f); }
