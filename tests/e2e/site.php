<?php

/**
 * Pilote d'un site SPIP JETABLE pour les tests de bout en bout (jamais un site réel : la
 * commande active le plugin et ouvre une session d'administrateur).
 *
 * Usage :
 *   SPIP_ROOT=<site> php tests/e2e/site.php preparer <agent> [titre] [id_auteur] < texte.spip
 *     active le plugin tiptap_spip, crée un article avec le texte lu sur l'entrée standard, lié à
 *     l'auteur (1 par défaut), et une session pour cet auteur ; écrit
 *     {"id_article": …, "cookie": …} sur la sortie.
 *     <agent> : User-Agent du navigateur de test (la session SPIP en dépend).
 *   SPIP_ROOT=<site> php tests/e2e/site.php texte <id_article>
 *     écrit le texte de l'article, octet pour octet.
 *   SPIP_ROOT=<site> php tests/e2e/site.php modifier <id_article> [champ] < texte.spip
 *     remplace un champ de l'article (texte par défaut) par l'entrée standard.
 *   SPIP_ROOT=<site> php tests/e2e/site.php document <id_article>
 *     crée une image (PNG 1×1) liée à l'article ; écrit son id_document.
 *   SPIP_ROOT=<site> php tests/e2e/site.php auteur <statut>
 *     crée un auteur (0minirezo, 1comite…) ; écrit son id_auteur.
 *   SPIP_ROOT=<site> php tests/e2e/site.php inserer <table> <champs JSON>
 *     insère une ligne telle quelle ; écrit son id.
 *   SPIP_ROOT=<site> php tests/e2e/site.php publier <id_article>
 *     publie l'article (et sa rubrique), pour le site public.
 *   SPIP_ROOT=<site> php tests/e2e/site.php activer <préfixe>…
 *     active des plugins présents dans plugins/ (Crayons, tts_test).
 *   SPIP_ROOT=<site> php tests/e2e/site.php config <clé> <valeur>
 *     écrit une configuration (ecrire_config), par exemple tiptap_spip/public oui.
 *   SPIP_ROOT=<site> php tests/e2e/site.php lire_config <clé>
 *     écrit une configuration (lire_config).
 *   SPIP_ROOT=<site> php tests/e2e/site.php documents <objet> <id_objet>
 *     documents liés à l'objet, en JSON : [{"id_document": …, "mode": …, "extension": …}].
 *   SPIP_ROOT=<site> php tests/e2e/site.php forum <id_article> <pos|pri|abo|non> [formats]
 *     règle le forum de l'article et les formats acceptés des forums (jpg,png,gif par défaut) ;
 *     la première fois, garde la valeur d'origine des formats.
 *   SPIP_ROOT=<site> php tests/e2e/site.php forum_restaurer
 *     remet les formats d'origine (fin de suite, nettoyage.js).
 *   SPIP_ROOT=<site> php tests/e2e/site.php messages <id_article>
 *     messages de forum de l'article, en JSON, avec leurs documents liés (id_document, vu) et
 *     le statut de chacun.
 *   SPIP_ROOT=<site> php tests/e2e/site.php en_attente <id_auteur>
 *     documents en attente du membre (liés en forum / -id_auteur), en JSON.
 *   SPIP_ROOT=<site> php tests/e2e/site.php image <png|jpg>
 *     image 8×8 en base64.
 *   SPIP_ROOT=<site> php tests/e2e/site.php statut_forum <id_forum> <statut>
 *     change le statut d'un message (publie, prop, off), comme une modération.
 */

$root = rtrim((string) getenv('SPIP_ROOT'), '/');
$commande = $argv[1] ?? '';
if ($root === '' || !is_dir($root . '/ecrire') || !in_array($commande, ['preparer', 'texte', 'modifier', 'document', 'auteur', 'inserer', 'publier', 'activer', 'config', 'effacer_config', 'lire_config', 'documents', 'forum', 'forum_restaurer', 'messages', 'en_attente', 'image', 'statut_forum'], true)) {
	fwrite(STDERR, "Usage : SPIP_ROOT=<site jetable> php tests/e2e/site.php preparer <agent> [titre] [id_auteur] | texte <id_article> | modifier <id_article> [champ] | document <id_article> | auteur <statut> | inserer <table> <champs JSON> | publier <id_article> | activer <préfixe>… | config <clé> <valeur> | effacer_config <clé> | lire_config <clé> | documents <objet> <id_objet> | forum <id_article> <pos|pri|abo|non> [formats] | messages <id_article> | en_attente <id_auteur> | image <png|jpg> | statut_forum <id_forum> <statut>\n");
	exit(2);
}

// la session SPIP est liée à l'IP et au User-Agent du navigateur
$_SERVER['REMOTE_ADDR'] = '127.0.0.1';
$_SERVER['HTTP_USER_AGENT'] = $commande === 'preparer' ? (string) ($argv[2] ?? '') : '';

require_once __DIR__ . '/../charger_spip.php';
tiptap_spip_charger_spip($root);
include_spip('base/abstract_sql');

if ($commande === 'texte') {
	echo (string) sql_getfetsel('texte', 'spip_articles', 'id_article=' . (int) ($argv[2] ?? 0));
	exit(0);
}

if ($commande === 'publier') {
	$id_article = (int) ($argv[2] ?? 0);
	$date = date('Y-m-d H:i:s', time() - 60);
	sql_updateq('spip_articles', ['statut' => 'publie', 'date' => $date], 'id_article=' . $id_article);
	$id_rubrique = (int) sql_getfetsel('id_rubrique', 'spip_articles', 'id_article=' . $id_article);
	sql_updateq('spip_rubriques', ['statut' => 'publie', 'date' => $date], 'id_rubrique=' . $id_rubrique);
	exit(0);
}

if ($commande === 'activer') {
	include_spip('inc/plugin');
	ecrire_plugin_actifs(array_slice($argv, 2), false, 'ajoute');
	exit(0);
}

if ($commande === 'config') {
	include_spip('inc/config');
	ecrire_config((string) ($argv[2] ?? ''), (string) ($argv[3] ?? ''));
	exit(0);
}

if ($commande === 'lire_config') {
	include_spip('inc/config');
	echo (string) lire_config((string) ($argv[2] ?? ''), '');
	exit(0);
}

if ($commande === 'documents') {
	// documents liés à un objet, dans l'ordre de création
	$lignes = sql_allfetsel(
		'd.id_document, d.mode, d.extension',
		'spip_documents AS d JOIN spip_documents_liens AS l ON l.id_document = d.id_document',
		['l.objet = ' . sql_quote((string) ($argv[2] ?? '')), 'l.id_objet = ' . (int) ($argv[3] ?? 0)],
		'',
		'd.id_document'
	);
	echo json_encode(array_map(static fn ($l) => ['id_document' => (int) $l['id_document'], 'mode' => $l['mode'], 'extension' => $l['extension']], $lignes));
	exit(0);
}

if ($commande === 'effacer_config') {
	include_spip('inc/config');
	effacer_config((string) ($argv[2] ?? ''));
	exit(0);
}

if ($commande === 'modifier') {
	$champ = (string) ($argv[3] ?? 'texte');
	if (!in_array($champ, ['texte', 'chapo', 'ps', 'descriptif'], true)) {
		exit(2);
	}
	sql_updateq('spip_articles', [$champ => stream_get_contents(STDIN)], 'id_article=' . (int) ($argv[2] ?? 0));
	exit(0);
}

if ($commande === 'auteur') {
	$login = 'tts' . bin2hex(random_bytes(4));
	echo (int) sql_insertq('spip_auteurs', ['nom' => $login, 'login' => $login, 'statut' => (string) ($argv[2] ?? '1comite'), 'email' => $login . '@exemple.test']), "\n";
	exit(0);
}

if ($commande === 'inserer') {
	echo (int) sql_insertq((string) ($argv[2] ?? ''), json_decode((string) ($argv[3] ?? '{}'), true)), "\n";
	exit(0);
}

if ($commande === 'document') {
	$id_article = (int) ($argv[2] ?? 0);
	$fichier = 'png/tts-' . bin2hex(random_bytes(4)) . '.png';
	@mkdir(_DIR_IMG . 'png', 0777, true);
	file_put_contents(_DIR_IMG . $fichier, base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='));
	$id_document = (int) sql_insertq('spip_documents', [
		'extension' => 'png',
		'titre' => 'Image de test',
		'fichier' => $fichier,
		'taille' => filesize(_DIR_IMG . $fichier),
		'largeur' => 1,
		'hauteur' => 1,
		'media' => 'image',
		'mode' => 'document',
		'distant' => 'non',
		'statut' => 'publie',
		'date' => date('Y-m-d H:i:s'),
	]);
	sql_insertq('spip_documents_liens', ['id_document' => $id_document, 'objet' => 'article', 'id_objet' => $id_article, 'vu' => 'non']);
	echo $id_document, "\n";
	exit(0);
}

if ($commande === 'forum') {
	sql_updateq('spip_articles', ['accepter_forum' => (string) ($argv[3] ?? 'pos')], 'id_article=' . (int) ($argv[2] ?? 0));
	include_spip('inc/meta');
	// valeur d'origine lue en base (le cache des métas peut être périmé en CLI) et gardée une seule
	// fois par site, même si Playwright relance son processus : remise par forum_restaurer
	$sauvegarde = _DIR_TMP . 'tts_e2e_formats_forum.json';
	if (!is_file($sauvegarde)) {
		$ligne = sql_fetsel('valeur', 'spip_meta', "nom='formats_documents_forum'");
		file_put_contents($sauvegarde, json_encode($ligne ? (string) $ligne['valeur'] : null));
	}
	ecrire_meta('formats_documents_forum', (string) ($argv[4] ?? 'jpg,png,gif'));
	exit(0);
}

if ($commande === 'forum_restaurer') {
	$sauvegarde = _DIR_TMP . 'tts_e2e_formats_forum.json';
	if (is_file($sauvegarde)) {
		include_spip('inc/meta');
		$valeur = json_decode((string) file_get_contents($sauvegarde), true);
		$valeur === null ? effacer_meta('formats_documents_forum') : ecrire_meta('formats_documents_forum', (string) $valeur);
		unlink($sauvegarde);
	}
	exit(0);
}

if ($commande === 'messages') {
	$r = [];
	foreach (sql_allfetsel('id_forum, id_parent, statut, texte, id_auteur', 'spip_forum', ["objet='article'", 'id_objet=' . (int) ($argv[2] ?? 0)], '', 'id_forum') as $m) {
		$m['documents'] = [];
		foreach (sql_allfetsel('l.id_document, l.vu, d.statut', 'spip_documents_liens AS l, spip_documents AS d', ['l.id_document=d.id_document', "l.objet='forum'", 'l.id_objet=' . (int) $m['id_forum']]) as $d) {
			$m['documents'][] = ['id_document' => (int) $d['id_document'], 'vu' => $d['vu'], 'statut' => $d['statut']];
		}
		$r[] = $m;
	}
	echo json_encode($r);
	exit(0);
}

if ($commande === 'en_attente') {
	echo json_encode(array_map('intval', array_column(sql_allfetsel('id_document', 'spip_documents_liens', ["objet='forum'", 'id_objet=' . (-(int) ($argv[2] ?? 0))]), 'id_document')));
	exit(0);
}

if ($commande === 'statut_forum') {
	// comme un modérateur : objet_instituer() exige le droit d'instituer, simulé par exception
	include_spip('inc/autoriser');
	include_spip('action/editer_objet');
	$id_forum = (int) ($argv[2] ?? 0);
	autoriser_exception('instituer', 'forum', $id_forum);
	objet_instituer('forum', $id_forum, ['statut' => (string) ($argv[3] ?? 'publie')]);
	exit(0);
}

if ($commande === 'image') {
	$im = imagecreatetruecolor(8, 8);
	imagefilledrectangle($im, 0, 0, 7, 7, imagecolorallocate($im, 200, 60, 60));
	ob_start();
	($argv[2] ?? 'png') === 'jpg' ? imagejpeg($im) : imagepng($im);
	echo base64_encode((string) ob_get_clean());
	exit(0);
}

include_spip('inc/plugin');
ecrire_plugin_actifs(['tiptap_spip'], false, 'ajoute');

$id_rubrique = (int) sql_getfetsel('id_rubrique', 'spip_rubriques', '', '', 'id_rubrique', '0,1');
if (!$id_rubrique) {
	$id_rubrique = (int) sql_insertq('spip_rubriques', ['titre' => 'Tests', 'statut' => 'publie', 'id_secteur' => 0]);
	sql_updateq('spip_rubriques', ['id_secteur' => $id_rubrique], 'id_rubrique=' . $id_rubrique);
}
$id_article = (int) sql_insertq('spip_articles', [
	'titre' => (string) ($argv[3] ?? 'Test tiptap_spip'),
	'texte' => stream_get_contents(STDIN),
	'id_rubrique' => $id_rubrique,
	'id_secteur' => $id_rubrique,
	'statut' => 'prepa',
	'date' => date('Y-m-d H:i:s'),
	'lang' => 'fr',
]);
$id_auteur = (int) ($argv[4] ?? 1);
sql_insertq('spip_auteurs_liens', ['id_auteur' => $id_auteur, 'objet' => 'article', 'id_objet' => $id_article]);

include_spip('inc/session');
$auteur = sql_fetsel('*', 'spip_auteurs', 'id_auteur=' . $id_auteur);
unset($_COOKIE['spip_session']);
$cookie = ajouter_session($auteur);

echo json_encode(['id_article' => $id_article, 'cookie' => $cookie]), "\n";
