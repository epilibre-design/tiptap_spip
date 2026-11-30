import { config } from '../config.js';

/**
 * Porte-plume de SPIP en mode source (docs/superpowers/specs/2026-11-30-porte-plume-mode-source-design.md).
 *
 * Seule la barre du porte-plume est utilisée, telle qu'elle est, par son API jQuery
 * ($.fn.barre_outils, $.fn.markItUpRemove) : posée au premier passage en source, masquée en visuel,
 * retirée à la destruction de l'instance, avec sa prévisualisation là où SPIP la pose. Son bouton « Mode visuel » est déclaré côté serveur par
 * l'API du porte-plume (tiptap_spip_porte_plume_barre_pre_charger) : le porte-plume construit et
 * gère ce bouton, dont l'action émet EVENEMENT_VISUEL sur le textarea. La prévisualisation (onglets
 * Voir, Éditer, plein écran) est laissée au porte-plume, sans intervention de l'éditeur.
 */

/**
 * Suite d'appels de porte_plume_start.js.html (SPIP 4.4 et 5.0), dans son ordre : [sélecteur,
 * barre] ; barre null : prévisualisation. `auto_texte` : _PORTE_PLUME_INSERER_AUTO_NAME_TEXTE ;
 * `forum` : méta forums_afficher_barre différente de « non ».
 */
function etapes({ auto_texte = true, forum = true } = {}) {
	const liste = [
		['.formulaire_spip textarea.inserer_barre_forum', 'forum'],
		['.formulaire_spip textarea.inserer_barre_edition', 'edition'],
		['.formulaire_spip textarea.inserer_previsualisation', null],
	];
	if (auto_texte) {
		liste.push(['textarea.textarea_forum', 'forum']);
		if (forum) liste.push(['.formulaire_forum textarea[name="texte"]', 'forum']);
		const texte = `.formulaire_spip${forum ? '' : ':not(#formulaire_forum)'} textarea[name="texte"]`;
		liste.push([texte, 'edition'], [texte, null]);
	}
	return liste;
}

/**
 * Ce que le porte-plume aurait posé sur ce textarea : la barre du premier appel qui le touche (chaque
 * appel du porte-plume ignore un textarea déjà équipé ; `vide` si la prévisualisation vient avant
 * toute barre, le porte-plume la crée alors lui-même) et la prévisualisation ; null si aucun appel ne
 * le touche.
 *
 * @param {HTMLTextAreaElement} textarea
 * @param {{ auto_texte?: boolean, forum?: boolean }} [reglages]
 * @returns {{ barre: string, previsu: boolean } | null}
 */
export function choixPortePlume(textarea, reglages) {
	let barre = null;
	let previsu = false;
	for (const [selecteur, nom] of etapes(reglages)) {
		if (!textarea.matches(selecteur)) continue;
		if (nom === null) {
			previsu = true;
			barre ??= 'vide';
		} else {
			barre ??= nom;
		}
	}
	return barre ? { barre, previsu } : null;
}

/** Émis sur le textarea par le bouton « Mode visuel » du porte-plume, après son traitement. */
export const EVENEMENT_VISUEL = 'tiptap_spip:visuel';

/** Classe du bouton « Mode visuel » dans la barre (TIPTAP_SPIP_PP_BOUTON côté PHP). */
export const CLASSE_BOUTON = 'outil_tiptap_spip_visuel';

export class PortePlume {
	/**
	 * @param {{ textarea: HTMLTextAreaElement, barre: string, visuel: () => void }} options
	 *        barre : barre de l'éditeur (pas de porte-plume pour `modele`, paramètres d'un modèle) ;
	 *        visuel : retour au mode visuel (bouton crayon du porte-plume posé)
	 */
	constructor({ textarea, barre, visuel }) {
		this.textarea = textarea;
		this.barre = barre;
		/** @type {'attente'|'pose'|'erreur'} */
		this.etat = 'attente';
		this.enveloppe = null;
		/** Bouton « Mode visuel » présent dans la barre posée (une autre extension peut l'avoir caché). */
		this.bouton = false;
		this.onVisuel = () => {
			if (this.pose) visuel();
		};
		textarea.addEventListener(EVENEMENT_VISUEL, this.onVisuel);
	}

	get pose() {
		return this.etat === 'pose';
	}

	/** Choix du porte-plume pour le textarea, avec ses fonctions et sa définition chargées ; sinon null. */
	choix() {
		if (this.barre === 'modele') return null;
		const choix = choixPortePlume(this.textarea, config().porte_plume);
		const $ = globalThis.jQuery;
		if (!choix || !$?.fn?.barre_outils || !$.fn.markItUpRemove) return null;
		if (choix.previsu && !$.fn.barre_previsualisation) return null;
		return globalThis[`barre_outils_${choix.barre}`] ? choix : null;
	}

	/**
	 * Pose le porte-plume s'il est disponible et ne l'a pas encore été (ni n'a échoué).
	 *
	 * @returns {boolean} porte-plume posé
	 */
	poser() {
		if (this.etat !== 'attente') return this.pose;
		const choix = this.choix();
		if (!choix) return false;
		const $textarea = globalThis.jQuery(this.textarea);
		try {
			this.textarea.classList.remove('no_barre');
			if (choix.previsu) this.textarea.classList.remove('no_previsualisation');
			// comme le porte-plume : barre d'abord, puis prévisualisation (qui crée elle-même la barre vide)
			if (choix.barre !== 'vide') $textarea.barre_outils(choix.barre);
			if (choix.previsu) $textarea.barre_previsualisation();
			// enveloppe de markItUp autour du textarea : masquée en visuel
			const markItUp = this.textarea.closest('.markItUp');
			if (!markItUp?.parentElement) throw new Error('barre du porte-plume introuvable');
			this.enveloppe = markItUp.parentElement;
			this.enveloppe.classList.add('tts-porte-plume');
			this.bouton = Boolean(markItUp.querySelector(`.${CLASSE_BOUTON}`));
			this.etat = 'pose';
			return true;
		} catch (error) {
			console.warn('tiptap_spip : porte-plume non posé, mode source sans sa barre', error);
			this.etat = 'erreur';
			this.nettoyer();
			return false;
		}
	}

	/** Affiche ou masque le porte-plume posé (enveloppe de markItUp, textarea compris). */
	afficher(visible) {
		if (this.enveloppe) this.enveloppe.hidden = !visible;
	}

	/** Avant de masquer ou de retirer : markItUp oublie ce textarea comme cible de ses insertions externes. */
	quitter() {
		const $ = globalThis.jQuery;
		if ($?.markItUp?.focused === this.textarea) $.markItUp.focused = null;
	}

	/** Retire le porte-plume (destruction de l'instance) : textarea rendu dans l'état du montage. */
	retirer() {
		this.textarea.removeEventListener(EVENEMENT_VISUEL, this.onVisuel);
		if (!this.pose) return;
		this.nettoyer();
		this.etat = 'attente';
	}

	/** markItUp retiré, classes du montage remises, focus de markItUp oublié. */
	nettoyer() {
		const $ = globalThis.jQuery;
		try {
			if (this.textarea.classList.contains('markItUpEditor')) $?.(this.textarea).markItUpRemove();
		} catch (error) {
			console.warn('tiptap_spip : retrait du porte-plume incomplet', error);
		}
		this.enveloppe = null;
		this.bouton = false;
		// pp_previsualisation, que markItUpRemove laisse, est retirée au prochain montage (releasePortePlume)
		this.textarea.classList.add('no_barre', 'no_previsualisation');
		this.quitter();
	}
}
