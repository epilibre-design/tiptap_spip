import { config } from '../config.js';

/**
 * Boutons de la barre désactivables par espace (spec boutons configurables, 2026-11-28) : espace
 * privé, site public, forums. Le réglage façonne l'interface (bouton, raccourcis, règles de saisie
 * et de collage, suggestion emoji), jamais le contenu : le parseur et le sérialiseur ne changent pas.
 */

/** Boutons jamais retirés, par espace (miroir de TIPTAP_SPIP_BOUTONS_FIXES côté PHP). */
export const BOUTONS_FIXES = Object.freeze({
	prive: Object.freeze(['gras', 'italique', 'source']),
	public: Object.freeze(['gras', 'italique']),
	forum: Object.freeze(['gras', 'italique']),
});

/**
 * Extensions dont les déclencheurs (règles de saisie et de collage, raccourcis Mod-…) appartiennent à
 * un bouton : retirés quand le bouton est désactivé. Les raccourcis et la règle `[[` de spipUi
 * (lien, note, glossaire, modèle) sont filtrés par spipUi elle-même.
 */
export const EXTENSIONS_PAR_BOUTON = Object.freeze({
	titre: ['heading'],
	liste: ['bulletList', 'orderedList'],
	citation: ['blockquote'],
	cadre: ['codeBlock'],
	barre: ['strike'],
	exposant: ['superscript'],
	indice: ['subscript'],
	code: ['code'],
	glossaire: ['spipGlossary'],
});

/**
 * Boutons désactivés d'un espace, d'après la configuration du serveur (boutonsDesactives), sans les
 * boutons fixes de l'espace.
 *
 * @param {'prive'|'public'|'forum'} espace
 * @returns {Set<string>}
 */
export function boutonsDesactives(espace) {
	const liste = config().boutonsDesactives?.[espace];
	const fixes = BOUTONS_FIXES[espace] ?? BOUTONS_FIXES.public;
	return new Set((Array.isArray(liste) ? liste : []).filter((nom) => typeof nom === 'string' && !fixes.includes(nom)));
}

/** Nom du composant d'un élément de barre : chaîne, objet { composant, … }, ou null (séparateur). */
const nomComposant = (item) => (item === '|' ? null : typeof item === 'string' ? item : item?.composant ?? null);

/**
 * Barre sans ses composants désactivés ; séparateurs normalisés (ni en tête, ni en fin, ni deux à la
 * suite).
 *
 * @param {(string|object)[]} barre
 * @param {Set<string>} desactives
 * @returns {(string|object)[]}
 */
export function filtrerBarre(barre, desactives) {
	const resultat = [];
	for (const item of barre ?? []) {
		if (item === '|') {
			if (resultat.length && resultat.at(-1) !== '|') resultat.push(item);
		} else if (!desactives.has(nomComposant(item))) {
			resultat.push(item);
		}
	}
	if (resultat.at(-1) === '|') resultat.pop();
	return resultat;
}

/** Noms d'extensions dont les déclencheurs sont retirés pour ces boutons désactivés. */
export function extensionsSansDeclencheurs(desactives) {
	return new Set([...desactives].flatMap((bouton) => EXTENSIONS_PAR_BOUTON[bouton] ?? []));
}

/**
 * Extension sans ses règles de saisie et de collage ni ses raccourcis Mod-… ; ses autres touches
 * (Entrée, Retour arrière, flèches d'un bloc de code) et son schéma restent : le contenu existant se
 * modifie comme avant.
 *
 * @template {import('@tiptap/core').AnyExtension} E
 * @param {E} extension
 * @returns {E}
 */
export function sansDeclencheurs(extension) {
	return extension.extend({
		addInputRules: () => [],
		addPasteRules: () => [],
		addKeyboardShortcuts() {
			const parent = this.parent?.() ?? {};
			return Object.fromEntries(Object.entries(parent).filter(([touche]) => !touche.startsWith('Mod-')));
		},
	});
}
