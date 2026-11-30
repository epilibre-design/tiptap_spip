# Plugins complémentaires

Les plugins de cette page sont facultatifs : l’éditeur visuel fonctionne sans eux.
Vous pouvez les activer dans la gestion des plugins de SPIP. Le **porte-plume**, livré avec SPIP,
cohabite avec l’éditeur visuel.

## Porte-plume

Le porte-plume fait partie des plugins livrés avec SPIP. L’éditeur visuel ne s’appuie pas sur lui :
il reconnaît les champs équipés de ses barres d’édition et de forum, retire la barre et prend sa
place. Le porte-plume reste disponible sur les champs que vous excluez dans la
[configuration](../configurer.md).

Le bouton **Source** de l’éditeur visuel affiche les raccourcis SPIP dans une simple zone de texte,
sans la barre du porte-plume.

Documentation du plugin : [Porte-plume sur SPIP-Contrib](https://contrib.spip.net/Porte-plume-3117).

## Insérer modèles

Ce plugin ajoute au bouton **Modèle** un catalogue et des formulaires qui permettent d’insérer un
modèle ou de modifier les paramètres d’un modèle existant. Son catalogue dépend des modèles
configurés dans le plugin et des droits de l’auteur.

Sans Insérer modèles, vous pouvez toujours saisir directement un raccourci comme `<doc12|center>`.
Avec la version actuelle de ce plugin, son catalogue n’est pas disponible sous SPIP 5. Voir aussi
[Contenu SPIP](../utiliser/contenus-spip.md#images-documents-et-autres-modeles).

Documentation du plugin : [Insérer modèles sur SPIP-Contrib](https://contrib.spip.net/Plugin-Inserer-Modeles).

## Coloration Code

Ce plugin colore le code des blocs de code sur le site public. Quand il est actif, l’éditeur
visuel colore aussi les blocs de code pendant la saisie, avec les mêmes langages et le même thème
que le site : tapez par exemple ```` ```php ```` suivi d’une espace, puis votre code.

Le langage vient du bloc (```` ```php ````) ou de la classe de la balise (`<code class="css">`).
Un bloc sans langage reste en texte brut. Sans Coloration Code, l’éditeur ne colore pas le code :
il affiche seulement le langage des blocs ```` ```php ```` en haut à droite, comme SPIP.

Documentation du plugin : [Coloration Code sur SPIP-Contrib](https://contrib.spip.net/Coloration-Code).

## Markdown

Ce plugin permet d’écrire du Markdown dans un texte SPIP, entre `<md>` et `</md>`. Quand il est
actif, l’éditeur visuel affiche chaque bloc `<md>…</md>` comme un bloc de texte brut marqué
« Markdown » : vous y modifiez le Markdown tel quel. Le gras, l’italique ou les liens de la barre
ne s’y appliquent pas : ils écriraient des raccourcis SPIP, que le Markdown afficherait tels
quels. Le bloc doit commencer exactement par `<md>` (sans attribut) et occuper son propre
paragraphe ; sinon, il reste en source.

Si le plugin est réglé sur la syntaxe Markdown par défaut, l’éditeur visuel ne s’installe pas sur
le champ texte, qui est en Markdown ; le plugin markdown_editor peut l’équiper.

Documentation du plugin : [Markdown sur git.spip.net](https://git.spip.net/spip-contrib-extensions/markdown).

## Citations bien balisées

Avec ce plugin, une citation courte `<quote>…</quote>` peut figurer au fil d’un paragraphe.
L’éditeur l’affiche entre guillemets, et le bouton **Citation** entoure de cette balise les mots
sélectionnés. Sans sélection, **Citation** crée toujours une citation de bloc. Voir
[Citations et poésie](../utiliser/contenus-spip.md#citations-et-poesie).

Documentation du plugin : [Citations bien balisées sur SPIP-Contrib](https://contrib.spip.net/Citations-bien-balisees).

## Enluminures typographiques et Intertitres hiérarchiques

Ces plugins ajoutent des niveaux d’intertitres : `{{{**…}}}`, `{{{***…}}}`… Quand l’un d’eux est
actif, l’éditeur lit et écrit ces raccourcis, et le menu **Titre** propose leurs niveaux. Avec
Enluminures typographiques, `{{{…}}}` devient un titre de niveau 3. Les titres numérotés
(`{{{#…}}}`) restent en source. Voir [Régler l’édition](../configurer.md#regler-ledition).

## Crayons

Avec Crayons, l’éditeur visuel peut équiper la modification d’un texte directement sur le site
public. Activez **Dans les crayons** dans la [configuration](../configurer.md#choisir-ou-lediteur-apparait).
Le collage d’images y fonctionne aussi : voir
[Avec Crayons](../utiliser/images-documents.md#avec-crayons).

Documentation du plugin : [Crayons sur SPIP-Contrib](https://contrib.spip.net/Les-Crayons).
