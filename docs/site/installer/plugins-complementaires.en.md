# Optional plugins

The plugins on this page are optional: the visual editor works without them. You
can activate them in SPIP's plugin manager. **Porte-plume**, which ships with SPIP, coexists with the
visual editor.

## Porte-plume

Porte-plume is one of the plugins that ship with SPIP. The visual editor does not rely on it: it
recognizes fields equipped with Porte-plume's editing and forum toolbars, removes the toolbar and
takes its place. Porte-plume remains available on fields you exclude in the
[configuration](../configurer.md).

The visual editor's **Source** button shows SPIP syntax in a plain text area, without the
Porte-plume toolbar.

Plugin documentation: [Porte-plume on SPIP-Contrib](https://contrib.spip.net/Porte-plume-3117) (in French).

## Insérer modèles

This plugin adds a catalog and forms to **Model** for inserting a model or editing an existing
model's parameters. Its catalog depends on the models configured in the plugin and the author's
permissions.

Without Insérer modèles, you can still enter a shortcut such as `<doc12|center>` directly. With
the current version of this plugin, its catalog is unavailable on SPIP 5. See also
[SPIP content](../utiliser/contenus-spip.md#images-documents-and-other-models).

Plugin documentation: [Insérer modèles on SPIP-Contrib](https://contrib.spip.net/Plugin-Inserer-Modeles) (in French).

## Coloration Code

This plugin highlights the code in code blocks on the public site. When it is active, the visual
editor also highlights code blocks as you type, with the same languages and theme as the site:
for example, type ```` ```php ```` followed by a space, then your code.

The language comes from the block (```` ```php ````) or from the tag's class
(`<code class="css">`). A block without a language stays plain text. Without Coloration Code, the
editor does not highlight code: it only shows the language of ```` ```php ```` blocks in the top
right corner, as SPIP does.

Plugin documentation: [Coloration Code on SPIP-Contrib](https://contrib.spip.net/Coloration-Code) (in French).

## Markdown

This plugin lets you write Markdown in a SPIP text, between `<md>` and `</md>`. When it is active,
the visual editor shows each `<md>…</md>` block as a plain-text block labeled “Markdown”: you edit
its Markdown as is. The toolbar's bold, italic, and link buttons do not apply there: they would
write SPIP shortcuts, which Markdown would display as is. The block must start with exactly
`<md>` (no attributes) and stand in its own paragraph; otherwise, it stays as source.

If the plugin is set to use Markdown as the default syntax, the visual editor does not take over
the text field, which is in Markdown; the markdown_editor plugin can equip it.

Plugin documentation: [Markdown on git.spip.net](https://git.spip.net/spip-contrib-extensions/markdown) (in French).

## Citations bien balisées

With this plugin, a short quotation `<quote>…</quote>` can appear within a paragraph. The editor
displays it between quotation marks, and the **Quote** button wraps the selected words in this tag.
Without a selection, **Quote** still creates a block quotation. See
[Quotations and poetry](../utiliser/contenus-spip.md#quotations-and-poetry).

Plugin documentation: [Citations bien balisées on SPIP-Contrib](https://contrib.spip.net/Citations-bien-balisees).

## Enluminures typographiques and Intertitres hiérarchiques

These plugins add heading levels: `{{{**…}}}`, `{{{***…}}}`… When one of them is active, the editor
reads and writes these shortcuts, and the **Heading** menu offers their levels. With Enluminures
typographiques, `{{{…}}}` becomes a level 3 heading. Numbered headings (`{{{#…}}}`) stay in source
form. See [Set editing preferences](../configurer.md#set-editing-preferences).

## Crayons

With Crayons, the visual editor can equip text editing directly on the public site. Enable **In
crayons** in the [settings](../configurer.md#choose-where-the-editor-appears). Image pasting works
there too: see [With Crayons](../utiliser/images-documents.md#with-crayons).

Plugin documentation: [Crayons on SPIP-Contrib](https://contrib.spip.net/Les-Crayons).
