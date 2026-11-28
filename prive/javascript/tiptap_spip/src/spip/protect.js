import {
	RE_ABBR, RE_ANCRE, RE_BACKTICKS, RE_ECHAPPEMENT, RE_ECHAPPEMENT_CODE, RE_GLOSSAIRE, RE_IDIOME,
	RE_LIEN, RE_MODELE, RE_MULTI, RE_NOTE, RE_PROTEGE_BLOCS,
} from './regex.js';
import { reglesDuNiveau } from './regles.js';

/** Caractère de masquage : zone privée Unicode, jamais produit par une regex de raccourci. */
export const FILL = '\uE000';

/**
 * Repère les zones « opaques » d'un texte SPIP, dans l'ordre de traitement du core,
 * et renvoie un texte masqué de même longueur : chaque zone y est remplacée par FILL.
 * Les positions sont donc identiques dans `source` et `masked`.
 *
 * @param {string} source
 * @param {{ echappement?: boolean }} options  echappement : seulement ce que SPIP met de côté avant
 *        tout le reste (echappe_html : bloc <md>, backticks, <code>, <html>…), sur tout le texte,
 *        y compris dans une note ou un lien (citations courtes, citations.js)
 * @returns {{ masked: string, regions: Region[] }}
 *
 * @typedef {{ start: number, end: number, kind: string, data: object }} Region
 */
export function protect(source, { echappement = false } = {}) {
	let masked = source;
	let regions = [];

	// Zones trouvées par la recherche en cours : les correspondances d'une même regex sont disjointes
	// et cherchées dans le texte masqué d'avant la recherche ; elles sont donc appliquées ensemble à
	// la fin (absorption, masquage), en un passage plutôt qu'une copie du texte par zone.
	let nouvelles = [];
	const add = (start, end, kind, data) => {
		nouvelles.push({ start, end, kind, data });
	};
	const appliquer = () => {
		if (!nouvelles.length) return;
		nouvelles.sort((a, b) => a.start - b.start);
		// une zone englobe celles qu'elle recouvre (ex. un modèle dans le texte d'un lien) : chaque zone
		// existante est cherchée dans la nouvelle zone qui commence au plus près avant elle
		const absorbed = nouvelles.map(() => []);
		const englobante = (r) => {
			let bas = 0;
			let haut = nouvelles.length - 1;
			let i = -1;
			while (bas <= haut) {
				const milieu = (bas + haut) >> 1;
				if (nouvelles[milieu].start <= r.start) {
					i = milieu;
					bas = milieu + 1;
				} else {
					haut = milieu - 1;
				}
			}
			return i >= 0 && r.end <= nouvelles[i].end ? i : -1;
		};
		regions = regions.filter((r) => {
			const i = englobante(r);
			if (i >= 0) absorbed[i].push(r);
			return i < 0;
		});
		// ordre d'origine des zones absorbées : celui de la liste des zones
		// une règle du niveau echappe absorbée est notée à part : SPIP l'a lue avant la zone qui l'englobe
		nouvelles.forEach((n, i) => regions.push({ ...n, data: { ...n.data, absorbed: absorbed[i].map((r) => (r.data.echappe ? 'echappe' : r.kind)) } }));
		const morceaux = [];
		let pos = 0;
		for (const { start, end } of nouvelles) {
			morceaux.push(masked.slice(pos, start), FILL.repeat(end - start));
			pos = end;
		}
		morceaux.push(masked.slice(pos));
		masked = morceaux.join('');
		nouvelles = [];
	};

	const scan = (regex, onMatch) => {
		for (const m of [...masked.matchAll(regex)]) {
			onMatch(m, m.index, m.index + m[0].length);
		}
		appliquer();
	};

	// règles tierces (regles.js) : région extension, lue par sa règle (blocks.js, inline.js)
	const scanRegles = (niveau) => {
		for (const regle of reglesDuNiveau(niveau)) {
			if (regle.debut && !source.includes(regle.debut)) continue;
			scan(regle.regex, (m, start, end) => {
				if (end > start) add(start, end, 'extension', { regle: regle.name, ...(niveau === 'echappe' ? { echappe: true } : {}) });
			});
		}
	};

	// 0. règles du pipeline pre_echappe_html_propre (bloc <md> du plugin Markdown), avant la wheel
	//    des backticks qui y est appelée ensuite
	scanRegles('echappe');

	// 1. wheel backticks (pre_echappe_html_propre, après le pipeline, avant tout le reste) :
	//    d'abord \\ et \`, puis ``` `` ` — sur tout le texte, y compris dans <code> ou <html>
	scan(RE_ECHAPPEMENT_CODE, (m, start, end) => add(start, end, 'escape', { char: m[1] }));
	RE_BACKTICKS.forEach((regex) => scan(regex, (m, start, end) => {
		const ticks = m[1];
		let code = dropCodeEscapes(source.slice(start + ticks.length, end - ticks.length));
		let language = '';
		if (ticks.length >= 3) {
			const l = code.match(/^[\w\t -]+\n/);
			if (l) {
				language = l[0].trim();
				code = code.slice(l[0].length);
			}
			code = code.replace(/^\n/, '');
		}
		add(start, end, 'backtick', { ticks, code, language });
	}));

	// 2. blocs protégés <code>, <cadre>, <html>…
	scanRegles('protect');
	scan(RE_PROTEGE_BLOCS, (m, start, end) => {
		const openTag = source.slice(start, start + m[0].indexOf('>') + 1);
		const closeLength = m[1].length + 3;
		add(start, end, 'block', {
			tag: m[1].toLowerCase(),
			openTag,
			closeTag: source.slice(end - closeLength, end),
			inner: decodeCode(source.slice(start + openTag.length, end - closeLength)),
		});
	});

	if (echappement) return { masked, regions };

	// 3. autres échappements \{ \[ … (wheel echappe-raccourcis)
	scan(RE_ECHAPPEMENT, (m, start, end) => add(start, end, 'escape', { char: m[1], raccourci: true }));
	scanRegles('block');

	// Glossaire, ancres (pipeline pre_liens) et notes passent avant la wheel, donc avant ces
	// échappements : \[ ne les protège pas. On les cherche dans le texte masqué où les échappements
	// sont rétablis ; un échappement qui chevauche le début du raccourci laisse son \ brut (au
	// rendu, il précède une balise et disparaît).
	const echappements = () => regions.filter((r) => r.kind === 'escape' && r.data.raccourci);
	const scanSansEchappements = (regex, onMatch) => {
		const restes = echappements();
		let texte = masked;
		for (const r of restes) texte = texte.slice(0, r.start) + source.slice(r.start, r.end) + texte.slice(r.end);
		for (const m of [...texte.matchAll(regex)]) {
			const start = m.index;
			const i = restes.findIndex((r) => r.start < start && r.end > start);
			if (i >= 0) {
				const [chevauche] = restes.splice(i, 1);
				regions = regions.filter((r) => r !== chevauche);
				regions.push({ start: chevauche.start, end: start, kind: 'raw', data: { absorbed: [] } });
			}
			onMatch(m, start, start + m[0].length);
		}
		appliquer();
	};

	// 4. raccourcis, dans l'ordre de propre() : modèles ; glossaire et ancres (pre_liens) ; liens ;
	//    notes (traiter_raccourcis, avant la wheel) ; abréviations (wheel) ; multi, idiomes
	scan(RE_MODELE, (m, start, end) => {
		// condition du core : un id ou des paramètres, sinon c'est une balise HTML
		if (m[2] || m[3]) add(start, end, 'model', { source: m[0] });
	});
	scanSansEchappements(RE_GLOSSAIRE, (m, start, end) => add(start, end, 'glossary', {}));
	scanSansEchappements(RE_ANCRE, (m, start, end) => add(start, end, 'anchor', { name: source.slice(end - 3 - m[1].length, end - 3) }));
	// texte et cible relus dans la source : le texte masqué a remplacé les modèles par FILL
	scan(RE_LIEN, (m, start, end) => add(start, end, 'link', {
		part: source.slice(start + 1, start + 1 + m[1].length),
		newWindow: m[3] === '>',
		href: source.slice(end - 1 - m[4].length, end - 1),
	}));
	// texte de la note tel que le voit le core : liens, modèles, glossaire déjà remplacés (masqués)
	scanSansEchappements(RE_NOTE, (m, start, end) => add(start, end, 'note', { masked: m[0] }));
	scanRegles('inline');
	scan(RE_ABBR, (m, start, end) => add(start, end, 'abbr', {}));
	// marqueurs de langue cherchés dans le texte que voit typo() : raccourcis précédents masqués, mais
	// échappements \[ rétablis (ils ne protègent pas un marqueur : vérifié avec l'oracle)
	scan(RE_MULTI, (m, start, end) => {
		let vu = m[0];
		for (const r of echappements()) {
			if (r.start >= start && r.end <= end) vu = vu.slice(0, r.start - start) + source.slice(r.start, r.end) + vu.slice(r.end - start);
		}
		add(start, end, 'multi', { masked: vu });
	});
	scan(RE_IDIOME, (m, start, end) => add(start, end, 'idiome', {}));

	regions.sort((a, b) => a.start - b.start);
	return { masked, regions };
}

/** Dans <code>, <cadre>, <html>… la wheel backticks décode \\ en \ et \` en `. */
export const decodeCode = (s) => s.replace(/\\([\\`])/g, '$1');

/** Dans du code en backticks, SPIP perd purement et simplement \\ et \`. */
export const dropCodeEscapes = (s) => s.replace(/\\[\\`]/g, '');

/** Un code sans séquence \\, \` ni \ final peut s'écrire entre backticks. */
export const canBacktick = (s) => !/\\(?=[\\`]|$)/.test(s);

/** Inverse de decodeCode, pour le texte écrit dans <code>, <cadre>, <html>, <math>. */
export const encodeCode = (s) => s.replace(/\\(?=[\\`]|$)/g, '\\\\').replace(/`/g, '\\`');

/**
 * Régions contenues dans [start, end[, avec des positions relatives à start. Les régions sont triées
 * par début (protect(), et regionsIn() elle-même, les rendent ainsi) : la première est trouvée par
 * dichotomie, sans parcourir toute la liste à chaque segment.
 * @param {Region[]} regions
 */
export function regionsIn(regions, start, end) {
	let bas = 0;
	let haut = regions.length;
	while (bas < haut) {
		const milieu = (bas + haut) >> 1;
		if (regions[milieu].start < start) bas = milieu + 1;
		else haut = milieu;
	}
	const dedans = [];
	for (let i = bas; i < regions.length && regions[i].start < end; i++) {
		const r = regions[i];
		if (r.end <= end) dedans.push({ ...r, start: r.start - start, end: r.end - start });
	}
	return dedans;
}
