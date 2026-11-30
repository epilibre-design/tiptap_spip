# Configure the editor

After activating the plugin, open **Configuration → Visual editor** in the private area. The
settings below apply to the site; each writer can then choose visual or source mode in their
browser.

## Choose where the editor appears

**Fields using the editor** lists compatible fields on your editable objects, such as an article's text,
introduction, or postscript. Deselect a field to keep SPIP's usual editor there. Some short
fields, such as the title, do not appear in this list.

The editor works in the private area whenever a field is selected. **On the public site** and
**In crayons** are independent options, both disabled by default. Enable them if you want the
editor in those contexts too. The **Crayons** plugin must also be active for the latter option to have any effect.

## Enable or disable file uploads

In the **Documents** section, **Outside forums, choose or paste images and drop documents** is selected by default. Leave
it selected to show **Add an image** and allow image pasting and file dropping in the editor.
Clear it to disable these features, then save the settings. Public forums use their own upload settings. This setting also applies to the editor inside
Crayons; it does not disable Crayons' own upload feature.

Uploaded files are attached to the edited object and inserted into the text as `<docN>`
shortcuts. Permission to attach documents to that object is still required. See
[Paste images and drop files](utiliser/images-documents.md).

## Drop documents in forums

In public forums, dropping files into a message's text is available when:

- **On the public site** is selected;
- the visitor is logged in (a site member, whatever their status);
- the object's forum is open, and the forum settings accept at least one document format
  (**Configuration → Forums**, list of file extensions allowed in forum messages).

It does not depend on **Outside forums, choose or paste images and drop documents**, which only
applies to object editing. Accepted formats are those of the forum, except formats that can contain
code: SVG, HTML, XML, and JavaScript are never accepted from a member. An image larger than
40 megapixels is refused.

The plugin itself allows the `doc`, `img`, and `emb` models in forums, for the message's own
documents only: no model setting is needed.

Each member is limited, with no setting:

| Scope | Limit |
| --- | --- |
| Documents pending publication | 10 files and 20 MiB |
| Documents dropped over 24 hours | 50 files and 100 MiB |
| Drops within one minute | 10 |

!!! warning "Files reachable before moderation"
    Like any SPIP attachment, a dropped file can be reached at its address as soon as it is
    uploaded, before the message is published and moderated.

File dropping is unavailable on a site that protects document access with `.htaccess` (the
`creer_htaccess` setting, used notably by the **Accès restreint** plugin). The forum's **Add a
document** field remains available.

### Templates that list a message's documents

Images inserted into the text are linked to the message with `vu=oui`. A template that displays a
message's documents below its text would show them twice. Filter the loop with `{vu=non}` to show
only attachments:

```html
<BOUCLE_documents(DOCUMENTS){id_forum}{vu=non}>
	…
</BOUCLE_documents>
```

The **Escal** theme lists a message's documents without this criterion, in `forumSite-sujet.html`
and `inclusions/inc-forum_article.html`. Add `{vu=non}` to their `{id_forum}` loops with an
override in the `squelettes/` folder.

## Set editing preferences

- **Mode when opening**: choose **Visual** or **Source**. If someone has already changed modes in
  their browser, their remembered choice takes precedence next time.
- **Heading levels offered**: select the levels shown in the **Heading** menu. The
  **Subheading** level uses the classic SPIP shortcut; later levels use HTML heading tags.
  With the **Enluminures typographiques** or **Intertitres hiérarchiques** plugin, the editor
  follows their shortcuts: `{{{…}}}` for the subheading, `{{{**…}}}`, `{{{***…}}}`… for the
  following levels, each shown at the level the site gives it. Until you choose levels, the
  menu offers all the levels of these shortcuts.
- **Glossaries offered**: choose the named glossaries shown in the glossary dialog. Shortcuts
  already in your text remain readable.
- **Models offered**: if **Insérer modèles** is installed, configure its catalog in that
  plugin's settings. Otherwise, direct entry of the shortcut remains available.

Save the form, then reopen an editing page to check the affected fields.

## Choose the toolbar buttons

The **Toolbar** section lists the editor buttons, including those added by other plugins. For each
button, three checkboxes say whether it is shown:

- **Private area**: content editing in the private area, internal forums included;
- **Public site**: public forms other than forums, and Crayons on public pages;
- **Forums**: forum forms on the public site.

For example, a site can remove emojis from the private area and keep them in forums, remove the
**Model** button everywhere, or remove **Code**, **Code block** and **Special characters** on a
literary site.

Removing a button also removes its keyboard shortcut (Ctrl+E for code, Ctrl+K for a link…) and its
typing shortcut (`[[` for a note, `:` for emojis, `` ` `` for code…). The editors of notes and
multis follow the same setting.

**Bold** and **Italic** are always shown. So is **Source** in the private area: source mode lets
you edit any content the visual editor cannot represent. On the public site and in forums it can
be removed; the editor then always opens in visual mode.

!!! note "An interface preference, not a restriction"
    Removing a button does not forbid the matching content. A text that already contains code, a
    model or an emoji is displayed and saved as before, and source mode still lets you write it.
    To forbid models in forums, use SPIP's settings.

The setting of a button added by a plugin is kept when that plugin is disabled, then enabled
again.

## When a field is missing

The editor supports editable fields whose content SPIP processes with typographic shortcuts,
such as **Text**. A custom field may need integration by the plugin that adds it. See
[Troubleshoot](problemes.md) and, for developers, [Build a FAQ extension](developper/faq.md).
