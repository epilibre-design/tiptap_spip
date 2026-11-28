# Citations courtes (`<quote>` en ligne)

Statut : implémentée (branche `feat/citations-courtes`), après validation par le demandeur et
relecture de Codex (ordre des marks, relecture de `<br />`, contenus multilignes refusés, collage
HTML, imbrication, bouton). Ticket :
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
- Rang dans le schéma : `spipQuote` est la **première** mark du schéma, avant `spipLink` et toutes
  les autres (priorité d'extension). Le `DOMSerializer` de ProseMirror compare les marks ouvertes
  par position, dans l'ordre du schéma : classée après le lien, la citation `avant [lien] après`
  s'afficherait en trois `<q>`, donc trois paires de guillemets, dans l'éditeur et au copier.
  L'enveloppe `<q>` doit rester unique quelles que soient les marks à l'intérieur.
- `MARK_ORDER` (`src/spip/json.js`) : `spipQuote` en tête. L'écriture SPIP ne fragmente pas (la
  mark la plus longue s'ouvre à l'extérieur) ; cet ordre ne départage que les étendues égales :
  `<quote>[x->url]</quote>` plutôt que `[<quote>x</quote>->url]`.
- Lecture HTML (`parseHTML`, collage) : `q` n'est reconnu que si l'option `citations` est active.
  Sans elle, un `<q>` collé ne crée pas la mark (son texte est gardé), sans quoi l'écriture
  produirait un `<quote>` qui coupe le paragraphe au rendu.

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
- `<quote>` dans `<code>`, `<cadre>`, backticks, `<html>` : protégé, reste tel quel.
- citation qui contient un retour à la ligne, y compris dans un `<code>`, un `<cadre>` ou un
  `<math>` : non lue. Le plugin convertit autour d'un `<code>` ou `<cadre>` multiligne, mais SPIP
  le rend en bloc et coupe le paragraphe au milieu du `<q>` ; `<math>` n'est pas protégé à ce
  stade. Seuls les retours à la ligne de `<html>` et des backticks, rendus en ligne, sont admis
  (oracle : `docs/superpowers/experiments/2026-11-28-citations-oracle.md`).

Imbrication. La regex du plugin est non gourmande : sur `<quote>a <quote>b</quote> c</quote>`, la
première passe associe le premier `<quote>` au premier `</quote>`, et le HTML n'est bien imbriqué
qu'après la deuxième. Le parseur rejoue donc exactement les trois passes du plugin sur la ligne
pour décider de ce qui est converti, au lieu d'apparier les balises lui-même :

- tout converti et bien imbriqué (profondeurs 2 et 3 attendues) : la citation la plus extérieure
  porte la mark ; les `<quote>…</quote>` intérieurs, que la mark ne peut contenir, restent en
  source brute, écrite telle quelle, **sans anomalie** (cf. §6) ;
- des `<quote>` restent non convertis après trois passes (profondeur 4 et plus) ou le résultat est
  mal imbriqué : toute la ligne reste brute, avec l'anomalie actuelle, car SPIP rend les restes en
  bloc.

Le rendu exact du plugin (profondeurs 2, 3 et 4, `<quote>` au début d'un paragraphe suivi de
texte, citation qui chevauche une note ou un lien) est vérifié sur un site e2e SPIP 4.4 avec
`citations_bb` installé, qui sert d'oracle, avant de figer ces règles.

Saut de ligne. Dans une citation courte, `<br />` est relu comme un `hardBreak` (hors cellule et
intertitre, il est aujourd'hui un fragment brut), pour que l'écriture du §4 fasse l'aller-retour.

### 4. Écriture

- La mark s'écrit `<quote>…</quote>`, que l'option soit active ou non. Sans l'option, l'éditeur ne
  la crée pas (bouton inchangé, collage HTML ignoré) ; un JSON fourni par l'API qui la contient
  reste de la responsabilité de l'appelant (documenté pour les développeurs).
- Un saut de ligne (`hardBreak`) dans une citation courte s'écrit `<br />`, relu en `hardBreak`
  (§3), pour que la citation reste sur une ligne : sinon le plugin ne la convertit plus et SPIP la
  rendrait en bloc.
- Contrat : le texte écrit d'une citation courte ne contient **aucun retour à la ligne**. Hors
  `hardBreak`, un élément en ligne peut en produire : note de plusieurs paragraphes ou à saut de
  ligne `_ `, modèle à paramètres multilignes, fragment brut contenant un retour à la ligne. Ces
  combinaisons sont **refusées** dans l'éditeur (§5 bis), jamais transformées silencieusement.
  Un document qui en contiendrait malgré tout (API) est écrit tel quel.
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

Le bouton est actif dans un bloc citation ou dans une citation courte. « Possible » teste la
commande que la situation choisirait (ligne du tableau), non l'une ou l'autre des deux : le bouton
n'est jamais disponible pour une action impossible. Pas de nouveau raccourci clavier ni de règle
de saisie.

### 5 bis. Refus des contenus multilignes

- Bouton : la bascule de citation courte est impossible (bouton indisponible) sur une sélection
  qui contient un élément dont l'écriture compte un retour à la ligne.
- Modification d'un élément déjà dans une citation courte (formulaire de note, de modèle, édition
  d'un fragment brut) : une validation qui rendrait son écriture multiligne est refusée, avec un
  message dans la barre d'état par le mécanisme existant (`editor.emit('refus', …)`, comme
  `markdown_fermeture`). Nouvelle chaîne de langue, par exemple `citation_multiligne` : « Une
  citation courte doit tenir sur une ligne : retirez la citation ou simplifiez cet élément. »
- Collage dans une citation courte d'un contenu qui en produirait : refusé de la même façon.

### 6. Anomalies

Option active :

- un `<quote>` en ligne converti par le plugin devient une citation courte et n'est plus un nœud
  brut ;
- les `<quote>…</quote>` intérieurs d'une citation courte (imbrication convertie, §3) restent bruts
  mais **ne sont pas signalés** : le plugin les rend en `<q>` imbriqués ;
- les autres `<quote>` bruts (fermeture sur une autre ligne, profondeur 4 et plus, attribut,
  majuscules) restent signalés comme aujourd'hui.

Sans l'option, rien ne change.

## Précisions de l'implémentation

- La lecture est activée par la règle d'écriture de `spipQuote` (`renderSpip`, déclarée seulement
  avec l'option) : `citationsLues()` dans `src/spip/citations.js`. Les analyses imbriquées en
  héritent comme de toute règle.
- Les rôles des balises sont décidés sur la ligne entière, balises du texte des liens et des notes
  comprises, comme le plugin (`planCitations`), puis imposés au texte d'un lien : une citation dans
  un lien lui-même cité reste brute, sous la citation extérieure (oracle, cas 16). Une paire du HTML
  produit à cheval sur un lien ou une note (cas 19 et 20), ou une balise dans une autre zone
  (modèle, multi…), laisse toute la ligne brute, donc l'anomalie actuelle.
- Une note insérée au milieu d'une citation courte prend la mark, pour ne pas couper la citation
  en deux.
- Retours à la ligne admis : seulement ceux de `<html>` et des backticks (oracle, cas 8 et 14), où
  qu'ils soient, notes et liens compris (cas 17 et 18) ; les autres marks (code) sont gardées pour
  en juger.
- Un popover dont la validation est refusée par un filtre de l'éditeur (événement `refus`) reste
  ouvert, avec la saisie et le motif.

## Tests

- Vitest parseur et sérialiseur, avec et sans l'option : exemple du ticket en aller-retour,
  paragraphe réduit à une citation, citation dans un bloc citation, dans une note, protégée dans
  du code, imbrication (profondeurs 2, 3, 4), ouverture et fermeture sur deux lignes ;
  aller-retour après modification avec des `hardBreak` au début, au milieu et à la fin ; citation
  contenant un lien et un gras (une seule enveloppe, écriture stable).
- Vitest du rendu éditeur : `avant [lien] après` dans une citation donne un seul `<q>`.
- Vitest du collage HTML : `<q>` crée la mark avec l'option, du texte simple sans.
- Vitest des refus : sélection contenant une note multiligne (bouton indisponible), note d'une
  citation rendue multiligne (refus et message).
- Vitest des anomalies : plus de signalement pour une citation courte lue, signalement conservé
  sans l'option.
- Vitest des commandes du bouton : les quatre situations du tableau, état actif, « possible »
  propre à chaque situation.
- Oracle : rendu du site e2e 4.4 avec `citations_bb` pour les cas limites de la lecture.
- Configuration : `citations` vrai avec le plugin actif, faux sinon.

## Livraison

Branche `feat/citations-courtes`, demande de fusion vers `main` sur git.spip.net avec
« Closes #21 ». Entrée `[Non publié]` du CHANGELOG ; documentation utilisateur (page sur la
mise en forme du texte, mention du plugin requis).
