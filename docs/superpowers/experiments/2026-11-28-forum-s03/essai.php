<?php
// Essai local jetable de S03, exclusivement sur une installation de test : crée une rubrique, un
// article, trois messages et quatre documents par l'API Médias, puis donne les adresses à interroger
// en HTTP (lancer.sh). Pas de prototype : seul le comportement natif de SPIP et de Médias est observé.
//
//   php essai.php <racine du site> setup|urls|htaccess <oui|non>|supprimer <nom>|cleanup <fixture.json>
[$script, $root, $phase] = $argv;
$arg = $argv[3] ?? '';
$fixturePath = $argv[4] ?? $argv[3] ?? '';
$root = rtrim(realpath($root), '/');
$_SERVER['REMOTE_ADDR'] = '127.0.0.1';
$_SERVER['HTTP_USER_AGENT'] = 'tts-s03';
$_SERVER['HTTP_HOST'] = '127.0.0.1:18932';
require dirname(__DIR__, 4) . '/tests/charger_spip.php';
tiptap_spip_charger_spip($root);
include_spip('base/abstract_sql');
include_spip('inc/charsets');
include_spip('inc/filtres');
include_spip('inc/filtres_images_mini');
include_spip('inc/autoriser');
include_spip('inc/documents');
include_spip('inc/session');
// generer_url_document() de Médias (ecrire/inc/documents.php porte le même nom de fichier)
require_once _DIR_PLUGIN_MEDIAS . 'inc/documents.php';
// réduction par GD, réglage habituel d'un site configuré (absent de ce site jetable), pour ce processus seulement
$GLOBALS['meta']['image_process'] ??= 'gd2';

const X = 900001;
const Y = 900002;
$sortie = static function (array $out) use ($root, $phase) {
	echo json_encode(['site' => basename($root), 'phase' => $phase] + $out, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE), "\n";
};

if ($phase === 'setup') {
	$rub = sql_insertq('spip_rubriques', ['titre' => 'TTS S03', 'statut' => 'publie', 'lang' => 'fr']);
	$article = sql_insertq('spip_articles', ['titre' => 'TTS S03', 'id_rubrique' => $rub, 'id_secteur' => $rub, 'statut' => 'publie', 'date' => date('Y-m-d H:i:s'), 'lang' => 'fr', 'accepter_forum' => 'pri']);
	$messages = [];
	foreach (['prop' => 'Q', 'publie' => 'R', 'off' => 'O'] as $statut => $nom) {
		$messages[$nom] = (int) sql_insertq('spip_forum', ['titre' => "TTS S03 $statut", 'texte' => 'x', 'objet' => 'article', 'id_objet' => $article, 'statut' => $statut, 'id_auteur' => X, 'date_heure' => date('Y-m-d H:i:s')]);
	}
	$docs = $fichiers = $vignettes = [];
	$ajouter = charger_fonction('ajouter_documents', 'action');
	include_spip('action/editer_liens');
	// P : en attente de X ; Q, R, O : rattachés à un message proposé, publié, refusé
	foreach (['P', 'Q', 'R', 'O'] as $nom) {
		$tmp = tempnam(sys_get_temp_dir(), 'tts');
		$im = imagecreatetruecolor(1200, 900);
		imagefilledrectangle($im, 0, 0, 1199, 899, imagecolorallocate($im, random_int(0, 255), random_int(0, 255), random_int(0, 255)));
		imagepng($im, $tmp);
		autoriser_exception('joindredocument', 'forum', -X);
		$r = $ajouter('new', [['tmp_name' => $tmp, 'name' => "photo-tts-s03-$nom.png", 'titrer' => false]], 'forum', -X, 'document');
		autoriser_exception('joindredocument', 'forum', -X, false);
		@unlink($tmp);
		$id = (int) reset($r);
		if ($nom !== 'P') {
			objet_associer(['document' => $id], ['forum' => $messages[$nom]], ['vu' => 'oui']);
			sql_delete('spip_documents_liens', ['id_document=' . $id, "objet='forum'", 'id_objet=' . (-X)]);
		}
		$docs[$nom] = $id;
		$fichiers[$nom] = sql_getfetsel('fichier', 'spip_documents', 'id_document=' . $id);
		// vignette réduite, comme le calcule <docN|largeur=300> (prévisualisation ou message)
		$img = image_reduire(get_spip_doc($fichiers[$nom]), 300);
		$vignettes[$nom] = preg_replace(',^(\.\./)+,', '', explode('?', extraire_attribut($img, 'src'))[0]);
	}
	$statuts = array_map(static fn ($id) => sql_getfetsel('statut', 'spip_documents', 'id_document=' . $id), $docs);
	file_put_contents($arg, json_encode(compact('rub', 'article', 'messages', 'docs', 'fichiers', 'vignettes', 'statuts')));
	$sortie(compact('docs', 'statuts', 'fichiers', 'vignettes'));
	exit;
}

$f = json_decode(file_get_contents($fixturePath), true);

if ($phase === 'urls') {
	// adresses brutes (fichier, vignette, accès signé) et ce que generer_url_document() donne à chacun
	$r = [];
	include_spip('inc/securiser_action');
	foreach ($f['docs'] as $nom => $id) {
		$fichier = $f['fichiers'][$nom];
		$r[$nom] = [
			'fichier' => 'IMG/' . $fichier,
			'vignette' => $f['vignettes'][$nom],
			'signee' => 'spip.php?action=acceder_document&arg=' . $id . '&cle=' . calculer_cle_action($id . ',' . $fichier) . '&file=' . rawurlencode($fichier),
		];
		foreach (['anonyme' => [], 'membre_X' => ['id_auteur' => X, 'statut' => '6forum'], 'membre_Y' => ['id_auteur' => Y, 'statut' => '6forum']] as $qui => $session) {
			$GLOBALS['visiteur_session'] = $session;
			$url = generer_url_document_dist($id);
			$r[$nom]['generee'][$qui] = $url === '' ? '' : (str_contains($url, 'acceder_document') ? 'signee' : 'fichier');
		}
	}
	$sortie(['creer_htaccess' => $GLOBALS['meta']['creer_htaccess'] ?? '', 'documents' => $r]);
	exit;
}

if ($phase === 'modele') {
	// rendu du modèle de document pour le membre X, comme dans sa prévisualisation : adresse de l'image
	include_spip('public/assembler');
	$GLOBALS['visiteur_session'] = ['id_auteur' => X, 'statut' => '6forum'];
	$r = [];
	// en CLI, le premier modèle calculé dans un processus échoue (initialisation) : rendu d'amorçage
	propre('<doc' . $f['docs']['R'] . '>', '', [], ['contexte_public' => 'tts_s03', 'modeles_autorises' => ['doc']]);
	foreach (['P' => '', 'P_largeur' => '|largeur=300', 'Q' => ''] as $cas => $params) {
		$nom = $cas[0];
		$html = propre('<doc' . $f['docs'][$nom] . $params . '>', '', [], ['contexte_public' => 'tts_s03', 'modeles_autorises' => ['doc']]);
		$src = extraire_attribut(extraire_balise($html, 'img') ?: '<img>', 'src');
		$r[$cas] = $src === null || $src === '' ? 'aucune image' : (str_contains($src, 'acceder_document') ? 'signee' : (str_contains($src, 'cache-vignettes') ? 'vignette' : 'fichier'));
	}
	$sortie(['creer_htaccess' => $GLOBALS['meta']['creer_htaccess'] ?? '', 'membre_X' => $r]);
	exit;
}

if ($phase === 'htaccess') {
	include_spip('inc/meta');
	include_spip('inc/acces');
	// « absent » : retour à l'état d'un site neuf, où la méta n'existe pas
	if ($arg === 'absent') {
		effacer_meta('creer_htaccess');
		unset($GLOBALS['meta']['creer_htaccess']);
	} else {
		ecrire_meta('creer_htaccess', $arg);
		$GLOBALS['meta']['creer_htaccess'] = $arg;
	}
	gerer_htaccess();
	$sortie(['creer_htaccess' => $arg, 'htaccess_png' => is_file(_DIR_IMG . 'png/.htaccess'), 'htaccess_vignettes' => is_file(_DIR_VAR . 'cache-vignettes/.htaccess')]);
	exit;
}

if ($phase === 'supprimer') {
	// suppression par l'API Médias, comme le ferait le nettoyage ; la tâche n'a pas de session
	$id = (int) $f['docs'][$arg];
	$GLOBALS['visiteur_session'] = [];
	$sans = autoriser('supprimer', 'document', $id);
	autoriser_exception('supprimer', 'document', $id);
	$supprimer = charger_fonction('supprimer_document', 'action');
	$supprimer($id);
	autoriser_exception('supprimer', 'document', $id, false);
	$sortie(['document' => $arg, 'autorise_sans_exception' => $sans, 'en_base' => (int) sql_countsel('spip_documents', 'id_document=' . $id), 'fichier_present' => is_file(get_spip_doc($f['fichiers'][$arg])), 'vignette_presente' => is_file(_DIR_RACINE . $f['vignettes'][$arg])]);
	exit;
}

if ($phase === 'cleanup') {
	foreach ($f['docs'] as $nom => $id) {
		sql_delete('spip_documents_liens', 'id_document=' . (int) $id);
		sql_delete('spip_documents', 'id_document=' . (int) $id);
		@unlink(get_spip_doc($f['fichiers'][$nom]));
		@unlink(_DIR_RACINE . $f['vignettes'][$nom]);
	}
	foreach ($f['messages'] as $id) {
		sql_delete('spip_forum', 'id_forum=' . (int) $id);
	}
	sql_delete('spip_articles', 'id_article=' . (int) $f['article']);
	sql_delete('spip_rubriques', 'id_rubrique=' . (int) $f['rub']);
	$sortie(['restants' => (int) sql_countsel('spip_documents', 'id_document IN (' . implode(',', array_map('intval', $f['docs'])) . ')')]);
	exit;
}
fwrite(STDERR, "phase inconnue : $phase\n");
exit(1);
