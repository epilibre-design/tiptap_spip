# Porte-plume en mode source

## Parcours

Aujourd’hui, le passage en mode source affiche le textarea brut sous la barre de l’éditeur. Tous ses boutons sont grisés, sauf Source, Plein écran et Ajouter une image. La personne qui écrit en raccourcis SPIP perd donc les aides du porte-plume qu’elle connaissait avant l’installation de tiptap_spip.

Désormais, en mode source, le textarea retrouve la barre du porte-plume de SPIP : gras, italique, intertitres, listes, liens, notes, caractères spéciaux, etc. La barre de l’éditeur visuel disparaît. Trois boutons s’ajoutent en fin de barre du porte-plume, après un séparateur, pour garder les fonctions propres à l’éditeur :

| Bouton | Icône | Condition d’affichage | Action |
| --- | --- | --- | --- |
| Ajouter une image | `ri-image-add-line` (celle de la barre visuelle) | mêmes règles que le bouton visuel : prévu par la barre, non désactivé pour l’espace, formats d’image collables annoncés ([spec du bouton](2026-11-29-bouton-ajout-image-design.md)) | sélecteur de fichiers, insertion après la sélection du textarea |
| Plein écran | `ri-fullscreen-line` / `ri-fullscreen-exit-line` | bouton `pleinEcran` non désactivé | bascule le plein écran ; icône et libellé suivent l’état |
| Mode visuel | `ri-pencil-line` (crayon) | toujours | retour au mode visuel, comme `Mod-Shift-E` |

Au retour en visuel, la barre du porte-plume est masquée avec le textarea et la barre de l’éditeur réapparaît. Le comportement est le même pour toutes les instances : pas d’option de configuration.

## Quand le porte-plume est utilisé

Le porte-plume est posé au passage en source si toutes ces conditions sont réunies ; sinon le comportement actuel est conservé (barre de l’éditeur avec les boutons hors source grisés).

1. La barre de l’éditeur n’est pas `modele` (textarea des paramètres d’un modèle : le porte-plume n’y a pas sa place, spec 06 §2).
2. jQuery, `$.fn.barre_outils`, `$.fn.markItUpRemove` et la définition `window['barre_outils_' + nom]` existent. Cette présence effective est le seul contrôle de chargement : dans le site public, le porte-plume ne charge son script que si son autorisation le permet (méta `barre_outils_public` par défaut, mais aussi constante `PORTE_PLUME_PUBLIC` ou autorisation surchargée, `porte_plume_pipelines.php`), et tiptap_spip ne cherche pas à refaire ce calcul.
3. Le choix de barre ci-dessous ne renvoie pas « aucune ».

La disponibilité est évaluée au passage en source tant que le porte-plume n’a pas été posé. Au montage d’une instance dont le mode mémorisé est source (spec 06 §3), si le porte-plume n’est pas encore chargé, un nouvel essai a lieu à l’événement `load` de la fenêtre.

### Choix de la barre du porte-plume

Il reprend les règles de `porte_plume_start.js.html` :

- classe `inserer_barre_forum` ou `textarea_forum` du textarea : `forum` (pose explicite, indépendante du réglage des forums) ;
- sinon classe `inserer_barre_edition` : `edition` ;
- sinon barre de l’éditeur `forum` (textarea `texte` d’un formulaire de forum, posé automatiquement par SPIP) : `forum` si la configuration SPIP `forums_afficher_barre` ne vaut pas `non`, « aucune » sinon. La valeur est transmise par `spipConfig.tiptap_spip.porte_plume_forum` (booléen), le script ne pouvant pas la lire ;
- sinon (`edition`, `minimale`, barre déclarée par un tiers) : `edition`.

La prévisualisation du porte-plume (onglets Voir / Modifier, `barre_previsualisation`) n’est pas activée : le mode visuel joue ce rôle. La classe `no_previsualisation` reste sur le textarea.

## Comportement détaillé

### Cycle de vie

- **Première pose** (premier passage en source où le porte-plume est disponible) : retirer la classe `no_barre`, appeler `$(textarea).barre_outils(nom)`, puis ajouter les trois boutons à la barre construite par markItUp.
- **Retour en visuel** : le porte-plume n’est pas retiré. Son enveloppe (voir Mise en page) est masquée avec le textarea, et réaffichée au passage suivant en source. Raison : `markItUpRemove()` ne détache que les écouteurs du namespace `.markItUp`, alors que markItUp pose aussi un `keyup` sans namespace (`jquery.markitup_pour_spip.js:212`, SPIP 4.4 et 5.0). Un retrait à chaque bascule accumulerait un écouteur par aller-retour.
- **Destruction de l’instance** : `$(textarea).markItUpRemove()`, puis remettre `no_barre`. markItUp remet le textarea à la place de son enveloppe, dans le wrapper ; la restitution du textarea (spec 02) se fait ensuite comme aujourd’hui. Le seul `keyup` résiduel ne fait que mémoriser l’état des touches de modification.
- **Focus mémorisé par markItUp** : `$.markItUp.focused` désigne la dernière zone markItUp qui a eu le focus, et sert aux insertions externes (`$.markItUp({ replaceWith })`). Au retour en visuel et à la destruction, si elle désigne ce textarea, elle est remise à `null` : une insertion externe n’écrit pas dans un textarea masqué, dont le contenu serait ensuite écrasé par l’éditeur.
- Le script du porte-plume relance sa pose à chaque `onAjaxLoad` ; il ignore les textareas `.no_barre` et `.markItUpEditor`. Le textarea reste protégé avant la première pose, et n’est pas équipé deux fois ensuite.
- Une erreur pendant la pose (définition de barre invalide, markItUp défaillant) est rattrapée : le porte-plume est retiré s’il a été posé partiellement, `no_barre` est remis, un avertissement est écrit dans la console, et le mode source s’affiche avec la barre de l’éditeur (repli). Pas de nouvel essai pour cette instance.

### Boutons ajoutés

- Ils ne passent pas par le `markupSet` de markItUp : celui-ci lance toujours une insertion après le clic, et sa propriété `call` est une chaîne évaluée. Ils sont créés comme éléments `li.markItUpButton.tts-pp-<nom>` contenant un lien `a[href="#"][role="button"]`, avec leurs propres écouteurs, et précédés d’un `li.markItUpSeparator`.
- Icône SVG en ligne (générée par `npm run icones`), 16 px, aux couleurs du porte-plume ; le texte du lien est le libellé, masqué visuellement.
- Nom accessible et `title` : libellé et raccourci, comme les boutons de la barre visuelle (« Mode visuel (Ctrl+Maj+E) », « Plein écran (F11) »). `aria-pressed` sur Plein écran.
- Visibilité d’Ajouter une image et état de Plein écran mis à jour aux mêmes moments que dans la barre de l’éditeur (arrivée de la configuration de dépôt, bascule du plein écran).
- Libellés : nouvelle chaîne `mode_visuel` (fr, en) ; `ajouter_image`, `outil_plein_ecran` et `outil_plein_ecran_sortir` existent déjà.

### Clavier et focus

- Le porte-plume retire ses boutons de l’ordre de tabulation (`tabindex="-1"`, et leur `focusin` renvoie au textarea). Les trois boutons ajoutés, eux, restent dans l’ordre de tabulation. Placés au-dessus du textarea, ils le précèdent : Maj+Tab depuis le textarea les atteint. Ils sont le seul chemin visible pour revenir au visuel ou sortir du plein écran. Entrée et Espace les activent.
- Mode visuel (bouton ou raccourci) : le focus va à l’éditeur visuel, comme aujourd’hui (`toggleMode`).
- Passage en source depuis la barre de l’éditeur : le focus va au textarea, comme aujourd’hui.
- Plein écran depuis le porte-plume : le focus reste sur le bouton, qui change de libellé.
- Ajouter une image : focus rendu au textarea après validation ou annulation du sélecteur (spec du bouton).
- `Mod-Shift-E`, `F11` et `Échap` restent écoutés en capture sur `.tts-editor` : ils passent avant les écouteurs de markItUp posés sur le textarea.
- Les raccourcis du porte-plume (`Ctrl+B`, `Ctrl+I`, `Ctrl+H`, `Ctrl+L`, `Ctrl+Q` par ses `accesskey`) fonctionnent dans le textarea. Aucun ne recoupe ceux de l’instance.

### Barre de l’éditeur en mode source

Masquée quand le porte-plume est posé. Exception : un composant tiers déclaré actif en mode source (propriété `source: true` renvoyée par sa fabrique `Toolbar.registerComponent`, non documentée en spec 07 à ce jour) y reste visible seul ; la barre n’est masquée que s’il n’en reste aucun. Les composants du cœur marqués `source` (Source, Plein écran, Ajouter une image) sont remplacés par les boutons ajoutés au porte-plume et masqués.

En repli (porte-plume indisponible), rien ne change : la barre reste affichée, boutons hors source grisés.

### Insertions venues d’ailleurs

- **Documents joints** (boutons « insérer » de l’espace privé) : en mode source, `insererDocumentJoint` laisse déjà faire SPIP. `barre_inserer()` (`prive/javascript/spip_barre.js` en 4.4, `javascript/barre_inserer.js` du porte-plume en 5.0) écrit dans `document.activeElement`, sans markItUp. Le bouton agit au `mousedown` avec `return false`, ce qui laisse le focus au textarea s’il l’avait. Comportement inchangé, mais vérifié en recette avec le porte-plume posé.
- **Catalogue des modèles** : bouton Modèle masqué en mode source ; `ouvrirCatalogue` continue de remettre `$.markItUp.focused` à `null` pour ses propres ouvertures depuis le visuel.
- **Glisser-déposer et collage d’images** : inchangés. Les écouteurs sont posés en capture sur le wrapper (spec 10 §8), qui contient toujours le textarea et la barre du porte-plume. Un fichier déposé sur la barre du porte-plume est traité comme un dépôt dans le textarea.

### Mise en page

- markItUp enveloppe le textarea (`jquery.markitup_pour_spip.js:177-189`, identique en SPIP 4.4 et 5.0) :

  ```
  div (nameSpace, sans classe par défaut)
  └ div.markItUp
    └ div.markItUpContainer
      ├ div.markItUpHeader > ul   (boutons)
      ├ textarea.markItUpEditor
      └ div.markItUpFooter        (poignée de redimensionnement)
  ```

  Le textarea n’est donc plus enfant direct du wrapper. L’enveloppe extérieure reçoit la classe `tts-porte-plume` (repère CSS et cible du masquage en visuel).
- En plein écran, `.tts-porte-plume`, `.markItUp` et `.markItUpContainer` forment une colonne flexible jusqu’au textarea, qui occupe la hauteur restante sous la barre du porte-plume ; le pied `.markItUpFooter` est masqué. Les règles actuelles visant `.tts-editor--plein-ecran > textarea` restent pour le repli.
- La barre d’état reste sous l’enveloppe, qui occupe la place du textarea.

## Compatibilité

- SPIP 4.2, 4.4 : `plugins-dist/porte_plume`. SPIP 5.0 : `plugins-dist/spip/porte-plume` (version 4.0.0-dev), même API (`$.fn.barre_outils`, `.no_barre`, `.markItUpEditor`) et même DOM markItUp, vérifiés sur le site jetable 5.0-dev.
- Porte-plume absent (dossier retiré) ou non chargé : repli.

## Livraison

- Code : `src/main.js` (pose dans `toggleMode`, masquage, retrait dans `destroy`), nouveau module `src/hosts/portePlume.js` (disponibilité, choix de la barre, boutons ajoutés), `src/ui/Toolbar.js` (masquage en mode source), CSS, icônes, libellés, `porte_plume_forum` dans `tiptap_spip_config.js.html`.
- Specs : mise à jour de 06 §1 (schéma), §3 (Modes, réponse à Q4) et §6 (raccourcis).
- Documentation du site : page « Utiliser » sur le mode source (fr, en).
- CHANGELOG : entrée [Non publié].

## Critères de recette

Tests unitaires (jsdom, faux `$.fn.barre_outils` / `markItUpRemove` qui reproduisent l’enveloppe) :

- pose au premier passage en source, masquage au retour, réaffichage sans nouvelle pose, retrait à la destruction ;
- barre choisie pour chaque cas du choix de barre, dont `inserer_barre_forum` avec `porte_plume_forum: false` (porte-plume posé) et barre `forum` sans classe avec `porte_plume_forum: false` (repli) ;
- repli dans chaque cas d’indisponibilité (barre `modele`, porte-plume absent, définition absente, erreur pendant la pose) ;
- nouvel essai à `load` quand le mode mémorisé est source et que le porte-plume arrive après ;
- `$.markItUp.focused` remis à `null` au retour en visuel et à la destruction ;
- boutons ajoutés : présence selon les conditions, actions, nom accessible, `aria-pressed`, activation par Entrée et Espace, focus après action ;
- barre de l’éditeur masquée en source, sauf composant tiers `source: true`.

Tests e2e (site jetable 4.4.31 ; reprise des cas principaux sur 5.0-dev), avec le vrai markItUp :

- article : passage en source, barre du porte-plume visible, gras inséré par le porte-plume, retour par le bouton crayon, texte conservé ;
- dix allers-retours source/visuel : une seule barre du porte-plume, raccourci `Ctrl+B` du porte-plume appliqué une seule fois ;
- clavier seul : Maj+Tab depuis le textarea jusqu’au bouton crayon, activation par Espace, focus dans l’éditeur visuel ;
- plein écran en source : barre en haut, textarea pleine hauteur, sortie par le bouton et par `Échap` ;
- ajout d’image par le bouton du porte-plume ; glisser-déposer d’une image sur le textarea et sur la barre du porte-plume ;
- insertion d’un document joint en mode source, textarea focalisé ;
- forum public sans le script du porte-plume (méta `barre_outils_public` à `non`) : repli sur la barre de l’éditeur ;
- rechargement AJAX du formulaire en mode source : un seul porte-plume ;
- axe-core sans nouvelle violation en mode source.
