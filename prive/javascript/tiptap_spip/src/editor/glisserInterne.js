import { Extension } from '@tiptap/core';
import { NodeSelection, Plugin, PluginKey } from '@tiptap/pm/state';

/**
 * Glisser commencé dans une vue de l'éditeur (suivi S10, décision de Gilles) : seul ce que le modèle
 * ProseMirror sait déplacer peut glisser, c'est-à-dire la sélection quand le glisser part de
 * l'intérieur, ou un nœud déclaré draggable (modèle en bloc). Le reste est un glisser natif du
 * navigateur (image ou lien d'un aperçu, lien du texte, modèle en ligne) : annulé, car ProseMirror
 * y glisserait la sélection courante et le navigateur y ajoute des fichiers (Files, dans Chromium et
 * WebKit). Même règle que le gestionnaire dragstart de ProseMirror, sauf pour un nœud non draggable
 * sélectionné, que ProseMirror rend draggable dans le DOM.
 */
export function glisserPermis(view, event) {
	const point = view.posAtCoords({ left: event.clientX, top: event.clientY });
	if (!point) return false;
	const { selection } = view.state;
	const fin = selection instanceof NodeSelection ? selection.to - 1 : selection.to;
	if (!selection.empty && point.pos >= selection.from && point.pos <= fin) {
		return !(selection instanceof NodeSelection) || Boolean(selection.node.type.spec.draggable);
	}
	const noeud = point.inside >= 0 ? view.state.doc.nodeAt(point.inside) : null;
	return Boolean(noeud?.type.spec.draggable);
}

export const SpipGlisserInterne = Extension.create({
	name: 'spipGlisserInterne',
	addProseMirrorPlugins() {
		return [new Plugin({
			key: new PluginKey('spipGlisserInterne'),
			props: {
				handleDOMEvents: {
					dragstart: (view, event) => {
						if (glisserPermis(view, event)) return false;
						event.preventDefault();
						return true;
					},
				},
			},
		})];
	},
});
