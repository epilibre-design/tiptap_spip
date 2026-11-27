<?php
// Essai local jetable de S04/Q03, exclusivement sur une installation de test : crée de vrais documents
// par l'API Médias (ajouter_documents), en attente d'un membre fictif X (forum / -X), sous un verrou
// flock par auteur. Ce n'est pas l'implémentation : il vérifie le verrou, les quotas, l'idempotence et
// la coordination du nettoyage avec le rattachement, sur SQLite et MySQL.
//
//   php essai.php <racine du site> deposer <envoi> | tenir <secondes> | nettoyer <pause_ms> | rattacher <id_forum> | etat | cleanup
//   TTS_S04_VERROU=0 : sans verrou (référence) ; TTS_S04_PAUSE_MS : pause entre le comptage et la création ;
//   TTS_S04_ATTENTE : attente maximale du verrou, en secondes (10 par défaut) ;
//   TTS_S04_REVERIFIER=0 : nettoyage sans revérification sous le verrou (référence).
[$script, $root, $phase] = $argv;
$arg = $argv[3] ?? '';
$root = rtrim(realpath($root), '/');
$_SERVER['REMOTE_ADDR'] = '127.0.0.1';
$_SERVER['HTTP_USER_AGENT'] = 'tts-s04';
$_SERVER['HTTP_HOST'] = 'localhost';
require dirname(__DIR__, 4) . '/tests/charger_spip.php';
tiptap_spip_charger_spip($root);
include_spip('base/abstract_sql');
include_spip('inc/charsets'); // translitteration(), chargé par le formulaire en temps normal
include_spip('inc/filtres');
include_spip('inc/autoriser');

const X = 900001;
const QUOTA_FICHIERS = 10;
const QUOTA_OCTETS = 20 * 1024 * 1024;
$t0 = microtime(true);
$ms = static fn () => (int) round((microtime(true) - $t0) * 1000);
$sortie = static function (array $out) use ($root, $phase, $ms) {
	echo json_encode(['site' => basename($root), 'pid' => getmypid(), 'phase' => $phase, 'ms' => $ms()] + $out, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE), "\n";
};

/** Répertoire des verrous et des envois, dans tmp/ du site. */
function tts_s04_dir(): string {
	$dir = _DIR_TMP . 'tts_s04/';
	if (!is_dir($dir)) {
		@mkdir($dir, 0777, true);
	}
	return $dir;
}

/**
 * Verrou exclusif par auteur, attente bornée : flock non bloquant répété. Le système le libère à la fin
 * du processus, même tué. Renvoie le descripteur, ou null si l'attente est dépassée.
 */
function tts_s04_verrou(int $id_auteur, float $attente) {
	$f = fopen(tts_s04_dir() . 'auteur-' . $id_auteur . '.lock', 'c');
	$fin = microtime(true) + $attente;
	do {
		if (flock($f, LOCK_EX | LOCK_NB)) {
			return $f;
		}
		usleep(20000);
	} while (microtime(true) < $fin);
	fclose($f);
	return null;
}

function tts_s04_liberer($f): void {
	if ($f) {
		flock($f, LOCK_UN);
		fclose($f);
	}
}

/** Documents en attente de l'auteur : liés seulement en forum / -id_auteur. */
function tts_s04_attente(int $id_auteur): array {
	return sql_allfetsel('d.id_document, d.taille, d.fichier, d.statut, d.maj', 'spip_documents AS d INNER JOIN spip_documents_liens AS l ON l.id_document = d.id_document', ["l.objet='forum'", 'l.id_objet=' . (-$id_auteur)]);
}

/** Correspondance identifiant d'envoi → document, par auteur, lue et écrite sous le verrou. */
function tts_s04_envois(int $id_auteur, ?array $ecrire = null): array {
	$fichier = tts_s04_dir() . 'envois-' . $id_auteur . '.json';
	if ($ecrire !== null) {
		file_put_contents($fichier . '.tmp', json_encode($ecrire));
		rename($fichier . '.tmp', $fichier);
		return $ecrire;
	}
	return is_file($fichier) ? (json_decode(file_get_contents($fichier), true) ?: []) : [];
}

$attente = (float) (getenv('TTS_S04_ATTENTE') ?: 10);
$avec_verrou = getenv('TTS_S04_VERROU') !== '0';

if ($phase === 'deposer') {
	if (!preg_match('/^[a-f0-9]{32}$/', $arg)) {
		$sortie(['resultat' => 'envoi_invalide']);
		exit;
	}
	// le fichier reçu : un PNG distinct par processus, comme un envoi PHP
	$tmp = tempnam(sys_get_temp_dir(), 'tts');
	$im = imagecreatetruecolor(4, 4);
	imagefilledrectangle($im, 0, 0, 3, 3, imagecolorallocate($im, random_int(0, 255), random_int(0, 255), random_int(0, 255)));
	imagepng($im, $tmp);
	$t_verrou = $ms();
	$v = $avec_verrou ? tts_s04_verrou(X, $attente) : true;
	$attendu = $ms() - $t_verrou;
	if (!$v) {
		@unlink($tmp);
		$sortie(['envoi' => $arg, 'resultat' => 'occupe', 'attente_ms' => $attendu]);
		exit;
	}
	try {
		$envois = tts_s04_envois(X);
		$attente_x = tts_s04_attente(X);
		$ids = array_map('intval', array_column($attente_x, 'id_document'));
		// rejeu : même envoi, document toujours en attente (ou rattaché depuis) → même réponse
		if (isset($envois[$arg]) && sql_countsel('spip_documents', 'id_document=' . (int) $envois[$arg])) {
			$sortie(['envoi' => $arg, 'resultat' => 'rejeu', 'id_document' => (int) $envois[$arg], 'attente_ms' => $attendu]);
			exit;
		}
		$octets = array_sum(array_map('intval', array_column($attente_x, 'taille'))) + filesize($tmp);
		usleep(1000 * (int) getenv('TTS_S04_PAUSE_MS'));
		if (count($ids) >= QUOTA_FICHIERS || $octets > QUOTA_OCTETS) {
			$sortie(['envoi' => $arg, 'resultat' => 'quota', 'en_attente' => count($ids), 'attente_ms' => $attendu]);
			exit;
		}
		// Médias ≥ 4.4.18 vérifie joindredocument, refusé pour forum à tous : exception limitée à cet appel
		$ajouter = charger_fonction('ajouter_documents', 'action');
		autoriser_exception('joindredocument', 'forum', -X);
		try {
			$r = $ajouter('new', [['tmp_name' => $tmp, 'name' => 'tts-s04-' . substr($arg, 0, 8) . '.png', 'titrer' => false]], 'forum', -X, 'document');
		} finally {
			autoriser_exception('joindredocument', 'forum', -X, false);
		}
		$id = (int) reset($r);
		if ($id > 0) {
			$envois[$arg] = $id;
			tts_s04_envois(X, $envois);
		}
		$sortie(['envoi' => $arg, 'resultat' => $id > 0 ? 'cree' : 'erreur', 'id_document' => $id, 'erreur' => $id > 0 ? null : reset($r), 'attente_ms' => $attendu]);
	} finally {
		@unlink($tmp);
		if ($avec_verrou) {
			tts_s04_liberer($v);
		}
	}
	exit;
}

if ($phase === 'tenir') {
	$v = tts_s04_verrou(X, $attente);
	$sortie(['resultat' => $v ? 'tenu' : 'occupe']);
	sleep((int) $arg);
	tts_s04_liberer($v);
	exit;
}

if ($phase === 'nettoyer') {
	// sélection hors verrou (comme une tâche périodique sur tous les auteurs), puis pause, puis verrou
	$candidats = array_map('intval', array_column(tts_s04_attente(X), 'id_document'));
	usleep(1000 * (int) $arg);
	$v = tts_s04_verrou(X, $attente);
	if (!$v) {
		$sortie(['resultat' => 'occupe', 'candidats' => $candidats]);
		exit;
	}
	$supprimes = $gardes = [];
	foreach ($candidats as $id) {
		$liens = sql_allfetsel('objet, id_objet', 'spip_documents_liens', 'id_document=' . $id);
		$seulement_attente = count($liens) === 1 && $liens[0]['objet'] === 'forum' && (int) $liens[0]['id_objet'] === -X;
		if (getenv('TTS_S04_REVERIFIER') !== '0' && !$seulement_attente) {
			$gardes[] = $id;
			continue;
		}
		$fichier = sql_getfetsel('fichier', 'spip_documents', 'id_document=' . $id);
		sql_delete('spip_documents_liens', 'id_document=' . $id);
		sql_delete('spip_documents', 'id_document=' . $id);
		if ($fichier) {
			@unlink(_DIR_IMG . $fichier);
		}
		$supprimes[] = $id;
	}
	tts_s04_liberer($v);
	$sortie(['resultat' => 'fait', 'candidats' => $candidats, 'supprimes' => $supprimes, 'gardes' => $gardes]);
	exit;
}

if ($phase === 'rattacher') {
	// rattachement de tous les documents en attente de X au message <id_forum>, sous le verrou
	$v = tts_s04_verrou(X, $attente);
	if (!$v) {
		$sortie(['resultat' => 'occupe']);
		exit;
	}
	include_spip('action/editer_liens');
	$rattaches = [];
	foreach (array_map('intval', array_column(tts_s04_attente(X), 'id_document')) as $id) {
		objet_associer(['document' => $id], ['forum' => (int) $arg], ['vu' => 'oui']);
		sql_delete('spip_documents_liens', ['id_document=' . $id, "objet='forum'", 'id_objet=' . (-X)]);
		$rattaches[] = $id;
	}
	tts_s04_liberer($v);
	$sortie(['resultat' => 'fait', 'id_forum' => (int) $arg, 'rattaches' => $rattaches]);
	exit;
}

if ($phase === 'etat') {
	$a = tts_s04_attente(X);
	$sortie(['en_attente' => count($a), 'octets' => array_sum(array_map('intval', array_column($a, 'taille'))), 'statuts' => array_count_values(array_column($a, 'statut')), 'ids' => array_map('intval', array_column($a, 'id_document')), 'envois' => count(tts_s04_envois(X)), 'lies_forum_arg' => $arg !== '' ? array_map('intval', array_column(sql_allfetsel('id_document', 'spip_documents_liens', ["objet='forum'", 'id_objet=' . (int) $arg]), 'id_document')) : null]);
	exit;
}

if ($phase === 'cleanup') {
	$ids = array_map('intval', array_column(tts_s04_attente(X), 'id_document'));
	if ($arg !== '') {
		$ids = array_merge($ids, array_map('intval', array_column(sql_allfetsel('id_document', 'spip_documents_liens', ["objet='forum'", 'id_objet=' . (int) $arg]), 'id_document')));
	}
	foreach (array_unique($ids) as $id) {
		$fichier = sql_getfetsel('fichier', 'spip_documents', 'id_document=' . $id);
		sql_delete('spip_documents_liens', 'id_document=' . $id);
		sql_delete('spip_documents', 'id_document=' . $id);
		if ($fichier) {
			@unlink(_DIR_IMG . $fichier);
		}
	}
	array_map('unlink', glob(tts_s04_dir() . '*') ?: []);
	@rmdir(tts_s04_dir());
	$sortie(['supprimes' => count(array_unique($ids)), 'restants' => count(tts_s04_attente(X))]);
	exit;
}
if ($phase === 'natif') {
	// pièce jointe native du formulaire de forum (champ « Ajouter un document ») par le membre X
	$rub = sql_insertq('spip_rubriques', ['titre' => 'TTS S04', 'statut' => 'publie', 'lang' => 'fr']);
	$article = sql_insertq('spip_articles', ['titre' => 'TTS S04', 'id_rubrique' => $rub, 'id_secteur' => $rub, 'statut' => 'publie', 'date' => date('Y-m-d H:i:s'), 'lang' => 'fr', 'accepter_forum' => 'pos']);
	$tmp = tempnam(sys_get_temp_dir(), 'tts') . '.bin';
	$im = imagecreatetruecolor(4, 4);
	imagepng($im, $tmp);
	$_FILES['ajouter_document'] = ['tmp_name' => $tmp, 'name' => 'piece-jointe.png'];
	include_spip('inc/forum_insert');
	$GLOBALS['visiteur_session'] = ['id_auteur' => X, 'statut' => '6forum', 'nom' => 'TTS X', 'email' => ''];
	$id = (int) forum_insert_base(['titre' => 'TTS S04 natif', 'texte' => 'Avec pièce jointe', 'auteur' => 'TTS X', 'email_auteur' => '', 'nom_site' => '', 'url_site' => ''], 0, 'article', $article, 'publie');
	$lies = array_map('intval', array_column(sql_allfetsel('id_document', 'spip_documents_liens', ["objet='forum'", 'id_objet=' . $id]), 'id_document'));
	foreach ($lies as $d) {
		$fichier = sql_getfetsel('fichier', 'spip_documents', 'id_document=' . $d);
		sql_delete('spip_documents_liens', 'id_document=' . $d);
		sql_delete('spip_documents', 'id_document=' . $d);
		@unlink(_DIR_IMG . $fichier);
	}
	sql_delete('spip_forum', 'id_forum=' . $id);
	sql_delete('spip_articles', 'id_article=' . (int) $article);
	sql_delete('spip_rubriques', 'id_rubrique=' . (int) $rub);
	@unlink($tmp);
	$sortie(['id_forum' => $id, 'documents_lies' => count($lies)]);
	exit;
}

if ($phase === 'autoriser') {
	// joindredocument que Médias vérifie dans ajouter_documents (4.4.31 et 5), pour divers visiteurs
	$r = [];
	foreach (['anonyme' => ['id_auteur' => 0, 'statut' => ''], 'visiteur' => ['id_auteur' => X, 'statut' => '6forum'], 'redacteur' => ['id_auteur' => X, 'statut' => '1comite'], 'admin' => ['id_auteur' => X, 'statut' => '0minirezo', 'webmestre' => 'oui']] as $qui => $q) {
		foreach (['forum_attente' => -X, 'forum_message' => 1] as $cas => $id) {
			$r[$qui][$cas] = autoriser('joindredocument', 'forum', $id, $q, ['extension' => 'png', 'mode' => 'document']);
		}
		// avec une exception limitée à cet objet, la voie standard pour une création décidée par le plugin
		autoriser_exception('joindredocument', 'forum', -X);
		$r[$qui]['avec_exception'] = autoriser('joindredocument', 'forum', -X, $q, ['extension' => 'png', 'mode' => 'document']);
		autoriser_exception('joindredocument', 'forum', -X, false);
		$r[$qui]['exception_retiree'] = autoriser('joindredocument', 'forum', -X, $q, ['extension' => 'png', 'mode' => 'document']);
	}
	$sortie(['documents_objets' => lire_config('documents_objets'), 'joindredocument' => $r]);
	exit;
}
fwrite(STDERR, "phase inconnue : $phase\n");
exit(1);
