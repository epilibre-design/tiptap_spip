import { parseAbbr, serializeAbbr } from './abbr.js';
import { lireRegle } from './aides.js';
import { parseGlossary, serializeGlossary } from './glossary.js';
import { CITATION, citationsLues, planCitations } from './citations.js';
import { canon, mergeText, node, raw, sortMarks, text } from './json.js';
import { parseLinkAtts } from './links.js';
import { parseModel } from './models.js';
import { BARRE_FINALE, parseIdiome, parseMulti } from './multi.js';
import { LIGNE_VIDE } from './regex.js';
import { parseNote } from './notes.js';
import { FILL, protect } from './protect.js';
import { regleDe } from './regles.js';
import { escapeText } from './serialize.js';

/** Balises HTML sans attribut équivalentes à une mark (même rendu que le raccourci SPIP). */
const MARK_TAGS = { strong: 'bold', i: 'italic', del: 'strike', sup: 'superscript', sub: 'subscript' };
const ENTITIES = { lt: '<', gt: '>', amp: '&', '#91': '[', '#93': ']', '#63': '?', '#94': '^' };
/** Dans le texte d'un lien, | et ] s'écrivent en entités (le collecteur de liens passe avant les échappements). */
const LINK_ENTITIES = { ...ENTITIES, '#124': '|', '#93': ']' };
const entityRegex = (entities) => new RegExp(`^&(${Object.keys(entities).join('|')});`);
const RE_ENTITY = entityRegex(ENTITIES);
const RE_LINK_ENTITY = entityRegex(LINK_ENTITIES);

/**
 * Analyse le contenu inline d'un bloc.
 *
 * @param {string} source  texte source du contenu
 * @param {string} masked  même texte masqué (cf. protect.js)
 * @param {import('./protect.js').Region[]} regions  régions, positions relatives à source
 * @param {{ lineStart?: boolean, link?: boolean, uneLigne?: boolean, bords?: boolean }} options  lineStart : le contenu commence en début
 *        de ligne (paragraphe), donc les marqueurs de début de ligne (`- `, `_ `) s'appliquent ;
 *        link : texte d'un lien (entités &#124; et &#93; décodées) ; uneLigne : contenu d'une seule
 *        ligne, cellule ou intertitre (<br /> y est un saut de ligne) ; bords : false garde un saut de
 *        ligne de tête (partie de multi)
 * @returns {object[]} nœuds inline JSON
 */
export function parseInline(source, masked, regions, { lineStart = false, link = false, uneLigne = false, bords = true, citations = null } = {}) {
	return buildNodes(tokenize(source, masked, regions, lineStart, link, uneLigne, bords, citations));
}

/** Texte où seul le code (backticks, <code>, <cadre>…) est masqué : ce que voit le core quand il
 * découpe le texte d'un lien. */
function maskCode(part) {
	let masked = part;
	for (const r of protect(part).regions) {
		if (r.kind === 'backtick' || r.kind === 'block') {
			masked = masked.slice(0, r.start) + FILL.repeat(r.end - r.start) + masked.slice(r.end);
		}
	}
	return masked;
}

/**
 * Région d'un raccourci de lien → jeton : lien (contenu analysé), lien sans texte, ou brut.
 * citations : rôles des balises <quote> du lien, décidés sur la ligne qui le contient (planCitations).
 */
function linkToken(region, src, citations = null) {
	const atts = parseLinkAtts(region.data.part, maskCode(region.data.part));
	if (!atts) return { t: 'raw', v: src };
	const attrs = { href: region.data.href, bulle: atts.bulle, hreflang: atts.hreflang, newWindow: region.data.newWindow };
	if (atts.text.trim() === '') return { t: 'node', node: node('spipLinkAuto', attrs) };
	const { masked, regions } = protect(atts.text);
	return { t: 'link', mark: { type: 'spipLink', attrs }, children: parseInline(atts.text, masked, regions, { link: true, citations }) };
}

/**
 * Région d'une règle tierce en ligne → jeton : nœud en ligne, ou mark posée sur le contenu lu. Une
 * règle de bloc hors de son segment, ou une lecture impossible, laissent la source brute (null).
 */
function jetonTiers(region, src) {
	const regle = regleDe(region.data.regle);
	if (!regle || regle.type === 'block') return null;
	const lu = lireRegle(regle, src);
	if (!lu) return null;
	if (regle.type === 'inline') return { t: 'node', node: lu };
	const mark = lu.attrs && Object.keys(lu.attrs).length ? { type: regle.name, attrs: lu.attrs } : { type: regle.name };
	return { t: 'link', mark, children: lu.content };
}

/** Glossaire et abréviation : analyse, puis forme écrite par le sérialiseur à partir des attributs. */
const MARKED = {
	glossary: { type: 'spipGlossary', parse: (src) => { const r = parseGlossary(src); return r && { v: r.term, attrs: r.attrs }; }, write: serializeGlossary },
	abbr: { type: 'spipAbbr', parse: (src) => { const r = parseAbbr(src); return r && { v: r.text, attrs: r.attrs }; }, write: serializeAbbr },
};

/**
 * Région glossaire ou abréviation → texte marqué, si le raccourci se réécrit à l'identique depuis
 * ses attributs et que son texte s'écrit tel quel (sinon brut : `[? SPIP]`, `[?S{P}]`…).
 */
function markedToken(region, src) {
	const def = MARKED[region.kind];
	const r = def.parse(src);
	if (!r || /[\r\n]/.test(r.v) || escapeText(r.v, false) !== r.v || def.write(r.v, r.attrs) !== src) return null;
	return { t: 'marked', mark: { type: def.type, attrs: r.attrs }, v: r.v };
}

/**
 * Multi dans une phrase : atome dont chaque partie est analysée en inline. La source et la forme
 * canonique des parties sont gardées : un multi inchangé est réécrit tel quel.
 */
function multiNode(src, masked) {
	const decoupe = LIGNE_VIDE.test(src) ? null : parseMulti(src, masked);
	if (!decoupe) return null;
	const parts = decoupe.map(({ lang, start, end }) => {
		// \ final : fragment brut, restitué tel quel (multi.js)
		const barre = BARRE_FINALE.test(src.slice(start, end)) ? 1 : 0;
		const part = src.slice(start, end - barre);
		const p = protect(part);
		const content = parseInline(part, p.masked, p.regions, { bords: false });
		return { lang, content: barre ? [...content, raw('\\')] : content };
	});
	return node('spipMultiInline', { parts, spipSrc: src, spipHash: canon(parts) });
}

/** Nœud spipNote : name absent pour une note automatique. */
function noteNode({ name, content, lead, trail }) {
	return node('spipNote', { ...(name === null ? {} : { name }), content, spipLead: lead, spipTrail: trail });
}

function tokenize(source, masked, regions, lineStart, link, uneLigne, bords, imposes) {
	const reEntity = link ? RE_LINK_ENTITY : RE_ENTITY;
	const entities = link ? LINK_ENTITIES : ENTITIES;
	// citations courtes du plugin citations_bb (citations.js) : balises lues seulement avec lui, leurs
	// rôles décidés sur la ligne entière (texte des liens compris), imposés au texte d'un lien
	const citations = citationsLues();
	const plan = citations && !link && source.includes('<quote>') ? planCitations(source, regions) : null;
	const tokens = [];
	const regionAt = new Map(regions.map((r) => [r.start, r]));
	let buf = '';
	let i = 0;
	const flush = () => {
		if (buf) tokens.push({ t: 'text', v: buf });
		buf = '';
	};
	const push = (token) => {
		flush();
		tokens.push(token);
	};

	// marqueurs de début de ligne que l'éditeur ne gère pas : conservés bruts
	const lineMarker = () => {
		const m = masked.slice(i).match(/^(?:-{4,}|_{4,}|--? *|_ +)/);
		if (m) {
			push({ t: 'raw', v: source.slice(i, i + m[0].length) });
			i += m[0].length;
		}
	};

	if (lineStart) lineMarker();
	while (i < source.length) {
		const region = regionAt.get(i);
		if (region) {
			const src = source.slice(region.start, region.end);
			let note;
			let marque;
			let multi;
			let idiome;
			let tierce;
			if (region.kind === 'escape') {
				buf += region.data.char;
			} else if (region.kind === 'backtick' && region.data.ticks.length < 3 && region.data.code.trim() !== '') {
				push({ t: 'code', v: region.data.code.trim() });
			} else if (region.kind === 'link') {
				push(linkToken(region, src, plan?.dans.get(region) ?? null));
			} else if (MARKED[region.kind] && !link && (marque = markedToken(region, src))) {
				// pas de glossaire ni d'abréviation dans le texte d'un lien
				push(marque);
			} else if (region.kind === 'note' && (note = parseNote(src, region.data.masked))) {
				push({ t: 'node', node: noteNode(note) });
			} else if (region.kind === 'anchor') {
				push({ t: 'node', node: node('spipAnchor', { name: region.data.name }) });
			} else if (region.kind === 'multi' && !link && (multi = multiNode(src, region.data.masked))) {
				// pas de multi dans le texte d'un lien
				push({ t: 'node', node: multi });
			} else if (region.kind === 'extension' && (tierce = jetonTiers(region, src))) {
				push(tierce);
			} else if (region.kind === 'idiome' && (idiome = parseIdiome(src))) {
				push({ t: 'node', node: node('spipIdiome', idiome) });
			} else if (region.kind === 'model' && parseModel(src)) {
				push({ t: 'node', node: node('spipModel', { model: parseModel(src) }) });
			} else if (region.kind === 'block' && region.data.openTag === '<code>' && !region.data.inner.includes('\n') && region.data.inner !== '' && !region.data.absorbed.includes('backtick') && !region.data.absorbed.includes('echappe')) {
				push({ t: 'code', v: region.data.inner });
			} else {
				push({ t: 'raw', v: src });
			}
			i = region.end;
			continue;
		}

		const c = masked[i];
		const rest = masked.slice(i);
		let m;
		if (c === '\r' && masked[i + 1] === '\n') {
			i++;
		} else if (c === '\n') {
			// saut en tout début de contenu : SPIP ne l'affiche pas, il n'est pas produit (sauf dans une
			// partie de multi, bords: false, que le sérialiseur restitue telle quelle)
			const enTete = bords && tokens.length === 0 && buf === '';
			// _ n'est un saut forcé que suivi de texte : final, SPIP rend un saut simple et le _
			if ((m = rest.match(/^\n_ +/)) && !rest.startsWith('\n____') && /\S/.test(rest.slice(m[0].length))) {
				if (!enTete) push({ t: 'br', syntax: 'manual' });
				i += m[0].length;
			} else {
				if (!enTete) push({ t: 'br', syntax: 'autobr' });
				i++;
				lineMarker();
			}
		} else if (c === '{' || c === '}') {
			const run = rest.match(c === '{' ? /^\{+/ : /^\}+/)[0];
			if (run.length >= 3 || rest.startsWith('{}') || rest.startsWith('{{}}')) {
				const v = run.length >= 3 ? run : rest.startsWith('{{}}') ? '{{}}' : '{}';
				push({ t: 'raw', v });
				i += v.length;
			} else {
				push({ t: c === '{' ? 'open' : 'close', mark: run.length === 2 ? 'bold' : 'italic', src: run });
				i += run.length;
			}
		} else if (c === '<' && (m = rest.match(/^<(\/?)(strong|i|del|sup|sub)>/))) {
			push({ t: m[1] ? 'close' : 'open', mark: MARK_TAGS[m[2]], src: m[0] });
			i += m[0].length;
		} else if (citations && c === '<' && (m = rest.match(/^<(\/?)quote>/))) {
			push({ t: m[1] ? 'close' : 'open', mark: CITATION, src: m[0], pos: i });
			i += m[0].length;
		} else if (citations && !uneLigne && rest.startsWith('<br />')) {
			// saut de ligne d'une citation courte, sinon brut (lireCitations)
			push({ t: 'raw', v: '<br />', br: true });
			i += 6;
		} else if (uneLigne && rest.startsWith('<br />') && !(tokens.length === 0 && buf === '') && /\S/.test(rest.slice(6))) {
			// saut de ligne d'un contenu d'une seule ligne (cellule, intertitre), écrit <br /> par le
			// sérialiseur ; au bord du contenu, il reste brut (un saut de bord ne s'écrit pas)
			push({ t: 'br', syntax: 'manual' });
			i += 6;
		} else if (c === '<' && (m = rest.match(/^(?:<!--[\s\S]*?-->|<\/?[a-z][a-z0-9]*\b[^<>]*>)/i))) {
			push({ t: 'raw', v: source.slice(i, i + m[0].length) });
			i += m[0].length;
		} else if (c === '&' && (m = rest.match(reEntity))) {
			buf += entities[m[1]];
			i += m[0].length;
		} else if (c === '&' && (m = rest.match(/^&#?[a-z0-9]+;/i))) {
			// autre entité HTML : conservée telle quelle
			push({ t: 'raw', v: m[0] });
			i += m[0].length;
		} else if (c === '<' && /^<[a-z/!]/i.test(rest)) {
			// début de balise incomplète (<img alt="<b>">, commentaire non fermé) : SPIP restitue le <
			// tel quel et le navigateur l'interprète ; en texte, il s'écrirait &lt;
			push({ t: 'raw', v: '<' });
			i++;
		} else if (c === '~') {
			buf += ' ';
			i++;
		} else {
			buf += source[i];
			i++;
		}
	}
	flush();
	if (!citations) return tokens;
	const balises = tokens.filter((tk) => tk.mark === CITATION);
	// texte d'un lien : rôles de la ligne du lien, dans l'ordre (un écart de compte laisse tout brut)
	const roles = link
		? (imposes?.length === balises.length ? imposes : balises.map(() => 'reste'))
		: balises.map((tk) => plan?.niveau.get(tk.pos) ?? 'reste');
	return lireCitations(tokens, new Map(balises.map((tk, k) => [tk, roles[k]])));
}

/**
 * Balises <quote> selon leur rôle (planCitations) : la citation la plus extérieure devient une
 * mark, les <q> imbriqués et les balises non converties restent bruts. Un <br /> dans une citation
 * est un saut de ligne (écrit ainsi pour qu'elle tienne sur une ligne).
 */
function lireCitations(tokens, roles) {
	let dedans = false;
	return tokens.map((tk) => {
		if (tk.mark === CITATION) {
			const role = roles.get(tk);
			if (role === 'ouvre') dedans = true;
			if (role === 'ferme') dedans = false;
			return role === 'ouvre' || role === 'ferme' ? tk : { t: 'raw', v: tk.src };
		}
		return tk.br && dedans ? { t: 'br', syntax: 'manual' } : tk;
	});
}

/**
 * Délimiteurs de marks appariés : un délimiteur sans partenaire (accolade orpheline) reste brut seul,
 * les paires voisines restent des marks. Des paires croisées ({a {{b} c}}) ou une mark imbriquée
 * dans elle-même ({a {b} c}) ne s'écrivent pas en marks : tous les délimiteurs restent bruts (vide).
 *
 * @returns {Set<object>} jetons open/close qui deviennent des marks
 */
function appariement(tokens) {
	const pile = [];
	const enfermees = new Set();
	const paires = new Set();
	for (const tk of tokens) {
		if (tk.t === 'open') {
			pile.push(tk);
		} else if (tk.t === 'close') {
			const k = pile.findLastIndex((o) => o.mark === tk.mark);
			// fermeture sans ouverture : orpheline
			if (k < 0) continue;
			// ouverture restée dans une paire déjà fermée : croisement
			if (enfermees.has(pile[k])) return new Set();
			for (const o of pile.slice(k + 1)) enfermees.add(o);
			paires.add(pile[k]).add(tk);
			pile.splice(k, 1);
		}
	}
	// une paire dans une paire de même mark
	const ouvertes = [];
	for (const tk of tokens) {
		if (!paires.has(tk)) continue;
		if (tk.t === 'close') ouvertes.pop();
		else if (ouvertes.includes(tk.mark)) return new Set();
		else ouvertes.push(tk.mark);
	}
	return paires;
}

/**
 * Mark vide ({{}}, {{</strong>) : SPIP rend <strong></strong>, que le JSON ne peut pas porter
 * (mergeText retire les textes vides) ; ses délimiteurs restent bruts. Une mark qui n'entoure que
 * des marks vides en devient non vide.
 */
function marksVides(tokens) {
	const out = tokens.filter((tk) => tk.t !== 'text' || tk.v !== '');
	for (let k = 0; k + 1 < out.length; k++) {
		const [a, b] = [out[k], out[k + 1]];
		if (a.t === 'open' && b.t === 'close' && a.mark === b.mark) {
			out[k] = { t: 'raw', v: a.src };
			out[k + 1] = { t: 'raw', v: b.src };
		}
	}
	return out;
}

function buildNodes(tokens) {
	tokens = marksVides(tokens);
	const paires = appariement(tokens);
	const open = [];
	const nodes = [];
	for (const tk of tokens) {
		const marks = sortMarks(open.map((type) => ({ type })));
		const withMarks = (n) => (marks.length ? { ...n, marks } : n);
		switch (tk.t) {
			case 'open':
				if (paires.has(tk)) open.push(tk.mark);
				else nodes.push(raw(tk.src, marks));
				break;
			case 'close':
				if (paires.has(tk)) open.pop();
				else nodes.push(raw(tk.src, marks));
				break;
			case 'text':
				nodes.push(text(tk.v, marks));
				break;
			case 'raw':
				nodes.push(raw(tk.v, marks));
				break;
			case 'code':
				nodes.push(text(tk.v, sortMarks([...marks, { type: 'code' }])));
				break;
			case 'marked':
				nodes.push(text(tk.v, sortMarks([...marks, tk.mark])));
				break;
			case 'br':
				nodes.push(withMarks({ type: 'hardBreak', attrs: { syntax: tk.syntax } }));
				break;
			case 'node':
				nodes.push(withMarks(tk.node));
				break;
			case 'link':
				for (const child of tk.children) {
					nodes.push({ ...child, marks: sortMarks([...marks, tk.mark, ...(child.marks ?? [])]) });
				}
				break;
		}
	}
	return mergeText(nodes);
}
