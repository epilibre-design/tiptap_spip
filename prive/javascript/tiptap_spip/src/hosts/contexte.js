/**
 * Contexte serveur d'un textarea (objet, id, champ) pour les hôtes qui ne passent pas par
 * formulaire_fond (spec 02 §6, « Résolution du contexte serveur ») :
 * 1. attributs data-tts-objet, data-tts-id-objet, data-tts-champ posés par le squelette ;
 * 2. formulaire d'un crayon (plugin Crayons) : son nom « objet-champ-id » est dans le champ caché
 *    name_<clé>, le champ édité dans le name du textarea (content_<clé>_<champ>) ;
 * 3. sinon : mode sans objet, champ = name du textarea.
 *
 * @param {HTMLTextAreaElement} textarea
 * @returns {{ objet: string, id: number, champ: string }}
 */
export function contexte(textarea) {
	const { ttsObjet, ttsIdObjet, ttsChamp } = textarea.dataset;
	if (ttsObjet !== undefined) {
		return { objet: ttsObjet, id: Number(ttsIdObjet) || 0, champ: ttsChamp || textarea.name };
	}
	const form = textarea.form;
	if (form?.classList.contains('formulaire_crayon')) {
		for (const input of form.querySelectorAll('input.crayon-id')) {
			const cle = input.value;
			const prefixe = `content_${cle}_`;
			if (!textarea.name.startsWith(prefixe)) continue;
			const nom = form.querySelector(`input[name="name_${CSS.escape(cle)}"]`)?.value ?? '';
			const m = nom.match(/^([a-z_]+)-.*-(\d+)$/);
			if (m) return { objet: m[1], id: Number(m[2]), champ: textarea.name.slice(prefixe.length) };
		}
	}
	return { objet: '', id: 0, champ: textarea.name };
}

/** Formulaire d'insertion d'un modèle (plugin Insérer modèles) : son textarea est un paramètre du raccourci. */
export const FORMULAIRE_MODELE = '.formulaire_inserer_modeles';
export const dansFormulaireModele = (textarea) => Boolean(textarea.closest(FORMULAIRE_MODELE));

/**
 * Barre d'outils d'un textarea (spec 02 §6, « Barre d'outils par hôte ») : data-tts-toolbar, sinon
 * modele dans le formulaire d'un modèle, sinon classe du porte-plume (inserer_barre_edition,
 * inserer_barre_forum), sinon forum dans un formulaire de forum, edition pour les champs texte et
 * chapo, minimale pour les autres.
 *
 * @param {HTMLTextAreaElement} textarea
 * @returns {string}
 */
export function barreDuTextarea(textarea) {
	if (textarea.dataset.ttsToolbar) return textarea.dataset.ttsToolbar;
	// avant les classes du porte-plume (option inserer_barre d'une saisie) : leurs liens casseraient le raccourci
	if (dansFormulaireModele(textarea)) return 'modele';
	if (textarea.classList.contains('inserer_barre_edition')) return 'edition';
	if (dansForum(textarea)) return 'forum';
	return ['texte', 'chapo'].includes(contexte(textarea).champ) ? 'edition' : 'minimale';
}

/** Textarea d'un formulaire de forum : classe du porte-plume inserer_barre_forum ou formulaire de forum. */
const dansForum = (textarea) => textarea.classList.contains('inserer_barre_forum') || Boolean(textarea.closest('.formulaire_forum'));

/**
 * Espace d'un textarea pour les boutons désactivés (src/editor/boutons.js) : prive sur une page de
 * l'espace privé (forums internes compris), forum dans un formulaire de forum du site public, public
 * sinon. data-tts-toolbar change la barre, pas l'espace.
 *
 * @param {HTMLTextAreaElement} textarea
 * @param {{ prive?: boolean }} configuration  configuration du serveur (spipConfig.tiptap_spip)
 * @returns {'prive'|'forum'|'public'}
 */
export function espaceDuTextarea(textarea, { prive = false } = {}) {
	if (prive) return 'prive';
	return dansForum(textarea) ? 'forum' : 'public';
}
