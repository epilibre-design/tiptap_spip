import { describe, expect, it } from 'vitest';
import { CITATION, ECRITURE, citationsLues, conversionsDuPlugin, sautsVisibles } from '../../src/spip/citations.js';
import { avecRegles, creerRegle } from '../../src/spip/regles.js';

const balises = (s) => [...s].map((c) => (c === 'o' ? 'open' : 'close'));

describe('conversionsDuPlugin', () => {
	it('paire simple, paires successives', () => {
		expect(conversionsDuPlugin(balises('oc'))).toEqual(['ouvre', 'ferme']);
		expect(conversionsDuPlugin(balises('ococ'))).toEqual(['ouvre', 'ferme', 'ouvre', 'ferme']);
	});
	it('profondeurs 2 et 3 : converties en trois passes, la plus extérieure seule ouvre et ferme', () => {
		expect(conversionsDuPlugin(balises('oocc'))).toEqual(['ouvre', 'interieure', 'interieure', 'ferme']);
		expect(conversionsDuPlugin(balises('oooccc'))).toEqual(['ouvre', 'interieure', 'interieure', 'interieure', 'interieure', 'ferme']);
	});
	it('profondeur 4 ou ouverture sans fermeture : une ouverture reste, toute la ligne est refusée', () => {
		expect(conversionsDuPlugin(balises('oooocccc'))).toBeNull();
		expect(conversionsDuPlugin(balises('ooc'))).toBeNull();
		expect(conversionsDuPlugin(balises('o'))).toBeNull();
	});
	it('fermeture en trop : elle reste, les paires sont gardées', () => {
		expect(conversionsDuPlugin(balises('occ'))).toEqual(['ouvre', 'ferme', 'reste']);
		expect(conversionsDuPlugin(balises('c'))).toEqual(['reste']);
	});
});

describe('sautsVisibles', () => {
	const sauts = (s) => sautsVisibles(s);
	it('les sauts de html et des backticks sont mis de côté, ceux du code et d\'une note comptent', () => {
		expect(sauts('a\nb')).toEqual([1]);
		expect(sauts('a <html>u\nv</html> b')).toEqual([]);
		expect(sauts('a `u\nv` b')).toEqual([]);
		expect(sauts('a <code>u\nv</code> b')).toEqual([9]);
		expect(sauts('a [[n\n\nm]] b')).toEqual([5, 6]);
	});
	it('les sauts de backticks dans une note ou un lien sont mis de côté (oracle, cas 17 et 18)', () => {
		expect(sauts('a [[n `u\nv` m]] b')).toEqual([]);
		expect(sauts('a [`u\nv`->art1] b')).toEqual([]);
	});
});

describe('citationsLues', () => {
	it('vraie quand la règle d\'écriture de spipQuote est active', () => {
		expect(citationsLues()).toBe(false);
		expect(avecRegles([creerRegle({ name: CITATION, type: 'mark', renderSpip: ECRITURE })], citationsLues)).toBe(true);
	});
});
