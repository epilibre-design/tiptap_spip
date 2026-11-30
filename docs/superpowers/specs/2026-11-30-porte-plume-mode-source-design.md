# Porte-plume en mode source

## Parcours

Aujourd’hui, le passage en mode source affiche le textarea brut sous la barre de l’éditeur. Tous ses boutons sont grisés, sauf Source, Plein écran et Ajouter une image. La personne qui écrit en raccourcis SPIP perd donc les aides du porte-plume qu’elle connaissait avant l’installation de tiptap_spip.

Désormais, en mode source, le textarea retrouve la barre du porte-plume de SPIP, celle que SPIP y aurait posée (gras, italique, intertitres, listes, liens, notes, caractères spéciaux, etc.). La barre de l’éditeur visuel disparaît. Là où SPIP l’active, la prévisualisation du porte-plume (onglets Voir / Éditer et son plein écran) est posée aussi, et laissée au porte-plume sans intervention de l’éditeur (décision de l’utilisateur du 2026-11-30, voir Principes et Limites).

Un seul bouton s’ajoute en fin de barre du porte-plume : **Mode visuel**, icône crayon (Remix Icon `pencil-line`), qui revient au mode visuel comme `Mod-Shift-E`. Il est déclaré par l’API du porte-plume, qui le construit et le gère comme ses propres boutons (voir Bouton Mode visuel). Au retour en visuel, le porte-plume est masqué avec le textarea et la barre de l’éditeur réapparaît.

Le comportement est le même pour toutes les instances : pas d’option de configuration.

### Principes

- **Le porte-plume est utilisé tel qu’il est.** Ses défauts actuels (accessibilité au clavier, Maj+Tab bloqué dans le textarea, retrait incomplet…) sont acceptés et ne sont pas contournés par tiptap_spip. Ils sont relevés pour ses mainteneurs dans un document séparé (branche `docs/tickets-porte-plume`).
- **Le porte-plume ne perturbe pas tiptap_spip.** Rien de ce qu’il pose (classes, enveloppes, écouteurs, temporisateurs, `$.markItUp.focused`) ne doit modifier le texte, la sélection ou le focus de l’éditeur, ni agir sur une autre instance. Les défauts propres au porte-plume, y compris ceux du plein écran de sa prévisualisation (temporisateur de rafraîchissement de 500 ms et écouteurs sans namespace sur le textarea et sur `window`, `jquery.previsu_spip.js:81-100`, SPIP 4.4 et 5.0 ; classe `markitup-fullscreen` laissée sur `body` si on quitte la source pendant ce plein écran), ne sont ni contournés ni masqués par tiptap_spip : ils sont relevés pour les mainteneurs du porte-plume (tickets 7 et 8). Ce choix remplace celui d’une version précédente de cette spec, qui écartait la prévisualisation.
- **La configuration de tiptap_spip n’a pas d’effet sur le porte-plume.** Les boutons désactivés par espace (#18) valent pour l’éditeur visuel seulement ; la barre du porte-plume reste réglée par ses propres moyens (pipeline `porte_plume_barre_pre_charger`, plugins qui la modifient).
- **Pas de fonction de l’éditeur greffée au porte-plume**, hormis le retour au visuel : ni plein écran, ni ajout d’image. Ajouter un tel mécanisme au porte-plume relève de ses mainteneurs, qui pourront reprendre le code de tiptap_spip.

## Quand le porte-plume est utilisé

Le porte-plume est posé au passage en source si toutes ces conditions sont réunies ; sinon le comportement actuel est conservé (repli : barre de l’éditeur avec les boutons hors source grisés).

1. La barre de l’éditeur n’est pas `modele` (textarea des paramètres d’un modèle, spec 06 §2).
2. jQuery, `$.fn.barre_outils`, `$.fn.markItUpRemove` et la définition `window['barre_outils_' + nom]` existent. Cette présence effective est le seul contrôle de chargement : dans le site public, le porte-plume ne charge son script que si son autorisation le permet (méta `barre_outils_public` par défaut, mais aussi constante `PORTE_PLUME_PUBLIC` ou autorisation surchargée, `porte_plume_pipelines.php`), et tiptap_spip ne refait pas ce calcul.
3. Le choix de barre ci-dessous ne renvoie pas « aucune ».

La disponibilité est évaluée au passage en source tant que le porte-plume n’a pas été posé. Une instance restée en repli alors qu’elle est en mode source (porte-plume arrivé après sa bascule) fait un nouvel essai :

- à l’événement `load` de la fenêtre, s’il n’a pas encore eu lieu ;
- à chaque `onAjaxLoad`, qui appelle déjà `tiptap_spip_init()` : celle-ci parcourt aussi les instances montées, en source et en repli, et retente la pose.

Un repli dû à une erreur de pose n’est pas retenté (voir Cycle de vie).

### Choix de la barre

Il reproduit la suite d’appels de `porte_plume_start.js.html` (identique en SPIP 4.4 et 5.0), dans son ordre. Chaque appel ignore un textarea déjà équipé (`.markItUpEditor` pour une barre, `.pp_previsualisation` pour une prévisualisation) : la barre retenue est celle du premier appel qui touche le textarea, et la prévisualisation est posée si une étape la demande.

1. textarea `.inserer_barre_forum` dans un `.formulaire_spip` : `forum` ;
2. textarea `.inserer_barre_edition` dans un `.formulaire_spip` : `edition` ;
3. textarea `.inserer_previsualisation` dans un `.formulaire_spip` : prévisualisation. Sans barre posée aux étapes précédentes, le porte-plume lui crée la barre `vide` (`jquery.previsu_spip.js:24`) ;
4. si la pose automatique est active (`_PORTE_PLUME_INSERER_AUTO_NAME_TEXTE`, vraie par défaut ; le plugin markdown la désactive) :
   1. textarea `.textarea_forum` : `forum` ;
   2. si `forums_afficher_barre` ne vaut pas `non`, textarea `[name=texte]` dans un `.formulaire_forum` : `forum` ;
   3. textarea `[name=texte]` dans un `.formulaire_spip`, sauf dans `#formulaire_forum` quand `forums_afficher_barre` vaut `non` : `edition`, puis prévisualisation.

Un textarea qu’aucune étape ne touche n’a pas de porte-plume, et le mode source reste en repli : là où SPIP n’en aurait pas mis, tiptap_spip n’en met pas (sous SPIP 5 avec le plugin markdown 2.1.0, par exemple : il désactive la pose automatique et pose les classes dans un `formulaire_fond` déclaré par `$GLOBALS['spip_pipeline']`, que SPIP 5 ignore ; le texte des articles n’a alors aucune barre, avec ou sans l’éditeur). La pose appelle les fonctions du porte-plume dans son ordre : `barre_outils(nom)` si une barre est choisie aux étapes 1, 2, 4.1 à 4.3, puis `barre_previsualisation()` si une prévisualisation est demandée ; la barre `vide` est créée par le porte-plume lui-même. La classe `no_previsualisation`, posée au montage de l’éditeur, est retirée avant la pose quand une prévisualisation est prévue, et remise à la destruction.

Les deux réglages côté serveur sont transmis par `spipConfig.tiptap_spip.porte_plume` : `{ auto_texte: bool, forum: bool }`. Les autres conditions se lisent dans le DOM.

## Comportement détaillé

### Cycle de vie

- **Montage** : l’instance écoute l’événement `tiptap_spip:visuel` sur son textarea (action du bouton Mode visuel) ; elle ne le traite qu’en mode source, porte-plume posé.
- **Première pose** (premier passage en source où le porte-plume est disponible) : retirer `no_barre` et appeler `$(textarea).barre_outils(nom)`. Le bouton Mode visuel est dans la définition de la barre ; l’instance note s’il est présent (une autre extension peut l’avoir caché, voir Barre de l’éditeur en mode source).
- **Bascule refusée** : le retour en visuel peut échouer (source non représentable, `TextareaBridge.setMode` renvoie `false` ; envoi en cours, `toggleMode` refuse et le signale). Dans ces deux cas rien ne change : le textarea, le porte-plume et le focus restent en place, et la barre de l’éditeur reste masquée. Tout ce qui suit ne se fait qu’après une bascule réussie.
- **Retour en visuel** : le porte-plume n’est pas retiré, son enveloppe (voir Mise en page) est masquée avec le textarea, et réaffichée au passage suivant en source. Poser une fois et masquer est plus simple que poser et retirer à chaque bascule, et n’accumule pas d’écouteurs (le retrait de markItUp en laisse un, `jquery.markitup_pour_spip.js:212`).
  `$.markItUp.focused`, dernière zone markItUp focalisée et cible des insertions externes (`$.markItUp({ replaceWith })`), est remise à `null` si elle désigne ce textarea : masqué, son contenu serait écrasé par l’éditeur. Ce nettoyage découle du masquage choisi par tiptap_spip, ce n’est pas un contournement d’un défaut du porte-plume.
- **Destruction de l’instance** : écoute de `tiptap_spip:visuel` retirée, `$(textarea).markItUpRemove()`, remise de `no_barre`, nettoyage de `$.markItUp.focused`. Seul reste sur le textarea le `keyup` sans namespace de markItUp (`jquery.markitup_pour_spip.js:212`), inerte : il ne fait que noter l’état des touches de modification ; un textarea remplacé par un rechargement AJAX part avec lui. Le textarea restitué est ainsi dans l’état où l’éditeur l’a trouvé, et un nouveau montage de tiptap_spip sur lui repart de zéro. markItUp remet le textarea à la place de son enveloppe ; la restitution du textarea (spec 02) se fait ensuite comme aujourd’hui.
- Le script du porte-plume relance sa pose à chaque `onAjaxLoad` ; il ignore les textareas `.no_barre` / `.no_previsualisation` et ceux déjà équipés. Au montage, si le porte-plume avait déjà posé sa prévisualisation, la classe `pp_previsualisation` (que `markItUpRemove()` laisse) est retirée avec lui. Le textarea reste protégé avant la première pose, et n’est pas équipé deux fois ensuite.
- Une erreur pendant la pose (définition de barre invalide, markItUp défaillant) est rattrapée : le porte-plume est retiré s’il a été posé partiellement, les classes sont remises, un avertissement est écrit dans la console, et le mode source s’affiche en repli. Pas de nouvel essai pour cette instance.

### Bouton Mode visuel

Il est déclaré par l’API publique du porte-plume, comme le fait Insérer modèles (`inserer_modeles_pipelines.php`, `porte_plume_barre_pre_charger`, `ajouterApres()`, `beforeInsert` qui ouvre une modalbox sans texte à insérer). Le porte-plume construit son HTML, son icône et ses interactions selon ses conventions ; tiptap_spip ne touche pas au DOM de la barre.

- **Déclaration** (`tiptap_spip_porte_plume_barre_pre_charger`) : à la fin de chaque barre connue du porte-plume (`edition`, `forum`, `vide`, et celles d’autres plugins), un bouton `id` `tiptap_spip_visuel`, `name` « Mode visuel » (`tiptap_spip:mode_visuel`), `className` `outil_tiptap_spip_visuel`, `display` vrai, et un `beforeInsert`. Ajout par `ajouterApres()` après le dernier élément ; la barre `vide` n’a aucun élément, le bouton y est ajouté à sa propriété publique `markupSet`, après `verif_params()`. Les barres déclarées après ce pipeline, ou qu’une extension modifie au pipeline `porte_plume_barre_charger` (`cacher()`, `cacherTout()`), suivent les règles du porte-plume.
- **Icône** (`tiptap_spip_porte_plume_lien_classe_vers_icone`) : `icones_barre/tiptap_spip_visuel.svg`, crayon 16 px.
- **Réservé aux éditeurs** : les définitions de barres sont partagées par tous les textareas de la page et produites côté serveur dans un script statique ; le bouton y est donc pour tous. Il est masqué hors d’un porte-plume posé par l’éditeur (`:not(.tts-porte-plume) > .markItUp .outil_tiptap_spip_visuel`, `css/tiptap_spip_porte_plume.css`, chargé dans les deux espaces par `header_prive_css` et `insert_head_css`, comme le CSS des alignements). Hors éditeur, personne n’écoute son événement : un clic n’a aucun effet.
- **Identification de l’instance** : l’action émet `tiptap_spip:visuel` sur `h.textarea`, le textarea transmis par markItUp ; seule l’instance de ce textarea l’écoute. Pas de registre global, pas d’identifiant.
- **Séquence markItUp** (`jquery.markitup_pour_spip.js`, SPIP 4.4 et 5.0) : `mousedown` sur le lien lui donne le focus, son `focusin` programme `textarea.focus()` (`setTimeout` 0, l. 259) ; `mouseup` programme `markup(button)` (`setTimeout` 1, l. 267). `markup()` lit la sélection (`get()`, qui refocalise le textarea), appelle `beforeInsert`, puis construit le bloc : sans `openWith`, `closeWith`, `replaceWith`, `placeHolder` ni `selectionType`, le bloc est la sélection elle-même, et rien n’est inséré (`string.block !== selection` faux, l. 587). Il relit la sélection, puis émet `input` sur le textarea (l. 611). Pour que tout ce traitement se fasse en mode source, `beforeInsert` ne bascule pas : il programme l’événement (`setTimeout` 0). La bascule a lieu ensuite : texte et sélection n’ont pas changé, l’`input` de markItUp n’a fait que marquer la source comme modifiée (relue sans changement au retour), et le focus va à l’éditeur visuel en dernier. Bascule refusée : le focus reste au textarea, où `get()` l’a mis.
- **Clavier** : le porte-plume retire ses boutons de l’ordre de tabulation et ne les déclenche qu’au `mouseup` (Entrée sur un bouton focalisé n’agit pas) : défaut du porte-plume accepté (ticket 2). Au clavier, le retour au visuel se fait par `Mod-Shift-E`.
- Il est présent même si le bouton Source est désactivé pour l’espace : ce cas n’arrive pas, l’instance ne passant jamais en source (spec 06 §3).

### Clavier et focus

- Mode visuel (bouton ou raccourci) réussi : le focus va à l’éditeur visuel (`toggleMode`, par la vue ProseMirror : l’Editor de Tiptap n’a pas de méthode `focus`, ce qui laissait jusqu’ici le focus sur le textarea masqué).
- Passage en source depuis la barre de l’éditeur : le focus va au textarea, comme aujourd’hui.
- `Mod-Shift-E` reste écouté en capture sur `.tts-editor`, avant les écouteurs de markItUp posés sur le textarea.
- Les raccourcis du porte-plume (`Ctrl+B`, `Ctrl+I`, `Ctrl+H`, `Ctrl+L`, `Ctrl+Q` par ses `accesskey`) fonctionnent dans le textarea. Aucun ne recoupe ceux de l’instance.
- Maj+Tab reste bloqué dans le textarea par markItUp, comme dans SPIP sans tiptap_spip (régression acceptée, ticket 1 du document pour les mainteneurs).

### Plein écran

Quand le porte-plume est posé, le plein écran de l’éditeur ne s’applique pas au mode source :

- le passage en source quitte le plein écran de l’éditeur s’il était actif ;
- en mode source, `F11` et `Échap` ne sont plus interceptés par l’éditeur (ni action, ni `preventDefault`) : `F11` garde son effet natif (plein écran du navigateur), `Échap` est laissé à la page.

Aucun bouton de plein écran n’est ajouté au porte-plume. Là où sa prévisualisation est posée, son propre plein écran (onglet, sortie par Échap) reste entièrement géré par lui ; l’éditeur n’y touche pas, y compris si l’on revient au visuel pendant ce plein écran (Limites).

En repli, le plein écran de l’éditeur reste disponible en source, comme aujourd’hui.

### Barre de l’éditeur en mode source

Masquée quand le porte-plume est posé. Exception : un composant tiers déclaré actif en mode source (propriété `source: true` renvoyée par sa fabrique `Toolbar.registerComponent`, non documentée en spec 07 à ce jour) y reste visible seul ; la barre n’est masquée que s’il n’en reste aucun. Les composants du cœur marqués `source` (Source, Plein écran, Ajouter une image) sont masqués, sauf Source quand la barre posée n’a pas le bouton Mode visuel (caché par une autre extension) : il reste alors le seul chemin visible vers le visuel.

En repli, rien ne change : la barre reste affichée, boutons hors source grisés.

### Insertions venues d’ailleurs

- **Documents joints** (boutons « insérer » de l’espace privé) : en mode source, `insererDocumentJoint` laisse déjà faire SPIP. `barre_inserer()` (`prive/javascript/spip_barre.js` en 4.4, `javascript/barre_inserer.js` du porte-plume en 5.0) écrit dans `document.activeElement`, sans markItUp. Le bouton agit au `mousedown` avec `return false`, ce qui laisse le focus au textarea s’il l’avait. Comportement inchangé, vérifié en recette avec le porte-plume posé.
- **Catalogue des modèles** : bouton Modèle masqué en mode source ; `ouvrirCatalogue` continue de remettre `$.markItUp.focused` à `null` pour ses propres ouvertures depuis le visuel.
- **Glisser-déposer** : inchangé. Ses écouteurs sont posés en capture sur le wrapper (spec 10 §8, `deposer.js`), qui contient toujours le textarea et le porte-plume. Un fichier déposé sur la barre du porte-plume est traité comme un dépôt dans le textarea.
- **Collage d’images** : inchangé. En mode source, l’écouteur `paste` est posé directement sur le textarea (`envois.js`, sans capture) ; markItUp enveloppe le textarea sans le remplacer, l’écouteur reste donc attaché.
- L’ajout d’image par le sélecteur de fichiers n’est pas proposé en source quand le porte-plume est posé (le bouton de la barre de l’éditeur est masqué avec elle). Glisser-déposer et collage restent disponibles.

### Mise en page

- markItUp enveloppe le textarea (`jquery.markitup_pour_spip.js:177-189`, identique en SPIP 4.4 et 5.0) ; la prévisualisation ajoute ses onglets et sa zone d’aperçu dans `.markItUpContainer` (`jquery.previsu_spip.js:29-38`) :

  ```
  div (nameSpace, sans classe par défaut)
  └ div.markItUp
    └ div.markItUpContainer       (reçoit .fullscreen en plein écran de la prévisualisation)
      ├ div.markItUpTabs          (prévisualisation : plein écran, Voir, Éditer)
      ├ div.markItUpHeader > ul   (boutons)
      ├ div.markItUpPreview       (prévisualisation : aperçu)
      ├ textarea.markItUpEditor
      └ div.markItUpFooter        (poignée de redimensionnement)
  ```

  Le textarea n’est donc plus enfant direct du wrapper. L’enveloppe extérieure reçoit la classe `tts-porte-plume` (repère CSS et cible du masquage en visuel).
- Les règles actuelles visant `.tts-editor--plein-ecran > textarea` ne concernent que le repli.
- La barre d’état reste sous l’enveloppe, qui occupe la place du textarea.
- Les styles du porte-plume s’appliquent tels quels, bouton Mode visuel compris ; tiptap_spip ne fait que masquer ce bouton hors éditeur.

## Compatibilité

- SPIP 4.4 : `plugins-dist/porte_plume`. SPIP 5.0 : `plugins-dist/spip/porte-plume` (version 4.0.0-dev), même API (`$.fn.barre_outils`, `$.fn.barre_previsualisation`, `$.fn.markItUpRemove`, `.no_barre`, `.markItUpEditor`) et même DOM markItUp, vérifiés sur le site jetable 5.0-dev.
- Porte-plume absent (dossier retiré) ou non chargé : repli.

## Livraison

- Code : `src/main.js` (pose dans `toggleMode`, masquage, retrait dans `destroy`, nouveaux essais dans `tiptap_spip_init`), nouveau module `src/hosts/portePlume.js` (disponibilité, choix de la barre, écoute de `tiptap_spip:visuel`), `src/ui/Toolbar.js` (masquage en mode source), `porte_plume` (`auto_texte`, `forum`) dans `tiptap_spip_config.js.html` ; côté serveur, pipelines `porte_plume_barre_pre_charger` et `porte_plume_lien_classe_vers_icone` (`tiptap_spip_pipelines.php`, `paquet.xml`), icône `icones_barre/tiptap_spip_visuel.svg`, `css/tiptap_spip_porte_plume.css`, libellé `mode_visuel` (fr, en).
- Specs : mise à jour de 06 §1 (schéma), §3 (Modes, réponse à Q4) et §6 (raccourcis : `F11` et `Échap` non interceptés en source avec le porte-plume).
- Documentation du site : page « Utiliser » sur le mode source (fr, en).
- CHANGELOG : entrée [Non publié].

## Critères de recette

Tests unitaires (jsdom, faux `$.fn.barre_outils` / `barre_previsualisation` / `markItUpRemove` qui reproduisent l’enveloppe et notent leurs appels) :

- pose au premier passage en source, masquage au retour, réaffichage sans nouvelle pose, retrait à la destruction ;
- barre choisie pour chaque cas et leur ordre : `inserer_barre_forum` avec `forum: false` (posé), `inserer_barre_edition` et `textarea_forum` ensemble (`edition`), `textarea_forum` avec `auto_texte: false` (repli), `[name=texte]` de forum avec `forum: false` (repli), textarea sans classe ni `name=texte` (repli) ;
- prévisualisation posée dans les cas de SPIP seulement, dont `.inserer_previsualisation` seul (barre `vide` créée par le porte-plume) et `[name=texte]` avec `.inserer_previsualisation` (barre `vide`, pas `edition`) ; `no_previsualisation` remise à la destruction, prévisualisation reposée au remontage sur le même textarea ;
- plein écran et onglet Voir de la prévisualisation laissés tels quels au retour en visuel ;
- repli dans chaque cas d’indisponibilité (barre `modele`, porte-plume absent, définition absente, erreur pendant la pose) ;
- nouvel essai à `load` et à `onAjaxLoad` pour une instance en source restée en repli ; pas de nouvel essai après une erreur de pose ;
- bascule refusée (source non représentable, envoi en cours) par le bouton crayon : porte-plume, textarea et focus inchangés ;
- `$.markItUp.focused` remis à `null` au retour en visuel réussi et à la destruction ;
- plein écran de l’éditeur quitté au passage en source ; en source, `F11` et `Échap` ni traités ni annulés par l’éditeur (`defaultPrevented` faux) ; inchangés en repli ;
- événement `tiptap_spip:visuel` : retour au visuel en source seulement, focus dans l’éditeur, sans effet venu d’un autre textarea ni après la destruction ;
- bouton Mode visuel caché par une autre extension : bouton Source de l’éditeur seul affiché à côté du porte-plume ;
- barre de l’éditeur masquée en source, sauf composant tiers `source: true` ;
- bouton désactivé dans la configuration de tiptap_spip : absent de la barre visuelle, bouton correspondant du porte-plume présent.

Test d’intégration PHP (`tests/integration/PortePlumeTest.php`, vrai porte-plume, SPIP 4.4 et 5.0) : bouton en fin des barres `edition`, `forum` et `vide`, sans rien à insérer (ni `openWith`, `closeWith`, `replaceWith`, `placeHolder`, `selectionType`, `key`), action qui programme l’événement, icône dans le CSS du porte-plume.

Tests e2e (sites jetables 4.4.31, trois navigateurs, et 5.0-dev), avec le vrai porte-plume :

- article : barre et onglets de prévisualisation du porte-plume, gras par le porte-plume, retour au visuel par le crayon, texte enregistré ;
- onglet Voir : aperçu rendu, boutons du porte-plume masqués (crayon compris) ; Éditer puis crayon ;
- plein écran de la prévisualisation : géré par le porte-plume, Échap en sort ;
- crayon : texte et sélection inchangés, focus final dans l’éditeur visuel après les traitements différés de markItUp ;
- retour refusé (source non représentable) : texte, sélection, focus et porte-plume inchangés ;
- dix allers-retours : un seul porte-plume, `Ctrl+B` appliqué une fois ;
- `Ctrl+Maj+E` depuis la source : focus dans l’éditeur ;
- deux éditeurs et un porte-plume posé par SPIP hors éditeur : le crayon n’agit que sur son éditeur, le bouton est masqué et sans effet hors éditeur, le porte-plume hors éditeur garde son texte et ses boutons ;
- document joint inséré en source ;
- plein écran de l’éditeur quitté au passage en source ; `F11` non annulé ;
- dépôt et collage d’images en source, y compris sur la barre du porte-plume ;
- formulaire remplacé par un rechargement AJAX en mode source : ancienne instance détruite, son textarea n’écoute plus le bouton, `$.markItUp.focused` ne le vise pas, un seul porte-plume sur le nouveau ;
- axe-core : pas de violation dans l’éditeur hors barre et onglets du porte-plume ;
- pose automatique désactivée et formulaire sans classe : pas de porte-plume ;
- forum public sans le script du porte-plume : repli.

## Limites

- Le porte-plume reste posé et masqué en visuel : son état interne (sélection mémorisée, variables de markItUp, onglet de prévisualisation actif) subsiste. `$.markItUp.focused` est remis à `null`.
- À la destruction, le `keyup` sans namespace de markItUp reste sur le textarea restitué (inerte).
- Prévisualisation, défauts du porte-plume acceptés (tickets 7 et 8) : après un premier plein écran, ses écouteurs restent sur le textarea et sur `window`, y compris après la destruction ; une requête de rafraîchissement peut partir jusqu’à 500 ms après la sortie du plein écran ; revenir au visuel pendant ce plein écran laisse `markitup-fullscreen` sur `body` (la page reste figée) jusqu’à `Échap`, que le porte-plume écoute sur `window`.
- Onglet Voir : il masque tous les boutons de la barre, crayon compris ; retour au visuel par Éditer puis crayon, ou `Mod-Shift-E`.
- Le bouton est déclaré dans les barres de toute la page et masqué en CSS hors éditeur : une page qui charge le script du porte-plume sans le CSS de tiptap_spip (squelette sans `#INSERT_HEAD_CSS`) l’afficherait, sans effet au clic.
- Une barre ajoutée par un autre plugin dans `porte_plume_barre_pre_charger` après tiptap_spip n’a pas le bouton : le bouton Source de l’éditeur reste alors affiché.
