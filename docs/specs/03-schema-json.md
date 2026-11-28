# 03 — Schéma et représentation JSON

## 1. Principe directeur

> **Le schéma ProseMirror n'autorise que ce que la syntaxe SPIP sait exprimer.**

Tout document valide pour le schéma doit être sérialisable en SPIP sans perte ni ambiguïté.
On restreint donc les contenus (`content`, `marks`) au lieu de corriger après coup.
Exemples : un élément de liste ne contient qu'un paragraphe (SPIP coupe les listes sur une ligne vide),
une cellule de tableau ne contient que de l'inline, un intertitre n'accepte pas le gras.

Une construction **du core** qui ne rentre pas dans le schéma (mal formée, ou HTML non représentable) n'est
**jamais perdue** : elle est conservée dans un nœud brut (`spipRaw` / `spipRawInline`), affichée comme du code
et restituée telle quelle. Les raccourcis de plugins tiers sont hors configuration de référence
([01](01-contexte-objectifs.md) §3).

Le format JSON est le format standard de Tiptap (`editor.getJSON()`) :
`{ type, attrs?, content?, marks?, text? }`.

Pas de StarterKit : les extensions sont déclarées une à une, les marks dans l'ordre canonique du parseur
(`bold`, `italic`, `strike`, `superscript`, `subscript`, `code`). Le schéma range les marks d'un texte dans
l'ordre de déclaration ; un autre ordre ferait diverger `getJSON()` de l'empreinte d'un bloc intact.

Les emojis insérés par le sélecteur sont du texte Unicode ordinaire. Aucun nœud emoji ni
attribut de catalogue n’entre dans le document ; marks, VS15/VS16, ZWJ et teintes restent dans
les chaînes de texte. Les entités numériques déjà reçues du serveur suivent le traitement
habituel des nœuds bruts.

## 2. Extensions standard retenues (déclarées une à une)

| Extension | Statut | Raccourci SPIP |
|-----------|--------|----------------|
| `document`, `text` | gardé | — |
| `paragraph` | gardé | bloc séparé par ligne vide |
| `hardBreak` | gardé, attr `syntax` (`autobr` \| `manual`) | retour à la ligne simple (`autobr`, rendu `<br class='autobr' />` par SPIP 3+) ou `\n_ ` (`manual`, valeur des sauts saisis dans l'éditeur) |
| `heading` | gardé, niveaux 2 à 6 | `{{{…}}}` (niveau 2), `<h3>`…`<h6>` (cf. §3) |
| `bold` | gardé | `{{…}}` |
| `italic` | gardé | `{…}` |
| `strike` | gardé | `<del>…</del>` |
| `code` | gardé, sans attribut, **combinable avec les autres marks** (configurer `excludes: ''`, Tiptap l'exclut par défaut) | `` `…` `` ou `<code>…</code>` inline (même rendu) |
| `codeBlock` | gardé, attrs `language`, `openTag` (seulement pour un `<code …>` avec attributs) | ```` ```langage … ``` ```` ou `<code>` multiligne (même rendu) ; `<cadre>` → `spipCadre` |
| `blockquote` | gardé | `<quote>…</quote>` |
| `bulletList`, `orderedList`, `listItem` | gardés, contenu restreint ; `orderedList` sans attributs `start`/`type` ni règle de saisie (SPIP ne les connaît pas) | `-*`, `-#` |
| `horizontalRule` | gardé | `----` |
| `link` | **remplacé** par `spipLink` | `[…->…]` |
| `underline` | **désactivé** | pas de raccourci SPIP (`<u>` déconseillé) |
| `listKeymap`, `dropcursor`, `gapcursor`, `undoRedo` | gardés | — |
| `trailingNode` | **retiré** : il ajoute un paragraphe vide en fin de document, donc modifie la source d'un texte intact ; `gapcursor` permet d'écrire après un tableau ou un bloc de code final | — |
| `subscript`, `superscript` | ajoutés | `<sub>`, `<sup>` |
| `table`, `tableRow`, `tableHeader`, `tableCell` (`TableKit`) | ajoutés, contenu restreint | `|…|` |

## 3. Nœuds et marques SPIP

### Blocs

| Type | Attributs | Contenu | Source SPIP |
|------|-----------|---------|-------------|
| `heading` | `level` (2–6) | `inline*`, marks sauf `bold` | `{{{Titre}}}` (2), `<h3>Titre</h3>` … `<h6>` |
| `spipAlign` | `align` : `left` \| `center` \| `right` \| `justify` | `block+` (sans `spipAlign` imbriqué) | `<div class="text-center">…</div>` |
| `bulletList` / `orderedList` | — | `listItem+` | `-* a` / `-# a` |
| `listItem` | — | `paragraph (bulletList \| orderedList)?` | profondeur = nb de `*`/`#` |
| `table` | `caption`, `summary` | `tableRow+` | `\|\|légende\|résumé\|\|` en 1re ligne |
| `tableHeader` / `tableCell` | `colspan`, `rowspan`, `colwidth` (ignoré) | `paragraph` unique, inline seulement | `\|{{titre}}\|` / `\|<\|` / `\|^\|` |
| `spipPoesie` | — | `paragraph+` (sauts de ligne significatifs) | `<poesie>…</poesie>` |
| `spipCadre` | `kind` (`cadre`\|`frame`), `attrs` (chaîne) | `text*`, pas de marks, `code: true` | `<cadre>…</cadre>` |
| `codeBlock` | `language`, `openTag` | `text*` | ```` ```php ```` ou `<code class="php">\n…\n</code>` sur bloc |
| `spipHtml` | — | `text*`, `code: true` | `<html>…</html>` en bloc |
| `spipMath` | — | `text*`, `code: true` | `<math>…</math>` |
| `spipMultiBlock` | — | `spipLangBlock+` | `<multi>` entourant des blocs |
| `spipLangBlock` | `lang` (null : partie sans langue) | `paragraph+` | `[fr]` en tête de partie dans un multi (lot L4.1 : paragraphes seuls, SPIP mêlant les parties d'une liste ou d'un intertitre) |
| `spipModelBlock` | `model` (cf. §4) | atome | modèle seul sur son paragraphe |
| `spipRaw` | `source` | atome | tout bloc non reconnu |

**Intertitres** : SPIP natif ne connaît que `{{{…}}}` (→ `h2`). Les niveaux 3 à 6 sont écrits **en HTML**
(`<h3>…</h3>` à `<h6>…</h6>`), que SPIP laisse passer tel quel et dont le contenu reçoit quand même les
raccourcis inline. Le niveau 1 n'est pas proposé (réservé au titre de la page). Les niveaux disponibles
sont configurables (défaut : 2 à 4).

*Intertitres hiérarchiques* (plugins Enluminures typographiques et Intertitres hiérarchiques, ticket #17) :
`tiptap_spip_intertitres()` transmet au JS (`config().intertitres`) le niveau rendu par `{{{*…}}}` (ou
`{{{…}}}`) à `{{{*****…}}}`, clés 1 à 5, null pour un rendu qui n'est pas un `h2`…`h6`. Enluminures
typographiques : balises de sa configuration (`bte/titrailleNopen`, défaut `h3` à `h6` puis un `strong`) ;
Intertitres hiérarchiques : niveau de `$GLOBALS['debut_intertitre']` (`h2`) plus une étoile par niveau.
Avec cette table (`src/spip/intertitres.js`) :
- un raccourci dont le rendu n'est pas un titre, six étoiles ou plus, un titre numéroté (`{{{#…}}}`) :
  segment brut ;
- les blancs après les étoiles ne font pas partie du titre (`{{{** Titre}}}`, écrit par le porte-plume
  d'Intertitres hiérarchiques) ;
- écriture : `{{{…}}}` pour le premier niveau, sinon le moins d'étoiles qui donne le niveau ; un niveau sans
  raccourci, ou un contenu qui commence par `*`, `#` (ou un blanc, avec des étoiles), s'écrit en `<hN>` ;
- `<h2>`…`<h6>` sans attribut sont tous lus comme des titres ;
- menu **Titre** : par défaut, les niveaux de la table ; « Intertitre » désigne celui de `{{{…}}}`.

**Alignements** : pas de raccourci SPIP ; on écrit un `<div>` avec une classe dédiée (cf.
[05](05-extensions-spip.md) §8). On reprend les classes déjà définies par la dist (`squelettes-dist/css/typo.css`) et par
Bootstrap : `text-left`, `text-center`, `text-right`, `text-justify`.

### Inline

| Type | Nature | Attributs | Source SPIP |
|------|--------|-----------|-------------|
| `spipQuote` | mark ; première dans l'ordre des marks (une seule enveloppe `<q>` autour des marks qu'elle contient) | — | `<quote>…</quote>` sur une ligne, lu seulement avec le plugin citations_bb (cf. spec 05 §7) |
| `spipLink` | mark (propre, pas `@tiptap/extension-link`, dont la validation d'URL refuse `art12`) ; `inclusive: false` ; première dans l'ordre des marks après `spipQuote` | `href` (cible brute : `art12`, `https://…`, `#ancre`, `mailto:`), `bulle`, `hreflang`, `newWindow` (`->>`) | `[texte\|bulle{fr}->art12]` (texte non vide une fois rogné, comme le titre calculé par SPIP) |
| `spipLinkAuto` | nœud inline atome | mêmes attributs que `spipLink` | `[->art12]`, `[\|bulle->art12]` : lien sans texte, titre calculé par SPIP |
| `spipGlossary` | mark | `glossaire` (null = défaut), `numero`, `bulle`, `hreflang` | `[?terme#glossaireN\|bulle{lang}]` |
| `spipAbbr` | mark | `title`, `lang` | `[ABBR\|explication{fr}]` |
| `spipInlineHtml` | mark | `tag` (`small`, `sc`, `span`, `ins`, `q`…), `attrs` (chaîne brute) | `<small>…</small>` et HTML inline toléré |
| `spipNote` | nœud inline atome | `name` (null = auto, `""` = sans appel), `content` (JSON, cf. §5) | `[[…]]`, `[[<nom>…]]`, `[[<>…]]` |
| `spipModel` | nœud inline atome | `model` (cf. §4) | `<doc12\|left>` dans une phrase |
| `spipAnchor` | nœud inline atome | `name` | `[#ancre<-]` ; `[ancre<-]` (même rendu) est réécrit `[#ancre<-]` |
| `spipMultiInline` | nœud inline atome (lot L4.1) | `parts` : `[{ lang, content }]`, `content` = nœuds inline de la partie ; `spipSrc`, `spipHash` (réécrit tel quel s'il n'a pas changé) | `<multi>[fr]a[en]b</multi>` dans une phrase |
| `spipIdiome` | nœud inline atome | `module` (null : module par défaut), `cle` | `<:module:cle:>` |

**Décision (lot L4.1)** : le multi en ligne est un atome dont les parties sont en attribut, et non un
nœud à contenu `spipLangInline+` : les nœuds inline à contenu de ProseMirror se prêtent mal à
l'édition (curseur, sélection). Il s'édite dans un popover, comme une note (lot L4.2).
| `spipNbsp` | (texte) | — | `~` restitué comme U+00A0 dans le texte, re-sérialisé en `~` |
| `spipRawInline` | nœud inline atome | `source` | fragment inline non reconnu (HTML exotique, raccourci cassé) |

Remarques :

- `spipLink` est **exclusif** avec lui-même et avec `spipGlossary` (pas de lien dans un lien).
- Un lien sans texte n'a rien à porter une mark : c'est un **nœud** `spipLinkAuto`, affiché avec le titre
  résolu par le serveur (décoration, jamais stocké). Saisir un texte dans le popover le convertit en texte
  marqué `spipLink` ; vider le texte d'un lien le reconvertit en `spipLinkAuto`.
- `spipGlossary` et `spipAbbr` : aucune autre mark à l'intérieur du terme (la regex SPIP interdit `[]<>` dans
  le terme) ; une mark qui l'englobe est permise (`{{[?SPIP]}}`). Ni lien, ni code sur le même texte, et
  pas d'abréviation sur un terme de glossaire : exclusions déclarées des deux côtés dans le schéma (la mark
  ajoutée remplace l'autre).
- Un `spipModel` peut porter la mark `spipLink` (cas `[<img3>->art12]`).
- Jusqu'au lot L2.3, `spipLinkAuto` affiche sa cible (`→ art12`), `spipModel` et `spipModelBlock` leur
  raccourci : la prévisualisation et les titres viennent des services serveur.
- Le texte des nœuds `code: true` n'est pas interprété : aucune règle inline n'y est appliquée.

## 4. Attribut `model` (modèles)

Inspiré de l'attribut `spip_model` de markdown_editor (sans reprise de code), en ajoutant l'ordre et la forme brute des paramètres
pour une restitution fidèle :

```json
{
  "name": "doc",
  "id": "12",
  "params": [
    { "key": null,    "value": "center" },
    { "key": "largeur", "value": "300" }
  ],
  "source": "<doc12|center|largeur=300>"
}
```

- `params` : liste **ordonnée** ; `key: null` pour un paramètre positionnel (`|center`).
- `source` : raccourci d'origine. Si `name/id/params` n'ont pas changé, on ressort `source` à l'identique
  (espaces, `/>`, casse conservés).
- Les valeurs peuvent contenir des balises (`|legende=<i>x</i>`), comme le permet la regex du core.

## 5. Attribut `content` des notes

Le texte d'une note peut contenir des raccourcis (gras, liens, modèles, glossaire…). On le stocke sous
forme de **fragment JSON** (contenu d'un mini-document), édité dans un sous-éditeur :

```json
{
  "type": "spipNote",
  "attrs": {
    "name": null,
    "content": [
      { "type": "paragraph", "content": [
        { "type": "text", "text": "Voir " },
        { "type": "text", "text": "la doc", "marks": [{ "type": "spipLink", "attrs": { "href": "https://www.spip.net" } }] },
        { "type": "text", "text": "." }
      ]}
    ]
  }
}
```

Contenu autorisé dans une note : `paragraph+` (les paragraphes deviennent des lignes vides dans `[[…]]`),
listes, modèles seuls dans leur paragraphe (`spipModelBlock`), marks inline ; **pas de note dans une
note**. Les blocs du contenu gardent leur carte de segments ; `spipLead` / `spipTrail` (attributs
techniques du nœud) gardent les blancs autour du contenu et un `\` final, que SPIP n'affiche pas.

La **numérotation** n'est pas stockée : elle est recalculée à l'affichage (notes auto numérotées dans
l'ordre du document, notes nommées affichant leur nom, `[[<>…]]` sans appel visible).

## 6. Exemple complet

Source SPIP :

```
{{{Présentation}}}

SPIP est un {{système de publication}}[[Voir [la doc->https://www.spip.net].]] pour [?Internet].

<doc12|center>

-* Premier point
-** Sous-point vers [un article->art42]
```

JSON :

```json
{
  "type": "doc",
  "content": [
    { "type": "heading", "attrs": { "level": 2 },
      "content": [{ "type": "text", "text": "Présentation" }] },
    { "type": "paragraph", "content": [
      { "type": "text", "text": "SPIP est un " },
      { "type": "text", "text": "système de publication", "marks": [{ "type": "bold" }] },
      { "type": "spipNote", "attrs": { "name": null, "content": [
        { "type": "paragraph", "content": [
          { "type": "text", "text": "Voir " },
          { "type": "text", "text": "la doc", "marks": [{ "type": "spipLink", "attrs": { "href": "https://www.spip.net", "bulle": null, "hreflang": null, "newWindow": false } }] },
          { "type": "text", "text": "." }
        ]}
      ]}},
      { "type": "text", "text": " pour " },
      { "type": "text", "text": "Internet", "marks": [{ "type": "spipGlossary", "attrs": { "glossaire": null, "numero": null, "bulle": null, "hreflang": null } }] },
      { "type": "text", "text": "." }
    ]},
    { "type": "spipModelBlock", "attrs": { "model": {
      "name": "doc", "id": "12", "params": [{ "key": null, "value": "center" }], "source": "<doc12|center>" } } },
    { "type": "bulletList", "content": [
      { "type": "listItem", "content": [
        { "type": "paragraph", "content": [{ "type": "text", "text": "Premier point" }] },
        { "type": "bulletList", "content": [
          { "type": "listItem", "content": [
            { "type": "paragraph", "content": [
              { "type": "text", "text": "Sous-point vers " },
              { "type": "text", "text": "un article", "marks": [{ "type": "spipLink", "attrs": { "href": "art42", "bulle": null, "hreflang": null, "newWindow": false } }] }
            ]}
          ]}
        ]}
      ]}
    ]}
  ]
}
```

## 7. Rendu HTML dans l'éditeur

Le `renderHTML` de chaque nœud produit un HTML proche du rendu public (`class="spip"`, `h2.spip`,
`ul.spip`, `table.spip`…) pour que la feuille `css/tiptap_spip_contenu.css` — surchargeable par le
squelette via `find_in_path` — donne un aperçu fidèle dans l'espace privé ; dans le site public, ce sont
les styles du site qui s'appliquent ([02](02-architecture.md) §6). Les éléments propres à l'édition portent des
classes préfixées `tts-` (`tts-note`, `tts-model`, `tts-raw`…) et des attributs `data-spip-*` qui
permettent le copier-coller interne (cf. [04](04-parseur-serialiseur.md) §6).
