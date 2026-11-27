# Insérer des documents dans le texte d’un forum public

Statut : proposition de spécifications. Aucune implémentation dans cette livraison.

## Livraison et volume

Cette fonctionnalité constitue une **version mineure dédiée**, cible proposée **1.7.0** après
la 1.6.0. Elle ajoute un registre SQL de documents en attente avec déclaration, installation
et mise à niveau du schéma, des compteurs persistants, une tâche de nettoyage, un contexte CVT
public signé, un aperçu limité et le rattachement au nouveau message. Ce n’est pas une simple
redirection vers l’envoi natif. La réalisation reste à planifier après validation des specs.

Le premier lot couvre le dépôt avec insertion, ses protections, le cycle de vie des documents
et l’intégration du rendu. **L’invalidation générale d’une confirmation après modification du
texte ou des pièces jointes est reportée à un second lot**, sans être un prérequis au premier.
Le premier conserve le fonctionnement natif : après modification, le visiteur doit cliquer
de nouveau sur « Prévisualiser » ; confirmer l’ancien aperçu publie le contenu de cet aperçu.

## Comportement demandé

Quand le formulaire public de forum autorise les pièces jointes, Tiptap doit permettre de
**déposer une image dans le texte, créer son document SPIP et insérer `<docN>` dans le contenu**.
L’image apparaît à cet endroit dans l’éditeur, dans la prévisualisation puis dans le message
publié. Aucun réglage ni plugin supplémentaire ne doit être nécessaire.

Exemple : avec `formats_documents_forum = jpg, jpeg, png`, un visiteur écrit « Voici la photo »,
dépose `photo.jpg` après cette phrase, puis obtient `Voici la photo<doc123>` dans la source.
Le document 123 est créé pendant le dépôt et rattaché au **nouveau message** lors de sa création.

Le champ SPIP **Ajouter un document** conserve son fonctionnement : une pièce jointe séparée,
présentée par le forum parmi ses vignettes. Le dépôt dans Tiptap ne remplit, ne remplace et ne
supprime pas cette pièce jointe. Un même message peut contenir des images intégrées et une
pièce jointe native distincte.

## Approche retenue et périmètre

La distinction entre insertion dans le contenu et pièce jointe est explicitement demandée.
Le transfert au champ natif produit uniquement une pièce jointe séparée et ne satisfait
pas ce besoin. L’envoi anticipé, déjà utilisé par Tiptap pour les articles, est
adapté au contexte de contribution publique et au futur message de forum.

Deux solutions techniques ont été considérées : créer un message provisoire avant chaque
contribution, ou créer les documents en attente et les rattacher au message après sa création
native. La seconde est proposée : elle conserve le cycle normal du forum, sa prévisualisation,
sa modération et ses notifications, sans créer de messages pour des contributions abandonnées.

Le périmètre comprend les nouveaux sujets et les réponses des forums publics, les visiteurs
anonymes autorisés et les visiteurs connectés, les modes visuel et source, et les formulaires
normaux ou AJAX. Les autres types de documents déjà déposables dans Tiptap suivent le même
parcours si le forum les autorise ; une image reste le cas de recette prioritaire.

La limite native d’une pièce jointe concerne uniquement le champ « Ajouter un document ».
Elle ne limite pas les documents insérés dans le texte : plusieurs fichiers autorisés peuvent
être déposés, avec un document et un raccourci par fichier, dans l’ordre du dépôt. Aucun nouveau
parcours de presse-papiers n’est exigé ; tout collage réutilisant ce service doit respecter les
mêmes droits, formats et règles de rattachement.

## Disponibilité et autorisations

La règle d’activation est celle du forum : Tiptap public actif, contribution accessible au
visiteur et ajout de fichiers autorisé dans ce contexte. Aucun droit d’édition d’article ou
de modification d’un message existant ne doit être exigé du contributeur.

Le serveur calcule cette capacité depuis le contexte CVT réel : objet support, identifiant du
support, parent éventuel, règles d’abonnement et de modération, clé native de pièce jointe et
formats effectifs de `forum_documents_acceptes()`. Il la revérifie à chaque envoi et à la
publication ; une simple présence de champ HTML ne vaut pas autorisation au POST.

Aucune nouvelle case n’est créée. Choix proposé conforme à la règle demandée : dans ce contexte,
la configuration du forum est la référence, y compris lorsque `tiptap_spip/coller_images = non`.
Cette ancienne option conserve sa portée sur les envois éditoriaux hors forum ; documenter la
distinction. La fonction reste indisponible si le forum interdit les fichiers ou la contribution.

Le service public est limité aux envois et à la prévisualisation des documents appartenant au
brouillon courant. Il ne rend pas accessibles aux visiteurs les services génériques de recherche,
les modèles arbitraires, ni les droits `modifier`, `creer` ou `joindredocument` d’un autre objet.
Ne pas élargir globalement ces autorisations pour faire fonctionner le dépôt.

## Bornes des envois publics et antispam

Les contrôles s’appliquent à tous les contributeurs utilisant le service public, y compris
les anonymes. Ils sont obligatoires côté serveur, sans nouvelle case ni formulaire de réglage.
Les limites Médias et PHP par fichier continuent de s’appliquer en plus des plafonds ci-dessous.

| Portée | Valeur par défaut proposée |
| --- | --- |
| Un brouillon, tous ses envois cumulés | 10 fichiers et 20 Mio, soit 20 × 1024 × 1024 octets |
| Une session, tous ses brouillons sur 24 heures glissantes | 50 fichiers et 100 Mio |
| Une session, transferts simultanés | 2 au maximum |
| Une session, créations acceptées sur une minute glissante | 10 au maximum |
| Une session, tentatives d’envoi sur une minute glissante | 30 au maximum, refus compris |
| Une adresse IP, tentatives sur 10 minutes glissantes | 120 au maximum, même avec de nouvelles sessions |
| Une adresse IP, volume accepté sur 24 heures glissantes | 500 Mio au maximum |

Le plafond par brouillon compte également les fichiers retirés du texte. Les budgets de session
et d’IP comprennent les documents en attente et ceux déjà rattachés pendant la fenêtre : publier,
abandonner, nettoyer un brouillon ou créer un nouveau brouillon ne remet pas ces budgets à zéro.
Un nouvel identifiant de session ne contourne pas les plafonds IP. Les compteurs IP utilisent
une empreinte secrète avec expiration, sans créer un historique permanent des adresses.

Les réservations de nombre, de volume et de concurrence sont atomiques avant la création du
document et sa copie dans `IMG/`, afin que deux requêtes parallèles ne dépassent pas les plafonds.
Compter les octets réellement reçus ; ne pas se fier à un nombre fourni par le navigateur.
Une répétition idempotente réussie ne réserve ni fichier ni volume une seconde fois, mais reste
une tentative pour le contrôle de rythme. Libérer les réservations d’un envoi échoué ; conserver
son coût dans le compteur de tentatives. Un dépassement refuse l’envoi sans document ni marqueur
persistant et indique s’il faut attendre ou réduire le dépôt. Les fichiers temporaires reçus
par PHP sont supprimés par la voie normale ; ils ne sont pas copiés dans `IMG/` après refus.

L’autorisation de contribuer ne remplace pas l’antispam. **Avant toute création de document**,
le service vérifie le contexte signé et sa session, la clé native de dépôt et le piège à robots
du formulaire de forum. Un piège rempli, une clé invalide ou un forum devenu inaccessible
entraîne un refus, même si les quotas ne sont pas atteints.

Si NoSPAM est actif, enregistrer automatiquement le formulaire CVT d’envoi public dans
`nospam_lister_formulaires`. Ses pipelines de réception et de vérification doivent donc contrôler
son propre jeton, ses champs leurres et les noms de champs chiffrés avant `traiter()`.
Ne pas réutiliser un jeton destiné au formulaire `forum` sous un autre nom de formulaire.
Les erreurs NoSPAM interdisent la copie et la création du document ; elles ne sont pas ignorées
au motif que le service est appelé en AJAX. Vérifier cette intégration avec une version NoSPAM
compatible avec le SPIP testé ; NoSPAM ne devient pas une dépendance obligatoire du plugin.
Vérifier également le verdict NoSPAM sur l’IP avant le dépôt : une IP bloquée ou suspecte
ne doit pas obtenir un envoi libre au seul motif que les contrôles de contenu du forum sont
reportés. Un contrôle complémentaire requis par NoSPAM ne vaut pas accord implicite ; conserver
son refus tant qu’il n’est pas satisfait par son mécanisme normal, sans le valider automatiquement.

Ne pas appeler artificiellement le `verifier()` complet du forum pour téléverser un fichier :
il peut exiger un texte complet et déclencher une prévisualisation. La validation du contenu,
les décisions de spam et la modération du **message** restent exécutées dans le vrai cycle du
forum lors de sa soumission. Elles ne protègent pas rétroactivement un fichier déjà envoyé :
les quotas et vérifications propres au service restent nécessaires sans NoSPAM comme avec lui.

## Parcours dans l’éditeur

1. Au survol d’un éditeur disponible, afficher « Déposer les fichiers » et l’effet de copie.
   L’indication exprime la disponibilité du service ; le type réel n’est contrôlable qu’après dépôt.
2. Au dépôt, contrôler chaque fichier contre les formats autorisés du forum et les limites
   annoncées par le serveur. Signaler les refus sans bloquer les autres fichiers admissibles.
3. Poser un marqueur d’envoi par fichier à l’endroit du dépôt, puis envoyer les fichiers dans
   l’ordre par le service CVT signé. La saisie reste possible et la position des marqueurs suit
   les modifications du texte, comme dans les envois éditoriaux existants.
4. Après succès, remplacer chaque marqueur par `<docN>` et rendre l’aperçu du document.
   Un échec retire son marqueur, affiche l’erreur et ne laisse aucun raccourci fictif.
5. Les boutons « Prévisualiser » et « Envoyer » du formulaire d’édition attendent la fin des
   envois, puis reprennent exactement l’action demandée. L’abandon explicite des envois retire
   les marqueurs et conserve le texte. L’ancien formulaire de confirmation garde son contenu natif.
6. Lors de la publication effective, rattacher les documents intégrés au nouvel `id_forum`,
   sans les envoyer une seconde fois et sans les rattacher à l’article support ou au parent.

En mode visuel, la position est celle du dépôt, après le bloc si le dépôt tombe dans un bloc
de code, et après la sélection si aucune position n’est trouvée. En mode source, insérer après
la sélection. Le texte sélectionné est conservé. Retirer un `<docN>` par édition ou annulation
le retire du contenu ; la gestion du document en attente est décrite plus bas.

Si le service est encore en chargement, ne pas afficher une invitation positive ; un dépôt
effectif signale qu’il faut réessayer sans quitter la page. Si le service est indisponible,
retirer le survol positif. Toujours empêcher l’ouverture du fichier par le navigateur dans la
zone de l’éditeur. Un glisser de texte sans fichier conserve le comportement habituel.

## Documents en attente et identité du brouillon

Le formulaire reçoit un identifiant de brouillon aléatoire, lié côté serveur à la session du
visiteur, à l’instance CVT et au contexte de contribution. Il demeure stable au fil des erreurs
de saisie et des prévisualisations. Deux onglets, deux sujets ou deux formulaires sur la même
page ont des brouillons distincts, même pour un visiteur connecté identique.

Conserver un registre persistant côté serveur associant chaque document en attente à son
brouillon, sa session, son contexte, sa date d’activité et son éventuel message définitif.
Les identifiants reçus du navigateur ne sont jamais la preuve de cette appartenance. Le choix
de son schéma est laissé au plan de réalisation. Il s’agit d’une nouvelle table SQL dédiée,
déclarée par le plugin et accompagnée de son installation et de ses mises à niveau. Ce registre
doit permettre la reprise après AJAX, la consommation unique et le nettoyage sans dépendre
d’un onglet ouvert. Les compteurs de quotas ont eux aussi un stockage persistant et atomique.

Le document est créé par les API Médias, en mode `document`, avec ses contrôles de type réel,
taille et dimensions. Avant publication il reste en attente, sans liaison à un article ou à
un message existant. Le mécanisme générique `-id_auteur` n’est pas utilisé : il ne distingue pas
les brouillons et ne fonctionne pas pour les visiteurs anonymes. Ne créer aucun faux message.

Associer un identifiant d’envoi stable à chaque fichier : la répétition d’une requête réussie
renvoie le même document au lieu d’en créer un second. Une requête interrompue après création
peut laisser un document en attente, qui relève alors du nettoyage prévu ci-dessous.

Le statut en attente ne constitue pas, à lui seul, une protection des URL physiques servies
par SPIP dans `IMG/`. La fonctionnalité conserve la politique d’accès aux fichiers du site ;
elle ne promet pas une confidentialité des médias avant modération supérieure au mécanisme natif.

## Prévisualisation et création du message

Le formulaire d’édition **et le formulaire distinct de confirmation** transportent l’identité
signée du même brouillon. La prévisualisation SPIP et les aperçus Tiptap doivent afficher les
`<docN>` autorisés du brouillon sans exiger qu’un `id_forum` définitif existe déjà.

Dans le premier lot, la confirmation conserve la copie du contenu prévisualisé par SPIP.
Après un nouveau dépôt ou une modification, une nouvelle prévisualisation est nécessaire
pour publier ces changements. Si le visiteur confirme malgré tout l’ancien aperçu, rattacher
seulement les documents référencés dans cette copie effectivement enregistrée ; les nouveaux
documents omis restent en attente puis sont nettoyés. Ne pas les transformer en pièces jointes.
L’invalidation automatique de la confirmation et son invitation dédiée relèvent du second lot.

Avant création, vérifier le contexte courant et les documents en attente effectivement
référencés comme modèles dans le contenu final. Ne pas traiter comme insertion un identifiant
écrit dans un bloc de code ou une chaîne échappée. Une contribution ne peut consommer les
documents d’un autre brouillon, d’une autre session ou d’un autre contexte. Le cas des documents
existants et des messages migrés conserve sa politique actuelle ; ne pas transformer tout nombre
trouvé dans un `<docN>` en nouvelle autorisation d’association.

À la création native du message, récupérer le **nouvel identifiant**, puis associer uniquement
les documents du brouillon encore insérés dans son texte. Les marquer `vu=oui` sur leur liaison
au message. La pièce jointe native suit son propre ajout et reste `vu=non` si elle n’est pas
intégrée au texte. Synchroniser le statut des documents avec celui du message, notamment en
modération a priori. Ne pas publier les documents en les liant à l’article support.

Le rattachement doit intervenir après enregistrement du texte et avant les notifications
qui en ont besoin. Les points d’intégration possibles sont l’identification de la nouvelle
insertion et les pipelines d’édition du forum ; le plan doit vérifier leur ordre effectif.
Le forum désactive l’auto-association générique : ne pas supposer que la présence de `<docN>`
suffit à créer les liens et ne pas activer une association de documents arbitraires.

La consommation d’un brouillon est idempotente : une confirmation répétée ne crée ni document
ni lien supplémentaire. L’échec de publication laisse le brouillon réutilisable. Un document
rattaché avec succès sort définitivement du nettoyage des documents en attente. Si un message
a été créé mais que son rattachement échoue, mémoriser cet identifiant, protéger ses documents
du nettoyage et permettre la reprise du rattachement ; ne pas inviter à recréer le message.

## Abandons et retrait de raccourcis

Retirer un `<docN>` du texte ne supprime pas immédiatement son document : l’annulation peut
encore rétablir le raccourci. À la création du message, seuls les documents encore référencés
sont rattachés ; les autres restent éligibles au nettoyage. Les brouillons abandonnés et les
envois achevés après annulation suivent la même règle.

Choix proposé : nettoyage périodique après **48 heures sans activité** du brouillon, sans
nouveau réglage utilisateur. La suppression vérifie l’absence de consommation et de toute
liaison définitive avant d’utiliser les API Médias. Elle ne supprime jamais un document migré,
une pièce jointe native ou un document lié ailleurs. La prévisualisation renouvelle l’activité.
Si un brouillon a expiré, conserver le texte et afficher une erreur invitant à renvoyer les
fichiers manquants ; ne pas publier silencieusement des raccourcis cassés.

## Formats et rendu des modèles

Les extensions effectives du forum, y compris le cas `*`, priment sur le type MIME déclaré par
le navigateur et sur la liste générique de Tiptap. Un PNG est refusé si seul `jpg` est autorisé.
Recouper ces formats avec les types que Médias accepte réellement ; appliquer la normalisation
de SPIP, dont `.jpeg` vers `.jpg`, ainsi que les limites PHP et Médias. Le contrôle serveur est
refait pour chaque fichier ; le client ne peut pas élargir la liste.

L’insertion n’est réussie que si `<docN>` est rendu comme modèle dans l’éditeur, dans la
prévisualisation du forum et dans le message public. Sur les versions qui filtrent les modèles
publics, intégrer `doc` à la politique du contexte `forum` avec le mécanisme prévu par SPIP,
pour les documents insérés par cette fonctionnalité. Préserver les autres modèles autorisés
par le site et les interdictions des modèles dangereux. Une fois les messages enregistrés, leur
rendu ne doit pas disparaître si les nouveaux envois ou Tiptap public sont ensuite désactivés.
Ne pas exiger l’activation de `phpbb-to-spip`, une constante à copier manuellement ou un réglage
supplémentaire.

L’aperçu public n’accepte que les documents dont le brouillon peut disposer et les modèles de
document nécessaires à ce parcours. Il ne transforme pas le service en moteur de prévisualisation
arbitraire. Conserver les traitements `safehtml` et la politique de rendu des contributions.

## Pièces jointes et vignettes du squelette

Les documents intégrés sont distingués par leur liaison `vu=oui`, les pièces jointes séparées
par `vu=non`. Un squelette qui liste déjà les documents non intégrés les affiche correctement.
La fonctionnalité ne renseigne pas le champ natif et ne duplique pas le document pour fabriquer
une pièce jointe supplémentaire.

**Point d’intégration identifié sur Escal** : la copie locale 5.6.0 liste les documents avec
`{id_forum}` sans filtre `vu`, dans `forumSite-sujet.html` et
`inclusions/inc-forum_article.html`, pour les sujets comme pour les réponses. Elle pourrait donc
afficher une image intégrée à la fois dans le texte et dans la liste des vignettes.

La recette sur le site doit couvrir cette distinction. Prévoir une adaptation ciblée des
boucles de pièces jointes pour exclure les documents déjà intégrés, par exemple avec `{vu=non}`,
via une surcharge du site ou une évolution amont d’Escal. Ne pas modifier les fichiers installés
du plugin ni masquer les doublons par CSS. Cette adaptation du rendu est distincte du mécanisme
d’envoi Tiptap et doit être identifiée dans la livraison du site, sans nouveau plugin à installer.

## Intégration dans Tiptap SPIP

Réutiliser `DepotFichiers`, `Envois`, les marqueurs, la file CVT et la soumission retenue décrits
par la [spécification des dépôts](../../specs/10-coller-images.md). Conserver les événements
`document-recu`, `document-insere` et `document-erreur` avec leurs sens actuels.

Ajouter un contexte de services **de contribution publique**, distinct du contexte éditorial
`objet/id_objet/champ`. Ses arguments signés identifient le support, le parent, le brouillon et
le champ. Le parent d’une réponse et l’article support ne sont jamais une cible de rattachement.
La prévisualisation limitée des documents en attente complète le transport d’envoi existant.
Les pipelines ajoutent le contexte et les champs nécessaires aux deux formulaires natifs sans
recopier `formulaires/forum.html`. Les services de deux instances ne doivent pas se confondre.

Garder les API de configuration compatibles SPIP 4/5 (`lire_config()`), sans réécrire les règles
d’abonnement, d’antispam, de validation ou de modération du forum. Ne pas accorder aux contributeurs
les services éditoriaux ordinaires. L’intégration publique ne dépend pas du squelette Escal.

L’[essai jetable de rendu](../experiments/2026-11-27-forum-doc/RESULTATS.md) a été exécuté sur
SPIP 4.2.16, 4.4.31 et 5.0.0-beta, avant le plan. Le rendu public `#TEXTE` et la prévisualisation
native affichent l’image en 4.2 sans adaptation ; en 4.4.31 et 5, ils l’affichent lorsque `doc`
est autorisé pour le contexte `forum`, et le laissent littéral par défaut. Un document en
attente non lié est également rendu avec cette politique ; `safehtml` reste actif.
La réalisation doit intégrer l’autorisation par le pipeline prévu par SPIP en 4.4/5, sans
constante à poser sur le site ; aucune nouvelle autorisation n’est nécessaire en 4.2 testé.
Cet essai valide la faisabilité du rendu, pas les futurs contrôles d’envoi ou d’appartenance.
Les marqueurs de version sont `ecrire/inc_version.php` en 4.x et
`ecrire/src/SpipVersion.php::VERSION` en 5.0.
Escal local cible SPIP 4.x ; la recette SPIP 5 utilise un squelette compatible.

## Critères de recette

| Niveau | Vérification |
| --- | --- |
| PHP | Capacité déduite du contexte natif ; listes explicites, `*`, formats vides, contribution ou clé refusée ; aucun droit d’édition exigé du visiteur |
| PHP | Session, contexte et brouillon vérifiés sur envoi, aperçu et confirmation ; token falsifié, expiré ou provenant d’un autre visiteur refusé |
| PHP | Contrôle réel de type, extension, taille et dimensions ; un PNG ne contourne pas un forum limité à JPG |
| PHP | Limites à 10 fichiers et 20 Mio par brouillon ; quotas session et IP partagés entre brouillons ; suppression et publication ne remettent pas les compteurs à zéro |
| PHP | Dépassement, rafale et requêtes parallèles refusés avant copie dans `IMG/` ; réservations atomiques ; rejeu idempotent sans double décompte de volume |
| PHP | Clé native invalide et piège à robots rempli refusés avant création ; NoSPAM actif : jeton absent, falsifié ou expiré, champ leurre rempli et IP refusée/suspecte bloquent le dépôt ; dépôt valide accepté sans texte de message final |
| PHP | Registre des documents en attente, identifiant d’envoi idempotent, consommation et nettoyage à 48 heures ; documents liés et pièces jointes natives préservés |
| Vitest | Dépôt visuel et source : marqueurs suivis, remplacement par `<docN>`, position et ordre, sélection conservée, un événement par étape et par fichier |
| Vitest | Plusieurs fichiers dont un refusé : fichiers valides insérés dans l’ordre, erreur isolée ; champ natif et pièce jointe courante intacts |
| Vitest | Survol indisponible sans invitation positive ; dépôt refusé sans navigation ; déplacement de texte inchangé |
| Vitest | Prévisualisation ou envoi retenu jusqu’à la fin des transferts, relancé une seule fois avec le bon bouton ; annulation sans marqueur enregistré |
| Playwright | Visiteur anonyme : dépôt JPG, document créé avant soumission, `<docN>` et aperçu dans le contenu, prévisualisation puis confirmation ; lien vers le nouvel `id_forum` uniquement |
| Playwright | Même parcours en réponse, avec visiteur connecté sur abonnement, en mode source et avec soumission AJAX |
| Playwright | Modération a priori : message et documents liés dans l’état attendu, aucun rattachement à un article publié pour contourner l’attente |
| Playwright | Dépôts multiples dans le texte et pièce jointe native simultanée : documents intégrés visibles dans le texte, pièce jointe séparée visible en vignette, sans double affichage sur le site |
| Playwright | Nouvelle image après prévisualisation : une nouvelle prévisualisation publie le contenu à jour ; confirmer l’ancien aperçu ne rattache pas les documents absents de son texte, qui restent nettoyables |
| Playwright | Erreur de saisie, prévisualisations répétées et rechargement AJAX : brouillon conservé, aucun doublon ; deux onglets ou formulaires ne consomment pas les documents de l’autre |
| Playwright | Retrait avant envoi, abandon, expiration, interruption réseau et nouvel essai : texte préservé, nettoyage des seuls documents inutilisés |
| Playwright | `<docN>` rendu comme image dans l’éditeur, la prévisualisation et le message final sans `phpbb-to-spip`, avec conservation des modèles déjà autorisés par le site |
| Régression | Champ natif et vignettes existantes, messages migrés, envois éditoriaux, collage déjà pris en charge et coexistence avec Crayons |

Exécuter les parcours de référence sous Chromium, Firefox et WebKit, sur les environnements
SPIP 4.2, 4.4 et 5 du projet. La recette du site Escal vérifie les sujets et les réponses,
la distinction `vu` et le rendu des pièces jointes indépendantes.

Le second lot ajoutera ses tests propres d’invalidation après modification du texte, ajout
ou retrait de document intégré, changement de pièce jointe native, et isolation entre
formulaires. Ils ne sont pas des critères de livraison du premier lot.

## Documentation à mettre à jour lors de la réalisation

- [Images et documents](../../site/utiliser/images-documents.md) : insertion dans le texte des
  forums, envoi anticipé et différence avec « Ajouter un document ».
- [Configuration](../../site/configurer.md) : disponibilité automatique selon le forum, formats
  natifs et portée des réglages existants.
- [Spécification des dépôts](../../specs/10-coller-images.md) : contexte de contribution publique,
  cycle de vie des documents en attente et survol dépendant de la disponibilité.
- Documentation d’intégration du site : filtrage des vignettes déjà intégrées au texte.
- Chaînes d’interface dans les langues maintenues du plugin.
