# Référence de l’API des extensions

Cette page réunit ce qu’un plugin SPIP peut utiliser pour étendre l’éditeur. Pour un exemple
complet et commenté, commencez par [Créer une extension FAQ](faq.md) ; pour proposer des
suggestions pendant la saisie, voir [Proposer des suggestions](suggestions.md).

## Pipelines PHP

| Pipeline | Flux | Usage |
|---|---|---|
| `tiptap_spip_extensions` | `data` : `nom => ['src' => …, 'dependances' => [...]]` | Scripts à importer avant le lancement des éditeurs, ordonnés selon leurs dépendances |
| `tiptap_spip_toolbars` | `data` : `barre => [composants]` | Placer un bouton dans une ou plusieurs barres |
| `tiptap_spip_i18n` | `data` : `cle => libellé` | Ajouter des libellés traduits, dans la langue de l’interface |
| `tiptap_spip_contextes` | le tableau lui-même : `formulaire => callable` | Équiper un formulaire autre que `editer_*` |

Les barres du cœur sont `edition` (texte et chapeau des objets), `forum`, `minimale` (autres
champs, et formulaires sans barre déclarée) et `modele` (zones de texte des formulaires d’Insérer
modèles). Dans une barre, un composant se désigne par son nom, ou par un tableau
`['composant' => nom, …options]` ; `|` est un séparateur.

La fonction d’un contexte reçoit les arguments de la balise du formulaire et son contexte. Elle
renvoie `['objet' => …, 'id_objet' => …, 'champs' => [...]]`, avec en option `'barre'`, ou `null`
pour ne rien équiper.

Contrairement aux trois autres, `tiptap_spip_contextes` reçoit directement le tableau des
contextes, sans `args` ni `data` :

```php
function monplugin_tiptap_spip_contextes($contextes) {
	$contextes['mon_formulaire'] = static fn () => [
		'objet' => '',
		'id_objet' => 0,
		'champs' => ['message'],
	];
	return $contextes;
}
```

Les trois autres pipelines s’utilisent avec `$flux['data']` :

```php
function monplugin_tiptap_spip_toolbars($flux) {
	$flux['data']['edition'][] = 'monbouton';
	return $flux;
}
```

Un bouton ajouté par un plugin apparaît dans la section **Barre d’outils** de la
[configuration](../configurer.md#choisir-les-boutons-de-la-barre-doutils), avec le libellé de la
clé `outil_<nom>` (ou `<nom>`) fournie par `tiptap_spip_i18n`. Préfixez vos clés : une clé du même
nom qu’une clé de l’éditeur la remplace.

## Accéder à l’API en JavaScript

Le script déclaré par `tiptap_spip_extensions` est importé comme module, avant le lancement des
éditeurs, sous SPIP 4 comme sous SPIP 5. L’API est disponible sur `window.tiptapSpip` ; sous SPIP 5,
elle s’importe aussi depuis l’importmap :

```js
import { registerExtension, core } from 'tiptap_spip.js';
```

| Export | Rôle |
|---|---|
| `registerExtension(ext, { toolbars })` | Ajoute une extension Tiptap aux éditeurs lancés ensuite, à toutes les barres ou aux seules barres citées. Un second enregistrement du même nom remplace le premier, avec un avertissement en console. |
| `registerToolbarComponent(nom, fabrique)` | Déclare un composant de barre, que `tiptap_spip_toolbars` place ensuite |
| `core` | `Node`, `Mark`, `Extension`, `mergeAttributes`, `nodeInputRule`, `markInputRule`, `Plugin`, `PluginKey` du bundle |
| `ui` | `boutonOutil`, `menuOutil`, `Popover`, `creerSuggestions`, `filtrerSuggestions` |
| `label(cle)` | Libellé traduit (`tiptap_spip_i18n`), sinon la clé |
| `allerRetour(source, extensions)` | Harnais de test d’une syntaxe (voir plus bas) |

Prenez toujours Tiptap et ProseMirror dans `core` : une seconde copie de ces bibliothèques
produirait des objets incompatibles avec l’éditeur.

## Décrire une syntaxe SPIP

Une extension est un `Node` ou une `Mark` Tiptap qui déclare en plus trois champs :

```js
const { Node } = window.tiptapSpip.core;

const Encadre = Node.create({
	name: 'monEncadre',
	group: 'block',
	content: 'paragraph+',
	parseHTML: () => [{ tag: 'div[data-mon-encadre]' }],
	renderHTML: () => ['div', { 'data-mon-encadre': '' }, 0],

	spipTokenizer: {
		level: 'block',
		priority: 100,
		start: '<encadre>',
		match: /^<encadre>\n([\s\S]*?)\n<\/encadre>/,
	},
	parseSpip: (match, helpers) => ({ type: 'monEncadre', content: helpers.parseBlocks(match[1]) }),
	renderSpip: (node, helpers) => `<encadre>\n${helpers.renderBlocks(node.content)}\n</encadre>`,
});
```

- `start` est un test rapide, fait avant l’expression régulière.
- `match` s’applique au texte entier avec les drapeaux `gm` : `^` désigne un début de ligne.
- `priority` ordonne les règles d’un même niveau, par valeur croissante.
- Une mark déclare `parseSpip(match) → { attrs?, content }`, où `content` contient des nœuds en
  ligne. Son `renderSpip` est soit `{ open, close }`, soit une fonction.

### Niveaux de lecture

`level` choisit le moment où la règle est essayée :

| Niveau | Moment | Pour |
|---|---|---|
| `echappe` | avant le code en backticks | une syntaxe traitée par SPIP au pipeline `pre_echappe_html_propre`, comme `<md>` du plugin Markdown |
| `protect` | après les backticks, avant `<code>`, `<cadre>`… | un contenu à ne pas interpréter |
| `block` | après les échappements, avant les modèles | un bloc ; il n’est lu que s’il occupe tout son paragraphe |
| `inline` | après les notes, avant les abréviations | une syntaxe au fil du texte |

Une source que la règle ne sait pas lire reste affichée brute et éditable en source : c’est le cas
d’un bloc mal placé, ou d’un `parseSpip` qui lève une exception ou ne renvoie pas d’objet. Une note
n’accepte pas de bloc tiers : une note qui en contient un reste brute.

### Aides

`helpers` fournit :

| Aide | Rôle |
|---|---|
| `parseBlocks(source)` / `parseInline(source)` | Lire un contenu imbriqué avec toutes les règles de l’éditeur |
| `renderBlocks(noeuds)` / `renderInline(noeuds)` | Écrire un contenu imbriqué |
| `lignes(source)` | Découper une source en lignes sans couper un code, une note ou un modèle |
| `escape(texte)` | Échapper un texte pour la syntaxe SPIP |
| `regex` | Expressions régulières reprises du core de SPIP |

Les sous-éditeurs des notes et des multis reprennent les extensions tierces de leur éditeur.

### Surcharger une extension du cœur

Une extension qui reprend le `name` d’une extension du cœur la remplace. À l’écriture, sa règle
passe avant celle du cœur. À la lecture, le raccourci du cœur reste reconnu en plus du sien : un
texte modifié est alors réécrit selon la nouvelle règle.

### Limites

- Le texte saisi n’est pas échappé pour la syntaxe d’une extension : un `<sc>x</sc>` tapé dans
  l’éditeur se relit comme la syntaxe. Choisissez une syntaxe qu’on ne tape pas par mégarde.
- Le rendu public reste à la charge de votre plugin. Une syntaxe en forme de modèle (`<faq|…>`) doit
  être transformée au pipeline `pre_echappe_html_propre`, avant que SPIP ne traite les modèles.

## Composants de barre

Une fabrique a la forme `(ctx, options) => { element, cible?, maj?, source? }` :

- `ctx` contient `editor` (l’éditeur Tiptap), `ui` et `instance` ;
- `options` reprend les options de l’entrée de barre ;
- `element` est posé dans la barre, `cible` reçoit le focus (par défaut `element`) ;
- `maj()` met l’état du bouton à jour après chaque transaction et chaque changement de mode ;
- `source: true` garde le composant actif en mode source ; sinon il y est désactivé.

`ui.boutonOutil({ nom, icone, libelle, raccourci, bascule, action })` et
`ui.menuOutil({ nom, icone, libelle, elements })` produisent des boutons et menus qui ont le style,
le clavier et l’accessibilité de la barre. `ui.Popover` ouvre une fenêtre de saisie attachée à
l’éditeur, comme celles des liens et des notes. Voir leur emploi dans
[l’exemple FAQ](https://github.com/epilibre-design/tiptap_spip/blob/main/exemples/tiptap_spip_faq/javascript/tiptap_spip_faq.js).

## Événements des fichiers collés ou déposés

Le collage d’images et le dépôt de documents émettent des événements `CustomEvent` sur le
`<textarea>` du champ. Ils remontent le DOM :

| Événement | `detail` |
|---|---|
| `tiptap-spip:document-recu` | `{ fichier }` : le `File` envoyé, déjà renommé (`capture-…`) s’il s’agit d’une image collée |
| `tiptap-spip:document-insere` | `{ fichier, id_document, raccourci }`, par exemple `raccourci` = `doc12` |
| `tiptap-spip:document-erreur` | `{ fichier, message }` : message du serveur, ou message générique |

Un envoi abandonné (éditeur détruit, **Enregistrer sans attendre**) n’émet ni
`document-insere` ni `document-erreur`.

```js
document.addEventListener('tiptap-spip:document-insere', (e) => {
	console.log('Document inséré :', e.detail.raccourci);
});
```

## Tester une syntaxe

`allerRetour(source, [MonExtension])` lit puis réécrit une source avec vos extensions. Il renvoie
`json`, la forme `canonique`, et trois contrôles :

- `identique` : une source non modifiée est restituée à l’identique ;
- `stable` : la forme canonique se relit en le même contenu ;
- `valide` : le contenu lu est accepté par le schéma de l’éditeur.

Les trois doivent valoir `true` pour chaque cas de votre corpus. La
[spécification d’extensibilité](https://github.com/epilibre-design/tiptap_spip/blob/main/docs/specs/07-extensibilite.md)
détaille ces règles.
