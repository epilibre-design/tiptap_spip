# Extension API reference

This page gathers what a SPIP plugin can use to extend the editor. For a complete, commented
example, start with [Build a FAQ extension](faq.md); to offer suggestions while typing, see
[Provide suggestions](suggestions.md).

## PHP pipelines

| Pipeline | Flow | Use |
|---|---|---|
| `tiptap_spip_extensions` | `data`: `name => ['src' => …, 'dependances' => [...]]` | Scripts imported before the editors start, ordered by their dependencies |
| `tiptap_spip_toolbars` | `data`: `toolbar => [components]` | Place a button in one or more toolbars |
| `tiptap_spip_i18n` | `data`: `key => label` | Add translated labels, in the interface language |
| `tiptap_spip_contextes` | the array itself: `form => callable` | Equip a form other than `editer_*` |

The core toolbars are `edition` (text and introduction of objects), `forum`, `minimale` (other
fields, and forms with no declared toolbar), and `modele` (text areas in Insérer modèles forms). In
a toolbar, a component is named by its name, or by an array `['composant' => name, …options]`;
`|` is a separator.

A context function receives the arguments of the form tag and the form's context. It returns
`['objet' => …, 'id_objet' => …, 'champs' => [...]]`, optionally with `'barre'`, or `null` to equip
nothing.

Unlike the other three, `tiptap_spip_contextes` receives the array of contexts directly, without
`args` or `data`:

```php
function myplugin_tiptap_spip_contextes($contextes) {
	$contextes['my_form'] = static fn () => [
		'objet' => '',
		'id_objet' => 0,
		'champs' => ['message'],
	];
	return $contextes;
}
```

The other three pipelines are used through `$flux['data']`:

```php
function myplugin_tiptap_spip_toolbars($flux) {
	$flux['data']['edition'][] = 'mybutton';
	return $flux;
}
```

A button added by a plugin appears in the **Toolbar** section of the
[settings](../configurer.md#choose-the-toolbar-buttons), with the label of the `outil_<name>` (or
`<name>`) key provided by `tiptap_spip_i18n`. Prefix your keys: a key with the same name as an
editor key replaces it.

## Access the API in JavaScript

The script declared by `tiptap_spip_extensions` is imported as a module before the editors start,
on SPIP 4 as on SPIP 5. The API is available on `window.tiptapSpip`; on SPIP 5, it can also be
imported through the importmap:

```js
import { registerExtension, core } from 'tiptap_spip.js';
```

| Export | Role |
|---|---|
| `registerExtension(ext, { toolbars })` | Adds a Tiptap extension to editors started afterwards, in all toolbars or only the listed ones. Registering the same name again replaces the first one, with a console warning. |
| `registerToolbarComponent(name, factory)` | Declares a toolbar component, which `tiptap_spip_toolbars` then places |
| `core` | The bundle's `Node`, `Mark`, `Extension`, `mergeAttributes`, `nodeInputRule`, `markInputRule`, `Plugin`, `PluginKey` |
| `ui` | `boutonOutil`, `menuOutil`, `Popover`, `creerSuggestions`, `filtrerSuggestions` |
| `label(key)` | Translated label (`tiptap_spip_i18n`), or the key itself |
| `allerRetour(source, extensions)` | Test harness for a syntax (see below) |

Always take Tiptap and ProseMirror from `core`: a second copy of these libraries would produce
objects incompatible with the editor.

## Describe a SPIP syntax

An extension is a Tiptap `Node` or `Mark` that also declares three fields:

```js
const { Node } = window.tiptapSpip.core;

const Box = Node.create({
	name: 'myBox',
	group: 'block',
	content: 'paragraph+',
	parseHTML: () => [{ tag: 'div[data-my-box]' }],
	renderHTML: () => ['div', { 'data-my-box': '' }, 0],

	spipTokenizer: {
		level: 'block',
		priority: 100,
		start: '<box>',
		match: /^<box>\n([\s\S]*?)\n<\/box>/,
	},
	parseSpip: (match, helpers) => ({ type: 'myBox', content: helpers.parseBlocks(match[1]) }),
	renderSpip: (node, helpers) => `<box>\n${helpers.renderBlocks(node.content)}\n</box>`,
});
```

- `start` is a quick test made before the regular expression.
- `match` applies to the whole text with the `gm` flags: `^` means the start of a line.
- `priority` orders rules of the same level, in increasing order.
- A mark declares `parseSpip(match) → { attrs?, content }`, where `content` holds inline nodes. Its
  `renderSpip` is either `{ open, close }` or a function.

### Reading levels

`level` chooses when the rule is tried:

| Level | When | For |
|---|---|---|
| `echappe` | before backtick code | a syntax that SPIP handles in the `pre_echappe_html_propre` pipeline, like `<md>` from the Markdown plugin |
| `protect` | after backticks, before `<code>`, `<cadre>`… | content that must not be interpreted |
| `block` | after escapes, before models | a block; it is only read if it fills its whole paragraph |
| `inline` | after notes, before abbreviations | a syntax within the text |

Source that the rule cannot read stays displayed raw and editable in source form: this is the
case for a misplaced block, or a `parseSpip` that throws or does not return an object. A note does
not accept a third-party block: a note that contains one stays raw.

### Helpers

`helpers` provides:

| Helper | Role |
|---|---|
| `parseBlocks(source)` / `parseInline(source)` | Read nested content with all the editor's rules |
| `renderBlocks(nodes)` / `renderInline(nodes)` | Write nested content |
| `lignes(source)` | Split source into lines without cutting code, a note, or a model |
| `escape(text)` | Escape text for SPIP syntax |
| `regex` | Regular expressions taken from the SPIP core |

The sub-editors of notes and multis reuse their editor's third-party extensions.

### Override a core extension

An extension that reuses the `name` of a core extension replaces it. When writing, its rule comes
before the core one. When reading, the core shortcut is still recognized in addition to its own:
modified text is then rewritten with the new rule.

### Limits

- Typed text is not escaped for an extension's syntax: a `<sc>x</sc>` typed in the editor is read
  back as the syntax. Choose a syntax that cannot be typed by accident.
- Public rendering remains your plugin's job. A model-like syntax (`<faq|…>`) must be transformed in
  the `pre_echappe_html_propre` pipeline, before SPIP processes models.

## Toolbar components

A factory has the form `(ctx, options) => { element, cible?, maj?, source? }`:

- `ctx` contains `editor` (the Tiptap editor), `ui`, and `instance`;
- `options` holds the options of the toolbar entry;
- `element` is placed in the toolbar, `cible` receives focus (`element` by default);
- `maj()` updates the button state after each transaction and each mode change;
- `source: true` keeps the component active in source mode; otherwise it is disabled there.

`ui.boutonOutil({ nom, icone, libelle, raccourci, bascule, action })` and
`ui.menuOutil({ nom, icone, libelle, elements })` produce buttons and menus with the toolbar's
style, keyboard handling, and accessibility. `ui.Popover` opens an input dialog attached to the
editor, like those for links and notes. See how they are used in
[the FAQ example](https://github.com/epilibre-design/tiptap_spip/blob/main/exemples/tiptap_spip_faq/javascript/tiptap_spip_faq.js).

## Events for pasted or dropped files

Image pasting and document dropping emit `CustomEvent` events on the field's `<textarea>`. They
bubble up the DOM:

| Event | `detail` |
|---|---|
| `tiptap-spip:document-recu` | `{ fichier }`: the uploaded `File`, already renamed (`capture-…`) for a pasted image |
| `tiptap-spip:document-insere` | `{ fichier, id_document, raccourci }`, for example `raccourci` = `doc12` |
| `tiptap-spip:document-erreur` | `{ fichier, message }`: the server's message, or a generic message |

An abandoned upload (editor destroyed, **Save without waiting**) emits neither
`document-insere` nor `document-erreur`.

```js
document.addEventListener('tiptap-spip:document-insere', (e) => {
	console.log('Document inserted:', e.detail.raccourci);
});
```

## Test a syntax

`allerRetour(source, [MyExtension])` reads then rewrites a source with your extensions. It returns
`json`, the `canonique` form, and three checks:

- `identique`: unmodified source is restored identically;
- `stable`: the canonical form reads back as the same content;
- `valide`: the content read is accepted by the editor's schema.

All three must be `true` for each case in your corpus. The
[extensibility specification](https://github.com/epilibre-design/tiptap_spip/blob/main/docs/specs/07-extensibilite.md)
(in French) details these rules.
