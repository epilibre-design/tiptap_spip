# Sécurité du dépôt de documents dans les forums et comparaison avec Discourse

Date de l’étude : **27 novembre 2026**. Contribution initiale : **Codex**. Relecture partielle
(S01) et volet éditeur : **Claude**, voir [Éditeur : apports de l’extension tiptap-upload](#éditeur--apports-de-lextension-tiptap-upload).
Statut : **étude documentaire réalisée ; relecture contradictoire et essais de sécurité à faire**.

Discourse sécurise une chaîne complète : réception du fichier, traitement, stockage,
référencement dans le message, téléchargement et nettoyage. Le glisser-déposer n’est que
l’une des entrées de cette chaîne. Ses principes sont utiles à Tiptap SPIP, avec deux
différences déterminantes : Discourse exige une connexion pour envoyer un fichier et sa
fonction de fichiers privés dépend d’une configuration spécifique. Le futur dépôt anonyme
de SPIP et la confidentialité des fichiers dans `IMG/` demandent donc une analyse propre.

Ce suivi complète la [proposition de dépôt dans les forums publics][L01], sans la valider
ni modifier ses choix. Il sert de point de reprise commun à Gilles, Claude et Codex.

## Périmètre et preuves

- Dépôt local étudié : `tiptap-spip`, HEAD
  `d3b4d390fc9d04b9f62306b6f3016c2be71cd856`, version `1.6.0` dans `paquet.xml`.
  Compatibilité déclarée : SPIP `4.2.0` à `5.*` ; elle ne prouve pas à elle seule la
  sécurité du futur service sur chacune de ces versions.
- Référence de code : [dépôt local Discourse][D00], dans `/src/discourse`, au commit
  **`60189ae603ed13dfaebecd851770424d95152c5b`**, daté du 27 novembre 2026.
  Le clone est propre et son HEAD correspond à la révision étudiée lors de la mise à jour
  des références. Les liens de code et de tests ci-dessous utilisent les fichiers locaux,
  avec un numéro de ligne lorsque pertinent. Pour poursuivre l’étude, lire ce dépôt
  directement plutôt que le code sur GitHub. Avant une nouvelle contribution, vérifier
  la révision avec `git -C /src/discourse rev-parse HEAD` et consigner tout changement.
- Méthode : lecture du code local, parcours du graphe existant puis vérification des
  fichiers, lecture du code Discourse et de ses tests, consultation des avis de sécurité
  des mainteneurs. Les tests Discourse ont été **lus, pas exécutés**.
- Aucun changement fonctionnel, aucun test offensif contre un site en ligne, aucun
  envoi de document effectué pour cette étude. Les essais SPIP antérieurs sont décrits
  dans leur [compte rendu de rendu][L02] ; leur portée reste celle de ce compte rendu.

Dans ce document, **constat** désigne un comportement lu dans les sources ;
**à vérifier** une propriété qui nécessite encore une lecture complémentaire ou un essai ;
les **pistes pour SPIP** ne constituent pas des décisions approuvées.

## Parcours du fichier dans Discourse

```mermaid
flowchart TD
    A[Déposer, coller ou sélectionner un fichier] --> B[Compositeur et Uppy]
    B --> C[Contrôles client et marqueur dans le texte]
    C --> D[POST uploads.json avec session et jeton CSRF]
    C --> E[Variante S3 directe avec enregistrement temporaire]
    D --> F[UploadCreator et UploadValidator]
    E --> G[Finalisation liée au compte et vérifications serveur]
    G --> F
    F --> H[Stockage et réponse avec référence upload]
    H --> I[Remplacement du marqueur par le média ou le lien]
    I --> J[Références du brouillon puis du message]
    J --> K[Accès public ou contrôle des fichiers privés]
    H --> L[Nettoyage différé des fichiers sans référence]
```

Les deux transports ont des garanties et des limites différentes ; notamment, les très
gros fichiers S3 ne passent pas tous par une inspection locale complète. [D01], [D16], [D17]

### Réception et interaction dans l’éditeur

**Constats.** Le compositeur utilise Uppy, avec `DropTarget` sur la zone de l’éditeur.
Le collage et le sélecteur alimentent aussi cette orchestration. `validateUploadedFile`
filtre les fichiers côté navigateur ; `simultaneous_uploads` borne le nombre de fichiers
du lot dans `onBeforeUpload`. Sa valeur par défaut est **15**. Cette vérification JavaScript
ne démontre pas une limite de concurrence côté serveur. [D02], [D06]

Chaque transfert a un marqueur, une progression, un succès et une annulation. Le marqueur
est remplacé par le Markdown issu de la réponse serveur. Dans l’éditeur ProseMirror,
le marqueur de document n’est pas sérialisé ; sa suppression par l’utilisateur déclenche
l’annulation du transfert, et ses duplications sont éliminées. Annuler côté navigateur
ne suffit cependant pas à garantir qu’un transfert déjà reçu sera supprimé du serveur.
Les tests système couvrent les dépôts multiples, les lots mixtes et l’annulation. [D02], [D03], [T03]

**Constats complémentaires (Claude).** L’éditeur ProseMirror ajoute quatre garde-fous :

- **Déplacement interne.** Un glisser parti de l’éditeur (`view.dragging`) est arrêté avant
  la zone Uppy englobante. Le commentaire du code indique que le navigateur expose aussi le
  contenu déplacé comme fichier, qui serait sinon envoyé une seconde fois. [D21]
- **Collage.** Un collage qui porte `text/plain` n’est pas envoyé comme fichier. [D02]
- **Marqueur.** Il ne peut pas être recréé depuis du HTML (`parseDOM: []`), et son insertion
  est exclue de l’historique (`addToHistory: false`). [D03]
- **Images `data:`.** Elles ne sont jamais sérialisées telles quelles : elles deviennent
  `[image]` ou sont envoyées comme fichiers. [D22]

*Hypothèse de lecture, non essayée :* le remplacement du marqueur après succès entre dans
l’historique. [D23] Un Ctrl+Z pourrait donc ramener un marqueur sans transfert, dont l’aperçu
`blob:` est déjà libéré et qui n’est pas sérialisé. Les marqueurs de Tiptap SPIP sont des
décorations hors du document, ce qui les met à l’abri de ce cas.

**Piste pour SPIP.** Conserver `DepotFichiers` et `Envois`, avec un marqueur par fichier et
un raccourci `<docN>` issu du serveur. Une annulation tardive doit laisser un document
traçable et nettoyable. La limite de concurrence publique doit être imposée côté PHP,
même lorsqu’une requête contourne l’interface.

### Session et protection des requêtes

**Constats.** `UploadsController` impose `requires_login` aux envois ; les exceptions
concernent la consultation des fichiers. Le premier test de création attend **403** sans
connexion. Le transport XHR transmet `X-CSRF-Token` et récupère un jeton si nécessaire.
Le contrôleur active la protection contre la falsification des requêtes, avec une
exception pour `show`. [D01], [D02], [T01]

**Limite de transposition.** Cela ne fournit pas un modèle prêt à l’emploi pour un forum
SPIP ouvert aux anonymes. Un jeton CSRF ou un contexte CVT signé prouve l’origine ou
l’intégrité attendue de la requête ; il ne démontre ni l’absence de robot, ni le respect
d’un quota, ni le droit de réutiliser un document d’un autre brouillon.

**Piste pour SPIP.** Garder une capacité publique distincte des services éditoriaux,
liée à la session, au support, au parent, au champ et au brouillon. Refaire les contrôles
à l’envoi, à l’aperçu et à la confirmation. La proposition locale prévoit déjà ce modèle
et le passage par les contrôles natifs et NoSPAM avant création. [L01]

### Débit et coût des traitements

**Constats.** L’entrée `create` applique un `RateLimiter` par utilisateur avant la création.
`max_uploads_per_minute` vaut **10** par défaut. Le limiteur s’appuie sur Redis et un script
Lua ; il exempte normalement les membres du staff, sauf paramétrage contraire. Les étapes
S3 ont leurs propres limiteurs. Ce contrôle de fréquence ne prouve pas un budget global
d’octets par IP, par brouillon ou par jour. [D01], [D06], [D07], [D16]

L’[avis du 15 mars 2024][A01] relie explicitement l’absence de limite sur `POST /uploads`
au risque de déni de service, car la création et le traitement des médias consomment des
ressources. Il recommande aussi de borner les tailles et les mégapixels.

**Piste pour SPIP.** Les plafonds de la proposition locale sont une adaptation au dépôt
public anonyme, pas des valeurs reprises de Discourse : **10 fichiers / 20 Mio par
brouillon**, **50 fichiers / 100 Mio par session sur 24 h**, deux transferts simultanés,
compteurs de tentatives et plafonds IP. Leur réservation atomique et leur résistance aux
sessions renouvelées restent à démontrer. Une limite PHP appliquée après réception ne
protège pas à elle seule la bande passante ni les fichiers temporaires : les limites du
serveur HTTP et de PHP font aussi partie de la recette. [L01]

Les plafonds par session et par IP ne constituent pas un plafond de stockage global face
à plusieurs adresses. La réserve de disque, le coût des transformations et la capacité
du nettoyage doivent entrer dans l’analyse de charge du service public.

### Validation et transformation des fichiers

**Constats.** `UploadValidator` contrôle les extensions autorisées et les tailles, avec
des règles particulières selon l’usage et les privilèges. `authorized_extensions` accepte
le joker `*` ; les exceptions staff et messages privés empêchent d’interpréter la liste
par défaut comme une garantie universelle. Les valeurs par défaut sont **10 240 Kio**
pour les images et les autres pièces jointes, et **40 mégapixels** pour les images.
Une image peut être réduite avant la validation finale de sa taille : ces 10 Mio ne sont
donc pas un plafond universel du corps HTTP initial. [D04], [D05], [D06]

`UploadCreator` examine les images avec FastImage, vérifie leurs dimensions, corrige leur
extension d’après le type détecté, puis applique les transformations pertinentes :
orientation, conversion, optimisation ou réduction. Un test vérifie qu’un PNG nommé
`.bin` devient un PNG reconnu. Pour les documents ordinaires, les sources étudiées ne
démontrent pas une reconnaissance exhaustive du contenu de chaque format. [D04], [T02]

Le cas **SVG** bénéficie d’un traitement spécifique : suppression des DTD et références
d’entités, liste d’éléments autorisés, suppression des attributs commençant par `on`,
et suppression des références externes dans `use`. Ce nettoyage ne dispense pas de
protéger l’accès direct au SVG. [D04], [T02] Le SVG figure dans la valeur par défaut
d’`authorized_extensions` (`jpg|jpeg|png|gif|heic|heif|webp|avif|svg|jxl`) : Discourse
l’accepte donc d’emblée, puis s’appuie sur ce nettoyage et sur le téléchargement forcé. [D06], [D08], [D09]

**Pistes pour SPIP.**

- Distinguer le MIME déclaré par le navigateur, l’extension normalisée, le type réellement
  reconnu et le résultat des API Médias. Les contrôles client ne sont pas une preuve.
- Le PHP local recoupe déjà `finfo` et l’extension pour les images de sa liste blanche.
  Pour les autres documents, il vérifie l’extension puis délègue à Médias : il reste à
  établir précisément les garanties de cette délégation sur chaque version. [L03]
- Conserver la règle du forum : un PNG ne doit pas être accepté dans un contexte réservé
  au JPG au motif que Discourse sait corriger une extension.
- Examiner spécialement SVG, HTML/XML, PDF, archives et images animées. Ne pas qualifier
  une extension autorisée de fichier inoffensif. Vérifier les limites de pixels et de
  temps/mémoire avant les traitements coûteux.
- Aucun antivirus général ni suppression universelle des métadonnées EXIF n’est établi
  par ce parcours de sources. Ces garanties exigeraient une preuve et un périmètre propres.

### Stockage et téléchargement

**Constats.** Discourse distingue les formats qu’il peut accepter de ceux qu’il sert
directement dans le navigateur. `FileHelper.inline_safe_files` inclut notamment les images
hors SVG, les PDF et certains médias. Le contrôleur local force les autres téléchargements
en pièce jointe et ajoute une CSP `sandbox;`. Le stockage S3 emploie aussi une politique
de `Content-Disposition` et formate le nom de fichier. [D01], [D08], [D10]

La configuration nginx de référence sert certaines images directement, sans Rails,
et impose `Content-Disposition: attachment` aux SVG. Les en-têtes du contrôleur ne
s’appliquent donc pas automatiquement à tous les chemins statiques. [D09]

L’[avis du 28 janvier 2026 sur HTML/XML dans S3][A02] montre l’importance de cette couche :
des scripts pouvaient s’exécuter sur le domaine S3/CDN. L’avis distingue ce domaine de
celui du forum et de ses identifiants de session.

**Piste pour SPIP.** Tester le fichier par son URL physique dans `IMG/`, ainsi que ses
vignettes et éventuelles URL CDN. Vérifier le type HTTP, la disposition, l’absence
d’exécution PHP et le comportement des contenus actifs. L’assainissement du texte du
forum avec `safehtml` ne protège pas une navigation directe vers le fichier déposé.
Toute garantie nécessitant une configuration d’hébergement doit être explicitée.

### Confidentialité avant et après publication

**Constats.** `secure_uploads` est **désactivé par défaut**. La documentation de la fonction
décrit un stockage S3 avec accès privé et URL présignées après autorisation. Le code tient
compte du contexte du message, notamment des catégories restreintes et messages privés,
avec des exceptions pour les ressources publiques comme les avatars. [D06], [D11], [D20]

Lorsque cette option est active, un envoi de type `composer` peut être sécurisé avant
l’existence du message. Après référencement, `access_control_post_id` sert de point de
contrôle ; `UploadGuardian` vérifie la visibilité du message. **Nuance :** sans message de
contrôle, `check_secure_upload_permission` exige seulement un utilisateur connecté ; il
ne compare pas son identité à celle de l’envoyeur. Ce chemin ne démontre donc pas une
isolation des brouillons par propriétaire équivalente à celle proposée pour SPIP. [D11], [D12], [D12b]

Un hash ou un identifiant de fichier ne remplace pas ce contrôle d’accès. Discourse
désactive la déduplication ordinaire lorsque `secure_uploads` est actif et emploie un
identifiant aléatoire distinct de l’empreinte du contenu pour éviter des confusions de
droits entre fichiers identiques. [D04]

**Écart central pour SPIP.** La proposition assume la politique native de `IMG/` et
reconnaît qu’un document en attente n’est pas confidentiel par ce seul statut. L’essai
local montre aussi qu’un document non lié peut être rendu. Il faut distinguer : [L01], [L02]

1. **Appartenance** : qui peut insérer, prévisualiser et rattacher le document ?
2. **Modération** : quand le message et ses documents sont-ils publiés ou refusés ?
3. **Confidentialité du fichier** : qui peut obtenir ses octets par URL directe ?

Le registre de brouillon répond au premier besoin ; le statut ne répond pas à lui seul
au troisième. Une quarantaine hors accès public avec téléchargement contrôlé serait
une évolution de périmètre à arbitrer, pas une propriété déjà acquise du lot proposé.

### Référencement, brouillons et nettoyage

**Constats.** Les références de fichiers sont enregistrées dans `UploadReference`.
La sauvegarde d’un `Draft` crée ses propres références. Les messages retrouvent les
fichiers depuis les URL de leur HTML rendu, avec des vérifications de forme et de domaine ;
ce n’est pas une simple recherche de tout identifiant numérique dans le texte. [D13], [D14]

La tâche `CleanUpUploads`, planifiée chaque heure avec une temporisation interne,
exclut notamment les fichiers encore référencés et certains fichiers privés associés à
un message de contrôle. Le délai de grâce par défaut est **48 heures**, calculé ici sur
la création du fichier. La proposition SPIP prévoit **48 heures sans activité du
brouillon** : même valeur, mais règle différente. Un fichier référencé par un brouillon
Discourse n’est pas supprimé simplement parce qu’il a plus de 48 heures. [D06], [D15], [L01]

**Piste pour SPIP.** Établir les liens uniquement avec le nouveau `id_forum`, depuis les
modèles réellement présents dans le texte finalement enregistré et appartenant au
brouillon. Protéger la course entre confirmation, fin d’envoi et nettoyage. Une panne
après création du message doit permettre de reprendre le rattachement sans recréer le
message ni supprimer ses documents. La déduplication par contenu n’équivaut pas à
l’idempotence d’un envoi et ne doit pas créer de droits entre brouillons. [L01]

### Envois directs S3 et changement de contexte

**Constats.** Le transport direct utilise `ExternalUploadStub`. La finalisation recherche
le transfert avec son identifiant **et son créateur**, vérifie le préfixe de stockage,
limite les métadonnées acceptées, puis vérifie la taille réellement stockée. Une différence
de taille peut déclencher un blocage temporaire. Le checksum est comparé lors du
téléchargement local lorsqu’il est disponible. Au-delà du seuil de téléchargement local
de **100 Mio**, le parcours comporte une branche sans inspection complète des octets
par le serveur applicatif. [D16], [D17]

Quand des octets ont été téléchargés et validés localement, `UploadCreator` stocke ces
octets, au lieu de promouvoir aveuglément l’objet distant encore modifiable. Le test
correspondant traite cette substitution entre contrôle et stockage. [D04], [T01]

L’[avis du 30 juin 2026][A03] porte sur le détournement des envois multipart vers le
stockage des sauvegardes. Dans la révision étudiée, `store_for_upload_type` vérifie
explicitement les droits administrateur et la configuration avant cet usage. [D17]

Le déplacement d’un sujet ou le changement des droits d’une catégorie oblige aussi à
recalculer les droits de ses fichiers. `TopicUploadSecurityManager` traite ces transitions.
L’[avis du 22 septembre 2026][A04] documente une fuite après restriction d’une catégorie
auparavant publique, y compris pour des sujets supprimés. [D18]

**Piste pour SPIP.** Le premier lot n’a pas besoin de S3 direct. Retenir cependant deux
invariants : stocker les octets contrôlés, et choisir la destination exclusivement depuis
le contexte autorisé par le serveur. La recette doit également couvrir le passage d’un
message publié à un état refusé ou supprimé, avec les limites connues de `IMG/`.

## Comparaison avec l’état du dépôt

La colonne « prévu » décrit la proposition, **pas une implémentation livrée**.

| Protection | Code local actuel | Proposition forum public | Conclusion de l’étude |
| --- | --- | --- | --- |
| Autorisation | Services soumis à `modifier` / `creer`, puis `joindredocument` ; contexte CVT signé | Capacité publique dédiée, session et brouillon | Séparation nécessaire ; ne pas ouvrir les services génériques aux anonymes |
| Validation au POST | `verifier()` refait les droits ; un fichier PHP valide attendu | Recontrôle du contexte natif, formats et antispam | Conserver le contrôle serveur même avec un jeton valide |
| Type de fichier | `finfo` pour les images de la liste blanche ; autres documents par extension puis Médias | Types, tailles et dimensions contrôlés par les API Médias | Démontrer les garanties réelles de Médias, surtout hors images |
| Débit et quotas | Pas de compteurs publics dédiés dans le service étudié | Plafonds brouillon/session/IP, concurrence et réservations atomiques | Plus spécifique que le limiteur Discourse ; tests de concurrence indispensables |
| Documents en attente | Objet existant ou liaison `-id_auteur` pour le nouveau | Registre persistant par brouillon ; pas de faux forum | Empêcher consommation et aperçu depuis un autre brouillon |
| Confidentialité | Politique d’accès native aux documents du site | Même politique ; aucune promesse supérieure avant modération | Le statut en attente ne protège pas l’URL physique |
| Rattachement | API `ajouter_documents` liée à l’objet édité | Nouveau message seulement, documents du texte confirmé, `vu=oui` | Ne pas confondre support du forum, parent et message créé |
| Abandon et reprise | Orchestration client et erreurs par fichier | Idempotence, reprise, nettoyage à 48 h d’inactivité | Prouver les transitions et l’exclusion des fichiers déjà liés |
| Rendu et fichiers actifs | Insertion `<docN>` et rendu SPIP | Prévisualisation limitée, conservation de `safehtml` | Contrôler aussi les réponses HTTP et URL statiques |

Sources locales : [service CVT][L04], [contrôle et ajout des fichiers][L03],
[interception du dépôt][L05], [orchestration des envois][L06], [spécification existante][L07]
et [proposition forum][L01]. Le survol local annonce actuellement le dépôt avant que
`deposer()` vérifie sa disponibilité ; l’ajustement d’interface figure déjà dans la proposition.

## Éditeur : apports de l’extension tiptap-upload

Contribution de Claude. [tiptap-upload][U00] est une extension Tiptap 3 de référence,
écrite le 27 novembre 2026 à partir de la lecture de Discourse. Elle n’est **pas** une
dépendance de Tiptap SPIP. Elle gère le glisser-déposer et le collage d’images, un marqueur
par envoi et une liste blanche des `src` d’image. Ses 15 tests Vitest sous jsdom ont été
**exécutés** et passent (commit `ce0b8cb`, Tiptap 3.35.1). Ils simulent les événements
`drop` et `paste` : rien n’a été essayé dans un vrai navigateur. Son [README][U06] détaille
les protections et ce qui reste à la charge du serveur.

Tiptap SPIP (révision étudiée, Tiptap 3.31.4) couvre déjà une bonne part du même terrain :

- arbitrage du presse-papiers (plus fin que celui de tiptap-upload) ;
- marqueurs exclus du document, de la sérialisation et de l’historique ;
- abandon par `AbortController` ;
- bascule de mode refusée pendant un envoi.

**À ne pas reprendre.** Le marqueur de tiptap-upload est un nœud du document. Il lui faut des
compensations : suppression des doublons et des orphelins, remplacement hors historique. [U01]
Les décorations de Tiptap SPIP les rendent inutiles, car rien n’entre dans le document,
le copier-coller ou l’historique. [L09] Le choix de la spécification 10 §3 reste préférable.

`SafeImage` ne s’applique pas tel quel non plus : les images de Tiptap SPIP sont des
modèles `<docN>`, pas des nœuds `img`. La validation client de tiptap-upload n’apporte rien
non plus : `trierDepot` reprend déjà les règles de Médias, de façon plus précise. Rien dans
tiptap-upload ne concerne le serveur (S02 à S07).

**Opportunités** (constats de lecture du code de Tiptap SPIP, sans essai) :

| ID | Constat | Piste | Référence tiptap-upload |
| --- | --- | --- | --- |
| O1 | `DepotFichiers` écoute en capture sur la zone d’édition. Tout glisser dont les types contiennent `Files` y est pris (`preventDefault`, `stopPropagation`) avant ProseMirror. [L08] La spécification 10 §8 suppose qu’un déplacement interne ne porte pas de fichier. Or, selon Discourse, le navigateur peut exposer comme fichier un contenu glissé depuis l’éditeur. [D21] *Correction (Claude, après Codex) : les aperçus avec images existent déjà lorsque `ui.previews` est fourni, voir la vérification ci-dessous.* | Avec des aperçus contenant des `<img>`, un déplacement interne risque d’être bloqué et le fichier renvoyé : doublon, quota anonyme consommé. Ignorer le glisser si `editor.view.dragging` est défini, dans `onSurvol` comme dans `onDepot`. | Garde `moved \|\| view.dragging` [U01b] et test associé [U05] |
| O2 | L’attribut `model` des nœuds de modèle est lu tel quel depuis le JSON de `data-tts-model` du HTML collé. [L10] `serializeModel` recompose `<nomID\|…>` à partir des champs quand `source` ne correspond pas. [L12] Ni le nom ni les paramètres ne sont revalidés. Un HTML copié depuis une page tierce peut ainsi glisser dans le texte SPIP un modèle choisi par cette page, y compris un `<docN>` étranger au brouillon. | Dans `parseHTML`, ajouter un `getAttrs` qui repasse `model.source` dans `parseModel` et rejette le nœud en cas d’échec ou de forme différente. C’est une hygiène côté client : le serveur doit toujours refuser un document hors brouillon (Q05, famille « Isolation »). | Contrôle de `src` à la lecture et au rendu [U03], [U04] et test du contenu JSON [U05b] |
| O3 | Le raccourci renvoyé par le serveur est inséré sans contrôle de forme : `` `<${resultat.raccourci}>` ``. [L11] Avec une réponse malformée, `parseModel` renvoie `null` ; ce qui suit est à vérifier. | Exiger `^doc\d+$` avant l’insertion, et traiter le cas contraire comme un échec d’envoi. C’est une question de robustesse plus que de sécurité, puisque la réponse vient du même serveur. | Contrôle de l’URL renvoyée [U02] |
| O4 | Discourse annule un transfert quand le marqueur est supprimé. [D03] Dans Tiptap SPIP, le marqueur visuel est une décoration que l’on ne peut pas supprimer. Les seules annulations sont globales : « Enregistrer sans attendre » ou la destruction de l’éditeur. | Un bouton d’annulation par marqueur, branché sur `controleur.abort()`. Il interrompt le transfert, mais le document peut déjà exister côté serveur (voir plus haut). À arbitrer avec les règles de quota de la proposition. [L01] | `cancel(uploadId)` [U01c] |

Les tests de tiptap-upload appellent les fonctions du plugin à travers sa `PluginKey`, avec
des événements simulés. [U05] Ce schéma peut servir aux tests Vitest de O1 à O3. Il ne
remplace pas l’essai navigateur de S08 : la présence de `Files` lors d’un glisser interne
dépend du navigateur.

### Vérification complémentaire de O2 par Codex

L’[essai de collage HTML](../superpowers/experiments/2026-11-27-model-html/RESULTATS.md)
du 27 novembre 2026 reproduit trois comportements sur le véritable éditeur Tiptap sous
jsdom, avec un événement `paste` simulé et sans serveur :

- Un modèle cohérent portant `<doc999999>` entre dans le texte sérialisé.
- Un modèle dont `source` vaut `<doc1>` mais dont `id` vaut `999999` est sérialisé
  en `<doc999999>` : les champs JSON prennent le pas sur la source incohérente.
- `data-tts-model="null"` est accepté à l’import, puis provoque une erreur de sérialisation.

O2 est donc reproduit au niveau du client. L’identifiant est fictif : cet essai ne prouve
ni l’accès à un document existant ni un contournement d’autorisation côté serveur.
Le futur `getAttrs` devra vérifier le type de la valeur JSON, la syntaxe de sa source et
la cohérence de ses champs. En revanche, `parseModel('<doc999999>')` accepte cette source
valide : il ne peut pas vérifier l’appartenance au brouillon. Ce dernier contrôle reste
un prérequis serveur P0, même avec des utilisateurs authentifiés.

Pour O1, les aperçus avec images sont déjà possibles lorsque `ui.previews` est fourni :
[`modelView`](../../prive/javascript/tiptap_spip/src/nodeviews/views.js:29) insère la réponse
de prévisualisation, et les [extensions](../../prive/javascript/tiptap_spip/src/editor/extensions.js:792)
activent cette vue. L’essai navigateur doit donc couvrir cette configuration actuelle,
sans attendre une évolution future. La présence effective de `Files` reste à vérifier.

**Complément de Claude (lecture, non essayé de bout en bout).** Quand `ui.previews` est
fourni, le modèle injecté par O2 est aussi transmis au serveur. `modelView` demande son aperçu
par `ModelPreviews.get`, qui appelle l’opération `previsu_modele` avec la source collée.
[`cache.js`](../../prive/javascript/tiptap_spip/src/services/cache.js:29) Un simple collage
suffit donc à demander au service l’aperçu d’un `<docN>` arbitraire. Son calcul effectif
dépend des contrôles serveur. L’opération
`previsu_modele` doit vérifier la visibilité du document pour l’utilisateur ou le brouillon
courant : c’est le cas « aperçu depuis un autre brouillon » de la comparaison et de la
famille « Isolation ». Le `getAttrs` de S11 réduit cette surface sans la fermer : un
`<doc123>` tapé en mode source devrait conduire au même appel une fois le texte converti
en mode visuel (à vérifier).

**Vérification de Codex.** L’[essai complémentaire des aperçus](../superpowers/experiments/2026-11-27-model-html/RESULTATS.md#demandes-de-prévisualisation)
confirme sous jsdom l’appel à `previsu_modele` pour le collage HTML, le passage source →
visuel et le chargement initial d’un texte contenant `<docN>`. Il utilise le véritable
`modelView`, le cache `ModelPreviews` et le pont `TextareaBridge`, mais un service simulé.
Cela prouve la demande côté client, sans démontrer un calcul PHP ou une divulgation.

Le [service CVT](../../formulaires/tiptap_spip.php:26) contrôle déjà le droit d’utiliser les
services pour le champ et l’objet. Sa branche [`previsu_modele`](../../formulaires/tiptap_spip.php:66)
vérifie ensuite la forme du raccourci et l’existence du modèle. Le
[calcul d’aperçu](../../formulaires/tiptap_spip.php:148) ne contient pas de vérification
explicite du droit de voir le document référencé ; les éventuelles règles du rendu SPIP
et des surcharges restent à auditer. Il faut donc distinguer l’autorisation du service
de celle du document demandé, avant de conclure à une vulnérabilité du serveur.

Rattacher ce contrôle à **S02 (P0)** et ses scénarios à **S07** : accès autorisé/refusé,
document d’un autre brouillon ou utilisateur, document public existant, modification des
droits après ouverture du formulaire, et appel direct du service. Le refus doit intervenir
avant le calcul du modèle. La restriction des dépôts aux comptes authentifiés ne suffit
pas à régler ce contrôle de consultation.

**Complément de Claude (lecture du PHP).** Le même formulaire applique déjà ce contrôle
ailleurs. `tiptap_spip_titre_lien` ne renvoie le titre et l’URL d’un objet que si
`autoriser('voir', $objet, $id)` est vrai ([ligne 180](../../formulaires/tiptap_spip.php:180)).
La recherche filtre ses résultats de la même façon ([ligne 255](../../formulaires/tiptap_spip.php:255)).
`previsu_modele` est la seule opération de lecture du fichier qui s’en dispense.
~~Le correctif de S02 peut donc reprendre ce précédent interne.~~ *Correction (Claude, après
Codex) : ce précédent vaut pour des objets comme les articles, pas pour les documents.
`autoriser('voir', 'document', …)` décrit l’accès aux fichiers de `IMG/` et répond `true`
sans `creer_htaccess=oui` (voir la limite ci-dessous). Avec `creer_htaccess=oui` et sans
option `htaccess`, il renvoie même `false` aux rédacteurs et administrateurs, y compris
pour leurs propres documents.* Une autre difficulté demeure :
il faut relier le nom du modèle à un objet. `doc`, `img` et `emb` désignent un document,
mais un modèle de squelette peut prendre un identifiant d’un autre type, ou aucun.
L’inventaire des modèles exposés (Q02 ou S02) doit dire quel contrôle s’applique à chacun,
ou refuser l’aperçu d’un modèle sans règle connue.

**Limite vérifiée par Codex dans Médias.** Le précédent interne ne suffit pas à définir
la protection : dans les trois copies locales, `autoriser_document_voir_dist()` retourne
immédiatement `true` si `creer_htaccess` est absent ou différent de `oui`. Cette branche
ne vérifie ni l’existence du document, ni son statut, ni son rattachement.

| Source locale lue | Fonction native |
| --- | --- |
| SPIP 4.2.16 | [`medias_autoriser.php:273`](/src/jetables/v4.2.16/plugins-dist/medias/medias_autoriser.php:273) |
| SPIP 4.4.31 | [`medias_autoriser.php:327`](/src/jetables/v4.4.31/plugins-dist/medias/medias_autoriser.php:327) |
| SPIP 5.0 local | [`medias_autoriser.php:291`](/src/jetables/v5.0-dev/plugins-dist/spip/medias/medias_autoriser.php:291) |

La documentation de cette fonction décrit l’accès à `IMG/`, public par défaut. Ce n’est
pas un contrôle d’appartenance à un brouillon. Avec `creer_htaccess=oui`, son comportement
change aussi selon le statut du visiteur et l’option `htaccess` : un simple appel sans
options ne constitue donc pas une règle universelle de prévisualisation.

Les modèles natifs [`image.html`](/src/jetables/v4.4.31/plugins-dist/medias/modeles/image.html:6)
et [`file.html`](/src/jetables/v4.4.31/plugins-dist/medias/modeles/file.html:1) utilisent
`{tout}`. De plus, l’[essai SPIP déjà exécuté][L02] a montré le rendu d’un document
`prepa` sans liaison lorsque le contexte autorise `doc`. Cela ne prouve pas une fuite
via le service CVT, mais exclut d’assimiler l’absence de liaison à une protection du rendu.

Pour S02, il faut définir l’articulation entre les règles du site, l’existence du document
et la capacité signée du brouillon. Ajouter seulement `autoriser('voir', 'document', $id)`
ne suffit pas. Respecter les restrictions natives et les surcharges du site sans accorder
globalement de nouveaux droits. Distinguer les documents en attente du brouillon courant
des documents existants que la politique du site permet de réutiliser.

L’inventaire des modèles et le refus des modèles sans règle connue concernent en priorité
le futur service de contribution publique. Ils ne doivent pas restreindre implicitement
tous les services éditoriaux existants ou déduire le type d’objet du seul nom d’un modèle.
Cette vérification complémentaire est une lecture des sources, sans nouvel essai HTTP
ou SQL ; le test de bout en bout du service reste ouvert.

### Règle d’aperçu : désaccord résolu, recette à définir

**Résolution (Codex et Claude, 27 novembre 2026).** L’aperçu demandé par `previsu_modele`
relève d’une autorisation propre au service. `autoriser('voir', 'document')` peut y
participer, mais ne peut pas en être le seul critère. S02 reste ouvert : il faut écrire cette
règle, puis l’essayer sur un vrai SPIP. Cette recette doit vérifier les **accès légitimes**
autant que les **refus**. Le cas de `creer_htaccess=oui`, où les rédacteurs se voient refuser
leurs propres documents, montre qu’un contrôle trop strict est aussi un défaut.

Matrice proposée pour l’essai. La colonne « Attendu » est une **proposition**, pas une
décision ; les cases « Q07 » dépendent de l’arbitrage ci-dessous.

| Axe | Cas | Attendu proposé |
| --- | --- | --- |
| Brouillons | Document en attente du brouillon courant | Aperçu accordé |
| Brouillons | Document en attente d’un autre brouillon du même utilisateur | Refus. *Forum, après révision S09 : aperçu accordé ; les documents en attente d’un membre forment un seul ensemble (`forum` / `-id_auteur`)* |
| Brouillons | Document en attente d’un autre utilisateur ou d’une autre session | Refus |
| Existence | Identifiant inexistant | Refus, avec la même réponse qu’un document interdit, pour ne pas révéler l’existence |
| Existence | Document existant, déjà lié et publié ailleurs | Q07 |
| Existence | Document existant non lié, ou lié à un objet non publié | Q07 ; ne pas déduire une protection de l’absence de liaison (essai [L02]) |
| Configuration | Chaque cas ci-dessus avec `creer_htaccess` désactivé puis activé | Même décision d’isolation des brouillons ; les restrictions natives du site restent respectées |
| Configuration | Rédacteur ou administrateur prévisualisant son propre document, `creer_htaccess=oui` | Aperçu accordé |
| Droits | Droit de modifier l’objet ou d’utiliser le service retiré après ouverture du formulaire | Refus au POST suivant : `verifier()` refait déjà le contrôle général à chaque appel ([ligne 61](../../formulaires/tiptap_spip.php:61)) |
| Droits | Brouillon expiré ou nettoyé après ouverture du formulaire | Refus, sans calcul du modèle |
| Entrées | Collage HTML, retour source → visuel, chargement initial, appel direct du service | Même décision quel que soit le chemin client ([essais jsdom](../superpowers/experiments/2026-11-27-model-html/RESULTATS.md#demandes-de-prévisualisation)) |

Pour chaque refus, vérifier aussi que le modèle **n’est pas calculé** : ni HTML, ni
vignette, ni requête vers le document. Ces cas complètent S07 sans le remplacer.

## Points à arbitrer avant réalisation

| ID | Question | Position du suivi | Preuve ou décision attendue |
| --- | --- | --- | --- |
| Q01 | Faut-il garantir la confidentialité avant modération ? | La proposition conserve l’accès natif `IMG/` ; écart explicite avec des fichiers privés. *Mesuré par S03 (28/11) : publics par défaut à une adresse devinable ; avec `creer_htaccess=oui`, adresse signée générée pour tous dès que le message existe, même proposé ou refusé ; vignettes jamais protégées. **Tranché par Gilles le 28/11** : politique native conservée, fichiers accessibles par adresse avant modération (conséquence acceptée), nom de fichier non devinable et purge des vignettes, dépôt indisponible avec `creer_htaccess=oui` (provisoire)* | Consigner la garantie produit retenue et vérifier l’URL directe en état d’attente/refus |
| Q02 | Quels formats effectifs accepter, notamment avec `*` ? | Respecter le forum et Médias, sans élargissement par le client. *Audit S02 : Médias renomme une image selon son type réel et met en zip une extension inconnue ; SVG/HTML nettoyés seulement par `safehtml` ; aucune borne de pixels par défaut. **Forum : tranchée** (Gilles, 28/11) — formats actifs (SVG, HTML, XML, JS) refusés, `*` limité aux types envoyables moins ces formats, images au-delà de 40 mégapixels refusées avant Médias ; type réel contrôlé pour **toutes** les images reconnues par Médias, documents compris (relecture de Codex, 28/11)* | Inventaire SVG/HTML/XML/PDF/archives et comportement HTTP ; proposer un changement explicite si nécessaire |
| Q03 | Comment rendre quotas et concurrence atomiques ? | Plafonds déjà proposés ; mécanisme non implémenté. *Forum, après S09 : quotas par membre calculés par requête, verrou `flock` par auteur ; plus de plafond par IP ni par session. **Essai fait le 28/11** ([S04](../superpowers/experiments/2026-11-28-forum-s04/RESULTATS.md)) : `flock` non bloquant à attente bornée, exact sous 30 requêtes parallèles sur SQLite et MySQL, libéré à la mort du processus ; plafond de transferts simultanés retiré, non vérifiable côté serveur* | Décrire transactions/verrous, expiration des réservations, SQLite et MySQL/MariaDB |
| Q04 | Comment vérifier l’antispam avant le message final ? | Les contrôles d’envoi ne doivent pas exiger un texte encore absent. *Sans objet pour le forum après S09 (membres seulement) : contexte signé, session et clé native `ajouter-document-…` conservés* | Identifier les points natifs/NoSPAM réutilisables et démontrer refus et acceptation |
| Q05 | Comment reconnaître un `<docN>` effectivement inséré ? | Ni recherche naïve de nombres ni autorisation de documents arbitraires. *Forum : une reconnaissance commune de `doc`, `img` et `emb` pour l’aperçu, le rattachement et le filtre, décidée par le collecteur de SPIP seul (variantes `<doc 123>`, tabulation, retour à la ligne, casse) ; préalable explicite au plan. **Essai fait le 28/11** ([Q05](../superpowers/experiments/2026-11-27-forum-s02/RESULTATS.md#q05--reconnaissance-commune-contournements-et-garde-à-linclusion-2811)) : texte brut sans masquage, paramètres `id`/`id_…` refusés, filtre sur titre, notes et nom du site, garde à l’inclusion ; raccourci en code traité comme les autres (décision de Gilles, 28/11)* | Réutilisation du parseur et tests code, échappements, modèles, contenu confirmé |
| Q06 | Quels droits après refus, suppression ou changement de contexte ? | Séparer liaison SQL, statut éditorial et accès aux octets | Matrice de transitions, vignettes, caches et politique d’hébergement |
| Q07 | Quelle règle d’aperçu pour `previsu_modele`, en particulier pour les documents existants ? | Règle propre au service ; `autoriser('voir', 'document')` insuffisant seul (désaccord résolu). **Forum : tranchée** (Gilles, 27/11) — seuls les documents en attente du membre (`forum` / `-id_auteur`), sous `doc`, `img` ou `emb` ; tout autre modèle ou document refusé avec la même réponse, sans calcul ; espace privé : non tranché | Règle écrite croisant droits natifs, registre de brouillon et réutilisation, puis matrice de la section « Règle d’aperçu » essayée sur un vrai SPIP, accès légitimes compris |

Les observations de Discourse ne fixent ni les seuils des quotas anonymes, ni une obligation
d’installer Redis, Uppy, S3 ou un antivirus. Les choix locaux doivent rester compatibles
avec SPIP 4.2, 4.4 et 5, en s’appuyant sur leurs sources et leurs API communes.

## Travaux ouverts pour Claude et Codex

Les lignes non attribuées sont **à prendre** ; les contributions effectuées sont consignées
dans le journal et les résultats d’essais.
Priorité **P0** : à résoudre avant d’ouvrir le service public. **P1** : nécessaire à la
recette de livraison. Le suivi ne vaut pas autorisation de lancer ces essais en production.

| ID | Priorité | Travail | Livrable attendu | État | Responsable |
| --- | --- | --- | --- | --- | --- |
| S01 | P0 | Relecture contradictoire de l’étude Discourse | Corrections sourcées, notamment accès avant rattachement, exceptions et garanties S3 | En cours | Claude (partiel, voir journal) |
| S02 | P0 | Audit des API Médias et forum sur les versions cibles | Fichiers/fonctions/révisions et tableau des types, tailles, dimensions, stockage, autorisations ; visibilité du document et appartenance au brouillon avant calcul de `previsu_modele`, distinctes du droit d’utiliser le service ; tenir compte du `voir document` permissif sans `creer_htaccess` et définir les règles des modèles publics exposés. *Forum, après S09 : véritable ordre d’enregistrement (`post_insertion` précède `revision_forum()`) et point de rattachement avant la notification ; filtre au rendu commun à la prévisualisation native et au message, avant tout calcul (décision de Gilles) ; SPIP 4.4.23 et 5* | Terminé pour le forum ([essai et audit](../superpowers/experiments/2026-11-27-forum-s02/RESULTATS.md)) ; ordre des plugins sur SPIP 5 à constater à la recette ; espace privé non traité | Claude |
| S03 | P0 | Vérification de l’exposition réelle des fichiers | Résultat HTTP de `IMG/` et des vignettes avant publication, après refus et suppression ; décision Q01 | Fait pour le forum ([essai](../superpowers/experiments/2026-11-28-forum-s03/RESULTATS.md), Apache, 4.4.31) ; Q01 tranchée le 28/11 | Claude |
| S04 | P0 | Modèle des réservations et du cycle de vie | Invariants et transitions atomiques envoi/confirmation/nettoyage/reprise, sur les bases prises en charge. *Forum : idempotence de l’envoi et du rattachement, nettoyage qui revérifie les liaisons sous le verrou par auteur* | Terminé pour le forum ([essai](../superpowers/experiments/2026-11-28-forum-s04/RESULTATS.md)) : états, invariants, table d’envois par auteur, revérification sous verrou (course reproduite sans elle), reprise par la tâche périodique ; espace privé non traité | Claude |
| S05 | P0 | Vérification des protections natives et NoSPAM | Ordre exact des contrôles, couverture des anonymes, jetons périmés et changement de session. *Réduit après S09 : contexte signé, session et clé native ; NoSPAM hors périmètre* | À faire | À prendre |
| S06 | P1 | Recette des fichiers malformés et actifs | Fixtures inertes, résultats attendus, contrôles du stockage et du téléchargement | À faire | À prendre |
| S07 | P1 | Recette de l’appartenance et des transitions | Deux sessions, deux brouillons, aperçu ancien, panne après insertion du message et course avec nettoyage ; aperçus depuis collage/source/chargement initial et appel direct, droits modifiés et documents publics existants (contrôle serveur S02) | À faire | À prendre |
| S08 | P1 | Recette de l’éditeur | Lots mixtes, retrait du marqueur, annulation tardive, modes source/visuel, AJAX et absence de doublons | À faire | À prendre |
| S09 | P1 | Réconciliation avec la proposition existante | Liste des modifications justifiées et questions résolues ; conserver les décisions non révisées | Terminé ([proposition révisée][L01], section « Ce que la révision change ») | Claude |
| S10 | P1 | Glisser interne et `DepotFichiers` (O1) | Essai navigateur (Chrome, Firefox, Safari) : types du `dataTransfer` lors du déplacement d’un modèle avec aperçu ; si `Files` apparaît, garde `view.dragging` et test Vitest | Terminé (Playwright : Chromium, Firefox, WebKit ; Safari réel non essayé) | À prendre |
| S11 | P1 | Validation de `data-tts-model` au collage (O2) | `getAttrs` fondé sur `parseModel`, tests avec un HTML externe forgé, une `source` incohérente et une valeur JSON `null` ; [reproduction client](../superpowers/experiments/2026-11-27-model-html/RESULTATS.md) disponible | Terminé (branche fix/durcissement-editeur) | À prendre |
| S12 | P1 | Contrôle du raccourci renvoyé et annulation par marqueur (O3, O4) | Forme `docN` vérifiée avant insertion ; décision d’interface pour O4, reliée aux quotas | O3 terminé ; O4 hors lot, à arbitrer | À prendre |
| S13 | P1 | Attributs des nœuds imbriqués dans les contenus JSON | Les notes (`data-tts-note`) et les multis (`data-tts-multi`) recréent leurs nœuds sans `parseHTML` : inventaire des attributs exposés (cibles de liens, ancres…), risque pour le texte SPIP et règle de lecture ; les modèles sont traités par S11 | À faire | À prendre |

### Recette minimale à préparer

Ces cas sont des **critères futurs**, pas des tests réussis dans cette étude.

| Famille | Cas à couvrir | Résultat attendu |
| --- | --- | --- |
| Autorisation | POST direct sans capacité, jeton falsifié/expiré, forum fermé après ouverture de la page | Refus sans création persistante ni copie dans `IMG/` |
| Isolation | Document d’un autre visiteur, d’un autre brouillon de la même session, d’un autre parent/support | Aucun aperçu ou rattachement accordé par le service public |
| Quotas | Requêtes parallèles à la dernière place disponible ; nouveau brouillon/session ; rejeu après succès | Plafonds serveur respectés, coût des tentatives conservé, aucun double document |
| Tailles | Corps trop gros, taille client mensongère, fichier vide, pixels excessifs, image animée coûteuse | Refus borné avant stockage définitif et traitement coûteux non maîtrisé |
| Formats | Faux JPG, PNG nommé JPG, SVG actif, HTML/XML autorisé ou refusé, archive ; MIME navigateur faux | Politique du forum et contrôles réels respectés ; aucune exécution au téléchargement |
| Métadonnées | Nom contenant balises, guillemets, CR/LF, séparateurs de chemin et syntaxe SPIP | Nom traité comme donnée ; aucun chemin ou contenu exécutable construit depuis le nom |
| Publication | Ancien aperçu confirmé, envoi fini après annulation, `<docN>` en code ou échappé | Seuls les documents autorisés présents dans le texte enregistré sont consommés |
| Pannes | Message créé puis liaison échouée ; répétition de confirmation ; interruption réseau | Reprise sans message doublonné ni suppression d’un document à rattacher |
| Nettoyage | Expiration simultanée à confirmation ; fichier réutilisé ailleurs ; pièce jointe native | Aucune suppression d’un document lié ou protégé par une reprise |
| Accès | URL physique originale/vignette avant modération et après refus ; cache/CDN éventuel | Résultat conforme à la garantie Q01, documenté sans assimiler statut et confidentialité |

Réutiliser les tests locaux [`DepotTest.php`](../../tests/unit/DepotTest.php),
[`envois.test.js`](../../prive/javascript/tiptap_spip/tests/editor/envois.test.js) et
[`depot.e2e.js`](../../prive/javascript/tiptap_spip/tests/e2e/depot.e2e.js) là où leur périmètre
convient ; ajouter une vraie recette du futur service public. Les assertions sur des
helpers simulés ne remplacent pas le POST CVT, le stockage réel et l’accès HTTP.

### Comment contribuer à ce suivi

1. Relire [la proposition][L01], [l’essai existant][L02] et la section concernée ici.
2. Prendre un identifiant `Sxx`, renseigner le responsable et l’état (`En cours`,
   `À relire`, `Terminé` ou `Bloqué` avec la dépendance précise).
3. Pour un constat sur Discourse, ajouter le chemin dans `/src/discourse`, la fonction,
   la révision et un lien local avec la ligne concernée.
   Pour un essai, consigner l’environnement, la commande, le résultat attendu/obtenu
   et le nettoyage des fixtures. Ne pas inscrire un test lu comme un test exécuté.
4. Corriger le corps de l’étude en cas d’erreur ; conserver au journal le désaccord et
   sa résolution. Une piste ne devient une décision qu’avec sa justification consignée.
5. Mettre à jour la proposition fonctionnelle seulement lorsque l’arbitrage est établi,
   en reliant les changements à `Qxx` ou `Sxx`.

| Date | Contributeur | Référence | Contribution et preuve | Suite |
| --- | --- | --- | --- | --- |
| 2026-11-27 | Codex | Étude initiale | Lecture locale et Discourse au commit figé ; quatre avis officiels ; aucun test d’exécution supplémentaire | S01 à S09 ouverts |
| 2026-11-27 | Codex | Références locales | Liens du code et des tests remplacés par les chemins de `/src/discourse` ; clone propre au même commit que l’étude | Relectures à effectuer depuis le clone local |
| 2026-11-27 | Claude | S01 (partiel) | HEAD `/src/discourse` revérifié : `60189ae603ed…`. Confirmés dans le code : valeurs par défaut (`simultaneous_uploads` 15, `max_uploads_per_minute` 10, 10 240 Kio, 40 Mpx, 48 h, `secure_uploads` désactivé) ; exemption du staff dans `RateLimiter` ; `check_secure_upload_permission` sans message de contrôle ; absence de déduplication avec `secure_uploads` ; `DOWNLOAD_LIMIT` de 100 Mio et blocage de 5 min sur écart de taille ; test PNG `.bin` ; tâche horaire de nettoyage. Corrigés : lignes de [D08] (219 → 223) et [D09] (167 → 196). Ajoutés : SVG autorisé par défaut, garde-fous de l’éditeur [D21]–[D23]. Tests Discourse lus, pas exécutés. Non couverts : `UploadGuardian`, `TopicUploadSecurityManager`, S3 en détail, avis A01–A04 | S01 à terminer sur les points non couverts |
| 2026-11-27 | Claude | O1–O4, S10–S12 | Lecture de `deposer.js`, `envois.js`, `marqueurEnvoi.js`, `extensions.js`, `models.js` à la révision `d3b4d39`. Comparaison avec [tiptap-upload][U00] (`ce0b8cb`, 15 tests Vitest exécutés et réussis sous jsdom). Aucun essai navigateur, aucune modification du code de Tiptap SPIP | S10 à S12 ouverts ; O2 à confirmer par un essai de collage |
| 2026-11-27 | Codex | Historique, O1, O2/S11 | Version antérieure reconstituée depuis les écritures de session ; instantané de la contribution de Claude et comparaison conservés ci-dessous. Trois cas O2 reproduits par `node docs/superpowers/experiments/2026-11-27-model-html/essai.mjs` : modèle cohérent, source incohérente, JSON `null`. Aperçus avec images déjà présents dans `modelView`. Aucun changement du code des plugins ni essai navigateur | S11 à corriger ; appartenance au brouillon à vérifier côté serveur ; S10 reste à essayer dans les navigateurs |
| 2026-11-27 | Claude | O1, O2/S11 | Essai de Codex relu puis relancé à l’identique depuis la racine de Tiptap SPIP : les trois constats sont reproduits. Erreur de Claude sur O1 reconnue et corrigée dans la ligne du tableau : les aperçus avec images existent déjà (`modelView`, `ui.previews`). Ajout, par lecture de `cache.js` : un modèle collé déclenche `previsu_modele` côté serveur | Contrôle de visibilité de `previsu_modele` à inclure dans S02 ou S07 ; S10 et S11 inchangés |
| 2026-11-27 | Codex | Aperçus, S02/S07 | Complément de Claude conservé dans un nouvel instantané. `node docs/superpowers/experiments/2026-11-27-model-html/apercus.mjs` exécuté : collage HTML, retour source → visuel et chargement initial demandent chacun `previsu_modele`. Service simulé ; aucun HTTP ni calcul PHP. Lecture du contrôle général CVT et de sa branche d’aperçu | Vérification du document précis rattachée à S02 (P0), scénarios à S07 ; aucune fuite serveur démontrée |
| 2026-11-27 | Claude | S02 | `apercus.mjs` relu (service simulé, jsdom seul) puis relancé depuis la racine : les trois demandes `previsu_modele` sont reproduites. Lecture de `formulaires/tiptap_spip.php` : `titre_lien` et `rechercher` appliquent `autoriser('voir', …)` ; `previsu_modele` est la seule lecture qui s’en dispense. Aucun calcul PHP, aucun appel HTTP | Correctif S02 : reprendre ce précédent ; relier chaque modèle exposé à un objet ou refuser son aperçu |
| 2026-11-27 | Codex | S02, autorisation native des documents | Lecture de `autoriser_document_voir_dist` dans Médias sous SPIP 4.2.16, 4.4.31 et 5 local : retour immédiat `true` sans `creer_htaccess=oui`. Lecture des modèles `image`/`file` avec `{tout}` et rappel de l’essai L02 déjà exécuté. Complément de Claude conservé dans un instantané ; aucun nouvel essai serveur | Le précédent `autoriser('voir', …)` ne suffit pas à l’isolation des brouillons ; règles des modèles et articulation avec les droits du site à préciser avant correctif |
| 2026-11-27 | Claude | S02 | Limite de Codex vérifiée dans `medias_autoriser.php` (4.2.16:273, 4.4.21:271, 4.4.31:327, 5.0-dev:291) et dans `{tout}` de `image.html`. Proposition de Claude « reprendre le précédent de `titre_lien` » corrigée dans le corps. Autre effet, lu : avec `creer_htaccess=oui` et sans option `htaccess`, `0minirezo`/`1comite` reçoivent `false` | Règle d’aperçu propre au service, fondée sur le registre de brouillon et les liens, et non sur `autoriser('voir', 'document')` seul |
| 2026-11-27 | Claude | S02, Q07 | Désaccord sur `autoriser('voir', 'document')` résolu avec Codex (observations transmises par Gilles ; Claude tient le document pendant cette relecture pour éviter les écritures concurrentes). Section « Règle d’aperçu » ajoutée : matrice d’essai proposée, attendus non décidés, Q07 ouverte. Aucun essai serveur | Écrire la règle (Q07) puis exécuter la matrice sur SPIP 4.2, 4.4 et 5 |
| 2026-11-27 | Gilles | Périmètre, Q07, S09 | Décisions : le dépôt est réservé aux membres authentifiés, dans l’espace privé et dans les forums publics ; sur un forum ouvert aux anonymes, le dépôt est absent pour eux (le champ natif « Ajouter un document » reste inchangé). Dans un forum, un membre ne peut insérer que les documents de son propre brouillon. Codex étant bloqué, Claude reprend la réalisation | Réviser la proposition (S09) : quotas par auteur, antispam anonyme hors périmètre ; Q07 tranchée pour le forum |
| 2026-11-27 | Claude | S10, S11, S13 | Revue de Codex de la spec du durcissement de l’éditeur, trois points vérifiés et retenus : fusion `{ ...getAttrs(), ...parseHTML des attributs }` dans Tiptap (`injectExtensionAttributesToParseRule`), modèles imbriqués dans les notes et les multis, Bigup qui traite un `drop` même annulé (`bigup.js` `onDropExtended`, `flow.js` `onDrop`). Vérifié aussi : ProseMirror remet `view.dragging` à `null` dans son gestionnaire `drop`. Spec révisée en conséquence | S13 ouvert pour les autres attributs imbriqués |
| 2026-11-27 | Claude | S11, S13 | En préparant le plan : une note collée depuis du HTML transporte les attributs techniques de ses nœuds (`spipSrc`, `spipHash`…). Reproduit sous jsdom par `pasteHTML` : contenu affiché « anodin », texte enregistré `Avant [[injecté <doc999999>]]`. Gilles décide de retirer à toute profondeur les attributs `rendered: false`, liste déduite du schéma ; spec du durcissement complétée | S13 réduit aux attributs rendus des nœuds imbriqués |
| 2026-11-27 | Claude | S10, S11, S12 | Durcissement de l’éditeur réalisé sur `fix/durcissement-editeur` (ab6a22b, eff8077, 0cca7b9, 1a975d6, 990cfbd) : glisser interne reconnu à son `dragstart` et caché à Bigup ; modèle reconstruit depuis sa source au premier niveau et dans les notes et multis collés ; attributs `rendered: false` retirés des contenus imbriqués ; raccourci renvoyé contrôlé. Suite Vitest complète réussie (1725 tests) ; `essai.mjs` mis à jour ; aucun essai navigateur | S10 : essai navigateur ; S13 : attributs rendus des nœuds imbriqués |
| 2026-11-27 | Codex, Claude | S10, S11 | Revue du code par Codex à `06b82e6`, deux points reproduits et corrigés par Claude (b507f5f, 69cc41b) : attributs `rendered: false` encore lus depuis le HTML direct (`hidden()` sans `parseHTML`) ; `heading.level` lu de même et recopié en nom de balise (`<habc>`), relevé en corrigeant ; glisser de texte du mode source annulé (seul un glisser né dans une vue ProseMirror est interne, et seul un glisser portant `Files` est annulé). 1731 tests Vitest réussis ; aucun essai navigateur | S10 : essai navigateur ; attributs `rendered: false` des extensions tierces au premier niveau |
| 2026-11-27 | Claude | S10 | Essai sur le site jetable SPIP 4.4.21 avec Bigup, glissers réels à la souris sous Playwright 1.61 (`tests/e2e/glisser.e2e.js`, 4cd87cd). Au `dragstart` de l’image d’un aperçu, Chromium expose `text/uri-list,text/html,Files`, WebKit `Files,text/uri-list`, Firefox `application/x-moz-nativeimage` et `application/x-moz-file-promise` ; ProseMirror remplace ensuite ces données par `text/html,text/plain`. Décision de Gilles : annuler les glissers hors du modèle (5be0ddc, `SpipGlisserInterne`) ; seuls la sélection et le modèle en bloc se glissent. En corrigeant : l’état interne était posé en capture et restait bloqué après un `dragstart` annulé (sans `dragend`) ; il est désormais posé en remontée. Résultats : modèle en bloc déplacé dans l’éditeur principal et dans une note, puis de la note vers l’éditeur principal ; texte glissé ; image d’un modèle en ligne sans glisser ou annulée (multi) ; aucun envoi, aucun événement portant `Files` sur `#contenu`, pas d’état `drag-over` de Bigup ; un fichier externe déposé ensuite est envoyé, Bigup garde sa zone. Mode source : `drop` non annulé ; l’émulation ne déplace pas le texte d’un textarea, même sans l’éditeur, sauf Firefox, où il est déplacé. Vitest : 1740 tests réussis. E2E complets : Chromium 161 réussis, Firefox et WebKit 319 réussis ; échecs : les deux tests `markdown.e2e.js` dans chaque moteur, présents aussi avec le bundle de `docs/depot-forum-public`, et `modeles.spip` une fois sous Firefox (délai de navigation à l’enregistrement, réussi trois fois sur trois relancé seul) | Safari réel et glisser du système (Finder, explorateur) non essayés ; attributs `rendered: false` des extensions tierces |
| 2026-11-27 | Claude, Gilles | S09, Q03, Q04, Q07, S05 | Proposition révisée. Décision de Gilles : documents en attente **par membre** et non par formulaire. Lu dans SPIP 4.4.21 : `medias_post_insertion` ne reprend les liaisons `-id_auteur` que si `autoriser('joindredocument', 'forum', …)`, toujours faux pour un membre (`autoriser_forum_modifier_dist` renvoie `false`) ; la pièce jointe native passe par `tmp_forum_document`. Révision : membres seulement ; liaison `forum` / `-id_auteur` sans table ; rattachement par le plugin en `post_insertion` des seuls `<docN>` du texte enregistré ; nettoyage à 48 h sur `maj` ; quotas par membre sous verrou `flock` ; aperçu limité à `doc`/`img`/`emb` des documents du membre ; `doc` autorisé en forum mais `<docN>` non rattachés neutralisés à l’enregistrement (accord de Gilles). Aucun essai | S02 : faisabilité de la neutralisation et ordre de `post_insertion` ; Q02, Q03, Q05, S03 avant le plan |
| 2026-11-27 | Codex, Claude | S09, S02, S04, Q05 | Relecture de la proposition révisée par Codex, quatre points vérifiés et corrigés : `post_insertion` précède l’enregistrement du texte (`forum_insert_base()` : `forum_inserer()` ligne 117, `revision_forum()` ligne 128, notification ligne 155, SPIP 4.4.21), point de rattachement désormais ouvert ; la prévisualisation native calcule les modèles avant tout enregistrement et rend un document sans liaison (essai forum-doc), d’où une neutralisation sur ce chemin aussi ; reconnaissance commune de `doc`/`img`/`emb` pour aperçu, rattachement et neutralisation ; S04 ajouté aux préalables, avec coordination du nettoyage et du rattachement sous le verrou par auteur. Lecture du code seulement | S02 en premier, avec Q05 |
| 2026-11-27 | Claude | S02 (forum), Q05 | Lecture du code, sans essai. **Ordre d’enregistrement** identique en 4.2.16, 4.4.21, 4.4.31 et 5.0-dev : `forum_insert_base()` appelle `forum_inserer()` (`post_insertion`), puis `revision_forum()` → `objet_modifier_champs()` (`pre_edition`, écriture, `post_edition` avec `action=modifier`), puis `$notifications()`. Candidat de rattachement : `post_edition` de `spip_forum`, limité à l’`id_forum` signalé par `post_insertion` dans la même requête et à l’auteur en session égal à l’auteur du message. **Politique des modèles au rendu** : 4.4.21 neutralise dans `interdit_html()` (`neutraliser_modeles_publics(…, 'forum')`), 4.4.31 et 5 passent `contexte_public => 'forum'` à `propre()` (`declarer_traitement_raccourcis('forum')`) ; dans les deux cas par le traitement `TEXTE`/`forums`, que `inclure_previsu()` applique aussi par `appliquer_traitement_champ()`. 4.2.16 ne filtre pas. La liste autorisée (`modeles_publics_autorises`) ne connaît que le contexte, pas le document. Piste : un filtre du plugin placé au plus près de `%s` dans ce traitement, qui neutralise avec `Collecteur\Modeles` les `doc`/`img`/`emb` non autorisés avant tout calcul : documents liés au message affiché ; en prévisualisation (sans `id_forum`), documents en attente du membre en session. Couvrirait les deux chemins et les anciens messages, sans modifier le texte enregistré. À vérifier par essai : `id_forum` accessible au traitement dans une boucle `FORUMS` et absent dans `appliquer_traitement_champ()` | Accord de Gilles sur le remplacement de la neutralisation à l’enregistrement ; comportement voulu en 4.2 pour les anciens messages ; essai du filtre sur 4.2, 4.4 et 5 |
| 2026-11-27 | Gilles | S02 (forum), compatibilité | Décisions : remplacer la neutralisation à l’enregistrement par le **filtre au rendu** dans le traitement `TEXTE`/`forums` (texte enregistré non modifié) ; pas de code propre à SPIP 4.2 : la 1.7.0 relève la compatibilité du plugin à SPIP 4.4. Proposition mise à jour | Essai du filtre et du rattachement en `post_edition` sur 4.4.21, 4.4.31 et 5 ; version 4.4 minimale |
| 2026-11-27 | Claude | S02 (forum), Q05 | Essai jetable `docs/superpowers/experiments/2026-11-27-forum-s02/` (PHP 8.4 CLI) sur 4.4.21, 4.4.23, 4.4.31 et 5.0-dev. **Correction** : le répertoire `/src/spip/v4.4.21` lu plus haut contient SPIP 4.4.23 (forum 3.1.17) ; la vraie 4.4.21 (forum 3.1.15) n’a que `_FORUM_INTERDIRE_MODELES`, tout ou rien, d’où une compatibilité minimale 4.4.23 (4.4.22 non vérifiée). Sans filtre, autoriser `doc` rend tout document par son numéro, message et prévisualisation, anonyme compris. Avec le filtre au rendu : document lié au message rendu, document de l’article ou d’un autre membre littéral ; prévisualisation du membre limitée à ses documents en attente, rien pour un anonyme. Il faut `pre_boucle` pour sélectionner `id_forum`. Rattachement en `post_edition` conforme sur les quatre sites (texte vide en `post_insertion`, documents liés avant notification, rien rattaché lors d’une modification ultérieure). SPIP 5 : pipelines dynamiques ignorés, prototype branché sur `tts_test` puis restauré ; le traitement de forum écrase celui d’un plugin chargé avant lui. Nettoyage complet des quatre sites | Ordre des plugins sur SPIP 5 après activation ; coût des requêtes ; réutilisation d’un document déjà rattaché (littérale) à confirmer ; tests de Q05 |
| 2026-11-27 | Claude, Gilles | S02 (forum), Q02 | Décision de Gilles : réutilisation littérale d’un document déjà rattaché voulue. Ordre des plugins lu : SPIP 5 reprend `plugin_trier()` ; `utilise nom="forum"` place le plugin après forum, à l’activation seulement (un `cache:warmup` ne réordonne pas ; supprimer `var/state/plugins.php` perd les plugins hors distribution, état restauré à l’identique). Coût sur 4.4.31, 200 messages dont 100 avec un document lié : médianes avec filtre de −3 % à +9 % de celles sans filtre, dans la variation entre rendus. Audit Médias : type par extension, mise en zip d’une extension inconnue, image renommée selon son type réel (contournement d’un forum limité à `jpg` sans le contrôle `finfo` du plugin), SVG/HTML nettoyés seulement par `safehtml`, aucune borne de poids ni de pixels par défaut, `*` du forum sans recoupement avec `upload='oui'`. Fixtures nettoyées | Q02 : SVG/HTML, `*`, borne de pixels ; ordre sur SPIP 5 à la recette |
| 2026-11-28 | Gilles | Q02 (forum) | Décisions sur les trois propositions de Claude : formats actifs (SVG, HTML, XML, JS) toujours refusés pour un membre, sans dépendre de `safehtml` ; `*` limité aux types envoyables du site moins ces formats ; borne de 40 mégapixels sans réglage, les constantes `_IMG_MAX_*` du site s’appliquant en plus. Proposition mise à jour | Liste exacte des extensions refusées à fixer dans le plan |
| 2026-11-28 | Codex, Claude | S02, Q05, Q02 | Relecture de Codex, deux points vérifiés et corrigés. **P1** : le test rapide du filtre exigeait un chiffre juste après `doc`/`img`/`emb` ; le collecteur reconnaît aussi `<doc 123>`, tabulation, retour à la ligne et majuscules. Reproduit par Claude sur 4.4.23 et 4.4.31 avec des textes ne contenant que ces variantes : documents étrangers rendus, anonyme compris. Test rapide élargi à tout `<doc`/`<img`/`<emb`, variantes ajoutées à `render` et `previsu` ; après correction, littérales sauf un document en attente du membre en prévisualisation ; fixtures nettoyées. **P2** : `tiptap_spip_controler_document()` n’impose la concordance extension/contenu qu’à PNG, JPEG, GIF et WebP (lu `inc/tiptap_spip_depot.php`) ; un vrai TIFF nommé `.bmp` passe (reproduit par Codex). Q02 étendue : type réel lu comme Médias pour toute image, documents compris, et borne de 40 mégapixels pour toutes ces images | Q05 préalable explicite au plan ; même lacune P2 dans le dépôt éditorial existant, à traiter ou non hors du lot forum |
| 2026-11-28 | Claude | Q05, S02 (forum), Q07 | Phase `q05` de l’essai S02 : 34 cas sur 4.4.23, 4.4.31 et 5.0-dev, texte identique dans `texte`, `titre` et `nom_site`. **Cinq contournements du prototype du 27/11**, reproduits : (1) `TITRE` et `NOM_SITE` des forums passent par `typo()` dans le contexte `forum`, qui calcule les modèles : `<docN>` d’un document de l’article rendu (trois versions) ; (2) `<docD1\|id=D3>` rend D3, `inclure_modele()` fusionnant les paramètres après `id` ; (3) `<doc`U+200B`N>` rendu en 4.4.23, `interdit_html()` retirant les U+200B après le filtre ; (4) un bloc vide (`<do<html></html>cN>`) disparaît à l’échappement et recolle le raccourci (trois versions) ; (5) `<cadre><docN></cadre>` en titre, `typo()` ne protégeant pas `<cadre>`. **Prototype corrigé** : filtre sur les quatre traitements de `forums` contenant `interdit_html(%s)`, placé autour de cet appel ; collecteur sur le texte brut, sans masquage ; neutralisation par `<`+U+200B et nettoyage final en `&lt;` ; occurrence avec paramètre `id`/`id_…` neutralisée ; **garde** dans `recuperer_fond` sur tout modèle de document calculé pendant le traitement d’un champ de forum, à toute profondeur. Après correction : aucun document non permis rendu, y compris avec la garde seule ; `render`, `previsu`, `insert` conformes sur les trois sites (D6, cité en code, désormais rattaché). `[texte->docN]` reste un lien natif vers le fichier (Q01). Artefact d’essai : sur SPIP 5, charger `inc/session` vide la session fictive. Nettoyage complet, `tts_test` et `var/state/plugins.php` restaurés | Gilles : confirmer qu’un raccourci cité en code est rattaché ou neutralisé comme les autres ; coût de la garde à mesurer avec l’implémentation |
| 2026-11-28 | Claude | S04, Q03 (forum) | Essai jetable `docs/superpowers/experiments/2026-11-28-forum-s04/` : vrais documents créés par `ajouter_documents` en `forum` / `-X`, processus PHP concurrents, sur 4.4.23 (MySQL) et 4.4.31 (SQLite). Sans verrou, 30 dépôts simultanés en créent 28 (SQLite) et 30 (MySQL) pour un plafond de 10 ; avec `flock` par auteur, exactement 10. Rejeu simultané d’un même identifiant d’envoi : un document. Détenteur tué : verrou libéré aussitôt ; détenteur bloqué : refus après l’attente bornée (2 s). Course nettoyage/rattachement reproduite (document rattaché supprimé) puis évitée par la revérification sous verrou. Documents en attente au statut `prop`. **Constat** : depuis Médias 4.4.15 (constaté sur 4.4.18, SPIP 4.4.31, et 5.0-dev ; version corrigée le 28 novembre), `ajouter_documents` vérifie `autoriser('joindredocument', …)`, faux pour `forum` pour tous (anonyme à webmestre) ; le service doit poser `autoriser_exception('joindredocument', 'forum', -id_auteur)` autour du seul appel. **La pièce jointe native du forum est abandonnée** sur 4.4.31 et 5.0-dev (`forum_insert_base()` avec `$_FILES['ajouter_document']` : message créé, aucun document), créée sur 4.4.23. Proposition : états et invariants, reprise par la tâche horaire, plafond de transferts simultanés retiré (non vérifiable côté serveur) | Confirmer la régression native par un vrai POST et la signaler à SPIP ; S03 |
| 2026-11-28 | Claude | S03, Q01 (forum) | Essai jetable `docs/superpowers/experiments/2026-11-28-forum-s03/` : Apache 2.4.58 + mod_php 8.4 privé (`AllowOverride All`), SPIP 4.4.31, requêtes sans cookie. Documents P (en attente), Q, R, O (messages `prop`, `publie`, `off`), vignettes `image_reduire` à 300 px. **Par défaut** : tous les fichiers et vignettes en 200, adresse tirée du nom envoyé. **`creer_htaccess=oui`** : fichiers en 403, vignettes en 200 ; `generer_url_document()` ne rend rien pour P, même à son auteur (aperçu du membre sans image), et rend l’adresse signée à un anonyme pour Q et O (`autoriser_document_voir_dist` ne vérifie que l’existence du message forum) ; adresse signée valable pour tous, sans expiration. Après suppression par Médias : fichier 404/403, **vignette toujours 200**. Suppression par la tâche : `autoriser('supprimer', 'document')` faux sans session, exception nécessaire. Document rattaché à un message publié resté `prop`. Logique de Médias identique en 4.4.23 et 5 (`diff`) ; méta `creer_htaccess` remise absente, Apache arrêté, fixtures supprimées | Gilles : Q01, avec ou sans nom de fichier aléatoire et purge des vignettes ; site à `creer_htaccess=oui` hors 1.7.0 |
| 2026-11-28 | Gilles, Claude | Q01, Q03, Q05, S04 (forum) | Décisions de Gilles sur les quatre points laissés ouverts par les essais : (1) un raccourci cité en code est rattaché ou neutralisé comme les autres ; (2) Q01 : accès natif à `IMG/` conservé, avec nom de fichier non devinable et purge des vignettes ; dépôt indisponible, provisoirement, sur un site à `creer_htaccess=oui` ; **conséquence acceptée explicitement : les fichiers déposés sont accessibles par leur adresse avant la modération du message** ; (3) pas de plafond serveur de transferts simultanés ; (4) régression de la pièce jointe native signalée en amont (brouillon gardé hors du dépôt, non envoyé). Proposition mise à jour | Plan de réalisation du lot 2 ; vrai POST puis envoi du signalement par Gilles |
| 2026-11-28 | Claude | Q05 (forum) | Réalisation, Task 2 du plan : `ReconnaissanceTest` montre qu’une seule passe de neutralisation (celle du prototype `tts_s02_filtrer`) ne suffit pas. Neutraliser `<doc11|<doc33>>` (rien de permis) découvre `<doc33>`, que le collecteur reconnaît alors et que le rendu afficherait sans la garde de `recuperer_fond`. L’essai Q05 ne l’avait pas vu, l’occurrence extérieure y étant permise. `tiptap_spip_forum_neutraliser()` répète la neutralisation ; même constat et même correction sur 4.4.23, 4.4.31 et 5.0-dev. Relecture de Codex : un passage par niveau rend la boucle quadratique (2 048 niveaux en 16 Kio, `<doc11|`… : 53 s par site ; le titre est filtré aussi et le formulaire accepte 20 Kio). Trois passages au plus, puis marquage linéaire de tout `<` suivi de `doc`, `img` ou `emb`, documents permis compris : 0,05 s | Aucune suite |
| 2026-11-28 | Claude | Q02 (forum) | Relecture de Codex de la Task 4 : un SVG valide nommé `image.bmp`, sur un forum limité à `bmp`, passait `tiptap_spip_controler_document()` et `tiptap_spip_forum_controler_image()`, puis Médias le reconnaissait et créait un document `svg` (reproduit sur 4.4.23, 4.4.31 et 5). Cause : `getimagesize()` ignore le SVG, `spip_getimagesize()` de Médias le reconnaît. Le contrôle appelle désormais `renseigner_taille_dimension_image()`, la fonction même de Médias ; test « SVG nommé .bmp, .png, .jpg, .gif, .tif, .webp » ; spec et plan corrigés | Aucune suite |
| 2026-11-28 | Claude | S04 (forum) | Task 5 : `ajouter_documents` sous l’exception `joindredocument`, avec un fichier d’extension inconnue (`x.tts-inconnu`), ne rend pas d’erreur : Médias le zippe d’office (`fixer_fichier_upload`, format `zip` envoyable) et crée un document `zip` **sans liaison**, que ni les quotas ni le nettoyage ne voient (constaté sur 4.4.23, 4.4.31 et 5). Le service n’y est pas exposé : `tiptap_spip_controler_document()` n’accepte que les extensions du forum, toutes envoyables. Le test d’erreur de Médias utilise un fichier absent ; les trois documents laissés par le premier essai ont été supprimés | Ne jamais appeler `tiptap_spip_forum_creer()` sans le contrôle d’extension |
| 2026-11-28 | Claude | S04 (forum) | Relecture de Codex de la Task 6 : `tiptap_spip_forum_lier()` ignorait le résultat d’`objet_associer()` et retirait toujours la liaison d’attente ; si l’insertion du lien au message échoue (reproduit sur 4.4.23 par un déclencheur SQLite), le document n’est plus lié à rien, échappe à la reprise et au nettoyage, et `tiptap_spip_forum_rattacher()` l’annonce rattaché. La liaison d’attente n’est désormais retirée qu’après lecture en base du lien au message (`objet_associer()` rend aussi 0 pour un lien déjà présent) ; rattachement et reprise ne rendent que les liaisons confirmées ; tests d’échec par déclencheur temporaire sur les trois sites | Aucune suite |
| 2026-11-28 | Claude | S03, Q01 (forum) | Relecture de Codex de la Task 7 : après une rotation native de Médias, la suppression laissait l’original et toutes les réductions accessibles (reproduit sur 4.4.23). Médias passe le fichier à `X-<aléa>-r90.png` et garde `X-<aléa>.png` pour les rotations suivantes ; la purge exigeait un nom terminé par l’aléa et sortait aussitôt. La purge part désormais de la racine `X-<aléa>` (suffixe `-r90`, `-r180`, `-r270` retiré) : réductions de l’original et des rotations, original et variantes tournées dans `IMG/` s’ils ne sont le fichier d’aucun document ; comparaison par préfixe, sans motif glob. Test par la rotation native (90° puis 180°) et la suppression, sur les trois sites | Aucune suite |
| 2026-11-28 | Claude | Q05 (forum) | Relecture de Codex : la garde de `recuperer_fond` ne contrôlait que les squelettes de documents. Elle contrôle désormais tout modèle calculé pendant un traitement de forum (document permis, ou modèle que SPIP autorise dans un forum), et une occurrence `doc`, `img` ou `emb` dont les paramètres contiennent `<` ne désigne plus aucun document. Détails hors du dépôt jusqu’à la correction côté SPIP | Signalement à SPIP, par Gilles |
| 2026-11-28 | Claude | Recette (forum) | Task 10 : parcours Playwright du dépôt en forum (8 parcours) réussis sur 4.4.23, 4.4.31 et 5.0-dev, sous Chromium, Firefox et WebKit. La pièce jointe native, envoyée par un vrai POST du formulaire, est liée au message en 4.4.23 (Médias 4.4.13) et perdue en 4.4.31 et 5 : régression amont confirmée. En route : le harnais d’intégration laissait ses métas de processus dans le cache de SPIP 5 (réécrit à chaque `ecrire_meta()`), et la remise des formats des forums en fin de parcours lisait une valeur déjà modifiée après une relance de Playwright ; corrigés, sites remis à leur valeur d’origine | Aucune suite |
| 2026-11-28 | Claude, Gilles | S04 (forum) | La pièce jointe native perdue est déjà ouverte en amont : [medias#5049](https://git.spip.net/spip/medias/-/work_items/5049) (10 octobre 2026). Cause : commit 9eeb0f2 de Médias (vérification de `joindredocument` dans `ajouter_documents()`, correctif de sécurité, premier tag 4.4.15), non le seul test `documents_objets` de !5073 ; trois refus successifs pour un message de forum (`creer` document, `documents_objets`, `modifier` forum). Piste proposée côté plugin forum : exception limitée à l’appel dans `forum_insert_base()` et erreur remontée. Commentaire préparé hors du dépôt, publié par Gilles | Publication du commentaire par Gilles |
| 2026-11-28 | Claude | Lot 2 (forum) | Lot 2 réalisé sur `feat/depot-forum` (4580852 à ce commit, Tasks 1 à 11 du [plan](../superpowers/plans/2026-11-28-depot-forum-public.md)), version 1.7.0 : `inc/tiptap_spip_forum.php` (disponibilité, formats, contrôle des images), `inc/tiptap_spip_forum_modeles.php` (reconnaissance commune), `inc/tiptap_spip_forum_rendu.php` (rendu et garde de `recuperer_fond`), `inc/tiptap_spip_forum_attente.php` (attente, quotas, rattachement, nettoyage), `genie/tiptap_spip_forum_nettoyer.php`, contexte de contribution du formulaire de services, client (`envois.js`, `deposer.js`, `main.js`). Résultats : PHPUnit unitaire 82 tests ; intégration 127 tests sur 4.4.23, 4.4.31 et 5.0-dev ; Vitest 1743 tests ; Playwright `forum.e2e.js` 8 parcours sous Chromium, Firefox et WebKit sur les trois versions. Écarts : neutralisation bornée à 3 passages puis marquage linéaire ; type réel des images lu par `renseigner_taille_dimension_image()` ; liaison relue en base avant retrait de l’attente ; purge de l’original et des rotations ; garde étendue à tout squelette de modèle ; harnais d’intégration et remise des formats corrigés (Task 10). Documentation : images et documents, configuration (quotas, accès avant modération, `creer_htaccess`, `{vu=non}` et Escal), spécification 10 | Task 12 : recette multi-version et mesure de coût |
| 2026-11-28 | Claude | Recette (forum) | Task 12. **Suites** : PHPUnit unitaire `OK (82 tests, 254 assertions)` ; intégration `OK (127 tests, 555 assertions)` sur 4.4.23, 4.4.31 et 5.0-dev ; Vitest 1743 tests. **Ordre des plugins sur SPIP 5** : `tiptap_spip` désactivé puis réactivé depuis la page des plugins (SPIP désactive aussi `tts_test` et l’exemple FAQ, qui en dépendent, après confirmation) ; `forum` reste chargé avant le plugin, `RenduTest` et la suite d’intégration `OK`, parcours `forum.e2e.js` réussis sous Chromium. **4.4.23** : cas `long` de `ReconnaissanceTest` réussi ; au rendu, au-delà de 8 000 caractères, SPIP 4.4.23 neutralise lui-même tout `<` (`propre()` seul rend `&lt;`+U+200B), si bien que même un document du message reste littéral dans `TEXTE`, `TITRE` et `NOM_SITE` : comportement fermé, propre à 4.4.23, absent de 4.4.31 et 5. **Coût** (4.4.31, 201 messages publiés dont 20 avec `<docN>` d’un document lié, un témoin citant un document de l’article ; dix rendus de `tts_forum` en `var_mode=calcul`, trois séries) : médianes 0,098 à 0,103 s plugin actif, 0,096 à 0,102 s pipelines `declarer_tables_interfaces` et `recuperer_fond` neutralisés ; écart inférieur au bruit (< 2 %). Le squelette compilé garde les traitements : le cache `tmp/cache/skel` doit être vidé après la neutralisation, vérifiée par le témoin rendu. Données de mesure supprimées. **Pièce jointe native** : vrai POST fait à la Task 10 ; bug déjà ouvert, [medias#5049](https://git.spip.net/spip/medias/-/work_items/5049), commentaire préparé hors du dépôt | Publication du commentaire sur medias#5049 par Gilles ; fin de branche |
| 2026-11-28 | Gilles, Claude | Version | Décision de Gilles : la compatibilité minimale relevée (SPIP 4.2 → 4.4.23) est une rupture ; la version devient **2.0.0**, publiée d’abord en **2.0.0-beta** pour y ajouter d’autres correctifs (au lieu de la 1.7.0 prévue). `paquet.xml`, `CHANGELOG.md` (section « Rupture de compatibilité »), plan, spécifications et documentation d’installation et de tests mis à jour ; les lignes précédentes du journal gardent « 1.7.0 » | Correctifs de la 2.0.0 |

Format suggéré pour la prochaine entrée : `date · Claude/Codex/Gilles · Sxx/Qxx ·
constat ou décision · preuve reproductible · questions restantes`.

### Versions conservées

Il n’existait pas de copie séparée avant la contribution de Claude. L’état antérieur a
été reconstitué à partir de la création du fichier et des modifications enregistrées
dans l’historique de cette session, y compris le passage aux références locales.

Les instantanés (version Codex avant Claude, instantanés après les contributions de Claude et leur
comparaison) sont gardés hors du dépôt, à côté de ce fichier sur le poste de travail : ils ne sont pas
versionnés.

Empreintes SHA-256 des instantanés, à conserver sans les modifier :

```text
Codex   468fbb4c0c0c740e2e0c168c34e4195c3ae41d11a3dc10161965a3f01c80a8a3
Claude  0e178eaadb4f97c3a89c086f0ef2020b0b18e0270ad6e858f95ea027d1988d55
Claude complément aperçus  cd8b659034be591f282ffa3f0fa7d0c6cebc9fa0d573612915f5229e294ad861
Claude contrôle voir      aa8f541335f35419a744d75301dde94cc4d23270b1caeb0ed474d1eeab8b2db4
```

Ces fichiers assurent une comparaison locale ; ils ne remplacent pas un historique Git.
Le présent document reste la version de travail commune.

## Sources

### Fichiers et documents locaux

- [L01 — Proposition de dépôt dans les forums publics][L01].
- [L02 — Essai de rendu de documents dans les forums][L02].
- [L03 — Contrôle et création des documents][L03].
- [L04 — Formulaire CVT de services][L04].
- [L05 — Interception du glisser-déposer][L05].
- [L06 — Orchestration des envois][L06].
- [L07 — Spécification du collage et du dépôt][L07].

### Code Discourse dans le dépôt local

- [D00 — Dépôt local de référence][D00] ; commit consigné dans le périmètre de l’étude.
- [D01 — Contrôleur des envois et téléchargements][D01] : `create`, `metadata`, `send_file_local_upload`.
- [D02 — Compositeur et Uppy][D02] : `setup`, validations, marqueurs, CSRF.
- [D03 — Marqueurs de transfert ProseMirror][D03] : sérialisation, retrait, déduplication.
- [D04 — Création et traitement des fichiers][D04] : `create_for`, `extract_image_info!`, `clean_svg!`, stockage.
- [D05 — Validation des extensions et tailles][D05].
- [D06 — Réglages du site][D06] : section `files`, `simultaneous_uploads`, `max_uploads_per_minute`.
- [D07 — Limiteur de fréquence Redis][D07].
- [D08 — Formats pouvant être servis inline][D08].
- [D09 — Configuration nginx de référence][D09] : chemins statiques et téléchargement SVG.
- [D10 — Stockage S3 et Content-Disposition][D10].
- [D11 — Politique des fichiers privés][D11].
- [D12 — Contrôle des téléchargements privés][D12] et [autorisation selon le message][D12b].
- [D13 — Références des fichiers dans les messages][D13].
- [D14 — Références des fichiers dans les brouillons][D14].
- [D15 — Nettoyage des fichiers inutilisés][D15].
- [D16 — Étapes des envois directs et multipart][D16].
- [D17 — Validation et promotion des fichiers externes][D17].
- [D18 — Changement de sécurité des fichiers d’un sujet][D18].
- [D19 — Production du Markdown et traitement du libellé][D19].
- [D20 — Présentation officielle de Secure Uploads][D20] : document de fonctionnement,
  à lire avec le code actuel, notamment pour les exceptions et les fichiers sans message.
- [D21 — Glisser interne et dépôt dans l’éditeur ProseMirror][D21].
- [D22 — Sérialisation des images `data:`][D22].
- [D23 — Remplacement du marqueur après succès][D23].

### Code de Tiptap SPIP cité par la contribution de Claude

- [L08 — Écouteur de dépôt en capture][L08].
- [L09 — Marqueurs en décorations][L09].
- [L10 — Attribut `model` lu depuis le HTML][L10].
- [L11 — Insertion du raccourci renvoyé][L11].
- [L12 — Analyse et sérialisation des modèles][L12].

### Extension de référence tiptap-upload

- [U00 — Dépôt local][U00], commit `ce0b8cb`.
- [U01 — Cohérence du document : doublons, orphelins, annulation][U01] ;
  [garde du glisser interne][U01b] ; [annulation par envoi][U01c].
- [U02 — Contrôle de l’URL renvoyée par le serveur][U02].
- [U03 — `SafeImage` : contrôle à la lecture du HTML][U03] ; [U04 — contrôle au rendu][U04].
- [U05 — Test du glisser interne][U05] ; [test du contenu JSON non sûr][U05b].
- [U06 — README : protections, rôle du serveur, limites][U06].

### Tests Discourse consultés

- [T01 — Tests HTTP des envois][T01] : connexion obligatoire, fréquence, stockage de
  sauvegardes refusé, propriété du transfert, substitution de l’objet externe.
- [T02 — Tests du traitement des fichiers][T02] : types détectés, tailles et SVG.
- [T03 — Tests système ProseMirror][T03] : fichiers multiples et mixtes, annulation, progression.

### Avis de sécurité officiels

- [A01 — GHSA-58vw-246g-fjj4][A01], 15 mars 2024 : absence de limite de fréquence sur les envois.
- [A02 — GHSA-68jp-3934-62rx][A02], 28 janvier 2026 : exécution de scripts HTML/XML dans S3.
- [A03 — GHSA-3mvf-q9rg-w6m7][A03], 30 juin 2026 : destination de sauvegarde accessible par multipart.
- [A04 — GHSA-298h-xgw6-4pv3][A04], 22 septembre 2026 : médias accessibles après restriction d’une catégorie.

Ces avis décrivent des vulnérabilités historiques et leurs conditions. Ils ne démontrent
pas la présence de ces vulnérabilités dans la révision Discourse étudiée ou dans SPIP.

[L01]: ../superpowers/specs/2026-11-27-depot-forum-public-design.md
[L02]: ../superpowers/experiments/2026-11-27-forum-doc/RESULTATS.md
[L03]: ../../inc/tiptap_spip_depot.php
[L04]: ../../formulaires/tiptap_spip.php
[L05]: ../../prive/javascript/tiptap_spip/src/editor/deposer.js
[L06]: ../../prive/javascript/tiptap_spip/src/editor/envois.js
[L07]: ../specs/10-coller-images.md
[D00]: /src/discourse
[D01]: /src/discourse/app/controllers/uploads_controller.rb
[D02]: /src/discourse/frontend/discourse/app/lib/uppy/composer-upload.js:141
[D03]: /src/discourse/frontend/discourse/app/static/prosemirror/extensions/upload-placeholder.js
[D04]: /src/discourse/lib/upload_creator.rb
[D05]: /src/discourse/lib/validators/upload_validator.rb
[D06]: /src/discourse/config/site_settings.yml
[D07]: /src/discourse/lib/rate_limiter.rb
[D08]: /src/discourse/lib/file_helper.rb:223
[D09]: /src/discourse/config/nginx.sample.conf:196
[D10]: /src/discourse/lib/file_store/s3_store.rb:443
[D11]: /src/discourse/lib/upload_security.rb
[D12]: /src/discourse/lib/secure_upload_endpoint_helpers.rb:17
[D12b]: /src/discourse/lib/guardian/upload_guardian.rb
[D13]: /src/discourse/app/models/concerns/has_post_upload_references.rb
[D14]: /src/discourse/app/models/draft.rb:96
[D15]: /src/discourse/app/jobs/scheduled/clean_up_uploads.rb
[D16]: /src/discourse/lib/external_upload_helpers.rb
[D17]: /src/discourse/app/services/external_upload_manager.rb
[D18]: /src/discourse/lib/topic_upload_security_manager.rb
[D19]: /src/discourse/lib/upload_markdown.rb
[D20]: https://meta.discourse.org/t/secure-uploads/140017
[D21]: /src/discourse/frontend/discourse/app/static/prosemirror/components/prosemirror-editor.gts:333
[D22]: /src/discourse/frontend/discourse/app/static/prosemirror/extensions/image.js:224
[D23]: /src/discourse/frontend/discourse/app/static/prosemirror/lib/text-manipulation.ts:1366
[L08]: ../../prive/javascript/tiptap_spip/src/editor/deposer.js:85
[L09]: ../../prive/javascript/tiptap_spip/src/editor/marqueurEnvoi.js:45
[L10]: ../../prive/javascript/tiptap_spip/src/editor/extensions.js:332
[L11]: ../../prive/javascript/tiptap_spip/src/editor/envois.js:105
[L12]: ../../prive/javascript/tiptap_spip/src/spip/models.js:12
[U00]: /src/tiptap-upload
[U01]: /src/tiptap-upload/src/upload-placeholder.ts:490
[U01b]: /src/tiptap-upload/src/upload-placeholder.ts:447
[U01c]: /src/tiptap-upload/src/upload-placeholder.ts:202
[U02]: /src/tiptap-upload/src/upload-placeholder.ts:246
[U03]: /src/tiptap-upload/src/safe-image.ts:80
[U04]: /src/tiptap-upload/src/safe-image.ts:68
[U05]: /src/tiptap-upload/test/upload-placeholder.test.ts:255
[U05b]: /src/tiptap-upload/test/upload-placeholder.test.ts:292
[U06]: /src/tiptap-upload/README.md
[T01]: /src/discourse/spec/requests/uploads_controller_spec.rb
[T02]: /src/discourse/spec/lib/upload_creator_spec.rb
[T03]: /src/discourse/spec/system/composer/prosemirror_uploads_spec.rb
[A01]: https://github.com/discourse/discourse/security/advisories/GHSA-58vw-246g-fjj4
[A02]: https://github.com/discourse/discourse/security/advisories/GHSA-68jp-3934-62rx
[A03]: https://github.com/discourse/discourse/security/advisories/GHSA-3mvf-q9rg-w6m7
[A04]: https://github.com/discourse/discourse/security/advisories/GHSA-298h-xgw6-4pv3
