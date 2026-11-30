# Premiers pas

## Modifier un texte existant

1. Ouvrez un article dans l’espace privé et cliquez sur **Modifier**.
2. Placez le curseur dans le champ **Texte**. Si l’éditeur visuel est activé sur ce champ,
   la barre d’outils s’affiche au-dessus du texte.
3. Sélectionnez quelques mots, puis cliquez sur **Gras** ou **Italique**.
4. Enregistrez avec le bouton du formulaire SPIP, comme d’habitude.

L’éditeur vous montre une représentation du contenu ; la page publique continue d’utiliser les
traitements habituels de SPIP. Les textes déjà enregistrés peuvent être ouverts et modifiés sans
étape de migration.

## Se repérer dans la barre

![Barre de l’éditeur avec ses groupes d’outils repérés de A à P](medias/barre-de-l-editeur.png)

Les lettres de la capture repèrent les groupes d’outils suivants. Cliquez sur leur nom pour
retrouver les explications détaillées.

| Repère | Outils | À quoi ils servent |
|---|---|---|
| **A** | [Annuler / Rétablir](utiliser/contenus-spip.md#quelques-raccourcis-clavier) | Annuler la dernière modification ou rétablir une modification annulée. |
| **B** | [Titres / Listes](utiliser/contenus-spip.md#titres-et-listes) | Transformer les paragraphes en intertitres, en listes à puces ou en listes numérotées ; indenter les éléments de liste. |
| **C** | [Citation / Poésie](utiliser/contenus-spip.md#citations-et-poesie) | Présenter une citation ou conserver les retours à la ligne d’un passage en poésie. |
| **D** | [Bloc de code](utiliser/contenus-spip.md#un-bloc-de-plusieurs-lignes) | Saisir un exemple de code sur plusieurs lignes, sans interpréter ses raccourcis SPIP. |
| **E** | [Gras / Italique / Barré](utiliser/contenus-spip.md#mise-en-forme) | Appliquer ou retirer ces effets sur les mots sélectionnés. |
| **F** | [Exposant / Indice](utiliser/contenus-spip.md#mise-en-forme) | Placer les caractères sélectionnés en exposant ou en indice. |
| **G** | [Code](utiliser/contenus-spip.md#quelques-mots-de-code-dans-une-phrase) | Présenter un court extrait de code à l’intérieur d’une phrase. |
| **H** | [Lien](utiliser/contenus-spip.md#liens-vers-une-page-ou-un-document) | Créer ou modifier un lien vers une adresse web, un article, une rubrique ou un document du site. |
| **I** | [Note de bas de page](utiliser/notes-de-bas-de-page.md) | Insérer une note et modifier son contenu dans une fenêtre dédiée. |
| **J** | [Glossaire](utiliser/contenus-spip.md#notes-et-glossaires) / Abréviation | Relier un terme à sa définition ; préciser la signification d’une abréviation. |
| **K** | [Modèle](utiliser/contenus-spip.md#images-documents-et-autres-modeles) / [Ajouter une image](utiliser/images-documents.md) | Insérer un modèle SPIP ou choisir des images sur votre appareil. |
| **L** | [Alignement](utiliser/contenus-spip.md#mise-en-forme) | Aligner les blocs de texte à gauche, au centre, à droite ou les justifier. |
| **M** | [Tableau](utiliser/tableaux.md) | Créer un tableau et gérer ses lignes, colonnes, en-têtes et cellules fusionnées. |
| **N** | [Guillemets / Caractères / Emoji](utiliser/contenus-spip.md#mise-en-forme) | Entourer la sélection de guillemets ou insérer un caractère spécial ou un emoji. |
| **O** | [Source](#passer-en-source-et-revenir) | Afficher et modifier les raccourcis SPIP de l’article, puis revenir au visuel. |
| **P** | [Plein écran](#agrandir-la-zone-decriture) | Agrandir la zone de saisie pour écrire plus confortablement. |

Survolez un bouton pour lire son nom et, lorsqu’il existe, son raccourci clavier.
Selon la configuration et le contenu, la barre peut aussi proposer les outils
[Multilingue et langue affichée](utiliser/multilinguisme.md), absents de cette capture.

La barre reste visible pendant le défilement du formulaire. Les boutons disponibles dépendent du
champ : un commentaire de forum, par exemple, a une barre plus courte qu’un article.

## Insérer un emoji

Cliquez sur **Emoji** dans la barre pour parcourir le sélecteur, ou utilisez le petit bouton
près du texte d’une note ou de chaque langue d’un multi. Le choix remplace le texte sélectionné.
Les noms recherchés sont anglais, par exemple `heart` ou `smile`.

Vous pouvez aussi saisir `:h` après un espace ou au début d’une ligne. La liste propose six
emojis et s’affine à chaque caractère ; **Plus…** ouvre le sélecteur complet. Utilisez Bas puis
Entrée pour choisir, ou cliquez sur un résultat. Un espace ferme la liste ; Échap l’annule.
Entrée sans choix actif garde sa fonction habituelle. Les écritures `:smile:` et `:)` déjà
présentes dans le texte restent littérales.

## Passer en source et revenir

Cliquez sur **Source** pour voir et modifier les raccourcis SPIP, par exemple `{{gras}}` ou
`[texte->art12]`. Si le porte-plume de SPIP est actif sur ce champ, sa barre d’outils remplace
celle de l’éditeur en mode source, comme sans tiptap_spip, avec sa prévisualisation là où SPIP la
propose. Pour revenir à l’affichage visuel, cliquez sur le bouton **Mode visuel** (le crayon, en fin
de barre du porte-plume), ou de nouveau sur **Source** quand le porte-plume n’est pas là. L’éditeur
relit alors le texte source. Votre choix de mode est mémorisé dans ce navigateur ; un administrateur peut aussi
choisir le [mode initial du site](configurer.md).

Si un fragment particulier reste affiché comme du code dans la vue visuelle, ouvrez-le en cliquant
dessus ou passez en **Source** pour le corriger. Les [anomalies de syntaxe](utiliser/erreurs-de-syntaxe.md) sont indiquées
sous l’éditeur.

## Agrandir la zone d’écriture

Le bouton **Plein écran** agrandit l’éditeur ; appuyez sur **Échap** pour revenir au formulaire.
En mode source avec le porte-plume, l’éditeur quitte le plein écran ; celui de la prévisualisation
du porte-plume se quitte par **Échap**, avant de revenir au visuel.
Dans les fenêtres de lien ou de note, **Échap** ferme d’abord la fenêtre ouverte.

Pour aller plus loin, voir [Contenu SPIP](utiliser/contenus-spip.md).
