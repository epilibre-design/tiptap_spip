# Porte-plume en mode source

## Parcours

Aujourd’hui, le passage en mode source affiche le textarea brut sous la barre de l’éditeur. Tous ses boutons sont grisés, sauf Source, Plein écran et Ajouter une image. La personne qui écrit en raccourcis SPIP perd donc les aides du porte-plume qu’elle connaissait avant l’installation de tiptap_spip.

Désormais, en mode source, le textarea retrouve le porte-plume de SPIP tel que SPIP l’aurait posé : sa barre (gras, italique, intertitres, listes, liens, notes, caractères spéciaux, etc.) et, là où SPIP l’active, sa prévisualisation (onglets Voir / Éditer et son propre plein écran). La barre de l’éditeur visuel disparaît.

Un seul bouton s’ajoute en fin de barre du porte-plume, après un séparateur : **Mode visuel**, icône crayon (`ri-pencil-line`), qui revient au mode visuel comme `Mod-Shift-E`. Au retour en visuel, le porte-plume est masqué avec le textarea et la barre de l’éditeur réapparaît.

Le comportement est le même pour toutes les instances : pas d’option de configuration.

### Principes

- **Le porte-plume est utilisé tel qu’il est.** Ses défauts actuels (accessibilité au clavier, Maj+Tab bloqué dans le textarea, retrait incomplet…) sont acceptés et ne sont pas contournés par tiptap_spip. Ils sont relevés pour ses mainteneurs dans un document séparé (branche `docs/tickets-porte-plume`).
- **Le porte-plume ne perturbe pas tiptap_spip.** Rien de ce qu’il pose (classes, enveloppes, écouteurs, plein écran de sa prévisualisation, `$.markItUp.focused`) ne doit subsister ni agir sur l’éditeur en mode visuel, ni sur le textarea restitué à la destruction.
- **La configuration de tiptap_spip n’a pas d’effet sur le porte-plume.** Les boutons désactivés par espace (#18) valent pour l’éditeur visuel seulement ; la barre du porte-plume reste réglée par ses propres moyens (pipeline `porte_plume_barre_pre_charger`, plugins qui la modifient).
- **Pas de fonction de l’éditeur greffée au porte-plume**, hormis le retour au visuel : ni plein écran (le porte-plume a le sien, dans sa prévisualisation), ni ajout d’image. Ajouter un tel mécanisme au porte-plume relève de ses mainteneurs, qui pourront reprendre le code de tiptap_spip.

## Quand le porte-plume est utilisé

Le porte-plume est posé au passage en source si toutes ces conditions sont réunies ; sinon le comportement actuel est conservé (repli : barre de l’éditeur avec les boutons hors source grisés).

1. La barre de l’éditeur n’est pas `modele` (textarea des paramètres d’un modèle, spec 06 §2).
2. jQuery, `$.fn.barre_outils`, `$.fn.markItUpRemove` et la définition `window['barre_outils_' + nom]` existent. Cette présence effective est le seul contrôle de chargement : dans le site public, le porte-plume ne charge son script que si son autorisation le permet (méta `barre_outils_public` par défaut, mais aussi constante `PORTE_PLUME_PUBLIC` ou autorisation surchargée, `porte_plume_pipelines.php`), et tiptap_spip ne refait pas ce calcul.
3. Le choix de barre ci-dessous ne renvoie pas « aucune ».

La disponibilité est évaluée au passage en source tant que le porte-plume n’a pas été posé. Une instance restée en repli alors qu’elle est en mode source (porte-plume arrivé après sa bascule) fait un nouvel essai :

- à l’événement `load` de la fenêtre, s’il n’a pas encore eu lieu ;
- à chaque `onAjaxLoad`, qui appelle déjà `tiptap_spip_init()` : celle-ci parcourt aussi les instances montées, en source et en repli, et retente la pose.

Un repli dû à une erreur de pose n’est pas retenté (voir Cycle de vie).

### Choix de la barre et de la prévisualisation

Ils reproduisent la suite d’appels de `porte_plume_start.js.html` (identique en SPIP 4.4 et 5.0), dans son ordre. Chaque appel ignore un textarea déjà équipé : `.markItUpEditor` pour une barre, `.pp_previsualisation` pour une prévisualisation. Le calcul se fait donc en parcourant les étapes, sans s’arrêter à la première :

1. textarea `.inserer_barre_forum` dans un `.formulaire_spip` : barre `forum` ;
2. textarea `.inserer_barre_edition` dans un `.formulaire_spip` : barre `edition` ;
3. textarea `.inserer_previsualisation` dans un `.formulaire_spip` : prévisualisation. Sans barre posée aux étapes précédentes, le porte-plume lui crée une barre `vide` (`jquery.previsu_spip.js:24`) ;
4. si la pose automatique est active (`_PORTE_PLUME_INSERER_AUTO_NAME_TEXTE`, vraie par défaut) :
   1. textarea `.textarea_forum` : barre `forum` ;
   2. si `forums_afficher_barre` ne vaut pas `non`, textarea `[name=texte]` dans un `.formulaire_forum` : barre `forum` ;
   3. textarea `[name=texte]` dans un `.formulaire_spip`, sauf dans `#formulaire_forum` quand `forums_afficher_barre` vaut `non` : barre `edition`, puis prévisualisation.

Le résultat est un couple (barre, prévisualisation oui/non). Un textarea qu’aucune étape ne touche n’a pas de porte-plume, et le mode source reste en repli : là où SPIP n’en aurait pas mis, tiptap_spip n’en met pas. Exemple : un `[name=texte]` portant aussi `.inserer_previsualisation` reçoit la barre `vide` avec la prévisualisation à l’étape 3, puis l’étape 4.3 l’ignore, comme dans SPIP.

La pose appelle les fonctions du porte-plume dans le même ordre que lui (`barre_outils(nom)` si une barre est choisie aux étapes 1, 2, 4.1 à 4.3, `barre_previsualisation()` aux étapes 3 et 4.3), ce qui laisse le porte-plume créer lui-même la barre `vide`. La classe `no_previsualisation`, posée au montage de l’éditeur, est retirée avant la pose quand une prévisualisation est prévue.

Les deux réglages côté serveur sont transmis par `spipConfig.tiptap_spip.porte_plume` : `{ auto_texte: bool, forum: bool }`. Les autres conditions se lisent dans le DOM.

## Comportement détaillé

### Cycle de vie

- **Première pose** (premier passage en source où le porte-plume est disponible) : retirer `no_barre` (et `no_previsualisation` si la prévisualisation s’applique), appeler `$(textarea).barre_outils(nom)` puis, le cas échéant, `barre_previsualisation()`, et ajouter le bouton Mode visuel à la barre construite par markItUp.
- **Bascule refusée** : le retour en visuel peut échouer (source non représentable, `TextareaBridge.setMode` renvoie `false` ; envoi en cours, `toggleMode` refuse et le signale). Dans ces deux cas rien ne change : le textarea, le porte-plume et le focus restent en place, et la barre de l’éditeur reste masquée. Tout ce qui suit ne se fait qu’après une bascule réussie.
- **Retour en visuel** : le porte-plume n’est pas retiré, son enveloppe (voir Mise en page) est masquée avec le textarea, et réaffichée au passage suivant en source. Poser une fois et masquer est plus simple que poser et retirer à chaque bascule, et n’accumule pas d’écouteurs (le retrait de markItUp en laisse un, `jquery.markitup_pour_spip.js:212`).
  - Si la prévisualisation est en plein écran (classe `fullscreen` sur le `.markItUpContainer`), elle en sort d’abord (clic simulé sur son onglet `.fullscreen`) : sinon la classe `markitup-fullscreen` resterait sur `body`.
  - Si l’onglet Voir est actif, l’onglet Éditer est réactivé (clic simulé sur `.previsuEditer`), pour retrouver le textarea au retour en source.
  - `$.markItUp.focused`, dernière zone markItUp focalisée et cible des insertions externes (`$.markItUp({ replaceWith })`), est remise à `null` si elle désigne ce textarea : masqué, son contenu serait écrasé par l’éditeur. Ce nettoyage découle du masquage choisi par tiptap_spip, ce n’est pas un contournement d’un défaut du porte-plume.
- **Destruction de l’instance** : mêmes sorties de la prévisualisation, `$(textarea).markItUpRemove()`, retrait de la classe `pp_previsualisation` (que `markItUpRemove()` laisse, `jquery.markitup_pour_spip.js:845`, et qui empêcherait une nouvelle prévisualisation sur ce textarea), remise de `no_barre` et `no_previsualisation`, nettoyage de `$.markItUp.focused`. Le textarea restitué est ainsi dans l’état où l’éditeur l’a trouvé, et un nouveau montage de tiptap_spip sur lui repart de zéro. markItUp remet le textarea à la place de son enveloppe ; la restitution du textarea (spec 02) se fait ensuite comme aujourd’hui.
- Le script du porte-plume relance sa pose à chaque `onAjaxLoad` ; il ignore les textareas `.no_barre` / `.no_previsualisation` et ceux déjà équipés. Le textarea reste protégé avant la première pose, et n’est pas équipé deux fois ensuite.
- Une erreur pendant la pose (définition de barre invalide, markItUp défaillant) est rattrapée : le porte-plume est retiré s’il a été posé partiellement, les classes sont remises, un avertissement est écrit dans la console, et le mode source s’affiche en repli. Pas de nouvel essai pour cette instance.

### Bouton Mode visuel

- Il ne passe pas par le `markupSet` de markItUp : celui-ci lance toujours une insertion après le clic, et sa propriété `call` est une chaîne évaluée. Il est créé comme élément `li.markItUpButton.tts-pp-visuel` contenant un lien `a[href="#"][role="button"]`, avec ses propres écouteurs, et précédé d’un `li.markItUpSeparator`.
- Icône SVG en ligne `ri-pencil-line` (générée par `npm run icones`), 16 px, aux couleurs du porte-plume ; le texte du lien est le libellé, masqué visuellement.
- Nom accessible et `title` : « Mode visuel (Ctrl+Maj+E) », nouvelle chaîne `mode_visuel` (fr, en).
- Il suit la règle du porte-plume pour ses propres boutons (`tabindex="-1"`) : au clavier, le retour au visuel se fait par `Mod-Shift-E`, comme aujourd’hui. Entrée et Espace l’activent s’il a le focus.
- Il est présent même si le bouton Source est désactivé pour l’espace : ce cas n’arrive pas, l’instance ne passant jamais en source (spec 06 §3).
- Sur l’onglet Voir de la prévisualisation, le porte-plume masque tous les liens de `.markItUpHeader` (`jquery.previsu_spip.js:125`), crayon compris. Le parcours est alors : revenir sur Éditer, puis cliquer sur le crayon ; ou `Mod-Shift-E` si le focus est dans l’instance. Le comportement du porte-plume n’est pas modifié.

### Clavier et focus

- Mode visuel (bouton ou raccourci) réussi : le focus va à l’éditeur visuel, comme aujourd’hui (`toggleMode`).
- Passage en source depuis la barre de l’éditeur : le focus va au textarea, comme aujourd’hui.
- `Mod-Shift-E` reste écouté en capture sur `.tts-editor`, avant les écouteurs de markItUp posés sur le textarea.
- Les raccourcis du porte-plume (`Ctrl+B`, `Ctrl+I`, `Ctrl+H`, `Ctrl+L`, `Ctrl+Q` par ses `accesskey`) fonctionnent dans le textarea. Aucun ne recoupe ceux de l’instance.
- Maj+Tab reste bloqué dans le textarea par markItUp, comme dans SPIP sans tiptap_spip (régression acceptée, ticket 1 du document pour les mainteneurs).

### Plein écran

Quand le porte-plume est posé, le plein écran de l’éditeur ne s’applique pas au mode source :

- le passage en source quitte le plein écran de l’éditeur s’il était actif ;
- en mode source, `F11` et `Échap` ne sont plus interceptés par l’éditeur (ni action, ni `preventDefault`) : `F11` garde son effet natif (plein écran du navigateur), `Échap` est laissé au porte-plume (sortie du plein écran de sa prévisualisation) ;
- le plein écran de la prévisualisation du porte-plume, là où elle est active, joue ce rôle.

En repli, le plein écran de l’éditeur reste disponible en source, comme aujourd’hui.

### Barre de l’éditeur en mode source

Masquée quand le porte-plume est posé. Exception : un composant tiers déclaré actif en mode source (propriété `source: true` renvoyée par sa fabrique `Toolbar.registerComponent`, non documentée en spec 07 à ce jour) y reste visible seul ; la barre n’est masquée que s’il n’en reste aucun. Les composants du cœur marqués `source` (Source, Plein écran, Ajouter une image) sont masqués.

En repli, rien ne change : la barre reste affichée, boutons hors source grisés.

### Insertions venues d’ailleurs

- **Documents joints** (boutons « insérer » de l’espace privé) : en mode source, `insererDocumentJoint` laisse déjà faire SPIP. `barre_inserer()` (`prive/javascript/spip_barre.js` en 4.4, `javascript/barre_inserer.js` du porte-plume en 5.0) écrit dans `document.activeElement`, sans markItUp. Le bouton agit au `mousedown` avec `return false`, ce qui laisse le focus au textarea s’il l’avait. Comportement inchangé, vérifié en recette avec le porte-plume posé.
- **Catalogue des modèles** : bouton Modèle masqué en mode source ; `ouvrirCatalogue` continue de remettre `$.markItUp.focused` à `null` pour ses propres ouvertures depuis le visuel.
- **Glisser-déposer** : inchangé. Ses écouteurs sont posés en capture sur le wrapper (spec 10 §8, `deposer.js`), qui contient toujours le textarea et le porte-plume. Un fichier déposé sur la barre du porte-plume est traité comme un dépôt dans le textarea.
- **Collage d’images** : inchangé. En mode source, l’écouteur `paste` est posé directement sur le textarea (`envois.js`, sans capture) ; markItUp enveloppe le textarea sans le remplacer, l’écouteur reste donc attaché.
- L’ajout d’image par le sélecteur de fichiers n’est pas proposé en source quand le porte-plume est posé (le bouton de la barre de l’éditeur est masqué avec elle). Glisser-déposer et collage restent disponibles.

### Mise en page

- markItUp enveloppe le textarea (`jquery.markitup_pour_spip.js:177-189`, identique en SPIP 4.4 et 5.0) ; la prévisualisation ajoute ses onglets et sa zone d’aperçu dans le parent immédiat du textarea, `.markItUpContainer` (`jquery.previsu_spip.js:29-38`) :

  ```
  div (nameSpace, sans classe par défaut)
  └ div.markItUp
    └ div.markItUpContainer       (reçoit .fullscreen en plein écran de la prévisualisation)
      ├ div.markItUpTabs          (prévisualisation : plein écran, Voir, Éditer)
      ├ div.markItUpHeader > ul   (boutons)
      ├ div.markItUpPreview       (prévisualisation : aperçu, masqué sur Éditer)
      ├ textarea.markItUpEditor
      └ div.markItUpFooter        (poignée de redimensionnement)
  ```

  Le textarea n’est donc plus enfant direct du wrapper. L’enveloppe extérieure reçoit la classe `tts-porte-plume` (repère CSS et cible du masquage en visuel).
- Les règles actuelles visant `.tts-editor--plein-ecran > textarea` ne concernent que le repli.
- La barre d’état reste sous l’enveloppe, qui occupe la place du textarea.
- Les styles du porte-plume s’appliquent tels quels ; tiptap_spip ne style que son bouton.

## Compatibilité

- SPIP 4.2, 4.4 : `plugins-dist/porte_plume`. SPIP 5.0 : `plugins-dist/spip/porte-plume` (version 4.0.0-dev), même API (`$.fn.barre_outils`, `$.fn.barre_previsualisation`, `.no_barre`, `.markItUpEditor`) et même DOM markItUp, vérifiés sur le site jetable 5.0-dev.
- Porte-plume absent (dossier retiré) ou non chargé : repli.

## Livraison

- Code : `src/main.js` (pose dans `toggleMode`, masquage, retrait dans `destroy`, nouveaux essais dans `tiptap_spip_init`), nouveau module `src/hosts/portePlume.js` (disponibilité, choix de la barre et de la prévisualisation, bouton Mode visuel), `src/ui/Toolbar.js` (masquage en mode source), CSS du bouton, icône, libellé `mode_visuel`, `porte_plume` (`auto_texte`, `forum`) dans `tiptap_spip_config.js.html`.
- Specs : mise à jour de 06 §1 (schéma), §3 (Modes, réponse à Q4) et §6 (raccourcis : `F11` et `Échap` non interceptés en source avec le porte-plume).
- Documentation du site : page « Utiliser » sur le mode source (fr, en).
- CHANGELOG : entrée [Non publié].

## Critères de recette

Tests unitaires (jsdom, faux `$.fn.barre_outils` / `barre_previsualisation` / `markItUpRemove` qui reproduisent l’enveloppe) :

- pose au premier passage en source, masquage au retour, réaffichage sans nouvelle pose, retrait à la destruction ;
- barre choisie pour chaque cas et leur ordre : `inserer_barre_forum` avec `forum: false` (posé), `inserer_barre_edition` et `textarea_forum` ensemble (`edition`), `textarea_forum` avec `auto_texte: false` (repli), `[name=texte]` de forum avec `forum: false` (repli), textarea sans classe ni `name=texte` (repli) ;
- prévisualisation posée dans les cas de SPIP seulement, dont `.inserer_previsualisation` seul (barre `vide` créée par le porte-plume) et `[name=texte]` avec `.inserer_previsualisation` (barre `vide`, pas de barre `edition`) ;
- destruction après prévisualisation : `pp_previsualisation` retirée, nouveau montage sur le même textarea avec prévisualisation ;
- repli dans chaque cas d’indisponibilité (barre `modele`, porte-plume absent, définition absente, erreur pendant la pose) ;
- nouvel essai à `load` et à `onAjaxLoad` pour une instance en source restée en repli ; pas de nouvel essai après une erreur de pose ;
- bascule refusée (source non représentable, envoi en cours) par le bouton crayon : porte-plume, textarea et focus inchangés ;
- retour en visuel depuis la prévisualisation en plein écran ou sur l’onglet Voir : sortie du plein écran, onglet Éditer réactivé ;
- `$.markItUp.focused` remis à `null` au retour en visuel réussi et à la destruction ;
- plein écran de l’éditeur quitté au passage en source ; en source, `F11` et `Échap` ni traités ni annulés par l’éditeur (`defaultPrevented` faux) ; inchangés en repli ;
- bouton Mode visuel : présence, action, nom accessible, activation par Entrée et Espace ;
- barre de l’éditeur masquée en source, sauf composant tiers `source: true` ;
- bouton désactivé dans la configuration de tiptap_spip : absent de la barre visuelle, bouton correspondant du porte-plume présent.

Tests e2e (site jetable 4.4.31 ; reprise des cas principaux sur 5.0-dev), avec le vrai porte-plume :

- article : passage en source, barre et onglets de prévisualisation visibles, gras inséré par le porte-plume, onglet Voir (crayon masqué), retour sur Éditer, retour au visuel par le crayon, texte conservé ;
- dix allers-retours source/visuel : un seul porte-plume, `Ctrl+B` appliqué une seule fois ;
- plein écran de la prévisualisation puis clic sur le crayon : `body` sans `markitup-fullscreen`, éditeur visuel affiché ;
- source rendue non représentable (`</md>` mal placé dans un bloc Markdown, ou cas équivalent) puis clic sur le crayon : on reste en source avec le porte-plume ;
- glisser-déposer d’une image sur le textarea et sur la barre du porte-plume ; collage d’une image dans le textarea ;
- insertion d’un document joint en mode source, textarea focalisé ;
- forum public sans le script du porte-plume (méta `barre_outils_public` à `non`) : repli sur la barre de l’éditeur ;
- formulaire chargé en AJAX après `load` avec mode source mémorisé : porte-plume posé ;
- rechargement AJAX du formulaire en mode source : un seul porte-plume ;
- axe-core : pas de nouvelle violation due à tiptap_spip (celles du porte-plume sont relevées, pas corrigées).
