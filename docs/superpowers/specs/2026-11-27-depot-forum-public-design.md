# Glisser un fichier dans un forum public

Statut : proposition de spécifications. Aucune implémentation dans cette livraison.

## Règle fonctionnelle

Quand le formulaire public de forum permet d’ajouter une pièce jointe, déposer un fichier
dans Tiptap doit permettre d’ajouter cette même pièce jointe. Aucun réglage ni plugin
supplémentaire n’est nécessaire. Les formats autorisés sont ceux du forum.

Exemple : avec `formats_documents_forum = jpg, jpeg, png`, un visiteur dépose `photo.jpg`
dans Tiptap, retrouve ce fichier dans « Ajouter un document », puis utilise normalement
« Prévisualiser » et « Envoyer ». Sans autorisation de pièces jointes, l’éditeur ne propose
pas « Déposer les fichiers ».

## Choix proposés et périmètre

La proposition conserve le résultat du champ natif : **une pièce jointe au message**.
Le dépôt ne modifie pas le texte et n’insère ni image à la position de la souris, ni `<docN>`.
Ce choix reste à confirmer : le demandeur a établi la règle d’activation, mais n’a pas encore
arbitré entre pièce jointe et insertion dans le texte.

| Approche | Conséquences |
| --- | --- |
| Transmettre le fichier au champ natif | Conserve la prévisualisation, les contrôles du forum et la création du document à la publication ; une seule pièce jointe |
| Créer un service d’envoi anticipé | Permettrait une insertion dans le texte, mais demanderait une gestion des documents avant création du message, des abandons et des droits des visiteurs |

La première approche est proposée pour satisfaire la demande avec le mécanisme existant.
La seconde correspond à une évolution distincte si l’insertion dans le texte est retenue.
Ne pas utiliser le service générique `deposer_document` pour joindre le fichier à l’article
support du forum : le document appartient au **nouveau message**, pas à cet article ni au
message auquel le visiteur répond.

Le périmètre comprend les nouveaux sujets et les réponses des forums publics, dans les modes
visuel et source, pour les visiteurs auxquels SPIP présente le formulaire. Le collage depuis
le presse-papiers, les pièces jointes multiples, les forums privés et les formulaires tiers
sans le contrat natif ne sont pas ajoutés par cette évolution.

## Fonctionnement actuel

- `src/hosts/contexte.js` reconnaît la barre d’outils de forum, mais ne fournit pas pour autant
  un contexte d’envoi au service générique de Tiptap.
- `inc/tiptap_spip_depot.php` refuse l’envoi sans objet et utilise les droits éditoriaux
  `joindredocument`, inadaptés à la contribution publique d’un visiteur.
- `src/editor/deposer.js` affiche l’état de dépôt au survol avant de vérifier la disponibilité,
  puis signale « L’ajout de fichiers n’est pas disponible ici. » au relâchement.
- Le formulaire natif possède déjà `input[type=file][name=ajouter_document]` et la clé
  `cle_ajouter_document`. `forum_documents_acceptes()` détermine les formats autorisés.
- `formulaires/forum.php` conserve le fichier temporairement pour la prévisualisation.
  `inc/forum_insert.php` crée ensuite le document lié au nouvel `id_forum`.

Ce contrat existe dans les sources locales SPIP 4.2.16, 4.4.21, 4.4.31 et 5.0.0-beta.
Les marqueurs de version sont `ecrire/inc_version.php` en 4.x et
`ecrire/src/SpipVersion.php::VERSION` en 5.0. Le plugin annonce `[4.2.0;5.*]` dans `paquet.xml`.

## Disponibilité et réglages

L’adaptateur de forum est disponible si Tiptap équipe le champ texte et si **le même formulaire**
porte les métadonnées de dépôt produites côté serveur, une clé native non vide et un champ
`ajouter_document` de type fichier utilisable. Un champ absent, désactivé, déconnecté du DOM ou
appartenant à un autre formulaire ne constitue jamais une cible de repli.

La disponibilité doit refléter le formulaire calculé par SPIP, y compris ses restrictions et
extensions par pipeline. La classe `inserer_barre_forum`, un identifiant HTML global ou les
droits d’administrateur ne suffisent pas à autoriser le dépôt.

| Situation | Résultat attendu |
| --- | --- |
| Tiptap public actif et pièce jointe autorisée | Dépôt vers le champ natif disponible |
| Formats du forum vides ou formulaire non accessible au visiteur | Aucune invitation à déposer |
| Pièces jointes autorisées, services génériques Tiptap absents | Dépôt natif disponible, sans attendre ces services |
| Pièces jointes autorisées, `tiptap_spip/coller_images = non` | Dépôt natif disponible selon la règle demandée |
| Tiptap public désactivé | Champ natif SPIP conservé, sans intervention de Tiptap |

L’indépendance vis-à-vis de `coller_images` est un choix proposé : cette case commande l’envoi
anticipé par les services Tiptap. Dans le forum, déposer revient à sélectionner un fichier
dans un champ déjà autorisé. Clarifier cette distinction dans la documentation du réglage.
Ne créer aucune option de configuration, et ne modifier aucune configuration du site.

## Parcours du dépôt

1. Au survol d’une instance disponible, afficher « Déposer une pièce jointe » et un effet de
   copie. Le navigateur ne permet pas toujours de lire les fichiers avant le dépôt : cet état
   indique la disponibilité de la cible, pas l’acceptation définitive du fichier.
2. Au dépôt, revérifier la cible et examiner les fichiers. Sans fichier, laisser le traitement
   du texte ou des déplacements internes à l’éditeur. Une URL d’image seule n’est pas téléchargée.
3. Si le dépôt contient exactement un fichier admissible, remplacer le `FileList` du champ
   natif par ce fichier et émettre les événements de sélection nécessaires (`input`, `change`).
   Ne pas modifier `input.value`, qui ne permet pas de sélectionner un fichier.
4. Le champ natif affiche le nom sélectionné. La barre d’état annonce
   « Pièce jointe sélectionnée : {nom}. Elle sera envoyée avec le formulaire. »
5. Ne déclencher ni prévisualisation, ni soumission, ni téléversement anticipé. Le texte,
   la sélection et l’historique de Tiptap restent inchangés. Le fichier est envoyé avec la
   prochaine soumission explicite du formulaire, normale ou AJAX.
6. Après prévisualisation, laisser SPIP restaurer sa pièce jointe temporaire et proposer
   sa suppression. Après publication, le document est lié au nouvel `id_forum`, une seule fois.

Un nouveau dépôt valide remplace la sélection locale précédente, comme le sélecteur de fichiers.
Un dépôt refusé conserve cette sélection. Après prévisualisation, un nouveau fichier suit le
remplacement natif lors d’une **nouvelle prévisualisation** ; ne pas inventer un second stockage temporaire.
La case native de suppression doit refléter l’intention courante : sélectionner un nouveau
fichier annule une demande de suppression de l’ancienne pièce jointe.

SPIP rend la confirmation de prévisualisation dans un second formulaire, sans champ fichier.
Choix proposé pour éviter la publication d’une pièce jointe obsolète : dès qu’une sélection,
un remplacement ou une demande de suppression intervient après prévisualisation, désactiver
la confirmation de cette ancienne prévisualisation et annoncer « Pièce jointe modifiée.
Prévisualisez à nouveau le message avant de l’envoyer. » Le choix par bouton et le dépôt suivent
la même règle. La nouvelle prévisualisation rétablit une confirmation correspondant à la pièce
jointe courante. Ne pas transférer silencieusement les fichiers dans l’ancien formulaire de
confirmation et ne pas lancer cette prévisualisation automatiquement. Un dépôt refusé ne rend
pas obsolète une prévisualisation jusque-là valide.

Un dépôt de plusieurs fichiers est refusé en entier avec « Ce forum accepte une seule pièce
jointe à la fois. » Ne pas choisir silencieusement le premier et ne pas envoyer les suivants.
La sélection par le bouton natif reste possible à tout moment et devient la sélection courante.

## Formats et refus

Le serveur fournit les extensions effectives de `forum_documents_acceptes()`, y compris le cas
`*`, plutôt que le libellé traduit affiché dans le formulaire. Ne pas déduire les extensions
de ce libellé ni se fier exclusivement à `accept`, dont le format historique varie.

Le précontrôle client rapproche l’extension du nom de celles attendues par le forum selon les
corrections de SPIP, notamment `.jpeg` vers `.jpg`. Il ne doit pas accepter un PNG au seul motif
que `image/png` figure dans la liste générique de Tiptap si le forum n’autorise que `jpg`.
Conserver le nom du fichier déposé ; ne pas le renommer d’après le seul type MIME déclaré.
Le contrôle du type réel et les limites serveur restent ceux du parcours natif. Le client ne
présente jamais la sélection locale comme une validation définitive ou comme un fichier déjà envoyé.

Un type refusé est signalé dans la barre d’état et ne modifie ni texte ni pièce jointe courante.
Les erreurs lors de la soumission restent affichées par le formulaire SPIP. Le dépôt n’étend
aucun droit ni aucune liste de formats autorisés.

Si la cible est indisponible, supprimer l’invitation positive et annoncer le refus seulement
en cas de dépôt effectif. Les événements de fichiers restent annulés dans l’éditeur pour empêcher
le navigateur d’ouvrir le fichier à la place de la page. Nettoyer l’état au départ de la souris,
au dépôt et à la destruction de l’instance. Hors forum également, ne plus afficher d’invitation
positive quand aucun mécanisme de dépôt n’est disponible.

## Intégration dans le plugin

Ajouter un adaptateur interne de dépôt de forum, distinct de l’envoi éditorial existant.
Le contrôleur de dépôt commun choisit une seule destination : dans le formulaire public de forum,
l’adaptateur natif ; dans les contextes éditoriaux existants, les services actuels. Un forum
indisponible ne doit jamais se rabattre sur le service éditorial, même pour un administrateur.

Le pipeline de formulaire fournit des métadonnées internes au formulaire `forum`, à partir du
contexte CVT final : disponibilité native, extensions et capacité d’un fichier. Les ajouter par
les pipelines du plugin, sans recopier `formulaires/forum.html` et sans dépendre du squelette Escal.
Lire les réglages par `lire_config()` lorsqu’une lecture est nécessaire, pour la compatibilité 4/5.
Les métadonnées sont une aide d’interface ; les clés et contrôles natifs demeurent l’autorité au POST.

Associer l’adaptateur à `textarea.form` et rechercher ses champs par leur nom dans ce formulaire.
Réévaluer la cible au dépôt et après chaque remplacement AJAX ; démonter les écouteurs avec
l’instance. Identifier également le formulaire de confirmation de la **même instance CVT** pour
invalider une ancienne prévisualisation, sans viser les confirmations des autres messages.
Plusieurs éditeurs ou formulaires sur une page ne partagent pas de sélection locale.
Cette isolation côté client ne modifie pas le stockage temporaire de session partagé par le forum
SPIP : ne pas promettre une gestion simultanée de plusieurs brouillons supérieure à celle du natif.

L’affectation du `FileList` doit être vérifiée réellement dans Chromium, Firefox et WebKit.
Si elle échoue ou n’est pas prise en charge, conserver la sélection précédente, signaler
« Utilisez le bouton Ajouter un document pour sélectionner ce fichier. » et garder le champ
natif opérationnel. Aucun fichier ne doit être perdu ou annoncé comme sélectionné à tort.

Ne pas déclencher les événements `document-recu` ou `document-insere` de l’envoi Tiptap : aucun
document SPIP n’est encore créé et aucun raccourci n’est inséré. Ne pas ajouter de progression
d’envoi ou de soumission retenue pour une simple sélection locale. Les envois éditoriaux,
Crayons et leurs événements conservent leur fonctionnement.

## Critères de recette

| Niveau | Vérification |
| --- | --- |
| PHP | Annonce du dépôt conforme au contexte du formulaire ; formats vides, liste explicite et `*` ; aucune métadonnée d’activation pour un formulaire non disponible |
| Vitest | Dépôt valide : le champ du même formulaire reçoit exactement le fichier, événements de sélection émis une fois, texte et historique intacts, aucun appel `deposer_document` |
| Vitest | Disponibilité indépendante des services Tiptap et de `coller_images` ; aucun repli éditorial dans le forum |
| Vitest | Type refusé, lot multiple ou affectation impossible : sélection précédente conservée et message explicite |
| Vitest | Deux formulaires avec identifiants HTML identiques : seul le formulaire de l’éditeur ciblé reçoit le fichier ; champ absent ou désactivé refusé |
| Vitest | Survol indisponible sans invitation positive ; sortie, dépôt et destruction nettoient l’état ; glisser de texte inchangé |
| Playwright | Visiteur anonyme autorisé : JPG déposé en visuel, nom dans le champ, aucun fichier transféré avant soumission ; prévisualisation, confirmation et document lié au nouvel `id_forum` |
| Playwright | Même parcours en mode source, pour une réponse, puis avec un visiteur connecté en forum sur abonnement |
| Playwright | `jpg` seul refuse un PNG même si les images sont acceptées ailleurs ; `.jpeg` suit le résultat natif ; PDF accepté seulement si autorisé dans le forum |
| Playwright | Sélection par bouton puis dépôt, dépôt puis bouton, remplacement après prévisualisation et suppression : résultat identique au parcours natif, sans doublon |
| Playwright | Après prévisualisation du fichier A, sélection de B par dépôt ou bouton : confirmation de A désactivée, invitation à prévisualiser de nouveau ; confirmation de B publie B une seule fois. Même invalidation pour une suppression, aucune pour un dépôt refusé |
| Playwright | Erreur de saisie puis correction et prévisualisations répétées : pièce jointe conservée comme dans le parcours natif |
| Playwright | Soumission normale et AJAX : fichier effectivement présent dans le POST multipart et document créé une seule fois ; instance rééquipée après réponse AJAX |
| Playwright | Pièces jointes interdites ou clé devenue invalide au POST : refus natif, aucune création ; le texte reste récupérable selon le formulaire habituel |
| Régression | Dépôt éditorial existant, collage d’images et coexistence avec Crayons ; champ natif fonctionnel lorsque Tiptap public est désactivé |

La recette du parcours natif doit tourner sous Chromium, Firefox et WebKit, sur les environnements
SPIP 4.2, 4.4 et 5 du projet. Ajouter un passage sur le squelette public concerné pour vérifier la
présentation du champ et le retour après prévisualisation. Aucun changement de SPIP, d’Escal ou
de `phpbb-to-spip` n’est requis par cette approche.

## Documentation à mettre à jour lors de la réalisation

- [Images et documents](../../site/utiliser/images-documents.md) : distinguer envoi éditorial avec
  insertion de `<docN>` et sélection d’une pièce jointe native dans les forums.
- [Configuration](../../site/configurer.md) : activation automatique selon le formulaire du forum,
  portée de `coller_images` et limite d’une pièce jointe.
- [Spécification des dépôts](../../specs/10-coller-images.md) : référencer ce parcours de forum et
  préciser que le survol positif dépend de la disponibilité du mécanisme choisi.
- Chaînes d’interface dans les langues maintenues du plugin, sans texte français codé en dur.
