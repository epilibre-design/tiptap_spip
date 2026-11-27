// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { NodeSelection } from '@tiptap/pm/state';
import { createEditor } from '../../src/editor/createEditor.js';
import { noteExtensions, partieExtensions } from '../../src/editor/extensions.js';

let editor;
afterEach(() => {
	editor?.destroy();
	editor = null;
	document.body.innerHTML = '';
});

const monter = (source) => {
	document.body.innerHTML = '<div></div>';
	editor = createEditor({ element: document.body.firstChild, source });
	return editor;
};
/** dataTransfer minimal, suffisant au gestionnaire dragstart de ProseMirror. */
const donnees = () => {
	const types = new Map();
	return { files: [], get types() { return [...types.keys()]; }, clearData: () => types.clear(), setData: (t, v) => types.set(t, v), getData: (t) => types.get(t) ?? '', effectAllowed: 'none' };
};
/** dragstart sur `cible`, au point que posAtCoords résout en `coords` (jsdom n'a pas de géométrie). */
const debut = (cible, coords) => {
	editor.view.posAtCoords = () => coords;
	const event = new Event('dragstart', { bubbles: true, cancelable: true });
	Object.defineProperty(event, 'dataTransfer', { value: donnees() });
	cible.dispatchEvent(event);
	return event;
};
const position = (type) => {
	let pos = -1;
	editor.state.doc.descendants((n, p) => {
		if (pos < 0 && n.type.name === type) pos = p;
	});
	return pos;
};

describe('glisser interne hors du modèle ProseMirror (S10, décision de Gilles)', () => {
	it('modèle en bloc (nœud draggable) : glisser laissé à ProseMirror', () => {
		monter('<doc1>\n\nfin');
		const pos = position('spipModelBlock');
		const event = debut(editor.view.dom.querySelector('.tts-model-block'), { pos, inside: pos });
		expect(event.defaultPrevented).toBe(false);
		expect(editor.view.dragging).not.toBeNull();
	});

	it('sélection de texte, glisser commencé dedans : laissé à ProseMirror', () => {
		monter('Premier mot');
		editor.commands.setTextSelection({ from: 1, to: 8 });
		const event = debut(editor.view.dom.querySelector('p'), { pos: 3, inside: 0 });
		expect(event.defaultPrevented).toBe(false);
		expect(editor.view.dragging?.slice.content.textBetween(0, editor.view.dragging.slice.content.size)).toBe('Premier');
	});

	it('sélection de texte contenant un modèle en ligne, glisser commencé sur le modèle : laissé à ProseMirror', () => {
		monter('a <doc1> b');
		editor.commands.setTextSelection({ from: 1, to: editor.state.doc.content.size - 1 });
		const pos = position('spipModel');
		const event = debut(editor.view.dom.querySelector('.tts-model'), { pos, inside: pos });
		expect(event.defaultPrevented).toBe(false);
	});

	it('image d’un modèle en ligne (nœud non draggable) : glisser annulé', () => {
		monter('a <doc1> b');
		const pos = position('spipModel');
		const modele = editor.view.dom.querySelector('.tts-model');
		const image = document.createElement('img');
		modele.append(image);
		const event = debut(image, { pos, inside: pos });
		expect(event.defaultPrevented).toBe(true);
		expect(editor.view.dragging).toBeNull();
	});

	it('modèle en ligne sélectionné (NodeSelection) : glisser annulé, ProseMirror le rendrait draggable', () => {
		monter('a <doc1> b');
		const pos = position('spipModel');
		editor.view.dispatch(editor.state.tr.setSelection(NodeSelection.create(editor.state.doc, pos)));
		const event = debut(editor.view.dom.querySelector('.tts-model'), { pos, inside: pos });
		expect(event.defaultPrevented).toBe(true);
		expect(editor.view.dragging).toBeNull();
	});

	it('lien glissé sans sélection : glisser natif annulé', () => {
		monter('Voir [le site->https://example.org] ici');
		const event = debut(editor.view.dom.querySelector('a'), { pos: 8, inside: 0 });
		expect(event.defaultPrevented).toBe(true);
		expect(editor.view.dragging).toBeNull();
	});

	it('point hors du document : glisser annulé', () => {
		monter('Texte');
		expect(debut(editor.view.dom.querySelector('p'), null).defaultPrevented).toBe(true);
	});

	it('chargée aussi par les sous-éditeurs de note et de multi', () => {
		expect(noteExtensions().some((e) => e.name === 'spipGlisserInterne')).toBe(true);
		expect(partieExtensions().some((e) => e.name === 'spipGlisserInterne')).toBe(true);
	});
});
