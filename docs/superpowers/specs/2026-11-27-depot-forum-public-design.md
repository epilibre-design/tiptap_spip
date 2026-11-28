# Insérer des documents dans le texte d’un forum public

Statut : proposition de spécifications **révisée** (S09 du
[suivi de sécurité](../../diagnostics/2026-11-27-securite-depot-forum-discourse.md)), après les
décisions de Gilles du 27 novembre 2026, puis des essais S02, Q05, S04, Q03 et S03 (27 et 28
novembre). Aucune implémentation dans cette livraison. Le
[durcissement de l’éditeur](2026-11-27-durcissement-editeur-design.md) (lot 1) est réalisé.

**Décisions de Gilles du 28 novembre 2026**, après les essais (détail dans « Travaux préalables au
plan ») :

1. Q05 : un raccourci cité dans un bloc de code est rattaché ou neutralisé comme les autres ;
2. Q01 : politique native de `IMG/` conservée, avec les deux mesures proposées (nom de fichier non
   devinable, purge des vignettes) ; dépôt indisponible, provisoirement, sur un site à
   `creer_htaccess=oui`. **Conséquence acceptée** : les fichiers déposés sont accessibles par leur
   adresse avant la modération du message ;
3. pas de plafond serveur de « 2 transferts simultanés », non vérifiable (Q03) ;
4. la régression de la pièce jointe native sur SPIP 4.4.31 et 5 est signalée en amont (S04).

## Ce que la révision change

| Point | Proposition initiale | Révision |
| --- | --- | --- |
| Contributeurs | Visiteurs anonymes et membres | **Membres connectés seulement** ; pour un anonyme, le dépôt est absent et le champ natif « Ajouter un document » inchangé |
| Appartenance | Registre SQL de brouillons, identifiant aléatoire signé par formulaire | **Documents en attente du membre**, liés en `forum` / `-id_auteur` ; ni nouvelle table ni identifiant de brouillon. Deux onglets du même membre partagent ses documents en attente |
| Quotas | Brouillon, session et IP, compteurs persistants | **Par membre**, calculés par requête sur ses documents ; plus de plafond par IP ni par session |
| Antispam | NoSPAM, piège à robots, verdict IP avant dépôt | Hors périmètre ; le contexte CVT signé lié à la session et la clé native de dépôt restent contrôlés |
| Aperçu (Q07) | Règle à écrire | Seuls les documents en attente du membre, sous `doc`, `img` ou `emb` |
| Rendu public | Autoriser `doc` dans le contexte `forum` | Autoriser `doc`, `img` et `emb`, avec un **filtre au rendu** sur tous les champs du contexte `forum` (texte, notes, titre, nom du site) et une **garde à l’inclusion** des modèles de document, qui neutralisent les documents étrangers au message ou, en prévisualisation, au membre ; texte enregistré non modifié |
| Compatibilité | SPIP 4.2, 4.4 et 5 | **SPIP 4.4.23 et 5** : la 2.0.0 relève la compatibilité minimale du plugin, plutôt que du code propre aux versions anciennes (décision de Gilles ; 4.4.23 établie par S02) |

Les autres choix de la proposition initiale sont conservés : envoi anticipé, rattachement au
nouveau message, distinction `vu=oui` / `vu=non`, configuration du forum comme référence,
confirmation native de l’aperçu, adaptation des boucles d’Escal.

## Livraison

Version majeure, cible **2.0.0** après la 1.6.0 (publiée d’abord en 2.0.0-beta), car la compatibilité minimale relevée est une rupture. Elle ajoute un contexte de services de
contribution, le rattachement au nouveau message, une tâche de nettoyage, des quotas par membre,
une règle d’aperçu propre au forum et la politique de rendu de `doc` dans les forums. Elle
n’ajoute ni table SQL ni réglage. Elle **relève la compatibilité du plugin à SPIP 4.4.23**
(`paquet.xml`, actuellement `[4.2.0;5.*]`). SPIP 4.4.21 n’offre que `_FORUM_INTERDIRE_MODELES`,
qui autorise tous les modèles ou aucun ; la politique par contexte existe en 4.4.23 ; 4.4.22 n’a
pas été vérifiée ([essai S02](../experiments/2026-11-27-forum-s02/RESULTATS.md)).

**L’invalidation d’une confirmation après modification du texte reste reportée** à une version
ultérieure. Comme en natif, après une modification, le membre doit cliquer de nouveau sur
« Prévisualiser » ; confirmer l’ancien aperçu publie le contenu de cet aperçu.

## Comportement demandé

Quand le formulaire de forum autorise les pièces jointes et que le contributeur est connecté,
Tiptap permet de **déposer un fichier dans le texte, créer son document SPIP et insérer
`<docN>`** à cet endroit. L’image apparaît dans l’éditeur, dans la prévisualisation puis dans le
message publié. Aucun réglage ni plugin supplémentaire n’est nécessaire.

Exemple : avec `formats_documents_forum = jpg, jpeg, png`, un membre écrit « Voici la photo »,
dépose `photo.jpg` après cette phrase et obtient `Voici la photo<doc123>` dans la source. Le
document 123 est créé pendant le dépôt et rattaché au **nouveau message** lors de sa création.

Le champ **Ajouter un document** conserve son fonctionnement : une pièce jointe séparée, présentée
parmi les vignettes du forum. Le dépôt dans Tiptap ne remplit, ne remplace et ne supprime pas
cette pièce jointe. Un même message peut contenir des images intégrées et une pièce jointe.

La limite native d’une pièce jointe ne concerne que ce champ. Plusieurs fichiers peuvent être
déposés dans le texte, chacun avec son document et son raccourci, dans l’ordre du dépôt, dans les
limites des quotas ci-dessous.

## Périmètre

Inclus : nouveaux sujets et réponses des forums publics, membres connectés (`id_auteur > 0`,
quel que soit leur statut), modes visuel et source, formulaires normaux ou AJAX. Les autres types
de documents suivent le même parcours si le forum les autorise ; l’image reste le cas de recette
prioritaire.

Exclus :

- **Anonymes.** Même sur un forum qui leur est ouvert, l’éditeur ne propose pas le dépôt et le
  service le refuse. Leur formulaire reste celui d’aujourd’hui.
- **Confidentialité des fichiers avant modération** (Q01). La fonctionnalité conserve la politique
  d’accès de `IMG/` ; un document en attente ou en modération n’est pas protégé par ce statut, et son
  fichier est accessible à qui connaît son adresse (conséquence acceptée par Gilles le 28/11). Deux
  mesures de réduction s’appliquent (section « Exposition des fichiers »).
- **Invalidation automatique de la confirmation** (voir Livraison).

## Disponibilité et autorisations

Le dépôt est disponible si toutes ces conditions sont réunies :

1. le contributeur est connecté ;
2. Tiptap public est actif et le formulaire de forum est équipé ;
3. le forum est accessible à ce membre pour ce support et ce parent (règles natives d’accès,
   d’abonnement et de modération) ;
4. `forum_documents_acceptes()` renvoie au moins un format ;
5. le plugin Médias est actif ;
6. la méta `creer_htaccess` ne vaut pas `oui` (exclusion provisoire de la 2.0.0, section
   « Exposition des fichiers »).

Le serveur calcule cette capacité depuis le contexte CVT réel et la revérifie **à chaque envoi et
à chaque aperçu**. La présence d’un champ HTML ne vaut pas autorisation. La configuration du forum
est la référence, y compris lorsque `tiptap_spip/coller_images = non` : cette option garde sa
portée sur les envois éditoriaux ; la documentation précise la distinction.

Aucun droit d’édition d’article ni de modification d’un message n’est exigé du membre. Le service
de contribution n’ouvre ni la recherche, ni les modèles arbitraires, ni les droits `modifier`,
`creer` ou `joindredocument` d’un autre objet. Ces autorisations ne sont pas élargies.

## Documents en attente

Le document est créé par l’API Médias (`ajouter_documents`), en mode `document`, avec ses
contrôles de type réel, de taille et de dimensions, et lié en **`forum` / `-id_auteur`**. Médias le
crée au statut `prop` ([essai S04](../experiments/2026-11-28-forum-s04/RESULTATS.md)).

Depuis Médias 4.4.15 (SPIP 4.4.31 et 5), `ajouter_documents` vérifie
`autoriser('joindredocument', 'forum', …)`, faux pour tout le monde sur un forum. Le service pose
donc `autoriser_exception('joindredocument', 'forum', -id_auteur)` autour du **seul** appel à
`ajouter_documents`, après tous ses propres contrôles, et la retire dans un `finally`. Aucune
autorisation n’est élargie au-delà de cet appel. La même vérification casse la **pièce jointe native**
du forum sur ces versions : le message est créé, la pièce jointe abandonnée sans message (essai S04,
régression de SPIP indépendante du plugin, [medias#5049](https://git.spip.net/spip/medias/-/work_items/5049)). C’est la
convention de la boîte « Documents » pour un objet nouveau, déjà utilisée par
`tiptap_spip_depot_id_lien()`. Cette liaison est la seule preuve d’appartenance ; un identifiant
reçu du navigateur n’en est jamais une.

Le rattachement natif ne s’applique pas : `medias_post_insertion` ne reprend les liaisons
`-id_auteur` que si `autoriser('joindredocument', 'forum', …)` est vrai, et
`autoriser_forum_modifier_dist` renvoie toujours `false` (lu dans SPIP 4.4.21). Le plugin fait donc
lui-même le rattachement. La pièce jointe native passe par un fichier temporaire de session
(`tmp_forum_document`), pas par `-id_auteur` : les deux mécanismes ne se mélangent pas.

Les documents en attente d’un membre forment **un seul ensemble**, commun à ses formulaires, ses
onglets et ses supports. L’isolation porte sur les membres : un membre n’insère, ne prévisualise
et ne rattache que ses propres documents en attente. Ne créer aucun faux message.

Chaque fichier reçoit un identifiant d’envoi stable : répéter une requête réussie renvoie le même
document au lieu d’en créer un second. Une requête interrompue après création peut laisser un
document en attente ; le nettoyage s’en charge.

## Quotas

Les contrôles sont obligatoires côté serveur, sans réglage. Les limites PHP et Médias par fichier
s’appliquent en plus.

| Portée, pour un membre | Valeur par défaut proposée |
| --- | --- |
| Documents en attente | 10 fichiers et 20 Mio (20 × 1024 × 1024 octets) |
| Documents créés sur 24 heures glissantes, en attente ou rattachés | 50 fichiers et 100 Mio |
| Créations acceptées sur une minute glissante | 10 |

Les quotas sont **calculés par requête**, sans table : documents liés en `forum` / `-id_auteur`,
plus ceux rattachés pendant la fenêtre aux messages du membre (`spip_forum.id_auteur`). Un document
retiré du texte reste en attente et compte jusqu’à son nettoyage. Publier ne remet pas le budget de
24 heures à zéro. Les octets comptés sont ceux du fichier reçu (`taille` du document), jamais un
nombre fourni par le navigateur.

La vérification et la création se font sous un **verrou par auteur** (`flock` non bloquant répété
sur un fichier de `_DIR_TMP`, attente bornée), pour que deux requêtes parallèles ne dépassent pas les
plafonds : sans verrou, 30 dépôts simultanés en créent 28 à 30 pour un plafond de 10 ; avec, exactement
10, sur SQLite comme sur MySQL ([essai S04](../experiments/2026-11-28-forum-s04/RESULTATS.md)). Un
envoi qui n’obtient pas le verrou dans le délai est refusé (« réessayer ») sans document. Un
dépassement refuse l’envoi sans créer de document ni copier dans `IMG/`, et le message dit s’il faut
attendre ou retirer des documents. Les fichiers temporaires reçus par PHP sont supprimés par la voie
normale.

Il n’y a **pas de plafond de transferts simultanés** côté serveur (la proposition en prévoyait 2) :
PHP reçoit le fichier entier avant que le plugin s’exécute, le plafond ne serait donc pas
vérifiable. Le verrou sérialise le traitement, le client envoie les fichiers un par un, et le volume
d’une requête reste borné par `upload_max_filesize` et `post_max_size`.

## Contrôles avant création

Avant toute création de document, le service vérifie, dans cet ordre :

1. le contexte CVT signé et lié à la session (`formulaire_action_args`, `formulaire_action_sign`) ;
2. la session : un membre connecté, le même que celui pour qui le contexte a été calculé ;
3. la disponibilité ci-dessus, recalculée ;
4. la **clé native de dépôt** `calculer_cle_action("ajouter-document-$objet-$id_objet")`, celle que
   le formulaire de forum vérifie pour sa pièce jointe ;
5. le fichier : un seul, envoi PHP complet, extension dans les formats du forum, type réel
   concordant pour les images (`tiptap_spip_controler_document()`, restreint aux formats du forum) ;
6. les quotas, sous verrou ;
7. la création par Médias, sous le même verrou et la seule exception `joindredocument` ci-dessus.

Le `verifier()` complet du forum n’est pas appelé pour téléverser un fichier : il exige un texte et
déclenche une prévisualisation. La validation du texte et la modération du **message** restent
celles du vrai cycle du forum, à sa soumission.

## Parcours dans l’éditeur

Le parcours de la [spécification des dépôts](../../specs/10-coller-images.md) s’applique :

1. Au survol d’un éditeur disponible, afficher « Déposer les fichiers » et l’effet de copie.
2. Au dépôt, contrôler chaque fichier contre les formats du forum et les limites annoncées par le
   serveur ; signaler les refus sans bloquer les autres fichiers.
3. Poser un marqueur par fichier à l’endroit du dépôt, puis envoyer les fichiers dans l’ordre par
   le service signé. La saisie reste possible et les marqueurs suivent le texte.
4. Après succès, remplacer chaque marqueur par `<docN>` et rendre l’aperçu. Un échec retire son
   marqueur, affiche l’erreur et ne laisse aucun raccourci.
5. Les boutons « Prévisualiser » et « Envoyer » attendent la fin des envois, puis reprennent
   l’action demandée. L’abandon des envois retire les marqueurs et conserve le texte.
6. À la création du message, les documents insérés sont rattachés au nouvel `id_forum`.

En mode visuel, la position est celle du dépôt (après le bloc dans un bloc de code ; après la
sélection si aucune position n’est trouvée). En mode source, insérer après la sélection. Un
glisser interne à l’éditeur ne déclenche jamais d’envoi (lot 1, O1).

Si le service charge encore, ne pas afficher d’invitation positive ; un dépôt signale qu’il faut
réessayer. S’il est indisponible, en particulier pour un anonyme, ne pas afficher de survol positif
et empêcher l’ouverture du fichier par le navigateur dans la zone de l’éditeur.

## Aperçu des modèles (Q07)

Dans le contexte de contribution, `previsu_modele` n’accepte que les modèles `doc`, `img` et `emb`
qui **désignent** (au sens de la reconnaissance commune, sans paramètre `id` ou `id_…`) un
**document en attente de ce membre**, et calcule le modèle sous la même garde à l’inclusion que le
rendu. Tout autre modèle, document existant ou identifiant
inexistant reçoit la **même réponse**, sans calcul du modèle : ni HTML, ni vignette, ni requête vers
le document. `autoriser('voir', 'document')` ne suffit pas : il renvoie `true` sans
`creer_htaccess=oui` (suivi, S02).

La même règle vaut quel que soit le chemin client : collage, retour du mode source, chargement
initial, appel direct du service.

La prévisualisation native du forum affiche les `<docN>` du membre selon la politique de rendu
ci-dessous ; le formulaire de confirmation n’a pas besoin d’un identifiant supplémentaire.

## Publication et rattachement

**Point d’intervention : `post_edition` (S02, fait).** Le rattachement doit lire le texte définitif, donc
intervenir après son enregistrement et avant la notification. `post_insertion` ne convient pas :
dans SPIP 4.4.23 comme dans les autres versions essayées, `forum_insert_base()` appelle `forum_inserer()`, qui déclenche ce pipeline, puis
seulement `revision_forum()` pour enregistrer le contenu, puis `$notifications()`
(`plugins-dist/forum/inc/forum_insert.php`, lignes 117, 128 et 155). Un candidat est
`post_edition` déclenché par `revision_forum()`, à distinguer d’une modification ultérieure du
message. S02 retient `post_edition` de `spip_forum`, limité à l’`id_forum` que `post_insertion`
vient de créer dans la même requête et au cas où le membre en session est l’auteur du message :
une modification ultérieure, par exemple de modération, ne rattache rien. L’[essai S02](../experiments/2026-11-27-forum-s02/RESULTATS.md)
le confirme sur 4.4.21, 4.4.23, 4.4.31 et 5.0-dev : texte vide en `post_insertion`, définitif en
`post_edition`, documents déjà liés à la notification. Le traitement est le suivant :

1. lire les modèles de document du texte effectivement enregistré avec la **reconnaissance
   commune** définie plus bas (Q05) ; un raccourci cité dans un bloc de code compte comme les
   autres ;
2. prendre le verrou de l’auteur (attente bornée ; s’il n’est pas obtenu, le message est créé et la
   reprise rattachera plus tard), puis garder ceux qui sont en attente pour l’auteur du message
   (`forum` / `-id_auteur`) ;
3. les lier au nouvel `id_forum` avec `vu=oui`, par `objet_associer`, puis supprimer leur liaison
   `-id_auteur` ;
4. synchroniser le statut des documents avec celui du message, notamment en modération a priori :
   `objet_associer()` ne le fait pas (un document rattaché à un message publié reste `prop`, S03) ;
   ne jamais les lier à l’article support ni au message parent.

Les documents en attente absents du texte restent en attente, pour un autre message ou pour le
nettoyage. Une confirmation répétée ne crée ni document ni lien supplémentaire. Si le message est
créé mais que le rattachement échoue, ses documents restent liés au membre : la tâche périodique
les reprend (« Reprise » ci-dessous), et le nettoyage ne les supprime pas avant 48 heures.

**Cycle de vie (S04).** Un document créé par le service est dans l’un de ces états :

| État | Liaisons | Entrée | Sortie |
| --- | --- | --- | --- |
| En attente | exactement `forum` / `-id_auteur` | création par le service | rattachement, reprise ou nettoyage |
| Rattaché | `forum` / `id_forum` (`vu=oui`), plus de `-id_auteur` | rattachement ou reprise | règles natives du message |
| Supprimé | aucune | nettoyage | — |

Invariants, vérifiés par l’[essai S04](../experiments/2026-11-28-forum-s04/RESULTATS.md) sur SQLite et
MySQL :

1. toute transition d’un document en attente du membre X (création, rattachement, reprise,
   nettoyage) a lieu **sous le verrou de X** ;
2. le rattachement et la reprise ne déplacent que des documents qui n’ont que la liaison
   `-id_auteur` au moment où ils la prennent ;
3. le nettoyage **revérifie sous le verrou** que le document n’a toujours que cette liaison ; sans
   cela, un document rattaché entre sa sélection et sa suppression est supprimé (reproduit) ;
4. un même identifiant d’envoi donne toujours le même document : la correspondance est écrite sous
   le verrou dans un fichier par auteur de `_DIR_TMP` (5 rejeux simultanés : un seul document) ;
5. un processus tué libère le verrou (constaté) ; aucune attente n’est indéfinie.

**Reprise.** Si le rattachement n’a pas eu lieu (verrou non obtenu dans le délai, panne entre la
création du message et le rattachement), les documents restent en attente et le message les affiche
littéraux. La tâche périodique les reprend : pour chaque document en attente de X, s’il existe un
message de X créé après le document et dont le texte le désigne (reconnaissance commune), elle le
rattache au plus ancien de ces messages, sous le verrou, avec les mêmes règles que le rattachement.
Une confirmation répétée ne crée ni document ni lien supplémentaire.

## Reconnaissance commune des modèles de document (Q05)

L’aperçu, le rattachement et le filtre reconnaissent **les mêmes raccourcis**, par une seule
fonction du plugin : les occurrences `doc`, `img` et `emb` que le collecteur de SPIP
(`Spip\Texte\Collecteur\Modeles`) trouve dans le **texte brut**. Le collecteur décide seul : aucun
test plus étroit que lui (`<doc 123>`, tabulation, retour à la ligne et majuscules sont des modèles).
Un `<imgN>` du membre prévisualisé est donc aussi rattaché, puis rendu.

Une occurrence **désigne** le document N seulement si N est numérique et si aucun paramètre n’a pour
clé `id` ou `id_…` : `inclure_modele()` fusionne les paramètres après l’identifiant, et
`<doc1|id=3>` affiche le document 3 ([essai Q05](../experiments/2026-11-27-forum-s02/RESULTATS.md)).
Une occurrence qui ne désigne rien n’est ni prévisualisée, ni rattachée, ni rendue.

Le texte n’est **pas** masqué avant lecture : `propre()`, `typo()` et les plugins ne protègent pas les
mêmes blocs (`typo()` ne protège pas `<cadre>`, `propre()` transforme les accents graves en code), et
un masquage propre au plugin laissait passer un `<cadre><docN></cadre>` dans un titre (Q05). Un
raccourci cité dans un bloc de code est donc traité comme les autres : rattaché s’il est en attente
pour l’auteur, neutralisé sinon ; le rendu l’affiche de toute façon tel quel. **Décision de Gilles
du 28/11** : elle remplace la règle « raccourcis en code ignorés ».

## Rendu public de `doc` dans les forums

SPIP 4.4 et 5 appliquent la politique des modèles **au rendu**, par le traitement `TEXTE` de la
table `forums` : `interdit_html()` et `neutraliser_modeles_publics(…, 'forum')` en 4.4.23,
`propre(…, ['contexte_public' => 'forum'])` en 4.4.31 et 5. La prévisualisation native passe par le
même traitement (`inclure_previsu()` → `appliquer_traitement_champ()`). Par défaut, `<docN>` y
reste littéral ([essai de rendu](../experiments/2026-11-27-forum-doc/RESULTATS.md)).

Le plugin autorise `doc`, `img` et `emb` dans le contexte `forum` par le pipeline
`modeles_publics_autorises`, sans constante à poser. Cette liste ne connaît que le contexte, pas le
document : seule, elle permettrait à n’importe quel contributeur, anonyme compris, d’afficher un
document du site par son numéro. Elle vaut aussi pour le **titre** et le **nom du site** d’un
message, que `typo()` traite dans le même contexte et dont il calcule les modèles (Q05). Le plugin
ajoute donc deux protections (décision de Gilles, 27/11, complétée le 28/11), qui n’acceptent que les
documents :

- **dans un message enregistré** : liés à ce message ;
- **dans la prévisualisation native**, où le message n’a pas encore d’`id_forum` : en attente du
  membre en session.

**Filtre au rendu.** Il enveloppe **chaque traitement de la table `forums` du contexte `forum`** :
`TEXTE`, `NOTES`, `TITRE` et `NOM_SITE`, reconnus à leur forme commune à 4.4.23, 4.4.31 et 5
(`interdit_html(%s)` passé à `propre()` ou `typo()`). Il se place autour de `interdit_html()`, juste
avant `propre()` ou `typo()` : en 4.4.23, `interdit_html()` retire les U+200B, ce qui recollait
`<doc`U+200B`N>` après un filtre placé plus tôt (Q05). Avec la reconnaissance commune, il neutralise
toute occurrence qui ne désigne pas un document permis, en insérant U+200B après `<`, la technique de
`neutraliser_modeles_publics()` en 4.4.23 ; un nettoyage autour du traitement rend la marque en
`&lt;`, y compris dans un bloc de code. Le raccourci s’affiche tel qu’il a été écrit.

**Garde à l’inclusion.** Un filtre sur le texte ne voit pas toujours ce que verra le collecteur : un
bloc vide disparaît à l’échappement et recolle le raccourci (`<do<html></html>cN>`, constaté sur les
trois versions). Pendant le traitement d’un champ de forum, entre le filtre et le nettoyage, le
pipeline `recuperer_fond` contrôle donc **chaque modèle de document calculé**, à toute profondeur
(titre ou descriptif d’un document qui contiendrait `<docN>`) : `id` et `id_document` de son contexte
doivent désigner des documents permis, sinon son rendu est remplacé par le raccourci littéral. La
garde est posée pour tout champ, même sans raccourci visible. C’est elle qui garantit la règle ; le
filtre donne l’affichage exact et évite le calcul.

Ces points couvrent la prévisualisation native et le message publié, ainsi que les anciens messages
et ceux des anonymes. Le texte enregistré n’est pas modifié : il n’y a pas de neutralisation à
l’enregistrement. Un ancien message qui cite un document non lié à lui l’affiche comme texte, comme
le fait déjà SPIP 4.4 par défaut.

**Vérifié par l’[essai S02](../experiments/2026-11-27-forum-s02/RESULTATS.md)** sur 4.4.23, 4.4.31
et 5.0-dev, avec les deux formes du traitement natif, et par les 34 cas de Q05 (variantes, paramètres,
liens, notes, blocs, U+200B, blocs vides, documents imbriqués). Conditions de réalisation :

- le pipeline `pre_boucle` ajoute `id_forum` à la sélection des boucles `forums` : sinon la ligne
  ne contient que `texte` et le filtre neutralise tout ;
- le traitement passe `isset($SP) ? ($Pile[$SP] ?? []) : null` : la ligne de la boucle, ou `null`
  dans `appliquer_traitement_champ()`, c’est-à-dire la prévisualisation ;
- forum **affecte** ces traitements dans `declarer_tables_interfaces` : le pipeline du plugin doit
  passer après. `paquet.xml` déclare `utilise nom="forum"` : `plugin_trier()`, commun à 4.4 et 5,
  classe alors le plugin après forum à l’activation ; à constater à la recette sur SPIP 5, où
  `tiptap_spip` est aujourd’hui chargé avant `forum`.

Le filtre ne requête les liaisons que pour un texte contenant `<doc`, `<img` ou `<emb`, la garde que
lorsqu’un modèle de document est calculé. Sur un fil de 200 messages, le filtre du 27/11 restait dans
la variation entre rendus (essai S02) ; la mesure est à refaire avec l’implémentation.

Hors de ces protections : `[texte->docN]` est un lien natif vers le fichier d’un document, résolu par
SPIP pour tout document et tout message, avant comme après ce lot. Il ne rend pas le document mais
révèle son adresse : cela relève de Q01 et S03.

Conséquence de la règle, **voulue** (Gilles, 27/11) : un document rattaché à un message n’est plus
en attente. Le citer dans un autre message le laisse littéral, même pour son auteur.

Les autres modèles autorisés par le site et l’interdiction des modèles dangereux sont conservés.
Les traitements `safehtml` restent actifs. Le rendu des messages enregistrés ne disparaît pas si le
dépôt ou Tiptap public est ensuite désactivé, tant que le plugin reste actif.

## Nettoyage

Une tâche périodique, horaire, traite par auteur et sous son verrou les documents liés **seulement**
en `forum` / `-id_auteur` :

1. elle **reprend** ceux qu’un message de l’auteur désigne (voir « Reprise ») ;
2. elle **supprime**, par l’API Médias, ceux dont la date `maj` a plus de **48 heures**, après avoir
   revérifié leurs liaisons sous le verrou (S04) ; la tâche n’a pas de session, et
   `action_supprimer_document_dist()` exige `autoriser('supprimer', 'document')` : exception limitée
   au document supprimé, comme pour la création (S03) ;
3. elle retire de la table d’envois de l’auteur les entrées dont le document n’existe plus.

Elle ne supprime jamais un document lié ailleurs, une pièce jointe native ou un document migré, ni
un fichier de verrou : un processus qui attend sur l’ancien fichier ne verrait plus le verrou des
autres.

Si des documents ont été nettoyés alors que leur raccourci est encore dans un texte en cours, le
texte est conservé ; à la publication, ces raccourcis ne sont pas rattachés et sont neutralisés
comme les autres.

## Exposition des fichiers (S03, Q01)

Mesuré sur Apache avec les `.htaccess` de SPIP, en visiteur anonyme
([essai S03](../experiments/2026-11-28-forum-s03/RESULTATS.md)) :

- **par défaut** (`creer_htaccess` absent ou `non`), tout fichier déposé est servi dès l’envoi, en
  attente, en modération ou refusé, à une adresse qui reprend le nom du fichier envoyé, donc
  devinable ;
- **avec `creer_htaccess=oui`**, l’accès direct est refusé, mais l’autorisation de voir un document
  de forum ne regarde que l’existence du message, pas son statut : l’adresse signée d’un document de
  message proposé ou refusé est générée pour tout visiteur, et vaut sans expiration pour quiconque la
  connaît ;
- **les vignettes réduites** (`local/cache-vignettes/`) ne sont protégées dans aucun mode et
  survivent à la suppression du document ;
- **avec `creer_htaccess=oui`, le membre ne voit pas sa propre image en attente** dans la
  prévisualisation (aucune adresse générée pour un document lié en `-id_auteur`, même à son auteur).

La proposition garde la politique native (Q01) : un fichier déposé est accessible par son adresse
dès l’envoi, avant la modération du message, conséquence acceptée par Gilles (28/11). Deux mesures
de réduction, sans nouvelle politique d’accès, sont **retenues** :

1. **nom de fichier non devinable** : le service passe à Médias un nom suffixé d’un aléa
   (`photo-3f9c1a7e.png` pour `photo.png`) ; le titre n’est pas concerné ;
2. **purge des vignettes** : le nettoyage, et la suppression d’un document de forum, effacent aussi
   ses réductions de `local/cache-vignettes/` (même nom de base, suffixe de hachage).

Le fonctionnement sur un site à `creer_htaccess=oui` (Accès restreint) est **hors de la 2.0.0**
(décision de Gilles, provisoire) : l’aperçu du membre y demanderait d’autoriser, pour lui seul, la vue
de ses documents en attente, ce qui fabriquerait une adresse signée valable pour tous. Le dépôt y est
indisponible (condition 6 de « Disponibilité »), le champ natif reste inchangé, et la documentation
le signale.

## Formats

Les extensions effectives du forum, y compris `*`, priment sur le type MIME du navigateur et sur la
liste de Tiptap. Un PNG est refusé si seul `jpg` est autorisé. Ces formats sont recoupés avec ceux
que Médias accepte, avec la normalisation de SPIP (`.jpeg` vers `.jpg`) et les limites PHP et
Médias. Le client ne peut pas élargir la liste.

Décisions de Gilles pour Q02 (28/11), appliquées par le service de contribution :

- **Formats actifs refusés** : SVG, HTML (`html`, `htm`, `xhtml`), XML et JavaScript ne sont jamais
  acceptés d’un membre, même si le forum les autorise et que `safehtml` est actif.
- **`*` borné** : `*` désigne les types envoyables du site (`spip_types_documents`, `upload='oui'`),
  moins ces formats actifs ; il n’ajoute jamais un type que Médias refuse. La liste exacte des
  extensions refusées est fixée dans le plan, avec ses tests.
- **Type réel de toute image** : le contrôle porte sur **toutes les images que Médias reconnaît**,
  pas seulement sur PNG, JPEG, GIF et WebP. Avant Médias, le service lit le type réel par la
  fonction même que Médias appelle avant de renommer (`renseigner_taille_dimension_image()` :
  métadonnées de l’extension ou de son média, donc `spip_getimagesize()`, puis pipeline
  `renseigner_document` ; types `gif`, `jpg`, `png`, `psd`, `bmp`, `tif`, `webp`, `swf`, `svg`…).
  `getimagesize()` seul ne suffit pas : il ignore le SVG, que `spip_getimagesize()` reconnaît, et un
  SVG nommé `image.bmp` serait accepté puis enregistré en `.svg` (relecture de Codex, reproduit sur
  4.4.23, 4.4.31 et 5). Si ce type existe, il doit être égal à l’extension corrigée (`corriger_extension()`),
  y compris pour un fichier déposable seulement comme document. Sinon le fichier est refusé : Médias
  le renommerait selon son type réel et contournerait les formats du forum (audit S02). Le contrôle
  actuel du plugin (`tiptap_spip_controler_document()`) ne couvre que les quatre types de
  `TIPTAP_SPIP_IMAGES_TYPES` : un vrai TIFF nommé `image.bmp` y passe (reproduit par Codex).
- **Borne de pixels** : toute image reconnue ainsi, de plus de **40 mégapixels** (largeur × hauteur
  lues sur le fichier reçu), est refusée avant Médias, sans réglage, qu’elle soit déposée comme image
  ou comme document. Les constantes `_IMG_MAX_WIDTH`, `_IMG_MAX_HEIGHT` et `_IMG_MAX_SIZE` du site
  s’appliquent en plus et peuvent être plus strictes.

## Pièces jointes et vignettes du squelette

Les documents intégrés sont liés avec `vu=oui`, la pièce jointe séparée avec `vu=non`. Un squelette
qui liste les documents non intégrés les affiche correctement. Le champ natif n’est pas renseigné
et aucun document n’est dupliqué.

**Escal 5.6.0** liste les documents avec `{id_forum}` sans filtre `vu`, dans `forumSite-sujet.html`
et `inclusions/inc-forum_article.html` : une image intégrée y apparaîtrait aussi en vignette.
Adapter ces boucles avec `{vu=non}` par une surcharge du site ou une évolution d’Escal, sans
modifier les fichiers installés ni masquer par CSS. Cette adaptation fait partie de la livraison du
site, pas du plugin.

## Intégration dans Tiptap SPIP

Réutiliser `DepotFichiers`, `Envois`, les marqueurs, la file CVT et la soumission retenue, avec les
événements `document-recu`, `document-insere` et `document-erreur`.

Ajouter au formulaire de services un **contexte de contribution** distinct du contexte éditorial
`objet/id_objet/champ`. Ses arguments signés identifient le support (`objet`, `id_objet`), le parent
éventuel et le champ. Le support et le parent ne sont jamais une cible de rattachement. Dans ce
contexte, seules les opérations `deposer_document` et `previsu_modele` (règle Q07) sont permises.
Le formulaire `forum` est déclaré par le pipeline `tiptap_spip_contextes`, sans recopier
`formulaires/forum.html`, et seulement pour un membre connecté.

Garder les API compatibles SPIP 4.4.23 et 5 (`lire_config()`), sans réécrire les règles d’accès,
de validation ou de modération du forum. L’intégration ne dépend pas d’Escal.

## Critères de recette

| Niveau | Vérification |
| --- | --- |
| PHP | Capacité : anonyme refusé ; membre accepté sur un forum ouvert ; forum fermé, sur abonnement non satisfait, sans format ou sans Médias refusé ; aucun droit d’édition exigé |
| PHP | Contexte signé, session et clé native vérifiés à l’envoi et à l’aperçu ; jeton falsifié, expiré ou d’un autre membre refusé ; déconnexion après ouverture du formulaire refusée |
| PHP | Type réel, extension, taille et dimensions ; un PNG ne contourne pas un forum limité à JPG ; un vrai TIFF ou un SVG nommé `.bmp` refusé, comme toute image dont le type réel diffère de l’extension ; SVG, HTML, XML et JS refusés même autorisés par le forum ; `*` limité aux types envoyables ; image de plus de 40 mégapixels refusée avant Médias, déposée comme image ou comme document |
| PHP | Quotas par membre : 10 fichiers / 20 Mio en attente, 50 / 100 Mio sur 24 h, 10 par minute ; 30 requêtes parallèles : exactement 10 créations, les autres refusées avant copie dans `IMG/` ; verrou non obtenu dans le délai : refus « réessayer » ; rejeu simultané d’un même envoi : un seul document |
| PHP | Création sous `autoriser_exception('joindredocument', 'forum', -id_auteur)` limitée à l’appel : exception retirée après succès comme après erreur ; aucune autre création ou liaison autorisée pendant ou après |
| PHP | Aperçu : document en attente du membre accordé ; document d’un autre membre, document existant, identifiant inexistant et autre modèle refusés avec la même réponse, sans calcul ; avec et sans `creer_htaccess` |
| PHP | Rattachement : seuls les `<docN>`, `<imgN>` et `<embN>` du texte enregistré qui désignent un document en attente pour l’auteur, liés en `vu=oui` au nouvel `id_forum`, y compris cités en code ; paramètre `id` ou `id_…` non rattaché ; document d’un autre membre non rattaché ; confirmation répétée sans effet |
| PHP | Filtre au rendu : dans la prévisualisation native, raccourci d’un document qui n’est pas en attente du membre affiché tel quel, sans calcul du modèle ; dans un message, raccourci d’un document non lié à ce message, anonyme compris, affiché tel quel ; mêmes règles pour le titre, les notes et le nom du site ; documents liés rendus ; texte enregistré inchangé |
| PHP | Garde à l’inclusion : blocs vides qui recollent un raccourci (`<do<html></html>cN>`), U+200B, document permis dont le titre contient `<docN>` : aucun document non permis calculé ni affiché, avec et sans le filtre sur le texte |
| PHP | Reconnaissance commune : les 34 cas de l’essai Q05 rejoués en tests (`<doc 123>`, tabulation, retour à la ligne, majuscules, paramètres, `id=` et `id_document=`, liens, notes, `<multi>`, blocs de code, accents graves, plus de 8 000 caractères) ; mêmes résultats pour l’aperçu, le rattachement et le filtre |
| PHP | Nettoyage concurrent d’un rattachement : document rattaché jamais supprimé ; rattachement et envoi répétés sans effet ; reprise : message créé sans rattachement (verrou occupé, panne simulée), documents rattachés par la tâche au plus ancien message de l’auteur qui les désigne |
| PHP | Nettoyage à 48 heures des seuls documents liés en `forum` / `-id_auteur` ; documents rattachés, liés ailleurs et pièces jointes natives préservés ; suppression sous exception limitée au document |
| HTTP | Mesures de S03 : adresse du fichier non dérivable du nom envoyé ; après nettoyage, fichier et vignettes réduites en 404, sur Apache sans `creer_htaccess` |
| PHP | `creer_htaccess=oui` : dépôt indisponible, envoi et aperçu refusés, éditeur sans dépôt, champ natif inchangé |
| Vitest | Contexte de contribution : dépôt visuel et source, marqueurs, ordre, refus isolé, soumission retenue ; éditeur sans dépôt pour un anonyme, sans survol positif |
| Playwright | Membre : dépôt JPG dans un nouveau sujet, `<docN>` et aperçu, prévisualisation puis confirmation ; liaison au seul nouvel `id_forum` |
| Playwright | Même parcours en réponse, en mode source et avec soumission AJAX ; forum sur abonnement |
| Playwright | Anonyme sur un forum ouvert : pas de dépôt dans l’éditeur, pièce jointe native inchangée |
| Playwright | Modération a priori : message et documents dans l’état attendu, aucun rattachement à l’article |
| Playwright | Plusieurs images et pièce jointe native : images dans le texte, pièce jointe en vignette, sans double affichage sur Escal adapté |
| Playwright | Nouvelle image après prévisualisation ; confirmation de l’ancien aperçu : documents absents de son texte non rattachés, nettoyables |
| Playwright | Deux onglets du même membre : un document de l’un est utilisable dans l’autre ; un autre membre ne peut ni l’afficher ni le rattacher |
| Playwright | `<docN>` rendu dans l’éditeur, la prévisualisation et le message, sans `phpbb-to-spip` ; `<docN>` d’un document public étranger neutralisé dans la prévisualisation native comme dans le message |
| Régression | Champ natif et vignettes existantes, messages migrés, envois éditoriaux, collage et coexistence avec Crayons ; sur 4.4.31 et 5, la pièce jointe native est déjà abandonnée par SPIP (essai S04) : constater le comportement natif avant et après activation, sans l’imputer au plugin |

Exécuter les parcours sous Chromium, Firefox et WebKit, sur SPIP 4.4.23, 4.4.31 et 5. La recette du site
Escal vérifie sujets, réponses, distinction `vu` et pièces jointes indépendantes.

## Travaux préalables au plan

- **S02** : fait ([résultats](../experiments/2026-11-27-forum-s02/RESULTATS.md)) : filtre, rattachement,
  ordre des plugins (lecture), coût, audit Médias. Reste à constater l’ordre sur SPIP 5 à la recette.
- **Q05** : fait le 28/11 ([résultats](../experiments/2026-11-27-forum-s02/RESULTATS.md#q05--reconnaissance-commune-contournements-et-garde-à-linclusion-2811)).
  Cinq contournements du prototype trouvés et corrigés (titre et nom du site, paramètre `id`, U+200B
  en 4.4.23, bloc vide, `<cadre>` en titre) ; reconnaissance sur le texte brut, quatre champs
  filtrés, garde à l’inclusion. Un raccourci en code est rattaché ou neutralisé comme les autres
  (décision de Gilles, 28/11).
- **S04** : fait le 28/11 ([résultats](../experiments/2026-11-28-forum-s04/RESULTATS.md)) : états,
  invariants, idempotence par table d’envois, revérification sous verrou, reprise par la tâche
  périodique. Constats : exception `joindredocument` nécessaire sur 4.4.31 et 5 ; pièce jointe native
  cassée sur ces versions.
- **Q02** : tranchée (formats actifs refusés, `*` borné, 40 mégapixels) ; liste exacte des
  extensions refusées à fixer dans le plan.
- **Q03** : fait le 28/11 (même essai) : `flock` non bloquant à attente bornée, identique sur SQLite
  et MySQL, libéré à la mort du processus ; un seul serveur web supposé ; plafond de transferts
  simultanés retiré (non vérifiable côté serveur).
- **S03** : fait le 28/11 ([résultats](../experiments/2026-11-28-forum-s03/RESULTATS.md)) : fichiers
  publics par défaut à une adresse devinable ; avec `creer_htaccess=oui`, adresse signée générée pour
  tous dès que le message existe, aperçu du membre sans image ; vignettes jamais protégées.
  **Q01 tranchée** (28/11) : politique native conservée, fichiers accessibles avant modération,
  nom non devinable et purge des vignettes, dépôt indisponible avec `creer_htaccess=oui`.

## Documentation à mettre à jour lors de la réalisation

- [Images et documents](../../site/utiliser/images-documents.md) : insertion dans le texte des
  forums pour les membres, différence avec « Ajouter un document ».
- [Configuration](../../site/configurer.md) : disponibilité selon le forum, membres seulement,
  portée de `coller_images` ; fichiers déposés accessibles par adresse dès l’envoi, avant
  modération, comme toute pièce jointe de SPIP ; dépôt indisponible sur un site à
  `creer_htaccess=oui` (S03).
- [Spécification des dépôts](../../specs/10-coller-images.md) : contexte de contribution, documents
  en attente du membre, règle d’aperçu.
- Documentation d’intégration du site : filtrage `{vu=non}` des vignettes.
- Chaînes d’interface dans les langues maintenues du plugin.
