// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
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
