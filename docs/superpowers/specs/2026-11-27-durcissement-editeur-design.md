# Durcissement de l’éditeur : glisser interne, modèles collés, raccourci renvoyé

Statut : spécification validée le 27 novembre 2026, révisée le même jour après deux revues de
Codex (lecture de l’attribut `model`, contenus JSON des notes et des multis, propagation vers
Bigup, glissers des sous-éditeurs), puis complétée par Claude (attributs techniques des
contenus imbriqués, décision de Gilles). Premier de deux lots ; le second est le dépôt de documents dans les forums par les
membres authentifiés.

## Décision

Corriger dans l’éditeur trois défauts relevés par le
[suivi de sécurité du dépôt](../../diagnostics/2026-11-27-securite-depot-forum-discourse.md)
(opportunités O1, O2 et O3, travaux S10 à S12). Les corrections valent pour tous les contextes
de l’éditeur, espace privé compris. Elles précèdent le lot forum, qui s’appuiera sur elles.

Ce lot ne touche ni au serveur ni à l’interface. Il ne change aucun comportement légitime :
un fichier déposé depuis l’extérieur, un modèle créé ou copié dans l’éditeur et un envoi
réussi se comportent comme aujourd’hui.

## O1 : un glisser parti de l’éditeur n’est jamais un dépôt de fichier

**Constat.** `DepotFichiers` écoute `dragenter`, `dragover` et `drop` en capture sur la zone
d’édition (`src/editor/deposer.js`, `onSurvol` et `onDepot`). Tout glisser dont les types
contiennent `Files` y est pris (`preventDefault`, `stopPropagation`) avant ProseMirror.
Selon le code de Discourse, un navigateur peut exposer comme fichier un contenu glissé
depuis l’éditeur. Les aperçus de modèles (`modelView`, actifs avec `ui.previews`) contiennent
des images. Un déplacement interne risque alors d’être bloqué, et le fichier envoyé une seconde
fois.

Ne rien faire dans ce cas ne suffit pas. Bigup étend sa zone de dépôt à un ancêtre de
l’éditeur (`#contenu`) et écoute `drop` en remontée. Il traite les fichiers d’un événement
dès que celui-ci en porte, même si `defaultPrevented` est vrai (`bigup.js`, `onDropExtended`,
puis `flow.js`, `onDrop`, dans SPIP 4.4.21). Codex l’a reproduit sous jsdom avec ProseMirror
et le Flow de SPIP 4.4.21. Un glisser interne laissé remonter serait donc envoyé par Bigup.

**Reconnaître un glisser interne à son origine.** `view.dragging` ne suffit pas, pour deux
raisons.

- Les popovers de note et de multi contiennent leurs propres éditeurs Tiptap
  (`ui/NotePopover.js`, `ui/MultiPopover.js`), placés dans la même zone d’édition
  (`ui/popover.js`, `open`). Un glisser parti d’un sous-éditeur renseigne le `view.dragging`
  de celui-ci, pas celui de l’éditeur principal. Codex l’a reproduit sous jsdom avec la seule
  garde `this.editor.view.dragging` : le fichier est envoyé et le sous-éditeur ne reçoit pas
  l’événement.
- Le gestionnaire `drop` de ProseMirror remet `view.dragging` à `null` avant que l’événement
  ne remonte.

Un glisser est donc **interne** s’il a commencé dans une zone d’édition Tiptap SPIP de la
page : éditeur principal, sous-éditeur, aperçu, ou autre instance de l’éditeur. Chaque
`DepotFichiers` écoute `dragstart` en capture sur sa zone. Il marque alors le glisser en
cours dans un état partagé par toutes les instances du module. Cet état est effacé :

- en fin de traitement de chaque `drop` (voir plus bas) ;
- sur `dragend`, écouté en capture sur la zone ;
- sur `drop` et `dragend`, écoutés en capture sur le document, pour un glisser terminé hors
  de toute zone d’édition.

Un `dragstart` ne vient jamais d’un fichier du système. Cet état ne peut donc pas masquer un
vrai dépôt de fichiers.

**Comportement.** Un glisser interne doit être traité par la vue ProseMirror qui le reçoit,
principale ou sous-éditeur, et par elle seule.

1. **En capture** (écouteurs actuels, sur la zone d’édition), pour un glisser interne,
   `onSurvol` et `onDepot` ne font rien de leur traitement actuel : ni `preventDefault`, ni
   `stopPropagation`, ni état de survol, ni envoi. L’événement atteint ainsi la vue ciblée.
2. **En remontée**, avec de nouveaux écouteurs `dragenter`, `dragover` et `drop` sur la même
   zone, appelés après la vue ciblée : pour un glisser interne, arrêter la propagation
   (`stopPropagation`). Bigup et toute autre zone englobante ne le voient pas. Si aucune vue
   n’a annulé l’action par défaut, par exemple pour un dépôt sur la barre d’outils hors de
   la zone éditable, l’annuler (`preventDefault`) : le navigateur n’ouvre pas le fichier
   exposé. Après un `drop`, l’état du glisser est effacé.

La règle s’applique aux deux modes. En mode source, l’éditeur visuel n’a pas de glisser en
cours et rien ne change. Pour un fichier venu de l’extérieur, le comportement actuel est
conservé, y compris l’arrêt de la propagation vers une zone de dépôt englobante (Bigup).
`destroy()` retire aussi les écouteurs de remontée, de `dragstart` et de `dragend`. Les
écouteurs du document ne sont retirés qu’avec la dernière instance.

La correction est sans risque, que le défaut se produise ou non dans un navigateur donné.
L’essai navigateur S10 reste nécessaire pour savoir s’il se produisait.

**Essai S10 et compléments (après réalisation).** Glissers réels à la souris, sous Playwright
1.61 avec Chromium, Firefox et WebKit, sur le site jetable SPIP 4.4.21 avec Bigup
(`tests/e2e/glisser.e2e.js`). Au `dragstart` de l’image d’un aperçu, Chromium et WebKit
exposent `Files`, et Firefox `application/x-moz-file-promise` ; ProseMirror remplace ensuite
ces données par `text/html` et `text/plain`. Le défaut pouvait donc se produire.

Deux compléments en découlent :

- **Glisser hors du modèle annulé (décision de Gilles).** Seul ce que le modèle ProseMirror
  sait déplacer peut glisser : la sélection, quand le glisser part de l’intérieur, ou un nœud
  déclaré `draggable` (modèle en bloc). Un glisser natif du navigateur (image ou lien d’un
  aperçu, modèle en ligne, lien du texte sans sélection) est annulé dès son `dragstart` par
  l’extension `SpipGlisserInterne`, chargée par l’éditeur et ses sous-éditeurs. La règle
  reprend celle du gestionnaire `dragstart` de ProseMirror, sauf pour un nœud non `draggable`
  sélectionné, que ProseMirror rend `draggable` dans le DOM. Elle s’appuie sur `posAtCoords`.
- **État interne posé en remontée.** `DepotFichiers` écoute `dragstart` en remontée, après les
  vues, et ne marque le glisser comme interne que s’il n’a pas été annulé : un glisser annulé
  n’a pas de `dragend`, et l’état resterait sinon posé. Seul un glisser parti d’une vue
  ProseMirror est interne ; le textarea du mode source garde son glisser natif. La remontée
  n’arrête et n’annule que les événements qui portent `Files`.

## O2 : un modèle lu depuis du HTML est reconstruit à partir de sa source

**Constat.** Les nœuds `spipModel` et `spipModelBlock` (`src/editor/extensions.js`) lisent
leur attribut `model` tel quel dans le JSON de `data-tts-model`. `serializeModel` recompose
`<nomID|…>` à partir des champs quand ils ne correspondent plus à la source. Un HTML collé
ou glissé depuis une page tierce peut donc imposer un modèle dont les champs contredisent la
source affichée. Une valeur `null` est acceptée, puis fait échouer la sérialisation.
L’essai de Codex reproduit ces trois cas
(`docs/superpowers/experiments/2026-11-27-model-html/`).

Les notes (`data-tts-note`) et les multis (`data-tts-multi`) transportent aussi leur
contenu sous forme de document JSON. Les nœuds de ce contenu, modèles compris, sont recréés
sans passer par leur propre `parseHTML`. Codex l’a reproduit : une note forgée produit
`[[<doc999999>]]` malgré une source `<doc1>`, et un modèle `null` imbriqué fait encore
échouer la sérialisation.

**Règle : la source fait foi**, pour tout modèle lu depuis du HTML, directement ou dans un
contenu JSON.

Une fonction `reconstruireModele(valeur)` prend une valeur déjà décodée. Elle renvoie
`parseModel(valeur.source)` si `valeur` est un objet dont `source` est une chaîne, et `null`
sinon. Elle sert à trois endroits.

1. **Attribut `model`** (`modelAttributes`). Son `parseHTML` décode `data-tts-model` et
   renvoie le modèle reconstruit, ou `null`. Le contrôle doit être fait ici. Tiptap fusionne
   les attributs du nœud avec `{ ...getAttrs(), ...parseHTML des attributs }`
   (`injectExtensionAttributesToParseRule`). Un modèle reconstruit seulement dans `getAttrs`
   serait donc écrasé par le JSON brut.
2. **Règles `parseHTML` de `spipModel` et `spipModelBlock`.** Leur `getAttrs` renvoie `false`
   si la reconstruction échoue. L’élément n’est alors pas reconnu comme modèle, et ProseMirror
   conserve son contenu comme texte.
3. **Contenus JSON des notes et des multis.** Une extension `SpipCollageSur` ajoute un
   plugin ProseMirror dont `transformPasted` parcourt la tranche collée ou déposée. Pour
   chaque `spipNote` (attribut `content`) et chaque `spipMultiInline` (attribut `parts`, une
   liste de `{ lang, content }`), il parcourt le contenu JSON à toute profondeur. Chaque nœud
   `spipModel` ou `spipModelBlock` y reçoit le modèle reconstruit. Si la reconstruction
   échoue, un `spipModel` est remplacé par un nœud texte portant sa source, si elle est une
   chaîne non vide, et retiré sinon. Un `spipModelBlock` est remplacé par un paragraphe
   portant ce texte, ou retiré.

   ProseMirror applique `transformPasted` au collage, au dépôt de HTML externe
   (`parseFromClipboard`) et au glisser interne (`prosemirror-view`, gestionnaire `drop`).
   Pendant un glisser interne à la même vue, `view.dragging` est encore défini : la tranche
   vient du document lui-même et le plugin la laisse intacte. `SpipCollageSur` est chargée
   par l’éditeur principal (`coreExtensions`) et par les sous-éditeurs de note
   (`noteExtensions`) et de multi (`partieExtensions`).

En bref :

- source valide : le modèle est reconstruit, les champs du JSON sont ignorés ;
- JSON invalide, valeur `null`, source absente ou refusée par `parseModel` : pas de modèle,
  seulement le texte disponible ; la sérialisation ne peut plus échouer sur un modèle `null`.

Le copier-coller interne n’est pas affecté. Tous les chemins qui créent un modèle passent
par `parseModel(source)` : saisie brute (`ui/ModelPopover.js`), catalogue
(`ui/catalogue.js`), analyse du texte SPIP (`spip/inline.js`, `spip/blocks.js`) et fin
d’envoi (`editor/marqueurEnvoi.js`). Leur source et leurs champs sont donc toujours
cohérents.

Le contenu d’une note ou d’un multi créé dans l’éditeur provient de ces mêmes chemins, et
reste donc inchangé par le parcours.

### Attributs techniques des contenus imbriqués

**Constat (Claude, reproduit sous jsdom).** Les nœuds d’un contenu imbriqué gardent aussi
leurs attributs techniques, ceux qui servent à restituer la source à l’identique :
`spipSrc`, `spipHash`, `spipSep`, `spipGroup`, `openTag`, `caption`, etc. Au premier niveau,
ces attributs sont déclarés `rendered: false` : ils ne sont pas écrits dans le HTML. Dans une
note collée, ils arrivent tels quels.

**Correction (revue de Codex, après réalisation).** `rendered: false` n’empêche pas la lecture :
sans `parseHTML`, Tiptap lit l’attribut HTML du même nom. Un modèle en bloc portant
`spipsrc`, `spipgroup` et `spiphash` forgés était enregistré selon la source forgée, et une note
portant `spiplead` recevait du texte invisible. `hidden()` déclare donc un `parseHTML` qui
renvoie `null` : les attributs techniques des extensions SPIP ne sont jamais lus depuis le HTML.
Même traitement pour `heading.level` de Tiptap, que la sérialisation recopiait en nom de balise
(`<h3 level="abc">` donnait `<habc>`). Les attributs `rendered: false` d’extensions tierces
restent lus au premier niveau selon leur propre déclaration.

`serializeNote` sérialise le contenu en mode conservateur, et `serializeDoc` restitue
`spipSrc` dès que `canon(blocs) === spipHash`. Cette empreinte se calcule sans secret.

Résultat : une note forgée dont le paragraphe contient « anodin », avec
`spipSrc: 'injecté <doc999999>'` et l’empreinte correspondante, est affichée « anodin »
mais enregistrée `[[injecté <doc999999>]]`. N’importe quel texte SPIP peut entrer ainsi
sans être vu, modèles compris.

**Règle (décision de Gilles).** Un contenu imbriqué lu depuis du HTML n’obtient pas plus que
le HTML de premier niveau. Le parcours décrit plus haut retire donc, à toute profondeur, les
attributs que le schéma déclare `rendered: false` pour le type de chaque nœud.

La liste est déduite des extensions de l’éditeur, extensions tierces comprises, et non écrite
en dur. `SpipCollageSur` la lit dans `this.editor.extensionManager.attributes` : chaque entrée
donne le type, le nom et `attribute.rendered`. Elle est calculée une fois par éditeur, au
premier collage. Les attributs retirés reprennent leur valeur par défaut. (Le contexte de
`addAttributes` ne contient que `name`, `options` et `storage` : il ne permet pas ce calcul.)

Conséquence assumée : après un copier-coller interne, ou un glisser depuis un sous-éditeur,
une note ou un multi est réécrit sous sa forme normalisée au lieu de sa source exacte. Un
déplacement à l’intérieur d’une même vue n’est pas concerné. C’est déjà le cas d’un bloc de premier
niveau copié-collé, dont la carte de segments n’est pas transportée par le HTML.

`serializeModel` n’est pas modifié : sa forme normalisée reste disponible pour les modèles
cohérents. Cette règle concerne la lecture du HTML. Un modèle reconstruit peut toujours
désigner un document quelconque, par exemple `<doc999999>`. Vérifier que ce document peut
être vu ou rattaché reste un contrôle serveur (S02, Q05, Q07 du suivi).

## O3 : un raccourci renvoyé n’est inséré que s’il correspond au document créé

**Constat.** `Envois.envoyer` (`src/editor/envois.js`) insère `` `<${resultat.raccourci}>` ``
sans contrôle. Le serveur renvoie `['id_document' => N, 'raccourci' => 'docN']`
(`inc/tiptap_spip_depot.php`).

**Comportement.** Le raccourci n’est inséré que si deux conditions sont réunies :

- `resultat.id_document` est un entier strictement positif ;
- `resultat.raccourci` vaut exactement `doc` suivi de cet identifiant.

Sinon, l’envoi est traité comme un échec : marqueur retiré, message `envoi_echec`, événement
`document-erreur` avec ce message. Aucun événement `document-insere` n’est émis.

## Tests

Tests Vitest, dans les fichiers existants :

| Fichier | Cas |
| --- | --- |
| `tests/editor/deposer.test.js` | Glisser interne portant `Files`, parti de l’éditeur principal, puis d’un sous-éditeur de note ou de multi placé dans la zone : en capture, ni `preventDefault`, ni `stopPropagation`, ni état de survol, ni envoi ; l’événement atteint la vue d’origine ; en remontée, un écouteur placé sur un ancêtre de la zone (comme la zone étendue de Bigup) ne reçoit ni `dragover` ni `drop` ; un dépôt interne hors de la zone éditable est annulé |
| même fichier | Glisser d’une instance de l’éditeur vers une autre : pas d’envoi ni de propagation ; état effacé après `drop`, après `dragend` et après un dépôt hors de toute zone, si bien qu’un vrai fichier déposé ensuite est envoyé ; sans glisser interne, comportement actuel inchangé, propagation vers l’ancêtre comprise ; `destroy()` retire tous les écouteurs, et ceux du document avec la dernière instance |
| `tests/editor/edition.test.js` ou test dédié | HTML collé : modèle cohérent conservé ; champs contredisant la source → modèle reconstruit depuis la source, y compris au travers du `parseHTML` de l’attribut ; `null`, JSON invalide, source absente ou invalide → texte, sans erreur de sérialisation ; copier-coller interne d’un modèle, en ligne et en bloc, sans changement |
| même fichier | Note et multi collés : modèle imbriqué incohérent reconstruit (pas de `[[<doc999999>]]` pour une source `<doc1>`) ; modèle imbriqué `null` ou invalide retiré ou réduit à sa source, sans erreur de sérialisation ; modèle imbriqué dans une note elle-même dans un multi ; copier-coller interne d’une note et d’un multi contenant un modèle : même contenu affiché et même texte enregistré, à la normalisation près |
| même fichier | Note forgée avec `spipSrc` et l’empreinte correspondante : texte enregistré conforme au contenu affiché (`[[anodin]]`), sans `<doc999999>` ; idem pour un bloc imbriqué portant `openTag` ; attribut `rendered: false` déclaré par une extension tierce retiré lui aussi ; tranche d’un glisser interne à la même vue (`view.dragging` défini) laissée intacte |
| `tests/editor/envois.test.js` | Réponse `{ id_document: 7, raccourci: 'doc7' }` insérée ; raccourci différent de l’identifiant, raccourci d’un autre modèle, identifiant nul, négatif ou absent → échec, marqueur retiré, `document-erreur` émis, aucun `<docN>` inséré |

Les scripts `essai.mjs` et `apercus.mjs` de l’essai de Codex vérifient l’existence des défauts
actuels. Après correction, `essai.mjs` est mis à jour pour vérifier les nouveaux résultats, et
son `RESULTATS.md` reçoit une section datée. `apercus.mjs` n’est pas concerné : un modèle
cohérent déclenche toujours son aperçu.

## Hors périmètre

- O4, l’annulation d’un envoi par marqueur : décision d’interface, à arbitrer avec les
  quotas du lot forum.
- L’essai navigateur S10 (Chromium, Firefox, WebKit).
- Tout contrôle serveur : visibilité et appartenance des documents (S02, Q05, Q07), quotas,
  formats.
- Les attributs **rendus** des nœuds recréés depuis un contenu JSON imbriqué (par exemple la
  cible d’un lien dans une note collée). Ils échappent eux aussi à leur `parseHTML`, mais ne
  donnent pas plus que le HTML de premier niveau, où ils sont lus tels quels. Ce lot traite
  les modèles et les attributs techniques ; le reste relève de S13.
- Le HTML inséré par programme (`setContent`, `insertContent` avec du HTML) : il passe par
  les règles `parseHTML` des points 1 et 2, mais pas par `transformPasted`. L’éditeur ne
  l’utilise pas pour charger du contenu ; un futur usage devra appliquer le même parcours.
- Le contenu chargé directement en JSON, hors HTML et hors contenus imbriqués. L’éditeur lit
  aujourd’hui le texte SPIP ; un futur chargement JSON devra appliquer la même règle.

## Documentation

- [Spécification des dépôts](../../specs/10-coller-images.md) : glisser interne réservé à
  ProseMirror et caché aux zones englobantes (§8), contrôle du raccourci renvoyé.
- Suivi de sécurité : états de S10 (garde réalisée, essai navigateur restant), S11 et S12
  (O3 réalisé, O4 hors lot), avec une entrée au journal.
