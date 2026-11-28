# Citations courtes (`<quote>` en ligne)

Statut : design validé par le demandeur, à planifier. Ticket :
[tiptap_spip#21](https://git.spip.net/spip-contrib-extensions/tiptap_spip/-/work_items/21).

## Besoin

Pouvoir écrire une citation courte au fil du texte, comme dans :

```
De Proust on connaît évidemment la phrase <quote>Longtemps, je me suis couché de bonne heure…</quote> qui est la première de son œuvre.
```

Le bouton Citation de la barre crée une citation de bloc si aucun texte n'est sélectionné ; sinon,
il entoure la sélection de `<quote></quote>`. Aujourd'hui, un `<quote>` en ligne devient un nœud
brut signalé comme anomalie (`src/spip/anomalies.js`, règle `citation`).

## Le plugin citations_bien_balisees

[citations_bien_balisees](https://git.spip.net/spip-contrib-extensions/citations_bien_balisees)
(préfixe `citations_bb`, 0.2.0, compatibilité `[1.9.0;4.*]`) ne définit pas de nouvelle syntaxe :

- au pipeline `pre_propre` (après la protection de `<code>`, `<cadre>`, des backticks…, avant
  TextWheel), il remplace `/<quote>(.*?)<\/quote>/` par `<q>$1</q>`, en trois passes au plus
  (imbrication) ; sans drapeau `s`, ouverture et fermeture doivent être sur la même ligne ;
- aucun attribut n'est lu (`<quote lang>`, `<quote cite>` ne sont pas convertis) ;
- sa feuille `css/citations_bb.css` choisit les guillemets par `quotes` et `:lang()` (« » avec
  espaces insécables en français) ;
- il n'ajoute pas de bouton au porte-plume ; il ne s'installe pas sur SPIP 5.

Sans le plugin, SPIP traite tout `<quote>` comme un bloc : au milieu d'une phrase, le paragraphe
est coupé par un `<blockquote>`. L'anomalie actuelle décrit donc correctement ce cas.

## Décision : seulement avec citations_bb

La citation courte n'est lue et proposée que si le plugin `citations_bb` est actif. Sans lui,
rien ne change. Le modèle est celui des blocs `<md>` du plugin Markdown
(`prive/javascript/tiptap_spip_config.js.html`, `src/editor/extensions.js`, `SpipMarkdownLu` /
`SpipMarkdownEcrit`) : élément toujours présent dans le schéma, syntaxe lue seulement avec le
plugin.

Alternatives écartées : une règle tierce (spec 07) déclarée par tiptap_spip lui-même (détour pour
une syntaxe du cœur) ; un plugin de liaison séparé comme tiptap_faq (trop lourd pour une mark).

## Design

### 1. Option serveur

`tiptap_spip_config.js.html` ajoute `citations: [(#PLUGIN{citations_bb}|?{true,false})]`.
`coreExtensions` reçoit une option `citations` (par défaut `Boolean(config().citations)`), comme
`markdown`. Toujours fausse sur SPIP 5.

### 2. Schéma : mark `spipQuote`

- Mark `spipQuote`, toujours dans le schéma, sans attribut.
- Rendu HTML : `<q class="spip">`. Les guillemets viennent du navigateur selon le `lang` de
  l'éditeur ; une règle CSS reprend pour le français les guillemets de `citations_bb.css`
  (`«\00A0` / `\00A0»`, puis “ ” au niveau intérieur).
- `excludes` par défaut : la mark ne se contient pas elle-même.
- Ordre dans `sortMarks` : `spipQuote` est la mark la plus extérieure après les liens, pour une
  écriture stable (`<quote>{{…}}</quote>` plutôt que `{{<quote>…</quote>}}`).

### 3. Lecture (option active)

Le parseur reconnaît `<quote>…</quote>` (exactement `<quote>` et `</quote>` en minuscules : la regex
du plugin est sensible à la casse et n'accepte pas d'attribut) quand
ouverture et fermeture sont sur la même ligne de la source, au niveau où le plugin agit : après les
protections du cœur, avant les blocs. Le contenu est analysé comme du texte en ligne et porte la
mark `spipQuote`.

Cas couverts :

- citation au milieu d'un paragraphe (exemple du ticket) ;
- paragraphe d'une ligne réduit à `<quote>x</quote>` : citation courte dans un paragraphe, et
  non plus bloc citation (`src/spip/blocks.js:117` ne doit plus le lire comme bloc quand l'option
  est active) ;
- `<quote>x</quote>` d'une ligne à l'intérieur d'un bloc `<quote>` multiligne ;
- dans une note `[[…]]`, un lien, une cellule : le plugin agit avant TextWheel, donc aussi là.

Cas inchangés :

- ouverture et fermeture sur des lignes différentes : bloc citation ou anomalie, comme
  aujourd'hui (la segmentation de `segment.js` reste celle des blocs) ;
- `<quote>` dans `<code>`, `<cadre>`, backticks, `<html>` : protégé, reste tel quel ;
- `<quote>` imbriqué dans une citation courte : le plugin le convertit (trois passes), mais la
  mark ne peut pas se contenir ; le `<quote>…</quote>` intérieur reste en source brute, écrit tel
  quel, sans anomalie.

Le rendu exact du plugin (imbrication, `<quote>` au début d'un paragraphe suivi de texte, citation
qui chevauche une note ou un lien) est vérifié sur un site e2e SPIP 4.4 avec `citations_bb`
installé, qui sert d'oracle. Une citation dont la conversion par le plugin produirait du HTML mal
imbriqué reste brute.

### 4. Écriture

- La mark s'écrit `<quote>…</quote>`, que l'option soit active ou non (un JSON qui la contient
  vient forcément d'une lecture avec le plugin).
- Un saut de ligne (`hardBreak`) dans une citation courte s'écrit `<br />`, pour que la citation
  reste sur une ligne : sinon le plugin ne la convertit plus et SPIP la rendrait en bloc.
- Le contenu de la citation suit les règles d'écriture en ligne habituelles (échappements,
  marks).

### 5. Bouton Citation

Option inactive : comportement actuel (`toggleBlockquote`).

Option active, même bouton, même libellé, même icône :

| Situation | Effet |
|---|---|
| Sélection vide, curseur hors citation courte | bascule du bloc citation |
| Sélection vide, curseur dans une citation courte | retire la citation courte entière (`extendMarkRange` puis `unsetMark`) |
| Sélection non vide dans un seul bloc de texte | bascule de la citation courte sur la sélection |
| Sélection sur plusieurs blocs | bascule du bloc citation |

Le bouton est actif dans un bloc citation ou dans une citation courte ; « possible » quand l'une
des deux commandes l'est. Pas de nouveau raccourci clavier ni de règle de saisie.

### 6. Anomalies

Option active : un `<quote>` en ligne fermé sur la même ligne devient une citation courte et n'est
plus un nœud brut. Les autres `<quote>` bruts restent signalés comme aujourd'hui. Sans l'option,
rien ne change.

## Tests

- Vitest parseur et sérialiseur, avec et sans l'option : exemple du ticket en aller-retour,
  paragraphe réduit à une citation, citation dans un bloc citation, dans une note, protégée dans
  du code, imbrication, ouverture et fermeture sur deux lignes, `hardBreak` écrit `<br />`.
- Vitest des anomalies : plus de signalement pour une citation courte lue, signalement conservé
  sans l'option.
- Vitest des commandes du bouton : les quatre situations du tableau, état actif.
- Oracle : rendu du site e2e 4.4 avec `citations_bb` pour les cas limites de la lecture.
- Configuration : `citations` vrai avec le plugin actif, faux sinon.

## Livraison

Branche `feat/citations-courtes`, demande de fusion vers `main` sur git.spip.net avec
« Closes #21 ». Entrée `[Non publié]` du CHANGELOG ; documentation utilisateur (page sur la
mise en forme du texte, mention du plugin requis).
