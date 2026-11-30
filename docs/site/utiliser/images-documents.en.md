# Paste images and drop files

You can add one or more images directly to an article without opening the **Documents** panel:
copy and paste them into the editor, or drag them from your computer. Drag and drop also accepts
other document types allowed by your site, such as PDFs. Each uploaded file becomes a SPIP
document linked to the article being edited. The editor inserts its `<docN>` shortcut into the
text.

![An image added to the visual editing area](../medias/demo_dragdrop.en.png)

!!! note "Before you start"
    Check that **Outside forums, choose or paste images and drop documents** is enabled in the
    [editor settings](../configurer.md#enable-or-disable-file-uploads). You also need permission to attach documents to the
    article. Accepted file types and size limits depend on the site's settings.

## Choose images from the toolbar

Place the cursor or select text, then activate **Add an image** after **Model**. Choose one or more
files. In visual and source mode, the images are inserted in order after the selection. In visual
mode, a selection ending in a code block places the images after that block.

In a public forum the button follows **Link**. If the forum accepts PNG and PDF, the picker offers
PNG images. Use the forum’s attachment field for a PDF. If only PDF is allowed, the image button
is hidden.

## From the Documents box

Documents already attached to the article appear in the **Documents** box next to the form. Their
shortcut buttons (`<doc12>`, **left**, **center**, **right**) insert the model at the cursor in the
visual editor, or replace the selected text.

If the cursor is in a note or in a language of a multi being edited, the model is inserted there.
If you clicked elsewhere in the meantime, it goes into the last visual editor used. In source
mode, or when another form field has focus, SPIP handles the click as usual.

## In visual mode

Place the cursor where you want the image. Copy one or more image files, then press **Ctrl+V**
(or **⌘+V** on a Mac). Each accepted image is uploaded in order, with a placeholder at its
position while the upload runs. Once it finishes, the placeholder becomes a preview of the SPIP
`<docN>` model. Selected text stays in place; the images are added after it.

To drop files, drag one or more files onto the editor. The **Drop the files** prompt appears while
you hover over it. Release the mouse where you want the files: they are processed in order and
each gets its own shortcut. A drop on a code block puts the shortcuts after that block. You can
drop images and other documents accepted by SPIP together.

When the clipboard also contains a real text or HTML passage, pasting gives that passage
priority: the text is pasted normally and the accompanying image files are ignored. Dropping
files processes them even when text or HTML accompanies them.

## In source mode

Click **Source** to edit SPIP shortcuts directly. You can paste one or more images here too.
During each upload, a temporary `<!-- envoi… -->` marker appears after the cursor or selected
text. It becomes `<docN>` when the upload succeeds. Selected text stays in place.

Drag and drop works in source mode as well. Shortcuts are inserted **after the text selection**,
regardless of where the mouse is released in the source field: a text field does not give the
editor a precise drop position. Hovering shows the same **Drop the files** prompt.

You can keep writing during an upload. Switching between visual and source modes is temporarily
blocked so the placeholders stay in the right place. If you click **Save**, the editor waits for
all uploads before submitting the form. **Save without waiting** cancels the remaining uploads
and saves the text without temporary markers. An upload failure is reported below the editor
and inserts no shortcut.

## With Crayons

Pasting images also works when editing an article with **Crayons**, if the visual editor is
[enabled in Crayons](../configurer.md#choose-where-the-editor-appears). In both modes, the editor
handles files dropped onto its area: each document is linked to the article and its `<docN>`
shortcut is inserted into the text. In source mode, it is placed after the selection.

If the experimental **Crayons** upload feature (`crayons/upload`) is enabled, its side panel
remains a separate drop area. Crayons handles files dropped onto that panel; their shortcuts
appear there and are not automatically inserted into the text. If the visual editor is disabled
in Crayons, Crayons also keeps its usual behavior on the text field.

## In public forums

When the editor is enabled on the public site, a logged-in member can also drop images and
documents into the text of a forum message. They paste or drag the file as in an article. The
editor inserts the `<docN>` shortcut where the file is dropped, and the image appears in the
editor's preview and in the forum preview.

The document stays pending until the message is published. It is then attached to the message,
if it still appears in its text. A document dropped and then removed from the text, or whose
message was never sent, is deleted after 48 hours.

Only the documents of your message are displayed: a `<docN>` shortcut that refers to another
document of the site remains text. This applies only to the `doc`, `img`, and `emb` models; other
models follow SPIP's rule for forums, which allows none by default.

The forum form's **Add a document** field keeps its role: it attaches a file to the message,
outside the text. Both can be used in the same message.

A visitor who is not logged in does not get file dropping, even on a forum open to everyone: their
editor works without file uploads.
