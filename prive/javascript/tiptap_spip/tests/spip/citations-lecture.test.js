import { describe, expect, it } from 'vitest';
import { CITATION } from '../../src/spip/citations.js';
import { node, stripTech, text } from '../../src/spip/json.js';
import { parse } from '../../src/spip/parse.js';
import { AVEC } from './citations-regles.js';

const Q = { type: CITATION };
const lire = (source, regles = AVEC) => stripTech(parse(source, { regles }).content);
const p = (...content) => node('paragraph', null, content);
const brut = (source, marks = []) => ({ type: 'spipRawInline', attrs: { source }, ...(marks.length ? { marks } : {}) });
const marques = (blocs) => JSON.stringify(blocs).includes('"spipQuote"');

const PROUST = 'De Proust on connaît évidemment la phrase <quote>Longtemps, je me suis couché de bonne heure…</quote> qui est la première de son œuvre.';

describe('lecture des citations courtes', () => {
	it('exemple du ticket ; sans le plugin, balises brutes', () => {
		expect(lire(PROUST)).toEqual([p(
			text('De Proust on connaît évidemment la phrase '),
			text('Longtemps, je me suis couché de bonne heure…', [Q]),
			text(' qui est la première de son œuvre.'),
		)]);
		expect(marques(lire(PROUST, []))).toBe(false);
		expect(lire(PROUST, [])[0].content.filter((n) => n.type === 'spipRawInline').map((n) => n.attrs.source)).toEqual(['<quote>', '</quote>']);
	});

	it('paragraphe réduit à une citation : paragraphe, pas bloc citation (bloc sans le plugin)', () => {
		expect(lire('<quote>Longtemps</quote>')).toEqual([p(text('Longtemps', [Q]))]);
		expect(lire('<quote>a</quote> <quote>b</quote>')).toEqual([p(text('a', [Q]), text(' '), text('b', [Q]))]);
		expect(lire('<quote>Longtemps</quote>', [])[0].type).toBe('blockquote');
	});

	it('bloc citation multiligne inchangé, citation courte à l\'intérieur', () => {
		expect(lire('<quote>\nIl dit <quote>oui</quote>.\n</quote>')).toEqual([
			node('blockquote', null, [p(text('Il dit '), text('oui', [Q]), text('.'))]),
		]);
	});

	it('marks à l\'intérieur : citation extérieure ; dans un lien ; dans une note', () => {
		expect(lire('x <quote>{{a}} b</quote>')).toEqual([p(text('x '), text('a', [Q, { type: 'bold' }]), text(' b', [Q]))]);
		const lien = lire('x [Il dit <quote>oui</quote>->art1]')[0].content;
		expect(lien.map((n) => n.marks?.map((m) => m.type))).toEqual([undefined, ['spipLink'], [CITATION, 'spipLink']]);
		const note = lire('Texte[[Il dit <quote>oui</quote>.]]')[0].content[1];
		expect(note.attrs.content[0].content).toEqual([text('Il dit '), text('oui', [Q]), text('.')]);
	});

	it('<br /> dans une citation : saut de ligne ; hors citation, brut', () => {
		expect(lire('x <quote>a<br />b</quote> y')).toEqual([p(
			text('x '), text('a', [Q]), { type: 'hardBreak', attrs: { syntax: 'manual' }, marks: [Q] }, text('b', [Q]), text(' y'),
		)]);
		expect(lire('x <quote><br />a<br /></quote> y')[0].content.map((n) => n.type)).toEqual(['text', 'hardBreak', 'text', 'hardBreak', 'text']);
		expect(lire('a<br />b')).toEqual([p(text('a'), brut('<br />'), text('b'))]);
	});

	it('imbrication : profondeurs 2 et 3 lues, l\'intérieur brut sous la mark ; profondeur 4 brute', () => {
		expect(lire('x <quote>a <quote>b</quote> c</quote> y')).toEqual([p(
			text('x '), text('a ', [Q]), brut('<quote>', [Q]), text('b', [Q]), brut('</quote>', [Q]), text(' c', [Q]), text(' y'),
		)]);
		expect(lire('x <quote>1<quote>2<quote>3</quote></quote></quote> y')[0].content.filter((n) => n.type === 'text' && n.marks).length).toBe(3);
		expect(marques(lire('x <quote>1<quote>2<quote>3<quote>4</quote></quote></quote></quote> y'))).toBe(false);
	});

	it('non lues : deux lignes, note multiligne, majuscules, attribut, code', () => {
		for (const source of [
			'x <quote>a\nb</quote> y',
			'x <quote>a [[note\n\nsuite]]</quote> y',
			'x <QUOTE>a</QUOTE> y',
			'x <quote lang="en">a</quote> y',
			'x <code><quote>a</quote></code> y',
			'x `<quote>a</quote>` y',
			'x <quote>a <code>u\nv</code> b</quote> y',
		]) expect(marques(lire(source)), source).toBe(false);
	});

	it('ligne entière, liens compris (oracle, cas 16, 19, 20) : citation dans un lien cité, intérieure et brute', () => {
		const lien = { type: 'spipLink', attrs: { href: 'art1', newWindow: false } };
		expect(lire('x <quote>a [<quote>b</quote>->art1] c</quote> y')).toEqual([p(
			text('x '), text('a ', [Q]), brut('<quote>', [Q, lien]), text('b', [Q, lien]), brut('</quote>', [Q, lien]), text(' c', [Q]), text(' y'),
		)]);
		// paire à cheval sur le lien : rendu cassé par SPIP, rien n'est lu
		expect(marques(lire('x [a <quote>b->art1] c</quote> y'))).toBe(false);
		expect(marques(lire('x <quote>a [b</quote> c->art1] y'))).toBe(false);
		expect(marques(lire('x <quote>a [b</quote>->art1] c</quote> y'))).toBe(false);
	});

	it('citation dans une note citée (oracle, cas 21) : lue des deux côtés', () => {
		const [para] = lire('x <quote>a [[n <quote>m</quote>]] b</quote> y');
		expect(para.content[1]).toEqual(text('a ', [Q]));
		expect(para.content[2].marks).toEqual([Q]);
		expect(para.content[2].attrs.content[0].content).toEqual([text('n '), text('m', [Q])]);
	});

	it('backticks multilignes dans une note ou un lien cités (oracle, cas 17 et 18) : citation lue', () => {
		expect(marques(lire('x <quote>a [[n `u\nv` m]] b</quote> y'))).toBe(true);
		expect(marques(lire('x <quote>a [`u\nv`->art1] b</quote> y'))).toBe(true);
	});

	it('html multiligne dans une citation : ses sauts sont mis de côté, la citation est lue', () => {
		expect(marques(lire('x <quote>a <html>u\nv</html> b</quote> y'))).toBe(true);
	});
});
