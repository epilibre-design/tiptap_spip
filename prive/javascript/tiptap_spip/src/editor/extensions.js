import { creerFournisseurEmoji } from '../emojis/fournisseur.js';
import { extensionsSansDeclencheurs, sansDeclencheurs } from './boutons.js';
import { Extension, InputRule, isMarkActive, Mark, Node } from '@tiptap/core';
import { retenirFournisseurs } from '../suggestions/fabrique.js';
import Blockquote from '@tiptap/extension-blockquote';
import Bold from '@tiptap/extension-bold';
import Code from '@tiptap/extension-code';
import CodeBlock from '@tiptap/extension-code-block';
import Document from '@tiptap/extension-document';
import HardBreak from '@tiptap/extension-hard-break';
import Heading from '@tiptap/extension-heading';
import HorizontalRule from '@tiptap/extension-horizontal-rule';
import Italic from '@tiptap/extension-italic';
import { BulletList, ListItem, ListKeymap, OrderedList } from '@tiptap/extension-list';
import Paragraph from '@tiptap/extension-paragraph';
import Strike from '@tiptap/extension-strike';
import Subscript from '@tiptap/extension-subscript';
import Superscript from '@tiptap/extension-superscript';
import { Table, TableCell, TableHeader, TableRow } from '@tiptap/extension-table';
import Text from '@tiptap/extension-text';
import { Dropcursor, Gapcursor, UndoRedo } from '@tiptap/extensions';
import { NodeSelection, Plugin, PluginKey } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';
import { ariaModele, idiomeView, linkAutoView, modelView, multiView } from '../nodeviews/views.js';
import { CITATION, ECRITURE } from '../spip/citations.js';
import { parseGlossary, serializeGlossary } from '../spip/glossary.js';
import { FERMETURE, MARKDOWN, markdownTokenizer, parseMarkdown, renderMarkdown } from '../spip/markdown.js';
import { serializeIdiome } from '../spip/multi.js';
import { SpipAnomalies } from './anomalies.js';
import { ecritureMultiligne, refusCitations } from './citations.js';
import { coloration, colorationActive } from './coloration.js';
import { SpipEdition } from './edition.js';
import { SpipPasteImage } from './marqueurEnvoi.js';
import { lireModeleHtml, SpipCollageSur } from './collageSur.js';
import { SpipGlisserInterne } from './glisserInterne.js';
import { apercu, partieAffichee } from './texte.js';
import { label as libelle } from '../ui/labels.js';
import { config } from '../config.js';

/**
 * Schéma de l'éditeur (spec 03) : seulement ce que la syntaxe SPIP sait exprimer.
 * Les types et attributs sont exactement ceux que produit src/spip/parse.js.
 */

/**
 * Attribut non rendu dans le DOM (technique ou porté par le JSON seulement). Jamais lu depuis le HTML
 * non plus (spec durcissement, O2) : sans parseHTML, Tiptap lirait l'attribut HTML du même nom, et un
 * HTML collé forgerait la carte de segments. null : Tiptap garde la valeur par défaut.
 */
const hidden = (fallback = null, keepOnSplit = true) => ({ default: fallback, rendered: false, keepOnSplit, parseHTML: () => null });

/** Blocs de premier niveau : seuls ceux-ci portent la carte de segments. */
const TOP_BLOCKS = [
	'paragraph', 'heading', 'horizontalRule', 'bulletList', 'orderedList', 'blockquote', 'codeBlock', 'table',
	'spipPoesie', 'spipAlign', 'spipCadre', 'spipHtml', 'spipMath', 'spipMarkdown', 'spipRaw', 'spipModelBlock', 'spipMultiBlock',
];

/** Attributs de la sérialisation conservatrice (spec 04 §4) : jamais recopiés sur un bloc coupé. */
const SegmentMap = Extension.create({
	name: 'spipSegmentMap',
	addGlobalAttributes() {
		const attrs = Object.fromEntries(['spipSep', 'spipSrc', 'spipGroup', 'spipHash'].map((a) => [a, hidden(null, false)]));
		return [{ types: TOP_BLOCKS, attributes: attrs }];
	},
});

const SpipDocument = Document.extend({
	addAttributes: () => ({ spipLead: hidden(), spipTrail: hidden() }),
});

/** Saut de ligne : `\n` (autobr) ou `\n_ ` (manuel, valeur des sauts saisis dans l'éditeur). */
const SpipHardBreak = HardBreak.extend({
	addNodeView() {
		if (config().autobr !== false) return null;
		return ({ node }) => {
			if (node.attrs.syntax !== 'autobr') return null;
			// Seule la vue change : le modèle et le HTML du presse-papiers gardent le type du saut.
			const dom = document.createElement('span');
			dom.className = 'tts-retour-source';
			dom.textContent = '\n';
			return { dom };
		};
	},
	addAttributes: () => ({
		syntax: {
			default: 'manual',
			keepOnSplit: false,
			parseHTML: (el) => (el.classList.contains('autobr') ? 'autobr' : 'manual'),
			renderHTML: (attrs) => ({ class: attrs.syntax === 'autobr' ? 'autobr' : 'manualbr' }),
		},
	}),
});

/**
 * Code inline combinable avec les autres marks (`{{`a`}}` existe en SPIP), sauf glossaire et
 * abréviation (exclusion déclarée des deux côtés : la mark ajoutée remplace l'autre).
 */
const SpipCode = Code.extend({ excludes: 'spipGlossary spipAbbr' });

/**
 * Intertitre : le niveau vient de la balise (règle h2 → 2), jamais d'un attribut HTML level, que
 * Tiptap lirait sinon et que la sérialisation recopierait en nom de balise (<h2 level="x"> → <hx>).
 */
const SpipHeading = Heading.extend({
	addAttributes() {
		const parent = this.parent?.() ?? {};
		return { ...parent, level: { ...parent.level, parseHTML: () => null } };
	},
});

/** Bloc de code : ```` ``` ```` ou <code> multiligne ; openTag garde un <code …> avec attributs. */
const SpipCodeBlock = CodeBlock.extend({
	addAttributes() {
		const parent = this.parent?.() ?? {};
		return {
			...parent,
			// comme SPIP (spip_balisage_code) : data-language sur le <pre>, affiché en étiquette par code.css
			language: { ...parent.language, rendered: true, renderHTML: (attrs) => (attrs.language ? { 'data-language': attrs.language } : {}) },
			openTag: hidden(),
		};
	},
	// avec Coloration Code, <code class="hljs"> : son script (pre code:not(.hljs)) laisse l'éditeur
	renderHTML({ node, HTMLAttributes }) {
		const [pre, attrs, [code, codeAttrs, trou]] = this.parent({ node, HTMLAttributes });
		const classe = [codeAttrs.class, colorationActive() ? 'hljs' : null].filter(Boolean).join(' ') || null;
		return [pre, attrs, [code, { ...codeAttrs, class: classe }, trou]];
	},
	addProseMirrorPlugins() {
		return [...(this.parent?.() ?? []), ...coloration()];
	},
});

/** Un élément de liste SPIP tient sur une ligne : un paragraphe, puis une sous-liste éventuelle. */
const SpipListItem = ListItem.extend({ content: 'paragraph (bulletList | orderedList)?' });

/** Liste numérotée : SPIP ne connaît ni départ ni type de numérotation. */
const SpipOrderedList = OrderedList.extend({
	addAttributes: () => ({}),
	addInputRules: () => [],
});

const SpipTable = Table.extend({
	addAttributes: () => ({ caption: hidden(), summary: hidden() }),
});
const SpipTableHeader = TableHeader.extend({ content: 'paragraph' });
const SpipTableCell = TableCell.extend({ content: 'paragraph' });

/** Fabrique d'un bloc dont le texte n'est pas interprété (<cadre>, <html>, <math>). */
const verbatimBlock = (name, className) => Node.create({
	name,
	group: 'block',
	content: 'text*',
	marks: '',
	code: true,
	defining: true,
	addAttributes: () => ({ openTag: hidden(), closeTag: hidden() }),
	parseHTML: () => [{ tag: `pre[data-tts="${name}"]`, preserveWhitespace: 'full' }],
	renderHTML: () => ['pre', { class: `tts-verbatim ${className}`, 'data-tts': name }, ['code', 0]],
});

const SpipCadre = verbatimBlock('spipCadre', 'spip_cadre');
const SpipHtml = verbatimBlock('spipHtml', 'tts-html');
const SpipMath = verbatimBlock('spipMath', 'tts-math');

/** Un bloc touché par la transaction contient-il `</md>` ? Seules les zones modifiées sont lues. */
function fermetureEcrite(tr, type) {
	let trouvee = false;
	tr.mapping.maps.forEach((map, i) => map.forEach((_a, _b, debut, fin) => {
		const suite = tr.mapping.slice(i + 1);
		const from = suite.map(debut, -1);
		const to = Math.min(suite.map(fin, 1), tr.doc.content.size);
		tr.doc.nodesBetween(from, to, (n) => {
			if (trouvee) return false;
			if (n.type === type) trouvee = FERMETURE.test(n.textContent);
			return !n.isTextblock;
		});
	}));
	return trouvee;
}

/**
 * <md>…</md> du plugin Markdown (src/spip/markdown.js) : toujours dans le schéma, lu seulement
 * avec le plugin (option markdown) ; sans lui, `<md>` n'est qu'une balise et son contenu du SPIP.
 */
const SpipMarkdownEcrit = verbatimBlock(MARKDOWN, 'tts-markdown').extend({
	renderSpip: renderMarkdown,
	// </md> fermerait le bloc, même dans du code Markdown où aucun échappement n'existe : une
	// modification qui en écrirait un dans un bloc est refusée, et signalée (événement refus de
	// l'éditeur, affiché par la barre d'état)
	addProseMirrorPlugins() {
		const { type, editor } = this;
		return [new Plugin({
			key: new PluginKey('spipMarkdownFermeture'),
			filterTransaction: (tr) => {
				if (!tr.docChanged || !fermetureEcrite(tr, type)) return true;
				editor.emit('refus', { message: libelle('markdown_fermeture') });
				return false;
			},
		})];
	},
});
const SpipMarkdownLu = SpipMarkdownEcrit.extend({ spipTokenizer: markdownTokenizer, parseSpip: parseMarkdown });

/** <poesie> / <poetry> : des paragraphes dont les sauts de ligne comptent. */
const SpipPoesie = Node.create({
	name: 'spipPoesie',
	group: 'block',
	content: 'paragraph+',
	defining: true,
	addAttributes: () => ({ tag: hidden('poesie') }),
	parseHTML: () => [{ tag: 'div[data-tts="spipPoesie"]' }],
	renderHTML: () => ['div', { class: 'spip_poesie', 'data-tts': 'spipPoesie' }, 0],
});

/** Contenu d'un alignement : tout bloc sauf un autre alignement. */
const ALIGNABLE = TOP_BLOCKS.filter((t) => t !== 'spipAlign').join(' | ');

/** <div class="text-center"> … </div> (spec 05 §8). */
const SpipAlign = Node.create({
	name: 'spipAlign',
	group: 'block',
	content: `(${ALIGNABLE})+`,
	defining: true,
	addAttributes: () => ({
		align: {
			default: 'center',
			parseHTML: (el) => el.getAttribute('data-tts-align'),
			renderHTML: (attrs) => ({ class: `text-${attrs.align}`, 'data-tts-align': attrs.align }),
		},
	}),
	parseHTML: () => [{ tag: 'div[data-tts-align]' }],
	renderHTML: ({ HTMLAttributes }) => ['div', HTMLAttributes, 0],
});

/** Construction conservée telle quelle : affichée comme du code, restituée à l'identique. */
const sourceAttr = () => ({
	source: {
		default: '',
		parseHTML: (el) => el.getAttribute('data-tts-source') ?? '',
		renderHTML: (attrs) => ({ 'data-tts-source': attrs.source }),
	},
});

const SpipRaw = Node.create({
	name: 'spipRaw',
	group: 'block',
	atom: true,
	selectable: true,
	addAttributes: sourceAttr,
	parseHTML: () => [{ tag: 'pre[data-tts-source]' }],
	renderHTML: ({ node, HTMLAttributes }) => ['pre', { ...HTMLAttributes, class: 'tts-raw' }, node.attrs.source],
});

const SpipRawInline = Node.create({
	name: 'spipRawInline',
	group: 'inline',
	inline: true,
	atom: true,
	selectable: true,
	addAttributes: sourceAttr,
	parseHTML: () => [{ tag: 'code[data-tts-source]' }],
	renderHTML: ({ node, HTMLAttributes }) => ['code', { ...HTMLAttributes, class: 'tts-raw-inline' }, node.attrs.source],
});

/** Attributs d'un lien (spec 03 §3) : cible brute, bulle, langue, nouvelle fenêtre (->>). */
/** Schémas des liens repris d'une page étrangère collée. */
const SCHEMAS_COLLES = new Set(['http:', 'https:', 'mailto:', 'ftp:']);

/**
 * Cible d'un <a href> venu d'une page étrangère (collage) : adresse absolue d'un schéma sûr, sinon
 * null (lien relatif à une page inconnue, ancre, javascript:…). `[` et `]` sont encodés, l'analyse
 * d'URL encodant déjà espaces et `>` : la cible ne peut pas couper le raccourci [texte->cible]. Un hôte
 * IPv6 donne aussi null : ses crochets, qu'une cible SPIP ne peut pas contenir, ne s'encodent pas.
 */
export function cibleCollee(el) {
	let url;
	try {
		url = new URL(el.getAttribute('href') ?? '');
	} catch {
		return null;
	}
	if (!SCHEMAS_COLLES.has(url.protocol) || (url.protocol !== 'mailto:' && !url.host)) return null;
	if (url.hostname.startsWith('[')) return null;
	return url.href.replaceAll('[', '%5B').replaceAll(']', '%5D');
}

/** Lien produit par l'éditeur (copier-coller interne), et non venu d'une page étrangère. */
const lienInterne = (el) => el.hasAttribute('data-tts-href');

/**
 * Attributs d'un lien. Une page étrangère ne donne que la cible : son title ou son hreflang
 * pourraient couper le raccourci, et ne sont pas des choix de l'auteur.
 */
const linkAttributes = () => ({
	href: {
		default: '',
		parseHTML: (el) => (lienInterne(el) ? el.getAttribute('data-tts-href') : cibleCollee(el) ?? ''),
		renderHTML: (a) => ({ 'data-tts-href': a.href }),
	},
	bulle: { default: null, parseHTML: (el) => (lienInterne(el) ? el.getAttribute('title') : null), renderHTML: (a) => (a.bulle == null ? {} : { title: a.bulle }) },
	hreflang: { default: null, parseHTML: (el) => (lienInterne(el) ? el.getAttribute('hreflang') : null), renderHTML: (a) => (a.hreflang ? { hreflang: a.hreflang } : {}) },
	newWindow: {
		default: false,
		parseHTML: (el) => el.hasAttribute('data-tts-new-window'),
		renderHTML: (a) => (a.newWindow ? { 'data-tts-new-window': '' } : {}),
	},
});

/**
 * Lien [texte->cible]. Pas d'extension-link : sa validation d'URL refuse les cibles SPIP (art12).
 * Pas de href rendu : un clic dans l'éditeur ne doit pas naviguer.
 */
const SpipLink = Mark.create({
	name: 'spipLink',
	inclusive: false,
	// pas de lien dans un lien, ni sur un glossaire ou une abréviation : le lien les remplace
	excludes: 'spipLink spipGlossary spipAbbr',
	addAttributes: linkAttributes,
	// un lien sans texte (data-tts-auto) est un nœud, pas cette mark
	parseHTML: () => [
		{ tag: 'a[data-tts-href]', getAttrs: (el) => (el.hasAttribute('data-tts-auto') ? false : null) },
		// lien d'une page web collée : repris si sa cible est sûre, sinon seul son texte reste
		{ tag: 'a[href]', getAttrs: (el) => (lienInterne(el) || el.hasAttribute('data-tts-auto') || !cibleCollee(el) ? false : null) },
	],
	renderHTML: ({ HTMLAttributes }) => ['a', { ...HTMLAttributes, class: 'tts-link' }, 0],
});

/**
 * Terme de glossaire [?terme#glossaireN|bulle{lang}] : le texte marqué est le terme. Ni lien, ni code,
 * ni abréviation sur le même texte (spec 03 §3).
 */
const SpipGlossary = Mark.create({
	name: 'spipGlossary',
	inclusive: false,
	excludes: 'spipGlossary spipLink spipAbbr code',
	addAttributes: () => ({
		glossaire: { default: null, parseHTML: (el) => el.getAttribute('data-tts-glossary') || null, renderHTML: (a) => ({ 'data-tts-glossary': a.glossaire ?? '' }) },
		numero: { default: null, parseHTML: (el) => el.getAttribute('data-tts-numero'), renderHTML: (a) => (a.numero ? { 'data-tts-numero': a.numero } : {}) },
		bulle: { default: null, parseHTML: (el) => el.getAttribute('title'), renderHTML: (a) => (a.bulle == null ? {} : { title: a.bulle }) },
		hreflang: { default: null, parseHTML: (el) => el.getAttribute('hreflang'), renderHTML: (a) => (a.hreflang ? { hreflang: a.hreflang } : {}) },
	}),
	parseHTML: () => [{ tag: 'span[data-tts-glossary]' }],
	renderHTML: ({ HTMLAttributes }) => ['span', { ...HTMLAttributes, class: 'tts-glossary' }, 0],
	// [?terme…] tapé : le terme marqué, si le raccourci se réécrit à l'identique (sinon le texte reste,
	// comme le parseur le garde brut)
	addInputRules() {
		return [new InputRule({
			find: /\[\?[^\][<>]+\]$/,
			handler: ({ state, range, match }) => {
				const gloss = parseGlossary(match[0]);
				if (!gloss || serializeGlossary(gloss.term, gloss.attrs) !== match[0]) return null;
				const marks = [...state.storedMarks ?? state.doc.resolve(range.from).marks(), this.type.create(gloss.attrs)];
				state.tr.replaceWith(range.from, range.to, state.schema.text(gloss.term, marks));
			},
		})];
	},
});

/** Abréviation [ABBR|explication{lang}]. */
const SpipAbbr = Mark.create({
	name: 'spipAbbr',
	inclusive: false,
	excludes: 'spipAbbr spipLink spipGlossary code',
	addAttributes: () => ({
		title: { default: '', parseHTML: (el) => el.getAttribute('title') ?? '', renderHTML: (a) => ({ title: a.title }) },
		lang: { default: null, parseHTML: (el) => el.getAttribute('lang'), renderHTML: (a) => (a.lang ? { lang: a.lang } : {}) },
	}),
	parseHTML: () => [{ tag: 'abbr[title]' }],
	renderHTML: ({ HTMLAttributes }) => ['abbr', { ...HTMLAttributes, class: 'tts-abbr' }, 0],
});

/**
 * Citation courte du plugin citations_bb (src/spip/citations.js), rendue <q> : guillemets du
 * navigateur selon la langue. Toujours dans le schéma ; lue (source et HTML collé) et proposée par
 * le bouton Citation seulement avec l'option citations, qui déclare son écriture SPIP : la
 * présence de cette règle active la lecture dans le parseur.
 */
const SpipQuote = Mark.create({
	name: CITATION,
	addOptions: () => ({ lue: false }),
	parseHTML() {
		return this.options.lue ? [{ tag: 'q' }] : [];
	},
	renderHTML: () => ['q', { class: 'spip' }, 0],
	addCommands() {
		return {
			/** Bouton Citation (spec citations courtes §5) ; sans l'option : bloc citation seul. */
			basculerCitation: () => ({ commands }) => commands.toggleBlockquote(),
		};
	},
});
const SpipQuoteLu = SpipQuote.configure({ lue: true }).extend({
	renderSpip: ECRITURE,
	addCommands() {
		const nom = this.name;
		return {
			/**
			 * Bouton Citation : sélection vide, bloc citation, ou citation courte retirée entière si le
			 * curseur y est ; sélection dans un bloc de texte, citation courte (impossible si elle
			 * deviendrait multiligne) ; sur plusieurs blocs, bloc citation.
			 */
			basculerCitation: () => ({ state, commands, editor }) => {
				const { empty, $from, $to, from, to } = state.selection;
				const active = isMarkActive(state, nom);
				if (empty) return active ? commands.unsetMark(nom, { extendEmptyMarkRange: true }) : commands.toggleBlockquote();
				if (!$from.sameParent($to) || !$from.parent.isTextblock) return commands.toggleBlockquote();
				if (!active) {
					const noeuds = [];
					state.doc.nodesBetween(from, to, (n) => {
						if (n.isInline) noeuds.push(n.toJSON());
					});
					if (ecritureMultiligne(noeuds, editor.tiptapSpip?.regles)) return false;
				}
				return commands.toggleMark(nom);
			},
		};
	},
	addProseMirrorPlugins() {
		return [refusCitations(this.editor)];
	},
});

/** Lien sans texte [->art12] : le titre est calculé par SPIP (affiché par L2c), la cible en attendant. */
const SpipLinkAuto = Node.create({
	name: 'spipLinkAuto',
	group: 'inline',
	inline: true,
	atom: true,
	selectable: true,
	addAttributes: linkAttributes,
	parseHTML: () => [{ tag: 'a[data-tts-auto]', priority: 60 }],
	renderHTML: ({ node, HTMLAttributes }) => ['a', { ...HTMLAttributes, class: 'tts-link tts-link-auto', 'data-tts-auto': '' }, `→ ${node.attrs.href}`],
});

/** Ancre [#nom<-]. */
const SpipAnchor = Node.create({
	name: 'spipAnchor',
	group: 'inline',
	inline: true,
	atom: true,
	selectable: true,
	addAttributes: () => ({
		name: { default: '', parseHTML: (el) => el.getAttribute('data-tts-anchor') ?? '', renderHTML: (a) => ({ 'data-tts-anchor': a.name }) },
	}),
	parseHTML: () => [{ tag: 'span[data-tts-anchor]' }],
	renderHTML: ({ node, HTMLAttributes }) => ['span', { ...HTMLAttributes, class: 'tts-anchor' }, `#${node.attrs.name}`],
});

/**
 * Attribut model (spec 03 §4), transporté en JSON dans le HTML pour le copier-coller interne. La
 * source fait foi (spec durcissement, O2) : contrôlé ici, car Tiptap applique ce parseHTML après le
 * getAttrs de la règle et l'écraserait.
 */
const modelAttributes = () => ({
	model: {
		default: null,
		parseHTML: lireModeleHtml,
		renderHTML: (a) => ({ 'data-tts-model': JSON.stringify(a.model) }),
	},
});

/** Modèle dans une phrase ; la prévisualisation (NodeView) vient avec les services serveur (L2c). */
const SpipModel = Node.create({
	name: 'spipModel',
	group: 'inline',
	inline: true,
	atom: true,
	selectable: true,
	addAttributes: modelAttributes,
	// sans source valide : pas un modèle, ProseMirror garde le texte
	parseHTML: () => [{ tag: 'span[data-tts-model]', getAttrs: (el) => (lireModeleHtml(el) ? {} : false) }],
	renderHTML: ({ node, HTMLAttributes }) => ['span', { ...HTMLAttributes, ...ariaModele(node.attrs.model), class: 'tts-model' }, node.attrs.model?.source ?? ''],
});

/** Modèle seul dans son paragraphe. */
const SpipModelBlock = Node.create({
	name: 'spipModelBlock',
	group: 'block',
	atom: true,
	selectable: true,
	draggable: true,
	addAttributes: modelAttributes,
	parseHTML: () => [{ tag: 'div[data-tts-model]', getAttrs: (el) => (lireModeleHtml(el) ? {} : false) }],
	renderHTML: ({ node, HTMLAttributes }) => ['div', { ...HTMLAttributes, ...ariaModele(node.attrs.model), class: 'tts-model tts-model-block' }, node.attrs.model?.source ?? ''],
});

/** Attribut JSON transporté dans le HTML (copier-coller interne). */
const jsonAttr = (name, dataAttr, fallback) => ({
	[name]: {
		default: fallback,
		parseHTML: (el) => {
			try {
				return JSON.parse(el.getAttribute(dataAttr)) ?? fallback;
			} catch {
				return fallback;
			}
		},
		renderHTML: (a) => ({ [dataAttr]: JSON.stringify(a[name] ?? fallback) }),
	},
});

/** Attribut lang d'une partie de multi (null : partie sans langue). */
const langAttr = () => ({
	lang: {
		default: null,
		parseHTML: (el) => el.getAttribute('data-tts-lang'),
		renderHTML: (a) => (a.lang == null ? {} : { 'data-tts-lang': a.lang }),
	},
});

/**
 * Multi dans une phrase (spec 05 §5) : atome, une partie par langue ; affiché dans la langue de
 * l'interface, les autres en infobulle. Édité dans un popover (lot L4.2).
 */
const SpipMultiInline = Node.create({
	name: 'spipMultiInline',
	group: 'inline',
	inline: true,
	atom: true,
	selectable: true,
	addAttributes: () => ({ ...jsonAttr('parts', 'data-tts-multi', []), spipSrc: hidden(), spipHash: hidden() }),
	parseHTML: () => [{ tag: 'span[data-tts-multi]' }],
	// langue affichée : décorations de SpipLangues (sélecteur de la barre)
	addNodeView: () => multiView(),
	renderHTML: ({ node, HTMLAttributes }) => {
		const parts = node.attrs.parts ?? [];
		const affichee = partieAffichee(parts);
		const title = parts.map((p) => `${p.lang ?? '*'} : ${apercu(p.content)}`).join(' · ');
		// texte entier (copier-coller vers l'extérieur) ; la limite d'apercu vaut pour l'infobulle
		return ['span', { ...HTMLAttributes, class: 'tts-multi', title, 'data-tts-lang': affichee?.lang ?? '' }, apercu(affichee?.content ?? [], Infinity)];
	},
});

/** Partie d'un multi bloc : des paragraphes, et sa langue en badge. */
const SpipLangBlock = Node.create({
	name: 'spipLangBlock',
	content: 'paragraph+',
	defining: true,
	addAttributes: langAttr,
	parseHTML: () => [{ tag: 'div[data-tts-lang-block]' }],
	renderHTML: ({ HTMLAttributes }) => ['div', { ...HTMLAttributes, class: 'tts-lang', 'data-tts-lang-block': '' }, 0],
});

/** Multi sur plusieurs paragraphes : ses parties empilées. */
const SpipMultiBlock = Node.create({
	name: 'spipMultiBlock',
	group: 'block',
	content: 'spipLangBlock+',
	defining: true,
	parseHTML: () => [{ tag: 'div[data-tts-multi-block]' }],
	renderHTML: () => ['div', { class: 'tts-multi-block', 'data-tts-multi-block': '' }, 0],
});

/**
 * Idiome <:module:cle:> : chaîne de langue de SPIP, affichée par son raccourci ; avec les services,
 * par sa traduction (NodeView), le raccourci en infobulle.
 */
const SpipIdiome = Node.create({
	name: 'spipIdiome',
	group: 'inline',
	inline: true,
	atom: true,
	selectable: true,
	addAttributes: () => ({
		module: { default: null, parseHTML: (el) => el.getAttribute('data-tts-module'), renderHTML: (a) => (a.module ? { 'data-tts-module': a.module } : {}) },
		cle: { default: '', parseHTML: (el) => el.getAttribute('data-tts-idiome') ?? '', renderHTML: (a) => ({ 'data-tts-idiome': a.cle }) },
	}),
	parseHTML: () => [{ tag: 'code[data-tts-idiome]', priority: 60 }],
	renderHTML: ({ node, HTMLAttributes }) => ['code', { ...HTMLAttributes, class: 'tts-idiome' }, serializeIdiome(node.attrs)],
});


/** Note sélectionnée (NodeSelection), ou null. */
export function noteSelectionnee(state) {
	const { selection } = state;
	return selection instanceof NodeSelection && selection.node.type.name === 'spipNote' ? selection : null;
}

const clefLangues = new PluginKey('spipLangues');

/** Langues citées par les multis d'un document, dans l'ordre d'apparition. */
export function languesDuDocument(doc) {
	const langues = new Set();
	doc.descendants((node) => {
		if (node.type.name === 'spipMultiInline') (node.attrs.parts ?? []).forEach((p) => p.lang && langues.add(p.lang));
		if (node.type.name === 'spipLangBlock' && node.attrs.lang) langues.add(node.attrs.lang);
	});
	return [...langues];
}

/** Le document contient-il un multi (inline ou bloc) ? */
export function aDesMultis(doc) {
	let trouve = false;
	doc.descendants((node) => {
		if (trouve) return false;
		if (node.type.name === 'spipMultiInline' || node.type.name === 'spipMultiBlock') trouve = true;
		return !trouve;
	});
	return trouve;
}

/** Langue de l'interface : langue affichée par les multis au départ. */
const langueInitiale = () => globalThis.document?.documentElement?.lang ?? '';

/** Langue affichée par les multis (sélecteur de la barre), la langue de l'interface par défaut. */
export const langueAffichee = (state) => clefLangues.getState(state)?.langue ?? '';

/**
 * Langue affichée par les multis (spec 05 §5, à la place des onglets) : un multi en ligne montre sa
 * partie de cette langue ; dans un multi bloc, les autres parties sont estompées. Décorations
 * recalculées quand le document ou la langue change.
 */
const SpipLangues = Extension.create({
	name: 'spipLangues',
	addCommands: () => ({
		setLangueAffichee: (langue) => ({ tr, dispatch }) => {
			if (dispatch) tr.setMeta(clefLangues, langue);
			return true;
		},
	}),
	addProseMirrorPlugins() {
		const decorer = (doc, langue) => {
			const decorations = [];
			doc.descendants((node, pos) => {
				if (node.type.name === 'spipMultiInline') {
					decorations.push(Decoration.node(pos, pos + node.nodeSize, {}, { langue }));
				} else if (node.type.name === 'spipMultiBlock') {
					const parts = [];
					node.forEach((part, offset) => parts.push({ lang: part.attrs.lang, pos: pos + 1 + offset, size: part.nodeSize }));
					const montree = partieAffichee(parts, langue);
					for (const p of parts) {
						if (p !== montree) decorations.push(Decoration.node(p.pos, p.pos + p.size, { class: 'tts-lang--autre' }));
					}
					return false;
				}
			});
			return DecorationSet.create(doc, decorations);
		};
		return [new Plugin({
			key: clefLangues,
			state: {
				init: (_, { doc }) => {
					const langue = langueInitiale();
					return { langue, decorations: decorer(doc, langue) };
				},
				apply: (tr, valeur) => {
					const langue = tr.getMeta(clefLangues) ?? valeur.langue;
					if (!tr.docChanged && langue === valeur.langue) return valeur;
					return { langue, decorations: decorer(tr.doc, langue) };
				},
			},
			props: { decorations: (state) => clefLangues.getState(state).decorations },
		})];
	},
});

/**
 * Note [[…]] (spec 05 §1) : appel de note, contenu en attribut (document JSON avec sa carte de
 * segments). Le numéro n'est pas stocké : SpipNoteNumbers le calcule.
 */
const SpipNote = Node.create({
	name: 'spipNote',
	group: 'inline',
	inline: true,
	atom: true,
	selectable: true,
	addOptions: () => ({ ui: null }),
	addAttributes: () => ({
		// null : numérotée automatiquement ; '' : sans appel
		name: {
			default: null,
			parseHTML: (el) => el.getAttribute('data-tts-note-name'),
			renderHTML: (a) => (a.name == null ? {} : { 'data-tts-note-name': a.name }),
		},
		content: {
			default: null,
			parseHTML: (el) => {
				try {
					return JSON.parse(el.getAttribute('data-tts-note'));
				} catch {
					return null;
				}
			},
			renderHTML: (a) => ({ 'data-tts-note': JSON.stringify(a.content ?? []) }),
		},
		spipLead: hidden(),
		spipTrail: hidden(),
	}),
	// avant la mark exposant, qui lit aussi <sup>
	parseHTML: () => [{ tag: 'sup[data-tts-note]', priority: 60 }],
	// role note : l'aria-label posé par la numérotation (« Note 2 : … ») est annoncé (spec 06 §7)
	renderHTML: ({ node, HTMLAttributes }) => ['sup', { ...HTMLAttributes, class: 'tts-note', role: 'note', title: apercu(node.attrs.content) }],
	addCommands() {
		return {
			/** Note au curseur ; sans contenu, ouvre le popover de note (spec 05 §1). */
			insertSpipNote: ({ name = null, content = null } = {}) => ({ commands }) => {
				if (content?.length) return commands.insertContent({ type: this.name, attrs: { name, content } });
				// sans popover (pas d'interface, ou note non modifiable) : rien n'est fait
				return Boolean(this.options.ui?.editNote?.(null));
			},
			/** Nom et contenu de la note sélectionnée ; ses blancs d'origine (spipLead, spipTrail) restent. */
			updateSpipNote: ({ name = null, content }) => ({ state, tr, dispatch }) => {
				const note = noteSelectionnee(state);
				if (!note) return false;
				if (dispatch) tr.setNodeMarkup(note.from, undefined, { ...note.node.attrs, name, content });
				return true;
			},
			removeSpipNote: () => ({ state, tr, dispatch }) => {
				const note = noteSelectionnee(state);
				if (!note) return false;
				if (dispatch) tr.delete(note.from, note.to);
				return true;
			},
		};
	},
});

/**
 * Notes du document dans l'ordre, numérotées comme SPIP : seules les notes automatiques sont
 * comptées, une note nommée porte son nom, une note sans appel n'a pas de libellé. Un multi ne rend
 * qu'une langue : seules comptent les notes de sa partie affichée (en ligne : dans ses attributs,
 * pos est alors celle du multi).
 *
 * @param {import('@tiptap/pm/model').Node} doc
 * @param {string} langue  langue affichée (langueAffichee)
 * @returns {{ pos: number, attrs: { name: ?string, content: object[] }, multi: boolean, label: string, aria: string }[]}
 */
export function notesDuDocument(doc, langue) {
	const notes = [];
	let n = 0;
	const noter = (pos, attrs, multi) => {
		const { name } = attrs;
		const label = name == null ? String(++n) : name;
		const aria = `${name === '' ? libelle('note_aria_sans_appel') : `${libelle('note')} ${label}`} : ${apercu(attrs.content)}`;
		notes.push({ pos, attrs, multi, label, aria });
	};
	doc.descendants((node, pos) => {
		const type = node.type.name;
		if (type === 'spipNote') noter(pos, node.attrs, false);
		else if (type === 'spipMultiInline') {
			const partie = partieAffichee(node.attrs.parts ?? [], langue);
			(partie?.content ?? []).filter((c) => c.type === 'spipNote').forEach((c) => noter(pos, c.attrs ?? {}, true));
		} else if (type === 'spipMultiBlock') {
			const parts = [];
			node.forEach((part, offset) => parts.push({ lang: part.attrs.lang, part, pos: pos + 1 + offset }));
			const montree = partieAffichee(parts, langue);
			montree?.part.descendants((d, p) => {
				if (d.type.name === 'spipNote') noter(montree.pos + 1 + p, d.attrs, false);
			});
			return false;
		}
	});
	return notes;
}

/**
 * Numéros des appels de note, recalculés quand le document ou la langue affichée change
 * (décorations). Un multi en ligne reçoit les libellés des notes de sa partie affichée (spec.notes).
 */
const SpipNoteNumbers = Extension.create({
	name: 'spipNoteNumbers',
	addProseMirrorPlugins() {
		const key = new PluginKey('spipNoteNumbers');
		const numeroter = (doc, langue) => {
			const notes = notesDuDocument(doc, langue);
			const decorations = notes.filter((note) => !note.multi).map(({ pos, label, aria }) =>
				Decoration.node(pos, pos + doc.nodeAt(pos).nodeSize, { 'data-tts-label': label, 'aria-label': aria }));
			const multis = new Map();
			for (const note of notes.filter((nt) => nt.multi)) multis.set(note.pos, [...(multis.get(note.pos) ?? []), note.label]);
			for (const [pos, labels] of multis) decorations.push(Decoration.node(pos, pos + doc.nodeAt(pos).nodeSize, {}, { notes: labels }));
			return { langue, set: DecorationSet.create(doc, decorations) };
		};
		return [new Plugin({
			key,
			state: {
				init: (_, { doc }) => numeroter(doc, langueInitiale()),
				// même langue que SpipLangues (l'ordre des états des plugins n'est pas garanti)
				apply: (tr, valeur) => {
					const langue = tr.getMeta(clefLangues) ?? valeur.langue;
					return tr.docChanged || langue !== valeur.langue ? numeroter(tr.doc, langue) : valeur;
				},
			},
			props: { decorations: (state) => key.getState(state).set },
		})];
	},
});

/** Atomes dont un clic ou Entrée ouvre le popover : action de l'interface (nœuds bruts : leur source). */
const POPOVERS = { spipNote: 'editNote', spipMultiInline: 'editMulti', spipIdiome: 'editIdiome', spipRawInline: 'editRaw', spipRaw: 'editRaw' };

/** Raccourcis de l'interface et bouton de barre auquel chacun appartient. */
const RACCOURCIS_UI = [['Mod-k', 'openLink', 'lien'], ['Mod-Alt-n', 'editNote', 'note'], ['Mod-Alt-g', 'openGlossary', 'glossaire'], ['Mod-Alt-m', 'editModel', 'modele']];

/**
 * Raccourcis clavier de l'interface (spec 06 §6). desactives : boutons désactivés de l'espace, dont
 * le raccourci et la règle de saisie sont retirés.
 */
const SpipUi = Extension.create({
	name: 'spipUi',
	addOptions: () => ({ ui: null, desactives: new Set() }),
	addKeyboardShortcuts() {
		// une touche n'est consommée que si le popover s'ouvre
		const ouvrir = (action) => () => Boolean(this.options.ui?.[action]?.(null));
		return {
			...Object.fromEntries(RACCOURCIS_UI.filter(([, , bouton]) => !this.options.desactives.has(bouton))
				.map(([touche, action]) => [touche, ouvrir(action)])),
			// Entrée sur un atome sélectionné (note, multi, idiome) : son popover (spec 05 §1, §5)
			Enter: ({ editor }) => {
				const { selection } = editor.state;
				const action = selection instanceof NodeSelection && POPOVERS[selection.node.type.name];
				return Boolean(action && this.options.ui?.[action]?.(selection.from));
			},
		};
	},
	// clic sur un atome (note, multi, idiome) : son popover
	addProseMirrorPlugins() {
		const ui = () => this.options.ui;
		return [new Plugin({
			key: new PluginKey('spipUiClic'),
			props: {
				handleClickOn: (view, pos, node, nodePos, event, direct) => {
					const action = direct && POPOVERS[node.type.name];
					return Boolean(action && ui()?.[action]?.(nodePos));
				},
			},
		})];
	},
	// [[ tapé : ouvre une note vide (spec 05 §1), sans laisser les crochets
	addInputRules() {
		if (this.options.desactives.has('note')) return [];
		return [new InputRule({
			find: /\[\[$/,
			handler: ({ state, range }) => {
				if (!this.options.ui?.editNote) return null;
				state.tr.delete(range.from, range.to);
				// le popover s'ouvre une fois la transaction appliquée
				queueMicrotask(() => this.options.ui.editNote(null));
			},
		})];
	},
});

/**
 * Extensions du cœur, marks dans l'ordre canonique de src/spip/json.js (MARK_ORDER) : le
 * schéma range les marks d'un texte dans l'ordre de déclaration.
 *
 * @param {{ headingLevels?: number[], ui?: { previews?, titles?, editModel?, openLink? } | null,
 *           tierces?: import('@tiptap/core').AnyExtension[], markdown?: boolean, citations?: boolean,
 *           desactives?: Set<string> }} options
 *        ui : interface de l'instance ; avec `previews` et `titles` (services serveur présents), les
 *        modèles sont prévisualisés et les liens sans texte affichent leur titre ; tierces :
 *        extensions des plugins (spec 07), ajoutées à la fin ou à la place de l'extension du cœur
 *        de même nom ; markdown : blocs <md> lus (plugin Markdown actif, configuration du serveur) ;
 *        citations : citations courtes <quote> lues (plugin citations_bb actif, configuration du
 *        serveur) ; desactives : boutons désactivés de l'espace (src/editor/boutons.js), dont les
 *        déclencheurs sont retirés sans changer le schéma
 */
export function coreExtensions({ headingLevels = [2, 3, 4, 5, 6], ui = null, tierces = [], markdown = Boolean(config().markdown), citations = Boolean(config().citations), desactives = new Set() } = {}) {
	const sans = extensionsSansDeclencheurs(desactives);
	const coeur = extensionsDuCoeur({ headingLevels, ui, markdown, citations, desactives })
		.map((e) => (sans.has(e.name) ? sansDeclencheurs(e) : e));
	return retenirFournisseurs(avecTierces(coeur, tierces), { duCoeur: new Set(coeur) });
}

/**
 * Une extension tierce remplace l'extension du cœur de même nom (comme une règle nommée de
 * TextWheel), avec un avertissement ; les autres s'ajoutent à la fin, après les marks du cœur.
 */
function avecTierces(extensions, tierces) {
	const ajoutees = [];
	const resultat = [...extensions];
	for (const tierce of tierces) {
		const i = resultat.findIndex((e) => e.name === tierce.name);
		if (i >= 0) {
			console.warn(`tiptap_spip : l'extension « ${tierce.name} » du cœur est remplacée par une extension tierce`);
			resultat[i] = tierce;
		} else {
			ajoutees.push(tierce);
		}
	}
	return [...resultat, ...ajoutees];
}

function extensionsDuCoeur({ headingLevels, ui, markdown, citations, desactives }) {
	const withView = (node, view, enabled) => (enabled ? node.extend({ addNodeView: () => view(ui) }) : node);
	return [
		SpipDocument,
		Paragraph,
		Text,
		SpipHeading.configure({ levels: headingLevels, HTMLAttributes: { class: 'spip' } }),
		Blockquote.configure({ HTMLAttributes: { class: 'spip' } }),
		BulletList.configure({ HTMLAttributes: { class: 'spip' } }),
		SpipOrderedList.configure({ HTMLAttributes: { class: 'spip' } }),
		SpipListItem,
		ListKeymap,
		HorizontalRule.configure({ HTMLAttributes: { class: 'spip' } }),
		SpipHardBreak,
		SpipCodeBlock.configure({ HTMLAttributes: { class: 'spip_code spip_code_block' } }),
		SpipTable.configure({ resizable: false, HTMLAttributes: { class: 'table spip' } }),
		TableRow,
		SpipTableHeader,
		SpipTableCell,
		SpipPoesie,
		SpipAlign,
		SpipCadre,
		SpipHtml,
		SpipMath,
		markdown ? SpipMarkdownLu : SpipMarkdownEcrit,
		SpipRaw,
		SpipRawInline,
		withView(SpipLinkAuto, linkAutoView, Boolean(ui?.titles)),
		SpipAnchor,
		SpipNote.configure({ ui }),
		SpipNoteNumbers,
		SpipMultiInline,
		SpipMultiBlock,
		SpipLangBlock,
		withView(SpipIdiome, idiomeView, Boolean(ui?.idiomes)),
		SpipLangues,
		withView(SpipModel, modelView, Boolean(ui?.previews)),
		withView(SpipModelBlock, modelView, Boolean(ui?.previews)),
		// marks : ordre canonique de MARK_ORDER ; citation en tête, une seule enveloppe <q>
		citations ? SpipQuoteLu : SpipQuote,
		SpipLink,
		Bold,
		Italic,
		Strike,
		Superscript,
		Subscript,
		SpipAbbr,
		SpipGlossary,
		SpipCode.configure({ HTMLAttributes: { class: 'spip_code spip_code_inline' } }),
		SegmentMap,
		Dropcursor,
		Gapcursor,
		UndoRedo,
		SpipEdition,
		SpipAnomalies,
		SpipUi.configure({ ui, desactives }),
		// suggestion « : » : absente avec le bouton emoji désactivé
		...(desactives.has('emoji') ? [] : [creerFournisseurEmoji({ ui })]),
		SpipPasteImage.configure({ ui }),
		// collage sûr des notes et des multis (spec durcissement, O2)
		SpipCollageSur,
		// glisser limité à ce que le modèle sait déplacer (suivi S10)
		SpipGlisserInterne,
	];
}

/** Blocs qu'une note peut contenir (spec 03 §5, src/spip/notes.js). */
const NoteDocument = SpipDocument.extend({ content: '(paragraph | bulletList | orderedList | spipModelBlock)+' });

/**
 * Schéma du sous-éditeur d'une note (spec 05 §1) : celui de l'éditeur, sans notes, avec seulement
 * les blocs permis dans une note.
 *
 * @param {{ ui?: object | null, tierces?: object[], desactives?: Set<string> }} options  ui : interface
 *        du sous-éditeur (lien, glossaire…) ; tierces : extensions tierces de l'éditeur ; desactives :
 *        boutons désactivés de l'éditeur parent
 */
export function noteExtensions({ ui = null, tierces = [], desactives } = {}) {
	return coreExtensions({ ui, tierces, desactives })
		.filter((e) => !['spipNote', 'spipNoteNumbers'].includes(e.name))
		.map((e) => (e.name === 'doc' ? NoteDocument : e));
}

/** Une partie de multi en ligne : un seul paragraphe. */
const PartieDocument = SpipDocument.extend({ content: 'paragraph' });

/**
 * Schéma du sous-éditeur d'une partie de multi en ligne (spec 05 §5) : celui de l'éditeur, sans
 * multi en ligne (pas de multi dans un multi), avec un seul paragraphe (les blocs, multi bloc
 * compris, restent déclarés mais inaccessibles).
 *
 * @param {{ ui?: object | null, tierces?: object[], desactives?: Set<string> }} options  ui : interface
 *        du sous-éditeur (lien, glossaire…) ; tierces : extensions tierces de l'éditeur ; desactives :
 *        boutons désactivés de l'éditeur parent
 */
export function partieExtensions({ ui = null, tierces = [], desactives } = {}) {
	return coreExtensions({ ui, tierces, desactives })
		.filter((e) => e.name !== 'spipMultiInline')
		.map((e) => (e.name === 'doc' ? PartieDocument : e));
}
