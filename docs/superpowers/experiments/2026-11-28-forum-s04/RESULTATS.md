# S04 et Q03 : cycle de vie des documents en attente et verrou par auteur

Essai jetable exécuté le 28 novembre 2026 en PHP 8.4 CLI, pour S04 et Q03 du
[suivi de sécurité](../../../diagnostics/2026-11-27-securite-depot-forum-discourse.md) et la
[proposition de dépôt en forum](../../specs/2026-11-27-depot-forum-public-design.md). Le script
([essai.php](essai.php)) n’est pas l’implémentation : il crée de **vrais documents par l’API Médias**
(`ajouter_documents`), en attente d’un membre fictif X (`forum` / `-X`), sous un verrou `flock` par
auteur, et rejoue les scénarios de [lancer.sh](lancer.sh).

| Site | Version | Base |
| --- | --- | --- |
| `/src/spip/v4.4.21` (répertoire mal nommé) | 4.4.23, Médias 4.4.13 | MySQL |
| `/src/jetables/v4.4.31` | 4.4.31, Médias 4.4.18 | SQLite |
| `/src/jetables/v5.0-dev` | 5.0-dev, Médias 5.0.1 | SQLite (phases `autoriser` et `natif` seulement) |

## Résultat

Le verrou `flock` par auteur, pris pour vérifier les quotas et créer le document, rend les quotas
exacts sous concurrence, sur SQLite comme sur MySQL ; il est libéré par le système si le processus
meurt, et son attente se borne. La revérification des liaisons sous ce verrou empêche le nettoyage de
supprimer un document rattaché entre sa sélection et sa suppression.

Deux constats changent la proposition :

- **Médias ≥ 4.4.18 (SPIP 4.4.31 et 5) refuse la création d’un document lié à un forum**, pour tout
  le monde : `ajouter_documents` vérifie désormais `autoriser('joindredocument', …)`, et cette
  autorisation est fausse pour `forum` (`documents_objets` ne contient que `spip_articles`,
  `autoriser_forum_modifier_dist` renvoie `false`, `autoriser('creer', 'document')` exige un
  rédacteur). Le service doit poser une `autoriser_exception('joindredocument', 'forum', -id_auteur)`
  limitée à l’appel. **La pièce jointe native du forum en est cassée** sur ces versions (ci-dessous).
- **Le plafond de « 2 transferts simultanés » n’est pas vérifiable par le serveur** : PHP reçoit le
  fichier entier avant que le code du plugin s’exécute. Le verrou sérialise le traitement ; le volume
  reçu reste borné par les limites PHP (`upload_max_filesize`, `post_max_size`) et le client envoie
  les fichiers un par un.

## Scénarios

Valeurs : quota de 10 documents en attente ; « pause » : 200 ms entre le comptage et la création,
pour élargir la fenêtre de course ; attente maximale du verrou : 10 s, sauf mention.

| Scénario | SQLite (4.4.31) | MySQL (4.4.23) | Attendu |
| --- | --- | --- | --- |
| A. 30 dépôts simultanés **sans verrou** | 28 créés, 2 refusés : 28 en attente | 30 créés : 30 en attente | Dépassement (référence) |
| B. 30 dépôts simultanés **avec verrou** | 10 créés, 20 refusés (quota) ; attente maximale 6,9 s | 10 créés, 20 refusés ; attente maximale 6,8 s | Exactement 10 |
| C. Même identifiant d’envoi, 5 requêtes simultanées, puis une sixième | 1 créé, 5 rejeux avec le même `id_document` ; 1 en attente | idem | Un seul document |
| D. Détenteur du verrou tué par `SIGKILL` | dépôt suivant créé, attente 0 ms | idem | Verrou libéré par le système |
| E. Détenteur qui garde le verrou 5 s, attente bornée à 2 s | refus « occupé » après 2 009 ms | après 2 015 ms | Refus, jamais de blocage indéfini |
| F. Nettoyage sélectionne D, le rattachement passe, puis le nettoyage supprime **sans revérifier** | D supprimé alors qu’il est rattaché au message | idem | Défaut reproduit (référence) |
| G. Même course **avec revérification** sous le verrou | D gardé, lié au message | idem | Document rattaché préservé |

Dans A, l’écriture non protégée de la table d’envois a aussi échoué (`rename()` concurrents, sur
MySQL) : sans verrou, l’idempotence ne tient pas non plus. Aucune erreur SQLite « database is
locked » n’est apparue, même sans verrou. Statut des documents créés en attente : **`prop`** sur les
deux sites (utile à S03). Chaque scénario part d’un état vide ; l’état final est vide sur les deux
sites (`cleanup`).

Les 6,9 s de B mesurent 30 requêtes sérialisées avec une pause artificielle de 200 ms chacune. Sans
pause, une création prend de l’ordre de 25 ms (SQLite) dans ces essais ; un membre dont le client
envoie un fichier à la fois n’attend en pratique que la fin de son propre envoi précédent.

## Pièce jointe native et `joindredocument`

Phase `autoriser` : `autoriser('joindredocument', 'forum', …)` pour un anonyme, un visiteur
(`6forum`), un rédacteur et un webmestre, sur un message existant et sur `-id_auteur`.

| Site | Tous les cas | Avec `autoriser_exception('joindredocument', 'forum', -X)` | Exception retirée |
| --- | --- | --- | --- |
| 4.4.23, 4.4.31, 5.0-dev | `false` | `true` | `false` |

L’autorisation est donc fausse partout ; ce qui change, c’est que Médias la vérifie dans
`ajouter_documents` depuis la 4.4.18 (ligne 287 en 4.4.31, 303 en 5.0-dev), et pas en 4.4.13.

Phase `natif` : `forum_insert_base()` par le membre X, avec `$_FILES['ajouter_document']` rempli
comme par le formulaire.

| Site | Message créé | Pièce jointe liée |
| --- | --- | --- |
| 4.4.23 (Médias 4.4.13) | oui | 1 |
| 4.4.31 (Médias 4.4.18) | oui | **0** |
| 5.0-dev (Médias 5.0.1) | oui | **0** |

Sur 4.4.31 et 5, la pièce jointe est abandonnée sans message (Médias renvoie une erreur que
`forum_insert_base()` ignore, et supprime le fichier copié). C’est une régression de SPIP,
indépendante du plugin, à confirmer sur un vrai POST et à signaler en amont ; elle concerne la recette
« champ natif inchangé » de la proposition.

## Constats pour la réalisation

- **Verrou.** `fopen(_DIR_TMP . …/auteur-<id>.lock, 'c')` puis `flock(LOCK_EX | LOCK_NB)` répété
  toutes les 20 ms jusqu’à une échéance : jamais d’attente bloquante. Ne jamais supprimer un fichier de
  verrou (un processus qui attend sur l’ancien inode ne verrait plus celui des autres). Le verrou ne
  dépend pas de la base ; il suppose un seul serveur web (le répertoire `tmp/` est local). Plusieurs
  frontaux demanderaient un verrou SQL (`GET_LOCK` sous MySQL) : hors périmètre.
- **Section critique courte.** Sous le verrou : lecture des envois, comptage, création par Médias,
  écriture de l’envoi. Aucun appel réseau. Le fichier est déjà reçu par PHP avant.
- **Idempotence.** Une table d’envois par auteur (`identifiant d’envoi → id_document`), fichier JSON
  de `_DIR_TMP` écrit par `rename()` sous le verrou, suffit sans table SQL. L’identifiant vient du
  client (32 caractères hexadécimaux) et n’a de sens que pour cet auteur. Le nettoyage retire les
  entrées dont le document n’existe plus.
- **Attente bornée et refus.** Un envoi qui n’obtient pas le verrou à temps est refusé avec un message
  « réessayer », sans document. Le rattachement en `post_edition` ne peut pas faire échouer le message :
  s’il n’obtient pas le verrou, il laisse les documents en attente et la reprise s’en charge.
- **Exception d’autorisation.** `autoriser_exception('joindredocument', 'forum', -id_auteur)` autour
  du seul appel à `ajouter_documents`, retirée dans un `finally`, après les contrôles du service
  (contexte signé, session, disponibilité, clé native, formats, quotas). Médias ne revérifie alors que
  `creer documentextension`, contourné par l’exception ; les formats actifs sont refusés en amont (Q02).

## Méthode

```bash
x=docs/superpowers/experiments/2026-11-28-forum-s04
$x/lancer.sh /src/jetables/v4.4.31    # SQLite
$x/lancer.sh /src/spip/v4.4.21        # MySQL (SPIP 4.4.23)
php8.4 $x/essai.php <site> autoriser
php8.4 $x/essai.php <site> natif      # crée puis supprime une rubrique, un article, un message et sa pièce jointe
```

`lancer.sh` lance les dépôts en parallèle (`&` puis `wait`), chacun dans son processus PHP, comme des
requêtes concurrentes. Le membre X (900001) n’a pas de ligne `spip_auteurs`. Le verrou et la table
d’envois sont dans `tmp/tts_s04/` du site, supprimés par `cleanup`.

## Portée de la preuve

Processus PHP CLI concurrents sur de vraies bases, avec l’API Médias réelle. Ne sont pas testés : un
vrai serveur web (PHP-FPM, `request_terminate_timeout`), plusieurs frontaux, un système de fichiers
réseau, le quota sur 24 heures et le plafond par minute (même mécanisme que B), ni le POST réel du
formulaire de forum pour la pièce jointe native.
