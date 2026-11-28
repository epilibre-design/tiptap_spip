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
 * recalculé par Médias (objet_associer() ne le fait pas). Sous le verrou du membre. La liaison
 * d'attente n'est retirée qu'une fois la liaison au message lue en base : sinon le document, lié à
 * rien, échapperait à la reprise et au nettoyage. objet_associer() rend 0 aussi pour un lien déjà
 * présent : la base seule décide.
 *
 * @return bool  liaison au message confirmée
 */
function tiptap_spip_forum_lier(int $id_document, int $id_forum, int $id_auteur): bool {
	include_spip('action/editer_liens');
	include_spip('action/editer_document');
	objet_associer(['document' => $id_document], ['forum' => $id_forum], ['vu' => 'oui']);
	if (!sql_countsel('spip_documents_liens', ['id_document=' . $id_document, "objet='forum'", 'id_objet=' . $id_forum])) {
		return false;
	}
	sql_delete('spip_documents_liens', ['id_document=' . $id_document, "objet='forum'", 'id_objet=' . (-$id_auteur)]);
	document_instituer($id_document);
	return true;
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
		$rattaches = [];
		foreach (array_intersect($designes, tiptap_spip_forum_en_attente_ids($id_auteur)) as $id_document) {
			if (tiptap_spip_forum_lier($id_document, $id_forum, $id_auteur)) {
				$rattaches[] = $id_document;
			}
		}
		return $rattaches;
	} finally {
		tiptap_spip_forum_liberer($verrou);
	}
}

/** Document en attente supprimé après 48 heures sans modification (maj). */
const TIPTAP_SPIP_FORUM_ATTENTE_DUREE = 48 * 3600;

/**
 * Suppression par Médias, sous une exception limitée au document : la tâche n'a pas de session, et
 * action_supprimer_document_dist() exige autoriser('supprimer', 'document') (essai S03).
 */
function tiptap_spip_forum_supprimer(int $id_document): bool {
	include_spip('inc/autoriser');
	$supprimer = charger_fonction('supprimer_document', 'action');
	autoriser_exception('supprimer', 'document', $id_document);
	try {
		return (bool) $supprimer($id_document);
	} finally {
		autoriser_exception('supprimer', 'document', $id_document, false);
	}
}

/**
 * Fichiers dérivés d'un document de forum supprimé, que Médias laisse en place (essai S03, relecture
 * de Codex) : réductions de local/cache-vignettes/ (même nom de base suivi d'un hachage), et, après
 * une rotation native (X-<aléa>-r90.png), l'original X-<aléa>.png gardé pour les rotations suivantes
 * et ses autres variantes tournées. Seuls les fichiers nommés par le service sont concernés : leur
 * aléa rend la racine unique. Comparaison par préfixe, sans motif glob (le nom vient du membre).
 *
 * @return int  fichiers supprimés
 */
function tiptap_spip_forum_purger_vignettes(string $fichier): int {
	if (!preg_match('/^(.*-[0-9a-f]{16})(?:-r(?:90|180|270))?$/', pathinfo($fichier, PATHINFO_FILENAME), $m)) {
		return 0;
	}
	$racine = $m[1];
	$n = 0;
	$cache = _DIR_VAR . 'cache-vignettes/';
	$dossiers = [$cache];
	foreach (@scandir($cache) ?: [] as $sous) {
		if ($sous[0] !== '.' && is_dir($cache . $sous)) {
			$dossiers[] = $cache . $sous . '/';
		}
	}
	foreach ($dossiers as $dossier) {
		foreach (@scandir($dossier) ?: [] as $nom) {
			if (str_starts_with($nom, $racine . '-') && is_file($dossier . $nom) && @unlink($dossier . $nom)) {
				$n++;
			}
		}
	}
	// original et variantes tournées, dans le dossier du document, s'ils ne servent à aucun document
	$extension = pathinfo($fichier, PATHINFO_EXTENSION);
	$dossier = pathinfo($fichier, PATHINFO_DIRNAME);
	$prefixe = ($dossier === '.' || $dossier === '' ? '' : $dossier . '/') . $racine;
	foreach (['', '-r90', '-r180', '-r270'] as $variante) {
		$relatif = $prefixe . $variante . ($extension !== '' ? '.' . $extension : '');
		$chemin = get_spip_doc($relatif);
		if (is_file($chemin) && !sql_countsel('spip_documents', 'fichier=' . sql_quote($relatif)) && @unlink($chemin)) {
			$n++;
		}
	}
	return $n;
}

/** @return int[] membres qui ont des documents en attente ou une table d'envois */
function tiptap_spip_forum_auteurs_a_entretenir(): array {
	$ids = array_map(static fn ($l) => -(int) $l['id_objet'], sql_allfetsel('DISTINCT id_objet', 'spip_documents_liens', ["objet='forum'", 'id_objet<0']));
	foreach (glob(tiptap_spip_forum_dossier() . 'envois-*.json') ?: [] as $fichier) {
		if (preg_match('/envois-(\d+)\.json$/', $fichier, $m)) {
			$ids[] = (int) $m[1];
		}
	}
	return array_values(array_unique(array_filter($ids, static fn ($id) => $id > 0)));
}

/**
 * Entretien d'un membre, sous son verrou : reprise des documents qu'un de ses messages désigne
 * (rattachés au plus ancien message créé après eux), suppression de ceux restés plus de 48 heures
 * sans modification, puis épuration de la table d'envois.
 *
 * @return ?array{repris: int[], supprimes: int[]}  null si le verrou n'est pas obtenu
 */
function tiptap_spip_forum_entretenir(int $id_auteur, int $maintenant): ?array {
	$verrou = tiptap_spip_forum_verrou($id_auteur, TIPTAP_SPIP_FORUM_VERROU_RATTACHEMENT);
	if (!$verrou) {
		return null;
	}
	try {
		$repris = [];
		$supprimes = [];
		$attente = tiptap_spip_forum_en_attente($id_auteur);
		if ($attente) {
			$premier = min(array_column($attente, 'date'));
			$messages = sql_allfetsel('id_forum, texte, date_heure', 'spip_forum', ['id_auteur=' . $id_auteur, 'date_heure>=' . sql_quote($premier)], '', 'date_heure, id_forum');
			foreach ($attente as $id_document => $d) {
				foreach ($messages as $m) {
					if ($m['date_heure'] >= $d['date'] && in_array($id_document, tiptap_spip_forum_documents((string) $m['texte']), true)) {
						// échec : le document reste en attente, repris à la prochaine passe
						if (tiptap_spip_forum_lier($id_document, (int) $m['id_forum'], $id_auteur)) {
							$repris[] = $id_document;
						}
						continue 2;
					}
				}
			}
			// liaisons relues sous le verrou : un document rattaché depuis la sélection n'est plus là
			$limite = date('Y-m-d H:i:s', $maintenant - TIPTAP_SPIP_FORUM_ATTENTE_DUREE);
			foreach (tiptap_spip_forum_en_attente($id_auteur) as $id_document => $d) {
				if ($d['maj'] < $limite && tiptap_spip_forum_supprimer($id_document)) {
					$supprimes[] = $id_document;
				}
			}
		}
		$envois = tiptap_spip_forum_envois($id_auteur);
		if ($envois) {
			$existants = array_map('intval', array_column(sql_allfetsel('id_document', 'spip_documents', sql_in('id_document', array_values($envois))), 'id_document'));
			$gardes = array_filter($envois, static fn ($id) => in_array($id, $existants, true));
			if (count($gardes) !== count($envois)) {
				tiptap_spip_forum_envois($id_auteur, $gardes);
			}
		}
		return ['repris' => $repris, 'supprimes' => $supprimes];
	} finally {
		tiptap_spip_forum_liberer($verrou);
	}
}
