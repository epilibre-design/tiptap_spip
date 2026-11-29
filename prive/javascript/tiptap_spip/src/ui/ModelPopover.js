import { NodeSelection } from '@tiptap/pm/state';
import { parseModel } from '../spip/models.js';
import { label } from './labels.js';
import { Popover } from './popover.js';

/**
 * Pose un modèle : remplace celui qui est à `pos`, sinon l'insère, en bloc si le paragraphe courant
 * est vide, en ligne ailleurs. Partagé par la saisie brute et le catalogue des modèles.
 */
export function poserModele(editor, model, pos = null) {
	if (pos !== null) {
		editor.chain().focus().command(({ tr }) => {
			tr.setNodeMarkup(pos, undefined, { model });
			return true;
		}).run();
		return;
	}
	const { $from } = editor.state.selection;
	// en bloc si le schéma le permet : pas dans une partie de multi, réduite à un paragraphe
	const paragrapheVide = $from.parent.type.name === 'paragraph' && $from.parent.content.size === 0 && $from.depth === 1
		&& $from.node(0).canReplaceWith($from.index(0), $from.indexAfter(0), editor.schema.nodes.spipModelBlock);
	if (paragrapheVide) {
		editor.chain().focus().command(({ tr }) => {
			tr.replaceWith($from.before(), $from.after(), editor.schema.nodes.spipModelBlock.create({ model }));
			return true;
		}).run();
	} else {
		editor.chain().focus().insertContent({ type: 'spipModel', attrs: { model } }).run();
	}
}

/**
 * Raccourci d'un modèle, saisi ou modifié tel quel (spec 05 §3, cas sans formulaire YAML), validé
 * par le parseur. Modèle sélectionné (ou à `pos`) : modification ; sinon insertion, en bloc si le
 * paragraphe courant est vide.
 */
export function openModelPopover({ editor, wrapper, parent }, pos = null) {
	if (pos !== null) editor.commands.setNodeSelection(pos);
	const { selection } = editor.state;
	const courant = selection instanceof NodeSelection && /^spipModel(Block)?$/.test(selection.node.type.name) ? selection : null;

	const popover = new Popover({ editor, wrapper, parent, titre: label('modele'), className: 'tts-popover--modele', onSubmit: () => appliquer() });
	// zone de texte : un raccourci peut s'écrire sur plusieurs lignes, un paramètre par ligne (ticket #15)
	const raccourci = popover.textarea(label('modele_raccourci'), { value: courant?.node.attrs.model?.source ?? '', name: 'raccourci', rows: 5 });

	const appliquer = () => {
		const model = parseModel(raccourci.value.trim());
		if (!model) {
			popover.error(label('modele_invalide'));
			return false;
		}
		poserModele(editor, model, courant?.from ?? null);
		return true;
	};

	popover.button(label('appliquer'), null, { submit: true, name: 'appliquer' });
	popover.button(label('annuler'), () => {}, { name: 'annuler' });
	popover.open(raccourci);
	return popover;
}
