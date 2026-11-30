# Coller des images et déposer des fichiers

Vous pouvez ajouter une ou plusieurs images directement dans un article, sans passer par la boîte
« Documents » : copiez-les puis collez-les dans l’éditeur, ou glissez-les depuis votre ordinateur.
Le glisser-déposer accepte aussi les autres types de documents autorisés par votre site, comme les PDF.
Chaque fichier envoyé devient un document SPIP lié à l’article en cours d’édition. L’éditeur insère
son raccourci `<docN>` dans le texte.

![Une image ajoutée dans la zone d’édition visuelle](../medias/demo_dragdrop.png)

!!! note "Avant de commencer"
    L’option **Hors forum, choisir ou coller des images et déposer des documents** doit être activée dans
    [la configuration de l’éditeur](../configurer.md#activer-ou-desactiver-lenvoi-de-fichiers). Il faut aussi avoir
    le droit de joindre des documents à l’article. Les types et tailles acceptés dépendent des
    réglages du site.

## Choisir des images dans la barre

Placez le curseur ou sélectionnez du texte, puis activez **Ajouter une image**, après **Modèle**.
Choisissez un ou plusieurs fichiers. En mode visuel comme en source, les images s’insèrent dans
l’ordre après la sélection. En visuel, si la sélection se termine dans un bloc de code, les images
s’insèrent après ce bloc.

Dans un forum public, le bouton suit **Lien**. Si le forum accepte les PNG et les PDF, le sélecteur
propose les PNG. Utilisez le champ de pièce jointe du forum pour un PDF. Si seul le PDF est
autorisé, le bouton d’image est masqué.

## Depuis la boîte Documents

Les documents déjà joints à l’article s’affichent dans la boîte **Documents**, à côté du
formulaire. Leurs boutons de raccourci (`<doc12>`, **left**, **center**, **right**) insèrent le
modèle à la position du curseur dans l’éditeur visuel, ou à la place du texte sélectionné.

Si le curseur est dans une note ou dans une langue d’un multi en cours d’édition, le modèle y est
inséré. Si vous avez cliqué ailleurs entre-temps, il va dans le dernier éditeur visuel utilisé. En
mode source, ou si un autre champ du formulaire a le focus, SPIP traite le clic comme d’habitude.

## Dans l’éditeur visuel

Placez le curseur où vous voulez insérer l’image. Copiez une image ou plusieurs fichiers image,
puis collez-les avec **Ctrl+V** (ou **⌘+V** sur Mac). Chaque image acceptée est envoyée dans l’ordre
et un indicateur apparaît à sa place pendant l’envoi. Une fois l’envoi terminé, il est remplacé
par l’aperçu du modèle SPIP `<docN>`. Si vous aviez sélectionné du texte, celui-ci est conservé :
les images s’ajoutent après la sélection.

Pour déposer des fichiers, glissez-en un ou plusieurs sur la zone de l’éditeur. L’indication
**Déposer les fichiers** apparaît au survol. Relâchez la souris à l’endroit voulu : les fichiers
sont traités dans l’ordre et chacun reçoit son raccourci. Un dépôt sur un bloc de code place les
raccourcis après ce bloc. Vous pouvez déposer des images et d’autres documents acceptés par SPIP
dans le même geste.

Le collage privilégie le texte ou le HTML lorsque le presse-papiers contient aussi un véritable
passage de texte : ce passage est collé normalement et les images jointes sont ignorées. Le dépôt,
lui, traite les fichiers même lorsqu’ils sont accompagnés de texte ou de HTML.

## Dans l’édition du code source

Cliquez sur **Source** pour modifier directement les raccourcis SPIP. Le collage d’une ou plusieurs
images fonctionne aussi dans cette zone. Pendant chaque envoi, un repère provisoire
`<!-- envoi… -->` apparaît après le curseur ou le texte sélectionné. Il est remplacé par `<docN>`
quand l’envoi aboutit. Le texte sélectionné reste en place.

Le glisser-déposer fonctionne également en mode source. Les raccourcis sont insérés **après la
sélection du texte**, quelle que soit la position de la souris dans la zone de code : un champ
texte ne donne pas à l’éditeur le point précis du dépôt. Le survol affiche la même indication
**Déposer les fichiers**.

Pendant un envoi, vous pouvez continuer à écrire. La bascule entre les modes est temporairement
bloquée pour conserver les repères au bon endroit. Si vous cliquez sur **Enregistrer**, l’éditeur
attend la fin des envois avant de soumettre le formulaire ; **Enregistrer sans attendre** les
abandonne et enregistre le texte sans repère provisoire. Un échec est indiqué sous l’éditeur et
n’insère aucun raccourci.

## Avec Crayons

Le collage d’images fonctionne aussi dans un article modifié avec **Crayons**, lorsque l’éditeur
visuel est [activé dans les crayons](../configurer.md#choisir-ou-lediteur-apparait). Dans les deux
modes, l’éditeur gère le dépôt sur sa zone : chaque document est lié à l’article et son raccourci
`<docN>` est inséré dans le texte. En mode source, il se place après la sélection.

Si l’option expérimentale de dépôt de **Crayons** (`crayons/upload`) est activée, elle conserve sa
propre zone de dépôt dans le panneau latéral. Un fichier déposé sur ce panneau est géré par
Crayons ; son raccourci apparaît dans le panneau et n’est pas inséré automatiquement dans le
texte. Si l’éditeur visuel est désactivé dans les crayons, Crayons conserve aussi son comportement
habituel sur la zone de texte.

## Dans les forums publics

Quand l’éditeur est actif dans le site public, un membre connecté peut aussi déposer des images et
des documents dans le texte de son message de forum. Il colle ou glisse le fichier comme dans un
article. L’éditeur insère le raccourci `<docN>` à l’endroit du dépôt, et l’image apparaît dans
l’aperçu de l’éditeur et dans la prévisualisation du forum.

Le document reste en attente jusqu’à la publication du message. Il est alors rattaché au message,
s’il figure encore dans son texte. Un document déposé puis retiré du texte, ou dont le message n’a
jamais été envoyé, est supprimé au bout de 48 heures.

Seuls les documents de votre message s’affichent : un raccourci `<docN>` qui désigne un autre
document du site reste du texte. Seuls les modèles `doc`, `img` et `emb` sont concernés ; les
autres suivent la règle de SPIP pour les forums, qui n’en autorise aucun par défaut.

Le champ **Ajouter un document** du formulaire de forum garde son rôle : il joint un fichier au
message, en dehors du texte. Les deux peuvent servir dans le même message.

Un visiteur non connecté n’a pas le dépôt, même sur un forum ouvert à tous : son éditeur
fonctionne sans l’envoi de fichiers.
