<?php

declare(strict_types=1);

/**
 * Tests d'intégration sur un site SPIP JETABLE (jamais un site réel : les tests créent et suppriment
 * rubriques, articles, auteurs, messages et documents). Le site est donné par TTS_SITE ; tiptap_spip,
 * forum et medias doivent y être actifs, tiptap_spip étant un lien vers ce dépôt.
 *
 *   TTS_SITE=/src/jetables/v4.4.31 php8.4 vendor/bin/phpunit -c phpunit-integration.xml
 */

$depot = dirname(__DIR__, 2);
require_once $depot . '/vendor/autoload.php';
require_once $depot . '/tests/charger_spip.php';
require_once __DIR__ . '/SiteTestCase.php';

$site = rtrim((string) getenv('TTS_SITE'), '/');
if ($site === '' || !is_dir($site . '/ecrire') && !is_file($site . '/vendor/autoload.php')) {
	fwrite(STDERR, "TTS_SITE : racine d'un site SPIP jetable où tiptap_spip, forum et medias sont actifs\n");
	exit(2);
}
// la session SPIP et les URL dépendent de ces valeurs, absentes en ligne de commande
$_SERVER['REMOTE_ADDR'] ??= '127.0.0.1';
$_SERVER['HTTP_HOST'] ??= 'localhost';
$_SERVER['HTTP_USER_AGENT'] ??= 'tts-integration';
tiptap_spip_charger_spip((string) realpath($site));
// SPIP 5 : _request() et set_request() lisent la requête courante, absente en CLI ; les tests des
// formulaires CVT posent leurs paramètres dans une requête POST empilée ici
if (class_exists('Spip') && method_exists('Spip', 'request') && \Spip::request() === null) {
	\Spip::service('request_stack')->push(\Symfony\Component\HttpFoundation\Request::create('/', 'POST'));
}
// SPIP 5 : inc/session vide $GLOBALS['visiteur_session'] à son premier chargement (essai S02) ;
// le charger avant toute session de test
foreach (['inc/session', 'base/abstract_sql', 'inc/charsets', 'inc/filtres', 'inc/autoriser', 'inc/documents', 'inc/config', 'action/editer_liens', 'public/assembler', 'inc/tiptap_spip_config'] as $fichier) {
	include_spip($fichier);
}
foreach (['tiptap_spip', 'forum', 'medias'] as $plugin) {
	if (!test_plugin_actif($plugin)) {
		fwrite(STDERR, "Plugin inactif sur $site : $plugin\n");
		exit(2);
	}
}
// en CLI, le premier modèle calculé dans un processus échoue (initialisation, essai S03) : amorçage,
// même sur un site sans document
propre('<doc' . max(1, (int) sql_getfetsel('id_document', 'spip_documents', '', '', 'id_document', '1')) . '>');
define('TTS_DEPOT', $depot);
