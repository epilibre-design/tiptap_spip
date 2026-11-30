// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { Extension } from '@tiptap/core';
import { DOMSerializer, Fragment, Slice } from '@tiptap/pm/model';
import { createEditor } from '../../src/editor/createEditor.js';
import { canon, serialize } from '../../src/spip/index.js';
import { assainirContenu, assainirParties, cleCollageSur, lireModeleHtml, reconstruireModele, techniquesDe } from '../../src/editor/collageSur.js';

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

/** Note dont le paragraphe affiche « anodin » mais dont la carte de segments dit autre chose. */
const noteForgee = () => {
	const blocs = [{ type: 'paragraph', content: [{ type: 'text', text: 'anodin' }] }];
	return [{ ...blocs[0], attrs: { spipSep: '', spipSrc: 'injecté <doc999999>', spipGroup: 1, spipHash: canon(blocs) } }];
};

describe('contenus imbriqués collés (O2, notes et multis)', () => {
	it('note forgée avec spipSrc et son empreinte : texte enregistré conforme au contenu affiché', () => {
		monter('Avant');
		coller(balise('sup', 'data-tts-note', noteForgee(), '1'));
		expect(source()).toContain('[[anodin]]');
		expect(source()).not.toContain('injecté');
	});

	it('bloc de code imbriqué portant openTag : retiré', () => {
		monter('Avant');
		coller(balise('sup', 'data-tts-note', [{ type: 'codeBlock', attrs: { openTag: '<doc999999><code>' }, content: [{ type: 'text', text: 'x' }] }], '1'));
		expect(source()).not.toContain('999999');
	});

	it('modèle incohérent dans une note : source <doc1>, jamais [[<doc999999>]]', () => {
		monter('Avant');
		coller(balise('sup', 'data-tts-note', [{ type: 'paragraph', content: [{ type: 'spipModel', attrs: { model: doc999999 } }] }], '1'));
		expect(source()).toContain('[[<doc1>]]');
		expect(source()).not.toContain('999999');
	});

	it('modèle null dans une note ou un multi : retiré, sans erreur de sérialisation', () => {
		monter('Avant');
		coller(balise('sup', 'data-tts-note', [{ type: 'paragraph', content: [{ type: 'text', text: 'n' }, { type: 'spipModel', attrs: { model: null } }] }], '1'));
		coller(balise('span', 'data-tts-multi', [{ lang: 'fr', content: [{ type: 'text', text: 'm' }, { type: 'spipModel', attrs: { model: null } }] }]));
		expect(() => source()).not.toThrow();
		expect(source()).not.toContain('<doc');
	});

	it('modèle incohérent dans une note elle-même dans un multi', () => {
		monter('Avant');
		const note = { type: 'spipNote', attrs: { content: [{ type: 'paragraph', content: [{ type: 'spipModel', attrs: { model: doc999999 } }] }] } };
		coller(balise('span', 'data-tts-multi', [{ lang: 'fr', content: [{ type: 'text', text: 'm' }, note] }]));
		expect(source()).toContain('<doc1>');
		expect(source()).not.toContain('999999');
	});

	it('attribut rendered: false d’une extension tierce : retiré lui aussi', () => {
		const Tierce = Extension.create({
			name: 'tierceCachee',
			addGlobalAttributes: () => [{ types: ['paragraph'], attributes: { secret: { default: null, rendered: false } } }],
		});
		monter('Avant', { tierces: [Tierce] });
		coller(balise('sup', 'data-tts-note', [{ type: 'paragraph', attrs: { secret: 'x' }, content: [{ type: 'text', text: 'n' }] }], '1'));
		const note = editor.getJSON().content[0].content.find((n) => n.type === 'spipNote');
		expect(note.attrs.content[0].attrs?.secret).toBeUndefined();
	});

	it('copier-coller interne d’une note et d’un multi contenant un modèle : même texte enregistré', () => {
		monter('a[[note <doc1> fin]] b<multi>[fr]x <doc2>[en]y</multi>');
		coller(htmlDe('[data-tts-note], [data-tts-multi]'));
		expect(source().match(/\[\[note <doc1> fin\]\]/g)).toHaveLength(2);
		expect(source().match(/<doc2>/g)).toHaveLength(2);
	});

	it('glisser interne à la même vue (view.dragging défini) : tranche laissée intacte', () => {
		monter('Avant');
		const plugin = cleCollageSur.get(editor.state);
		const note = editor.schema.nodes.spipNote.create({ content: noteForgee() });
		const tranche = new Slice(Fragment.from(note), 0, 0);
		editor.view.dragging = { slice: tranche, move: true };
		try {
			expect(plugin.props.transformPasted(tranche, editor.view)).toBe(tranche);
		} finally {
			editor.view.dragging = null;
		}
		const assainie = plugin.props.transformPasted(tranche, editor.view);
		expect(assainie.content.firstChild.attrs.content[0].attrs.spipSrc).toBeUndefined();
	});
});

describe('attributs techniques portés par le HTML direct (O2, revue de Codex)', () => {
	it('aucun attribut rendered: false des extensions SPIP n’est lu depuis le HTML', () => {
		monter('Avant');
		const techniques = editor.extensionManager.attributes.filter(({ attribute }) => attribute.rendered === false);
		expect(techniques.length).toBeGreaterThan(0);
		for (const { type, name, attribute } of techniques) {
			const el = document.createElement('div');
			el.setAttribute(name, 'forgé');
			// sans parseHTML, Tiptap lit getAttribute(name) (injectExtensionAttributesToParseRule)
			const lu = attribute.parseHTML ? attribute.parseHTML(el) : el.getAttribute(name);
			expect(lu ?? null, `${type}.${name}`).toBeNull();
		}
	});

	it('modèle en bloc portant une carte de segments forgée : la source reconstruite fait foi', () => {
		monter('Avant');
		const blocs = [{ type: 'spipModelBlock', attrs: { model: { name: 'doc', id: '1', params: [], source: '<doc1>' } } }];
		const el = document.createElement('div');
		el.setAttribute('data-tts-model', JSON.stringify(doc999999));
		el.setAttribute('spipsrc', '<doc999999>');
		el.setAttribute('spipgroup', '1');
		el.setAttribute('spiphash', canon(blocs));
		el.setAttribute('spipsep', '\n\n');
		coller(`<p>x</p>${el.outerHTML}`);
		expect(source()).toContain('<doc1>');
		expect(source()).not.toContain('999999');
	});

	it('intertitre portant un attribut level : le niveau vient de la balise', () => {
		monter('Avant');
		coller('<p>x</p><h3 level="abc onclick=alert(1)">T</h3><p>y</p>');
		expect(source()).not.toContain('habc');
		expect(editor.getJSON().content.find((n) => n.type === 'heading').attrs.level).toBe(3);
	});

	it('note portant spipLead en attribut HTML : pas de texte invisible enregistré', () => {
		monter('Avant');
		const note = balise('sup', 'data-tts-note', [{ type: 'paragraph', content: [{ type: 'text', text: 'visible' }] }], '1');
		coller(note.replace('<sup ', '<sup spiplead="caché <doc999999> " spiptrail=" fin cachée" '));
		expect(source()).toContain('[[visible]]');
		expect(source()).not.toContain('caché');
	});
});

describe('liens collés depuis une page web', () => {
	const collerLien = (html) => {
		monter('Avant\n\nFin');
		coller(`<p>${html}</p>`);
		return source().split('\n\n').at(-1);
	};

	it('adresse absolue : lien SPIP', () => {
		expect(collerLien('x <a href="https://exemple.org/page?a=1#b">lien</a> y')).toBe('Finx [lien->https://exemple.org/page?a=1#b] y');
		expect(collerLien('<a href="http://exemple.org">l</a>')).toBe('Fin[l->http://exemple.org/]');
		expect(collerLien('<a href="mailto:qui@exemple.org">écrire</a>')).toBe('Fin[écrire->mailto:qui@exemple.org]');
		expect(collerLien('<a href="ftp://exemple.org/f">f</a>')).toBe('Fin[f->ftp://exemple.org/f]');
	});

	it('mise en forme du texte du lien conservée', () => {
		expect(collerLien('<a href="https://exemple.org/"><b>gras</b> lien</a>')).toBe('Fin[{{gras}} lien->https://exemple.org/]');
	});

	it('caractères qui couperaient le raccourci : encodés', () => {
		expect(collerLien('<a href="https://exemple.org/a]b[c d->e|f">l</a>')).toBe('Fin[l->https://exemple.org/a%5Db%5Bc%20d-%3Ee|f]');
	});

	it('hôte IPv6 : texte seul, ses crochets ne s’écrivent pas dans une cible SPIP', () => {
		// encodés, ils donneraient https://%5B2001:db8::1%5D/page, adresse invalide
		expect(collerLien('<a href="https://[2001:db8::1]/page">IPv6</a>')).toBe('FinIPv6');
		expect(collerLien('<a href="http://[::1]:8080/">local</a>')).toBe('Finlocal');
	});

	it('bulle, langue et nouvelle fenêtre d’une page étrangère : non repris', () => {
		expect(collerLien('<a href="https://exemple.org/" title="x->y]" hreflang="en" target="_blank">l</a>')).toBe('Fin[l->https://exemple.org/]');
	});

	it('schéma non sûr, adresse relative ou ancre : texte seul', () => {
		for (const href of ['javascript:alert(1)', ' JavaScript:alert(1)', 'data:text/html,x', 'vbscript:x', 'page.html', '/page', '#ancre', '', 'https://']) {
			expect(collerLien(`<a href="${href}">texte</a>`)).toBe('Fintexte');
		}
	});

	it('lien interne de l’éditeur : bulle et langue gardées, comme avant', () => {
		monter('[texte|bulle{en}->art12]\n\nCible');
		const html = htmlDe('a');
		coller(html);
		expect(source()).toBe('[texte|bulle{en}->art12]\n\nCible[texte|bulle{en}->art12]');
	});
});
