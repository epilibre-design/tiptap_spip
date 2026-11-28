import { protect } from './protect.js';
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
 * Paires converties par le plugin sur une ligne. Chaque passe prend la première ouverture non
 * convertie, puis la première fermeture non convertie qui la suit, et reprend après elle.
 *
 * @param {('open'|'close')[]} balises  dans l'ordre de la ligne
 * @returns {{ roles: ('ouvre'|'ferme'|'interieure'|'reste')[], paire: number[] }|null}
 *          paire : indice de la balise associée dans le HTML produit (<q> et son </q>), -1 si non
 *          convertie ; null si une ouverture reste
 */
function apparier(balises) {
	const partenaire = balises.map(() => -1);
	for (let passe = 0; passe < 3; passe++) {
		let depuis = 0;
		for (;;) {
			const a = balises.findIndex((b, k) => k >= depuis && b === 'open' && partenaire[k] < 0);
			const b = a < 0 ? -1 : balises.findIndex((x, k) => k > a && x === 'close' && partenaire[k] < 0);
			if (b < 0) break;
			partenaire[a] = b;
			partenaire[b] = a;
			depuis = b + 1;
		}
	}
	if (balises.some((b, k) => b === 'open' && partenaire[k] < 0)) return null;
	// chaque fermeture convertie suit son ouverture : les <q> produits s'imbriquent toujours bien.
	// Dans le HTML produit, un </q> ferme le dernier <q> ouvert, pas forcément celui de sa passe
	// (<quote>a <quote>b</quote> c</quote> : la première passe associe la 1re ouverture à la 1re
	// fermeture) : la paire retenue est celle de l'imbrication.
	const ouverts = [];
	const paire = balises.map(() => -1);
	const roles = balises.map((b, k) => {
		if (partenaire[k] < 0) return 'reste';
		if (b === 'open') {
			ouverts.push(k);
			return ouverts.length === 1 ? 'ouvre' : 'interieure';
		}
		const o = ouverts.pop();
		paire[o] = k;
		paire[k] = o;
		return ouverts.length === 0 ? 'ferme' : 'interieure';
	});
	return { roles, paire };
}

/**
 * Balises d'une ligne converties par le plugin.
 *
 * @param {('open'|'close')[]} balises  dans l'ordre de la ligne
 * @returns {(('ouvre'|'ferme'|'interieure'|'reste')[])|null}  ouvre / ferme : citation la plus
 *          extérieure ; interieure : <q> imbriqué ; reste : fermeture non convertie. null si une
 *          ouverture reste : SPIP la rendrait en bloc, la ligne n'est pas lue
 */
export const conversionsDuPlugin = (balises) => apparier(balises)?.roles ?? null;

/**
 * Zones dont les sauts de ligne ne coupent pas une citation : <html> et backticks, mis de côté
 * avant pre_propre et rendus en ligne. <code> et <cadre> multilignes sont aussi mis de côté, mais
 * rendus en bloc, ce qui coupe le paragraphe au milieu du <q> (oracle, cas 8) : leurs sauts
 * comptent, comme ceux de <math> (non protégé) et des blocs <md>.
 */
const aPart = (r) => r.kind === 'backtick' || (r.kind === 'block' && r.data.tag === 'html');

const sauts = (source, zones) => {
	const out = [];
	for (let i = source.indexOf('\n'); i >= 0; i = source.indexOf('\n', i + 1)) {
		if (!zones.some((z) => z.start <= i && i < z.end)) out.push(i);
	}
	return out;
};

/**
 * Positions des sauts de ligne qui empêchent une citation courte : tous, sauf ceux de <html> et
 * des backticks, où qu'ils soient (SPIP les met de côté sur tout le texte, notes et liens compris).
 *
 * @param {string} source
 * @returns {number[]}
 */
export const sautsVisibles = (source) => sauts(source, protect(source, { echappement: true }).regions.filter(aPart));

/** Contenus dont les balises <quote> sont lues dans leur propre analyse : texte d'un lien, note. */
const CONTEXTES = new Set(['link', 'note']);

/**
 * Rôles des balises <quote> d'un contenu en ligne, décidés comme le plugin : sur la ligne entière,
 * balises du texte des liens et des notes comprises (le plugin agit après les liens, avant les
 * notes). Une ligne n'est lue que si aucune ouverture ne reste et que chaque paire tient dans un
 * même contenu (premier niveau, texte d'un lien, note) ; sinon toutes ses balises restent brutes.
 *
 * @param {string} source
 * @param {import('./protect.js').Region[]} regions  zones de premier niveau de source
 * @returns {{ niveau: Map<number, string>, dans: Map<object, string[]> }}  niveau : rôle des
 *          balises de premier niveau, par position ; dans : rôles des balises de chaque zone, dans
 *          l'ordre
 */
export function planCitations(source, regions) {
	const { masked, regions: echappees } = protect(source, { echappement: true });
	const coupures = sauts(source, echappees.filter(aPart));
	const zoneDe = (pos) => regions.find((r) => r.start <= pos && pos < r.end) ?? null;
	const balises = [...masked.matchAll(/<(\/?)quote>/g)].map((m) => ({
		pos: m.index,
		t: m[1] ? 'close' : 'open',
		zone: zoneDe(m.index),
		ligne: coupures.filter((c) => c < m.index).length,
	}));
	const niveau = new Map();
	const dans = new Map();
	const lignes = new Map();
	for (const b of balises) lignes.set(b.ligne, [...lignes.get(b.ligne) ?? [], b]);
	for (const ligne of lignes.values()) {
		const paires = apparier(ligne.map((b) => b.t));
		const lue = paires !== null && ligne.every((b, k) => (b.zone === null || CONTEXTES.has(b.zone.kind))
			&& (paires.paire[k] < 0 || ligne[paires.paire[k]].zone === b.zone));
		ligne.forEach((b, k) => {
			const role = lue ? paires.roles[k] : 'reste';
			if (b.zone === null) niveau.set(b.pos, role);
			else dans.set(b.zone, [...dans.get(b.zone) ?? [], role]);
		});
	}
	return { niveau, dans };
}
