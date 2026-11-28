import { describe, expect, it } from 'vitest';
import { CITATION } from '../../src/spip/citations.js';
import { node, text } from '../../src/spip/json.js';
import { parse } from '../../src/spip/parse.js';
import { serialize } from '../../src/spip/serialize.js';
import { AVEC } from './citations-regles.js';

const Q = { type: CITATION };
const conserve = (source) => serialize(parse(source, { regles: AVEC }), { regles: AVEC });
const canonique = (source) => serialize(parse(source, { regles: AVEC }), { conservative: false, regles: AVEC });
const doc = (...content) => node('doc', null, [node('paragraph', null, content)]);
const saut = { type: 'hardBreak', attrs: { syntax: 'manual' }, marks: [Q] };

const SOURCES = [
	'De Proust on connaît la phrase <quote>Longtemps, je me suis couché de bonne heure…</quote> qui est la première.',
	'<quote>Longtemps</quote>',
	'x <quote>{{a}} b</quote> y',
	'x <quote>avant [lien->art1] après</quote> y',
	'x <quote>a<br />b</quote> y',
	'x <quote><br />a<br /></quote> y',
	'x <quote>a <quote>b</quote> c</quote> y',
	'<quote>\nIl dit <quote>oui</quote>.\n</quote>',
	'Texte[[Il dit <quote>oui</quote>.]]',
	'x <quote>a [<quote>b</quote>->art1] c</quote> y',
	'x <quote>a [[n <quote>m</quote>]] b</quote> y',
	'x <quote>a [[n `u\nv` m]] b</quote> y',
	'x <quote>a [`u\nv`->art1] b</quote> y',
];

describe('écriture des citations courtes', () => {
	it('sources restituées ; forme canonique identique', () => {
		for (const source of SOURCES) {
			expect(conserve(source), source).toBe(source);
			expect(canonique(source), source).toBe(source);
		}
	});

	it('sauts de ligne saisis au début, au milieu, à la fin : <br />, relus en sauts', () => {
		const json = doc(text('x '), saut, text('a', [Q]), saut, text('b', [Q]), saut, text(' y'));
		const ecrit = serialize(json, { conservative: false, regles: AVEC });
		expect(ecrit).toBe('x <quote><br />a<br />b<br /></quote> y');
		expect(serialize(parse(ecrit, { regles: AVEC }), { conservative: false, regles: AVEC })).toBe(ecrit);
	});

	it('citation contenant un lien et du gras : une seule enveloppe', () => {
		const lien = { type: 'spipLink', attrs: { href: 'art1' } };
		const json = doc(text('a ', [Q]), text('b', [Q, lien]), text(' ', [Q]), text('c', [Q, { type: 'bold' }]));
		expect(serialize(json, { conservative: false, regles: AVEC })).toBe('<quote>a [b->art1] {{c}}</quote>');
	});

	it('sans la règle (plugin absent), la mark s\'écrit aussi <quote>', () => {
		expect(serialize(doc(text('a', [Q])), { conservative: false })).toBe('<quote>a</quote>');
	});

	it('note multiligne venue d\'un JSON : écrite telle quelle', () => {
		const note = { type: 'spipNote', attrs: { content: [node('paragraph', null, [text('n')]), node('paragraph', null, [text('m')])] }, marks: [Q] };
		expect(serialize(doc(text('a', [Q]), note), { conservative: false, regles: AVEC })).toBe('<quote>a[[n\n\nm]]</quote>');
	});
});
