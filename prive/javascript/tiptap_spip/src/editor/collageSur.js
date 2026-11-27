import { Extension } from '@tiptap/core';
import { Fragment, Slice } from '@tiptap/pm/model';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import { parseModel } from '../spip/models.js';

/**
 * Lecture sûre des contenus venus du HTML (spec durcissement de l'éditeur, O2) : un modèle est
 * reconstruit depuis sa source, et un contenu imbriqué (note, multi) n'obtient pas plus que le HTML
 * de premier niveau, où les attributs rendered: false des extensions SPIP ne sont jamais lus
 * (hidden(), extensions.js).
 */

const MODELES = new Set(['spipModel', 'spipModelBlock']);

/** @returns {ReturnType<typeof parseModel>} null si `valeur` n'a pas de source valide */
export function reconstruireModele(valeur) {
	return valeur && typeof valeur === 'object' && typeof valeur.source === 'string' ? parseModel(valeur.source) : null;
}

/** Modèle porté par data-tts-model, reconstruit depuis sa source ; null si absent ou invalide. */
export function lireModeleHtml(element) {
	try {
		return reconstruireModele(JSON.parse(element.getAttribute('data-tts-model')));
	} catch {
		return null;
	}
}

/**
 * @param {{ type: string, name: string, attribute: { rendered?: boolean } }[]} attributs  ceux de
 *        editor.extensionManager.attributes
 * @returns {Map<string, Set<string>>} type → attributs rendered: false
 */
export function techniquesDe(attributs) {
	const techniques = new Map();
	for (const { type, name, attribute } of attributs) {
		if (attribute?.rendered !== false) continue;
		if (!techniques.has(type)) techniques.set(type, new Set());
		techniques.get(type).add(name);
	}
	return techniques;
}

function sansTechniques(type, attrs, techniques) {
	const propres = { ...(attrs ?? {}) };
	for (const nom of techniques.get(type) ?? []) delete propres[nom];
	return propres;
}

/** Remplaçant d'un modèle sans source valide : sa source en texte, ou rien. */
function texteDuModele(type, model) {
	const source = typeof model?.source === 'string' ? model.source : '';
	if (!source) return [];
	const texte = { type: 'text', text: source };
	return type === 'spipModel' ? [texte] : [{ type: 'paragraph', content: [texte] }];
}

function assainirNoeud(noeud, techniques) {
	if (!noeud || typeof noeud !== 'object' || typeof noeud.type !== 'string') return [];
	const attrs = sansTechniques(noeud.type, noeud.attrs, techniques);
	if (MODELES.has(noeud.type)) {
		const model = reconstruireModele(attrs.model);
		return model ? [{ ...noeud, attrs: { ...attrs, model } }] : texteDuModele(noeud.type, attrs.model);
	}
	if (noeud.type === 'spipNote') attrs.content = assainirContenu(attrs.content, techniques);
	if (noeud.type === 'spipMultiInline') attrs.parts = assainirParties(attrs.parts, techniques);
	const propre = { ...noeud };
	if (noeud.attrs !== undefined || Object.keys(attrs).length) propre.attrs = attrs;
	if (Array.isArray(noeud.content)) propre.content = assainirContenu(noeud.content, techniques);
	if (Array.isArray(noeud.marks)) propre.marks = noeud.marks.map((m) => ({ ...m, attrs: sansTechniques(m.type, m.attrs, techniques) }));
	return [propre];
}

/** @returns {object[]} nœuds JSON assainis ; [] si `contenu` n'est pas une liste */
export function assainirContenu(contenu, techniques) {
	return Array.isArray(contenu) ? contenu.flatMap((noeud) => assainirNoeud(noeud, techniques)) : [];
}

/** Parties d'un multi en ligne : { lang, content }. */
export function assainirParties(parties, techniques) {
	if (!Array.isArray(parties)) return [];
	return parties
		.filter((partie) => partie && typeof partie === 'object')
		.map((partie) => ({ ...partie, content: assainirContenu(partie.content, techniques) }));
}

export const cleCollageSur = new PluginKey('spipCollageSur');

/** Nœuds de la tranche : contenus JSON des notes et des multis assainis, le reste inchangé. */
function assainirFragment(fragment, techniques) {
	const enfants = [];
	fragment.forEach((noeud) => {
		let { attrs } = noeud;
		if (noeud.type.name === 'spipNote') attrs = { ...attrs, content: assainirContenu(attrs.content, techniques) };
		else if (noeud.type.name === 'spipMultiInline') attrs = { ...attrs, parts: assainirParties(attrs.parts, techniques) };
		if (attrs === noeud.attrs && !noeud.content.size) enfants.push(noeud);
		else enfants.push(noeud.type.create(attrs, assainirFragment(noeud.content, techniques), noeud.marks));
	});
	return Fragment.from(enfants);
}

/**
 * Collage, dépôt de HTML et glisser depuis un sous-éditeur (transformPasted) : les contenus JSON des
 * notes et des multis échappent au parseHTML de leurs nœuds. Un glisser interne à la même vue
 * (view.dragging) vient du document lui-même : laissé intact.
 */
export const SpipCollageSur = Extension.create({
	name: 'spipCollageSur',
	addProseMirrorPlugins() {
		const { editor } = this;
		let techniques = null;
		return [new Plugin({
			key: cleCollageSur,
			props: {
				transformPasted: (slice, view) => {
					if (view.dragging) return slice;
					techniques ??= techniquesDe(editor.extensionManager.attributes);
					return new Slice(assainirFragment(slice.content, techniques), slice.openStart, slice.openEnd);
				},
			},
		})];
	},
});
