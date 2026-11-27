# Durcissement de l’éditeur : glisser interne, modèles collés, raccourci renvoyé

Statut : spécification validée le 27 novembre 2026. Premier de deux lots ; le second est le
dépôt de documents dans les forums par les membres authentifiés.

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

**Comportement.** `onSurvol` et `onDepot` ne font rien si `this.editor.view.dragging` est
défini : ni `preventDefault`, ni `stopPropagation`, ni état de survol, ni envoi. ProseMirror
traite alors le glisser comme un déplacement ou une copie.

La règle s’applique aux deux modes. En mode source, l’éditeur visuel n’a pas de glisser en
cours et rien ne change. Pour un fichier venu de l’extérieur, le comportement actuel est
conservé, y compris l’arrêt de la propagation vers une zone de dépôt englobante (Bigup).

La correction est sans risque, que le défaut se produise ou non dans un navigateur donné.
L’essai navigateur S10 reste nécessaire pour savoir s’il se produisait.

## O2 : un modèle lu depuis du HTML est reconstruit à partir de sa source

**Constat.** Les nœuds `spipModel` et `spipModelBlock` (`src/editor/extensions.js`) lisent
leur attribut `model` tel quel dans le JSON de `data-tts-model`. `serializeModel` recompose
`<nomID|…>` à partir des champs quand ils ne correspondent plus à la source. Un HTML collé
ou glissé depuis une page tierce peut donc imposer un modèle dont les champs contredisent la
source affichée. Une valeur `null` est acceptée, puis fait échouer la sérialisation.
L’essai de Codex reproduit ces trois cas
(`docs/superpowers/experiments/2026-11-27-model-html/`).

**Règle : la source fait foi.** Une fonction partagée par les deux nœuds lit
`data-tts-model`. Elle extrait la propriété `source` si la valeur JSON est un objet qui en
porte une sous forme de chaîne. Elle renvoie ensuite `parseModel(source)`, ou rien.

La règle `parseHTML` de chaque nœud utilise cette fonction dans `getAttrs` :

- source valide : le nœud est créé avec le modèle reconstruit ; les champs du JSON sont
  ignorés ;
- JSON invalide, valeur `null`, absence de source ou source refusée par `parseModel` : la
  règle ne reconnaît pas l’élément ; ProseMirror conserve son contenu comme texte.

Le copier-coller interne n’est pas affecté. Tous les chemins qui créent un modèle passent
par `parseModel(source)` : saisie brute (`ui/ModelPopover.js`), catalogue
(`ui/catalogue.js`), analyse du texte SPIP (`spip/inline.js`, `spip/blocks.js`) et fin
d’envoi (`editor/marqueurEnvoi.js`). Leur source et leurs champs sont donc toujours
cohérents.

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
| `tests/editor/deposer.test.js` | Pendant un glisser interne (`view.dragging` défini), `dragover` et `drop` portant `Files` n’appellent ni `preventDefault` ni `stopPropagation`, ne posent pas l’état de survol et ne lancent aucun envoi ; sans glisser interne, le comportement actuel est inchangé |
| `tests/editor/edition.test.js` ou test dédié | HTML collé : modèle cohérent conservé ; champs contredisant la source → modèle reconstruit depuis la source ; `null`, JSON invalide, source absente ou invalide → texte, sans erreur de sérialisation ; copier-coller interne d’un modèle, en ligne et en bloc, sans changement |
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
- Le contenu chargé en JSON sans passer par le HTML. L’éditeur lit aujourd’hui le texte SPIP ;
  si un chargement JSON est ajouté plus tard, il devra appliquer la même règle.

## Documentation

- [Spécification des dépôts](../../specs/10-coller-images.md) : glisser interne laissé à
  ProseMirror (§8), contrôle du raccourci renvoyé.
- Suivi de sécurité : états de S10 (garde réalisée, essai navigateur restant), S11 et S12
  (O3 réalisé, O4 hors lot), avec une entrée au journal.
