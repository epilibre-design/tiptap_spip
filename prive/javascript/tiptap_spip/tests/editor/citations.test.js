// @vitest-environment jsdom
import { getSchema } from '@tiptap/core';
import { afterEach, describe, expect, it } from 'vitest';
import { createEditor } from '../../src/editor/createEditor.js';
import { coreExtensions } from '../../src/editor/extensions.js';
import { reglesSpip } from '../../src/editor/regles.js';
import { serialize } from '../../src/spip/serialize.js';
import { anomaliesDuDocument } from '../../src/editor/anomalies.js';
import { node, text } from '../../src/spip/json.js';

let editor = null;
afterEach(() => editor?.destroy());

const monterCitations = (source, citations = true) => {
	editor?.destroy();
	editor = createEditor({ element: document.createElement('div'), source, extensions: coreExtensions({ citations }) });
	return editor;
};
const ecrit = () => serialize(editor.getJSON(), { regles: editor.tiptapSpip.regles });

describe('mark spipQuote', () => {
	it('première mark du schéma, avec ou sans l\'option', () => {
		for (const citations of [true, false]) expect(Object.keys(getSchema(coreExtensions({ citations })).marks)[0]).toBe('spipQuote');
	});

	it('règle d\'écriture seulement avec l\'option', () => {
		const noms = (citations) => reglesSpip(coreExtensions({ citations })).map((r) => [r.name, r.type]);
		expect(noms(true)).toContainEqual(['spipQuote', 'mark']);
		expect(noms(false).map(([n]) => n)).not.toContain('spipQuote');
	});

	it('une seule enveloppe <q> autour d\'un lien et d\'un gras ; source restituée', () => {
		monterCitations('avant <quote>a [b->art1] {{c}} d</quote> après');
		const q = editor.view.dom.querySelectorAll('q.spip');
		expect(q).toHaveLength(1);
		expect(q[0].textContent).toBe('a b c d');
		expect(ecrit()).toBe('avant <quote>a [b->art1] {{c}} d</quote> après');
	});

	it('citation dans un lien cité : une seule mark, document valide, deux <q> imbriqués', () => {
		monterCitations('x <quote>a [<quote>b</quote>->art1] c</quote> y');
		expect(editor.view.dom.querySelectorAll('q.spip')).toHaveLength(1);
		expect(ecrit()).toBe('x <quote>a [<quote>b</quote>->art1] c</quote> y');
	});

	it('sans l\'option : balises brutes, pas de <q>', () => {
		monterCitations('avant <quote>a</quote> après', false);
		expect(editor.view.dom.querySelector('q')).toBeNull();
		expect(ecrit()).toBe('avant <quote>a</quote> après');
	});

	it('HTML collé : <q> lu seulement avec l\'option', () => {
		// collage réel (presse-papiers ProseMirror) : insertContent refuse les éléments inconnus
		const coller = (html) => editor.view.pasteHTML(html, new Event('paste'));
		monterCitations('x');
		coller('<p>dit <q>oui</q></p>');
		expect(ecrit()).toContain('<quote>oui</quote>');
		monterCitations('x', false);
		coller('<p>dit <q>oui</q></p>');
		expect(ecrit()).not.toContain('quote');
		expect(ecrit()).toContain('oui');
	});
});

describe('anomalies et citations courtes', () => {
	const cles = () => anomaliesDuDocument(editor.state.doc).map((a) => a.cle);
	it('citation lue : aucune anomalie ; balises imbriquées non signalées', () => {
		monterCitations('x <quote>a</quote> y');
		expect(cles()).toEqual([]);
		monterCitations('x <quote>a <quote>b</quote> c</quote> y');
		expect(cles()).toEqual([]);
	});
	it('profondeur 4, sans l\'option : signalées', () => {
		monterCitations('x <quote>1<quote>2<quote>3<quote>4</quote></quote></quote></quote> y');
		expect(cles()).toContain('citation');
		monterCitations('x <quote>a</quote> y', false);
		expect(cles()).toEqual(['citation', 'fermeture']);
	});
});


describe('citation multiligne refusée', () => {
	const noteDe = (...paragraphes) => ({ type: 'spipNote', attrs: { content: paragraphes.map((t) => node('paragraph', null, [text(t)])) }, marks: [{ type: 'spipQuote' }] });
	// position ProseMirror : indice dans le texte + 1 (ouverture du paragraphe) ; + 1 : après le « o »
	const dans = () => editor.state.doc.textContent.indexOf('oui') + 2;

	it('note de deux paragraphes dans une citation : refusée, message ; d\'un paragraphe : acceptée', () => {
		monterCitations('Il dit <quote>oui</quote>.');
		const refus = [];
		editor.on('refus', ({ message }) => refus.push(message));
		editor.commands.insertContentAt(dans(), noteDe('n', 'm'));
		expect(ecrit()).toBe('Il dit <quote>oui</quote>.');
		expect(refus).toEqual(['Une citation courte doit tenir sur une ligne : retirez la citation ou simplifiez cet élément.']);
		editor.commands.insertContentAt(dans(), noteDe('n'));
		expect(ecrit()).toBe('Il dit <quote>o[[n]]ui</quote>.');
	});

	it('document entier remplacé (API) : accepté tel quel', () => {
		monterCitations('x');
		editor.commands.setContent({ type: 'doc', content: [node('paragraph', null, [text('a', [{ type: 'spipQuote' }]), noteDe('n', 'm')])] });
		expect(ecrit()).toBe('<quote>a[[n\n\nm]]</quote>');
	});
});

describe('commande basculerCitation', () => {
	const pos = (texte) => editor.state.doc.textContent.indexOf(texte) + 1;
	it('sélection vide hors citation : bloc citation', () => {
		monterCitations('Il dit oui.');
		editor.commands.setTextSelection(pos('dit'));
		editor.commands.basculerCitation();
		expect(ecrit()).toBe('<quote>\nIl dit oui.\n</quote>');
	});
	it('sélection dans un paragraphe : citation courte, puis retirée', () => {
		monterCitations('Il dit oui.');
		editor.commands.setTextSelection({ from: pos('oui'), to: pos('oui') + 3 });
		editor.commands.basculerCitation();
		expect(ecrit()).toBe('Il dit <quote>oui</quote>.');
		expect(editor.isActive('spipQuote')).toBe(true);
		editor.commands.basculerCitation();
		expect(ecrit()).toBe('Il dit oui.');
	});
	it('curseur dans une citation courte : retirée entière', () => {
		monterCitations('Il dit <quote>oui</quote>.');
		editor.commands.setTextSelection(pos('oui') + 1);
		editor.commands.basculerCitation();
		expect(ecrit()).toBe('Il dit oui.');
	});
	it('sélection sur deux paragraphes : bloc citation', () => {
		monterCitations('un\n\ndeux');
		editor.commands.setTextSelection({ from: 2, to: editor.state.doc.content.size - 2 });
		editor.commands.basculerCitation();
		expect(ecrit()).toBe('<quote>\nun\n\ndeux\n</quote>');
	});
	it('possible selon la situation : sélection avec une note multiligne, impossible', () => {
		monterCitations('a[[n\n\nm]] b');
		editor.commands.setTextSelection({ from: 1, to: editor.state.doc.content.size - 1 });
		expect(editor.can().basculerCitation()).toBe(false);
	});
	it('possible avec du code en backticks multiligne (mis de côté par SPIP)', () => {
		monterCitations('a `u\nv` b');
		editor.commands.setTextSelection({ from: 1, to: editor.state.doc.content.size - 1 });
		expect(editor.can().basculerCitation()).toBe(true);
		editor.commands.basculerCitation();
		expect(ecrit()).toBe('<quote>a `u\nv` b</quote>');
	});
	it('sans l\'option : bloc citation, même avec une sélection', () => {
		monterCitations('Il dit oui.', false);
		editor.commands.setTextSelection({ from: pos('oui'), to: pos('oui') + 3 });
		editor.commands.basculerCitation();
		expect(ecrit()).toBe('<quote>\nIl dit oui.\n</quote>');
	});
});
