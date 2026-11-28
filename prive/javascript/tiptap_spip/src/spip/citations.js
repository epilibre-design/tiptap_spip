import { regleDe } from './regles.js';

/**
 * Citations courtes du plugin citations_bb (spec citations courtes) : au pipeline pre_propre, il
 * remplace /<quote>(.*?)<\/quote>/ par <q>$1</q>, trois passes au plus. Sans drapeau s, ouverture
 * et fermeture sont sur la même ligne ; la casse compte, aucun attribut n'est lu.
 */
export const CITATION = 'spipQuote';
export const OUVRANTE = '<quote>';
export const FERMANTE = '</quote>';
export const ECRITURE = { open: OUVRANTE, close: FERMANTE };

/**
 * Lecture des citations courtes : l'extension spipQuote ne déclare son écriture SPIP (renderSpip)
 * qu'avec l'option citations (plugin actif). La présence de cette règle active la lecture ; les
 * analyses imbriquées (note, lien, conteneur, relecture) en héritent comme de toute règle.
 */
export const citationsLues = () => regleDe(CITATION) !== null;

/**
 * Balises d'une ligne converties par le plugin. Chaque passe prend la première ouverture non
 * convertie, puis la première fermeture non convertie qui la suit, et reprend après elle.
 *
 * @param {('open'|'close')[]} balises  dans l'ordre de la ligne
 * @returns {(('ouvre'|'ferme'|'interieure'|'reste')[])|null}  ouvre / ferme : citation la plus
 *          extérieure ; interieure : <q> imbriqué ; reste : fermeture non convertie. null si une
 *          ouverture reste : SPIP la rendrait en bloc, la ligne n'est pas lue
 */
export function conversionsDuPlugin(balises) {
	const convertie = balises.map(() => false);
	for (let passe = 0; passe < 3; passe++) {
		let depuis = 0;
		for (;;) {
			const a = balises.findIndex((b, k) => k >= depuis && b === 'open' && !convertie[k]);
			const b = a < 0 ? -1 : balises.findIndex((x, k) => k > a && x === 'close' && !convertie[k]);
			if (b < 0) break;
			convertie[a] = true;
			convertie[b] = true;
			depuis = b + 1;
		}
	}
	if (balises.some((b, k) => b === 'open' && !convertie[k])) return null;
	// chaque fermeture convertie suit son ouverture : les <q> produits s'imbriquent toujours bien
	let profondeur = 0;
	return balises.map((b, k) => {
		if (!convertie[k]) return 'reste';
		if (b === 'open') return profondeur++ === 0 ? 'ouvre' : 'interieure';
		return --profondeur === 0 ? 'ferme' : 'interieure';
	});
}

/**
 * Zones dont les sauts de ligne ne coupent pas une citation : <html> et backticks, mis de côté
 * avant pre_propre et rendus en ligne. <code> et <cadre> multilignes sont aussi mis de côté, mais
 * rendus en bloc, ce qui coupe le paragraphe au milieu du <q> (oracle, cas 8) : leurs sauts
 * comptent, comme ceux de <math> (non protégé) et des blocs <md>.
 */
const aPart = (r) => r.kind === 'backtick' || (r.kind === 'block' && r.data.tag === 'html');

/**
 * Positions des sauts de ligne qui empêchent une citation courte : tous, sauf ceux de <html> et
 * des backticks.
 *
 * @param {string} source
 * @param {import('./protect.js').Region[]} regions  positions relatives à source
 * @returns {number[]}
 */
export function sautsVisibles(source, regions) {
	const zones = regions.filter(aPart);
	const out = [];
	for (let i = source.indexOf('\n'); i >= 0; i = source.indexOf('\n', i + 1)) {
		if (!zones.some((z) => z.start <= i && i < z.end)) out.push(i);
	}
	return out;
}
