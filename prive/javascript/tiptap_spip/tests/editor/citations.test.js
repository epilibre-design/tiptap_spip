// @vitest-environment jsdom
import { getSchema } from '@tiptap/core';
import { afterEach, describe, expect, it } from 'vitest';
import { createEditor } from '../../src/editor/createEditor.js';
import { coreExtensions } from '../../src/editor/extensions.js';
import { reglesSpip } from '../../src/editor/regles.js';
import { serialize } from '../../src/spip/serialize.js';
import { anomaliesDuDocument } from '../../src/editor/anomalies.js';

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
