import { Plugin, PluginKey } from '@tiptap/pm/state';
import { CITATION, sautsVisibles } from '../spip/citations.js';
import { avecRegles } from '../spip/regles.js';
import { serializeInline } from '../spip/serialize.js';
import { label } from '../ui/labels.js';

/**
 * Le plugin citations_bb ne convertit une citation courte que sur une ligne (src/spip/citations.js).
 * Ces fonctions repèrent les contenus qui la couperaient, pour les refuser dans l'éditeur.
 */

/**
 * L'écriture SPIP de ces nœuds en ligne (JSON) compte-t-elle un saut de ligne visible pour le
 * plugin ? Les sauts de ligne (hardBreak) n'en font pas : ils s'écrivent <br /> dans une citation.
 */
export function ecritureMultiligne(nodes, regles = []) {
	// la citation retirée, les autres marks gardées : un code en backticks peut contenir un saut de
	// ligne, que SPIP met de côté
	const sans = nodes.filter((n) => n.type !== 'hardBreak').map(({ marks = [], ...n }) => {
		const autres = marks.filter((m) => m.type !== CITATION);
		return autres.length ? { ...n, marks: autres } : n;
	});
	let ecrit;
	try {
		ecrit = avecRegles(regles, () => serializeInline(sans));
	} catch {
		return false;
	}
	return sautsVisibles(ecrit).length > 0;
}

export const porteCitation = (n) => Boolean(n?.marks.some((m) => m.type.name === CITATION));

/** Suites de nœuds sous une citation courte dont l'écriture serait multiligne. */
export function citationsCassees(doc, regles = []) {
	let n = 0;
	doc.descendants((bloc) => {
		if (!bloc.isTextblock) return true;
		let suite = [];
		const finir = () => {
			if (suite.length && ecritureMultiligne(suite, regles)) n++;
			suite = [];
		};
		bloc.forEach((enfant) => (porteCitation(enfant) ? suite.push(enfant.toJSON()) : finir()));
		finir();
		return false;
	});
	return n;
}

/** [from, to] est-il à l'intérieur d'une citation courte (nœuds voisins cités des deux côtés) ? */
export function citationAutour(state, from, to) {
	return porteCitation(state.doc.resolve(from).nodeBefore) && porteCitation(state.doc.resolve(to).nodeAfter);
}

/** Remplacement de tout le document (chargement, API) : écrit tel quel, jamais refusé. */
const remplaceTout = (tr, avant) => tr.steps.some((s) => s.from === 0 && s.to === avant.content.size);

/**
 * Refus d'une modification qui rendrait une citation courte multiligne (note, modèle, fragment
 * brut, collage) : événement refus de l'éditeur, affiché par la barre d'état.
 */
export const refusCitations = (editor) => new Plugin({
	key: new PluginKey('spipCitationsUneLigne'),
	filterTransaction: (tr, state) => {
		if (!tr.docChanged || remplaceTout(tr, state.doc)) return true;
		const regles = editor.tiptapSpip?.regles ?? [];
		if (citationsCassees(tr.doc, regles) <= citationsCassees(state.doc, regles)) return true;
		editor.emit('refus', { message: label('citation_multiligne') });
		return false;
	},
});
