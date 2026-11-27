// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { DOMSerializer } from '@tiptap/pm/model';
import { createEditor } from '../../src/editor/createEditor.js';
import { serialize } from '../../src/spip/index.js';
import { assainirContenu, assainirParties, lireModeleHtml, reconstruireModele, techniquesDe } from '../../src/editor/collageSur.js';

const doc999999 = { name: 'doc', id: '999999', params: [], source: '<doc1>' };
const element = (valeur) => {
	const el = document.createElement('span');
	el.setAttribute('data-tts-model', valeur);
	return el;
};
const TECHNIQUES = new Map([['paragraph', new Set(['spipSrc', 'spipHash'])], ['codeBlock', new Set(['openTag'])]]);

describe('reconstruireModele (spec durcissement, O2)', () => {
	it('la source fait foi : champs contradictoires ignorés', () => {
		expect(reconstruireModele(doc999999)).toEqual({ name: 'doc', id: '1', params: [], source: '<doc1>' });
	});

	it('null, non-objet, source absente, non textuelle ou invalide : null', () => {
		for (const valeur of [null, undefined, 3, '<doc1>', {}, { source: 1 }, { source: 'pas un modèle' }]) {
			expect(reconstruireModele(valeur)).toBeNull();
		}
	});
});

describe('lireModeleHtml', () => {
	it('JSON valide : modèle reconstruit ; JSON invalide ou null : null', () => {
		expect(lireModeleHtml(element(JSON.stringify(doc999999))).id).toBe('1');
		expect(lireModeleHtml(element('{pas du json'))).toBeNull();
		expect(lireModeleHtml(element('null'))).toBeNull();
		expect(lireModeleHtml(document.createElement('span'))).toBeNull();
	});
});

describe('techniquesDe', () => {
	it('regroupe par type les attributs rendered: false', () => {
		const t = techniquesDe([
			{ type: 'paragraph', name: 'spipSrc', attribute: { rendered: false } },
			{ type: 'paragraph', name: 'textAlign', attribute: { rendered: true } },
			{ type: 'paragraph', name: 'spipHash', attribute: { rendered: false } },
			{ type: 'link', name: 'href', attribute: {} },
		]);
		expect([...t.keys()]).toEqual(['paragraph']);
		expect([...t.get('paragraph')]).toEqual(['spipSrc', 'spipHash']);
	});
});

describe('assainirContenu', () => {
	it('retire les attributs techniques à toute profondeur, garde les autres', () => {
		const contenu = [{
			type: 'bulletList',
			content: [{ type: 'listItem', content: [{ type: 'paragraph', attrs: { spipSrc: 'injecté', spipHash: 'h', autre: 1 }, content: [{ type: 'text', text: 'a' }] }] }],
		}, { type: 'codeBlock', attrs: { openTag: '<doc999999><code>', language: null }, content: [{ type: 'text', text: 'x' }] }];
		const propre = assainirContenu(contenu, TECHNIQUES);
		expect(propre[0].content[0].content[0].attrs).toEqual({ autre: 1 });
		expect(propre[1].attrs).toEqual({ language: null });
	});

	it('attributs techniques des marks retirés aussi', () => {
		const t = new Map([['link', new Set(['spipSrc'])]]);
		const [texte] = assainirContenu([{ type: 'text', text: 'a', marks: [{ type: 'link', attrs: { href: '#x', spipSrc: 'y' } }] }], t);
		expect(texte.marks).toEqual([{ type: 'link', attrs: { href: '#x' } }]);
	});

	it('modèle imbriqué : reconstruit depuis sa source ; sinon texte de sa source, ou retiré', () => {
		const propre = assainirContenu([{ type: 'paragraph', content: [
			{ type: 'spipModel', attrs: { model: doc999999 } },
			{ type: 'spipModel', attrs: { model: { source: 'pas un modèle' } } },
			{ type: 'spipModel', attrs: { model: null } },
		] }], TECHNIQUES);
		expect(propre[0].content).toEqual([
			{ type: 'spipModel', attrs: { model: { name: 'doc', id: '1', params: [], source: '<doc1>' } } },
			{ type: 'text', text: 'pas un modèle' },
		]);
	});

	it('modèle bloc invalide : paragraphe portant sa source, ou retiré', () => {
		const propre = assainirContenu([
			{ type: 'spipModelBlock', attrs: { model: { source: 'texte' } } },
			{ type: 'spipModelBlock', attrs: { model: null } },
		], TECHNIQUES);
		expect(propre).toEqual([{ type: 'paragraph', content: [{ type: 'text', text: 'texte' }] }]);
	});

	it('note dans un multi dans une note : parcourus', () => {
		const note = (content) => ({ type: 'spipNote', attrs: { content } });
		const multi = { type: 'spipMultiInline', attrs: { parts: [{ lang: 'fr', content: [note([{ type: 'paragraph', content: [{ type: 'spipModel', attrs: { model: doc999999 } }] }])] }] } };
		const [externe] = assainirContenu([note([{ type: 'paragraph', content: [multi] }])], TECHNIQUES);
		const modele = externe.attrs.content[0].content[0].attrs.parts[0].content[0].attrs.content[0].content[0];
		expect(modele.attrs.model.id).toBe('1');
	});

	it('entrées invalides : liste vide, nœuds non conformes retirés', () => {
		expect(assainirContenu(null, TECHNIQUES)).toEqual([]);
		expect(assainirContenu([null, 3, { text: 'sans type' }, { type: 'text', text: 'ok' }], TECHNIQUES)).toEqual([{ type: 'text', text: 'ok' }]);
		expect(assainirParties(null, TECHNIQUES)).toEqual([]);
		expect(assainirParties([null, { lang: 'fr' }], TECHNIQUES)).toEqual([{ lang: 'fr', content: [] }]);
	});
});

let editor;
afterEach(() => {
	editor?.destroy();
	editor = null;
	document.body.innerHTML = '';
});

const monter = (source, options = {}) => {
	document.body.innerHTML = '<div></div>';
	editor = createEditor({ element: document.body.firstChild, source, ...options });
	return editor;
};
/** Colle `html` en fin de document, comme un collage du navigateur (jsdom n'a pas ClipboardEvent). */
const coller = (html) => {
	editor.commands.setTextSelection(editor.state.doc.content.size - 1);
	editor.view.pasteHTML(html, new Event('paste'));
};
const balise = (tag, attribut, valeur, texte = 'contenu externe') => {
	const el = document.createElement(tag);
	el.setAttribute(attribut, typeof valeur === 'string' ? valeur : JSON.stringify(valeur));
	el.textContent = texte;
	return el.outerHTML;
};
const source = () => serialize(editor.getJSON());
/**
 * HTML des éléments du document qui correspondent à `selecteur`, produit comme pour le
 * presse-papiers (DOMSerializer, sans les NodeViews).
 */
const htmlDe = (selecteur) => {
	const div = document.createElement('div');
	div.append(DOMSerializer.fromSchema(editor.schema).serializeFragment(editor.state.doc.content));
	return [...div.querySelectorAll(selecteur)].map((el) => el.outerHTML).join('');
};

describe('modèle collé depuis du HTML (O2, premier niveau)', () => {
	it('cohérent : conservé', () => {
		monter('Avant');
		coller(balise('span', 'data-tts-model', { name: 'doc', id: '999999', params: [], source: '<doc999999>' }));
		expect(source()).toContain('<doc999999>');
	});

	it('champs contredisant la source : la source fait foi, malgré le parseHTML de l’attribut', () => {
		monter('Avant');
		coller(balise('span', 'data-tts-model', doc999999));
		expect(source()).toContain('<doc1>');
		expect(source()).not.toContain('999999');
	});

	it('en bloc : même règle', () => {
		monter('Avant');
		coller(balise('div', 'data-tts-model', doc999999));
		expect(source()).toContain('<doc1>');
		expect(source()).not.toContain('999999');
	});

	it('null, JSON invalide, source absente ou invalide : texte, sans erreur de sérialisation', () => {
		for (const valeur of ['null', '{pas du json', '{}', JSON.stringify({ source: 'pas un modèle' })]) {
			monter('Avant');
			coller(balise('span', 'data-tts-model', valeur));
			expect(source()).toContain('contenu externe');
			expect(source()).not.toContain('<doc');
			editor.destroy();
			editor = null;
		}
	});

	it('copier-coller interne d’un modèle, en ligne et en bloc : inchangé', () => {
		monter('a <doc3|left> b\n\n<doc4>\n\nfin');
		coller(htmlDe('[data-tts-model]'));
		expect(source().match(/<doc3\|left>/g)).toHaveLength(2);
		expect(source().match(/<doc4>/g)).toHaveLength(2);
	});
});
