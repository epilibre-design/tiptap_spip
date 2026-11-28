<?php

/**
 * Documents en attente d'un membre dans les forums (spec dépôt en forum, « Documents en attente »,
 * « Quotas », « Cycle de vie ») : créés par Médias en forum / -id_auteur, sous un verrou flock par
 * membre qui rend les quotas exacts et l'envoi idempotent (essai S04).
 *
 * Invariant : toute transition d'un document en attente du membre X (création, rattachement,
 * reprise, nettoyage) a lieu sous le verrou de X. Un fichier de verrou n'est jamais supprimé : un
 * processus qui attend sur l'ancien fichier ne verrait plus le verrou des autres.
 */

if (!defined('_ECRIRE_INC_VERSION')) {
	return;
}

include_spip('inc/tiptap_spip_forum_rendu');

const TIPTAP_SPIP_FORUM_ATTENTE_MAX = 10;
const TIPTAP_SPIP_FORUM_ATTENTE_OCTETS = 20 * 1024 * 1024;
const TIPTAP_SPIP_FORUM_JOUR_MAX = 50;
const TIPTAP_SPIP_FORUM_JOUR_OCTETS = 100 * 1024 * 1024;
const TIPTAP_SPIP_FORUM_MINUTE_MAX = 10;
/** Attente maximale du verrou, en secondes : envoi, puis rattachement (qui ne doit pas retarder le message). */
const TIPTAP_SPIP_FORUM_VERROU_ENVOI = 10.0;
const TIPTAP_SPIP_FORUM_VERROU_RATTACHEMENT = 2.0;

/** Répertoire des verrous et des tables d'envois (tmp/ : local au serveur web). */
function tiptap_spip_forum_dossier(): string {
	include_spip('inc/flock');
	return sous_repertoire(_DIR_TMP, 'tiptap_spip_forum');
}

/**
 * Verrou exclusif du membre, attente bornée : flock non bloquant répété toutes les 20 ms. Libéré par
 * le système si le processus meurt.
 *
 * @return resource|null
 */
function tiptap_spip_forum_verrou(int $id_auteur, float $attente) {
	$f = @fopen(tiptap_spip_forum_dossier() . 'auteur-' . $id_auteur . '.lock', 'c');
	if (!$f) {
		return null;
	}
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

/** @param resource|null $verrou */
function tiptap_spip_forum_liberer($verrou): void {
	if (is_resource($verrou)) {
		flock($verrou, LOCK_UN);
		fclose($verrou);
	}
}

/**
 * Table d'envois du membre (identifiant d'envoi → id_document), lue, ou remplacée par $ecrire.
 * À n'appeler que sous le verrou du membre ; l'écriture passe par un fichier temporaire renommé.
 *
 * @return array<string, int>
 */
function tiptap_spip_forum_envois(int $id_auteur, ?array $ecrire = null): array {
	$fichier = tiptap_spip_forum_dossier() . 'envois-' . $id_auteur . '.json';
	if ($ecrire !== null) {
		$tmp = $fichier . '.' . bin2hex(random_bytes(4)) . '.tmp';
		file_put_contents($tmp, json_encode($ecrire));
		rename($tmp, $fichier);
		return $ecrire;
	}
	$lu = is_file($fichier) ? json_decode((string) file_get_contents($fichier), true) : [];
	return is_array($lu) ? array_map('intval', $lu) : [];
}

/**
 * Documents en attente du membre, avec taille et dates.
 *
 * @return array<int, array{taille: int, date: string, maj: string}>
 */
function tiptap_spip_forum_en_attente(int $id_auteur): array {
	$ids = tiptap_spip_forum_en_attente_ids($id_auteur);
	if (!$ids) {
		return [];
	}
	$r = [];
	foreach (sql_allfetsel('id_document, taille, date, maj', 'spip_documents', sql_in('id_document', $ids)) as $d) {
		$r[(int) $d['id_document']] = ['taille' => (int) $d['taille'], 'date' => (string) $d['date'], 'maj' => (string) $d['maj']];
	}
	return $r;
}

/**
 * Consommation du membre, calculée par requête (sans table) : tailles des documents en attente ;
 * tailles des documents créés sur 24 heures, en attente ou rattachés à ses messages ; nombre de
 * ceux créés depuis une minute.
 *
 * @return array{attente: int[], jour: int[], minute: int}
 */
function tiptap_spip_forum_consommation(int $id_auteur, int $maintenant): array {
	$attente = tiptap_spip_forum_en_attente($id_auteur);
	$depuis = date('Y-m-d H:i:s', $maintenant - 86400);
	$jour = array_filter($attente, static fn ($d) => $d['date'] > $depuis);
	$rattaches = sql_allfetsel(
		'd.id_document, d.taille, d.date',
		'spip_documents AS d, spip_documents_liens AS l, spip_forum AS f',
		['l.id_document=d.id_document', "l.objet='forum'", 'l.id_objet=f.id_forum', 'f.id_auteur=' . $id_auteur, 'd.date>' . sql_quote($depuis)]
	);
	foreach ($rattaches as $d) {
		$jour[(int) $d['id_document']] = ['taille' => (int) $d['taille'], 'date' => (string) $d['date']];
	}
	$minute = date('Y-m-d H:i:s', $maintenant - 60);
	return [
		'attente' => array_column($attente, 'taille'),
		'jour' => array_column($jour, 'taille'),
		'minute' => count(array_filter($jour, static fn ($d) => $d['date'] > $minute)),
	];
}

/**
 * Quota dépassé par un envoi de $taille octets : clé de langue du refus, null sinon.
 *
 * @param array{attente: int[], jour: int[], minute: int} $c
 */
function tiptap_spip_forum_quota_depasse(array $c, int $taille): ?string {
	if ($c['minute'] >= TIPTAP_SPIP_FORUM_MINUTE_MAX) {
		return 'erreur_depot_quota_minute';
	}
	if (count($c['attente']) >= TIPTAP_SPIP_FORUM_ATTENTE_MAX || array_sum($c['attente']) + $taille > TIPTAP_SPIP_FORUM_ATTENTE_OCTETS) {
		return 'erreur_depot_quota_attente';
	}
	if (count($c['jour']) >= TIPTAP_SPIP_FORUM_JOUR_MAX || array_sum($c['jour']) + $taille > TIPTAP_SPIP_FORUM_JOUR_OCTETS) {
		return 'erreur_depot_quota_jour';
	}
	return null;
}

/**
 * Nom passé à Médias : celui du fichier suffixé d'un aléa de 64 bits, pour une adresse non
 * devinable (S03, Q01). Le suffixe sert aussi à reconnaître les vignettes à purger.
 */
function tiptap_spip_forum_nom_aleatoire(string $nom, ?string $alea = null): string {
	$alea ??= bin2hex(random_bytes(8));
	$extension = pathinfo($nom, PATHINFO_EXTENSION);
	$base = mb_substr(pathinfo($nom, PATHINFO_FILENAME), 0, 50);
	return ($base === '' ? 'document' : $base) . '-' . $alea . ($extension !== '' ? '.' . $extension : '');
}

/**
 * Crée le document en attente du membre, ou rend celui d'un envoi déjà traité. Contrôles du service
 * déjà faits (contexte, session, disponibilité, clé, fichier) ; ici, sous le verrou : table d'envois,
 * quotas, création par Médias sous la seule exception joindredocument (Médias ≥ 4.4.18 la refuse à
 * tous pour un forum, essai S04).
 *
 * @param array $fichier  $_FILES['fichier']
 * @return array{id_document: int, raccourci: string}|string
 */
function tiptap_spip_forum_creer(array $fichier, int $id_auteur, string $envoi, float $attente = TIPTAP_SPIP_FORUM_VERROU_ENVOI) {
	$verrou = tiptap_spip_forum_verrou($id_auteur, $attente);
	if (!$verrou) {
		return _T('tiptap_spip:erreur_depot_occupe');
	}
	try {
		$envois = tiptap_spip_forum_envois($id_auteur);
		if (isset($envois[$envoi]) && sql_countsel('spip_documents', 'id_document=' . $envois[$envoi])) {
			return ['id_document' => $envois[$envoi], 'raccourci' => 'doc' . $envois[$envoi]];
		}
		$taille = (int) @filesize((string) $fichier['tmp_name']);
		if ($refus = tiptap_spip_forum_quota_depasse(tiptap_spip_forum_consommation($id_auteur, time()), $taille)) {
			return _T('tiptap_spip:' . $refus);
		}
		include_spip('inc/autoriser');
		$ajouter = charger_fonction('ajouter_documents', 'action');
		autoriser_exception('joindredocument', 'forum', -$id_auteur);
		try {
			// titrer : le titre ne doit pas porter l'aléa ; il est posé plus bas depuis le nom envoyé
			$ajoutes = $ajouter('new', [['tmp_name' => $fichier['tmp_name'], 'name' => tiptap_spip_forum_nom_aleatoire((string) $fichier['name']), 'titrer' => false]], 'forum', -$id_auteur, 'document');
		} finally {
			autoriser_exception('joindredocument', 'forum', -$id_auteur, false);
		}
		$id = reset($ajoutes);
		if (!is_numeric($id) || (int) $id <= 0) {
			return is_string($id) && $id !== '' ? $id : _T('tiptap_spip:erreur_depot_ajout');
		}
		$id = (int) $id;
		if (defined('_TITRER_DOCUMENTS') && _TITRER_DOCUMENTS && ($titrer = charger_fonction('titrer_document', 'inc', true))) {
			sql_updateq('spip_documents', ['titre' => $titrer((string) $fichier['name'])], 'id_document=' . $id);
		}
		$envois[$envoi] = $id;
		tiptap_spip_forum_envois($id_auteur, $envois);
		return ['id_document' => $id, 'raccourci' => 'doc' . $id];
	} finally {
		tiptap_spip_forum_liberer($verrou);
	}
}

/**
 * Rattache un document en attente à un message : liaison vu=oui, retrait de -id_auteur, statut
 * recalculé par Médias (objet_associer() ne le fait pas). Sous le verrou du membre.
 */
function tiptap_spip_forum_lier(int $id_document, int $id_forum, int $id_auteur): void {
	include_spip('action/editer_liens');
	include_spip('action/editer_document');
	objet_associer(['document' => $id_document], ['forum' => $id_forum], ['vu' => 'oui']);
	sql_delete('spip_documents_liens', ['id_document=' . $id_document, "objet='forum'", 'id_objet=' . (-$id_auteur)]);
	document_instituer($id_document);
}

/**
 * Rattache au message les documents en attente du membre que son texte désigne (reconnaissance
 * commune). Un document lié ailleurs n'est pas déplacé.
 *
 * @return ?int[]  documents rattachés ; null si le verrou n'est pas obtenu (la reprise s'en chargera)
 */
function tiptap_spip_forum_rattacher(int $id_forum, int $id_auteur, string $texte, float $attente): ?array {
	$designes = tiptap_spip_forum_documents($texte);
	if (!$designes) {
		return [];
	}
	$verrou = tiptap_spip_forum_verrou($id_auteur, $attente);
	if (!$verrou) {
		return null;
	}
	try {
		$ids = array_values(array_intersect($designes, tiptap_spip_forum_en_attente_ids($id_auteur)));
		foreach ($ids as $id_document) {
			tiptap_spip_forum_lier($id_document, $id_forum, $id_auteur);
		}
		return $ids;
	} finally {
		tiptap_spip_forum_liberer($verrou);
	}
}
