import { config } from '../config.js';
import { raccourciLisible } from '../ui/boutons.js';
import { ICONES } from '../ui/icones.js';
import { label } from '../ui/labels.js';

/**
 * Porte-plume de SPIP en mode source (docs/superpowers/specs/2026-11-30-porte-plume-mode-source-design.md).
 *
 * Le porte-plume est utilisé tel qu'il est, par son API jQuery ($.fn.barre_outils,
 * $.fn.barre_previsualisation, $.fn.markItUpRemove) : posé au premier passage en source, masqué en
 * visuel, retiré à la destruction de l'instance. Seul un bouton « Mode visuel » est ajouté à sa barre.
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
 * Ce que le porte-plume aurait posé sur ce textarea : la barre du premier appel qui le touche (`vide`
 * si la prévisualisation vient avant toute barre, le porte-plume la crée alors lui-même) et la
 * prévisualisation ; null si aucun appel ne le touche. Chaque appel du porte-plume ignore un textarea
 * déjà équipé : les barres suivantes sont donc sans effet.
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

const RACCOURCI_VISUEL = 'Mod-Shift-e';

export class PortePlume {
	/**
	 * @param {{ textarea: HTMLTextAreaElement, barre: string, visuel: () => void }} options
	 *        barre : barre de l'éditeur (pas de porte-plume pour `modele`, paramètres d'un modèle) ;
	 *        visuel : retour au mode visuel (bouton crayon)
	 */
	constructor({ textarea, barre, visuel }) {
		this.textarea = textarea;
		this.barre = barre;
		this.visuel = visuel;
		/** @type {'attente'|'pose'|'erreur'} */
		this.etat = 'attente';
		this.enveloppe = null;
	}

	get pose() {
		return this.etat === 'pose';
	}

	/** Choix du porte-plume pour le textarea, avec ses fonctions et définitions chargées ; sinon null. */
	choix() {
		if (this.barre === 'modele') return null;
		const choix = choixPortePlume(this.textarea, config().porte_plume);
		const $ = globalThis.jQuery;
		if (!choix || !$?.fn?.barre_outils || !$.fn.markItUpRemove) return null;
		if (choix.previsu && !$.fn.barre_previsualisation) return null;
		if (!globalThis[`barre_outils_${choix.barre}`]) return null;
		return choix;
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
		const $ = globalThis.jQuery;
		const $textarea = $(this.textarea);
		try {
			this.textarea.classList.remove('no_barre');
			if (choix.previsu) this.textarea.classList.remove('no_previsualisation');
			// comme le porte-plume : barre d'abord, puis prévisualisation (qui crée la barre vide)
			if (choix.barre !== 'vide') $textarea.barre_outils(choix.barre);
			if (choix.previsu) $textarea.barre_previsualisation();
			const markItUp = this.textarea.closest('.markItUp');
			const ul = this.textarea.parentElement.querySelector(':scope > .markItUpHeader > ul');
			if (!markItUp?.parentElement || !ul) throw new Error('barre du porte-plume introuvable');
			this.enveloppe = markItUp.parentElement;
			this.enveloppe.classList.add('tts-porte-plume');
			this.ajouterBouton(ul);
			this.etat = 'pose';
			return true;
		} catch (error) {
			console.warn('tiptap_spip : porte-plume non posé, mode source sans sa barre', error);
			this.etat = 'erreur';
			this.nettoyer();
			return false;
		}
	}

	/** Bouton « Mode visuel » : hors du markupSet de markItUp, qui insérerait après chaque clic. */
	ajouterBouton(ul) {
		const separateur = document.createElement('li');
		separateur.className = 'markItUpSeparator tts-pp-separateur';
		const li = document.createElement('li');
		li.className = 'markItUpButton tts-pp-visuel';
		const lien = document.createElement('a');
		lien.href = '#';
		lien.setAttribute('role', 'button');
		// règle des boutons du porte-plume : hors de l'ordre de tabulation (Mod-Shift-E au clavier)
		lien.tabIndex = -1;
		const libelle = label('mode_visuel');
		lien.setAttribute('aria-label', libelle);
		lien.title = `${libelle} (${raccourciLisible(RACCOURCI_VISUEL)})`;
		lien.innerHTML = ICONES.crayon;
		lien.addEventListener('click', (event) => {
			event.preventDefault();
			this.visuel();
		});
		lien.addEventListener('keydown', (event) => {
			if (event.key !== 'Enter' && event.key !== ' ') return;
			event.preventDefault();
			this.visuel();
		});
		li.append(lien);
		ul.append(separateur, li);
	}

	/** Affiche ou masque le porte-plume posé (enveloppe de markItUp, textarea compris). */
	afficher(visible) {
		if (this.enveloppe) this.enveloppe.hidden = !visible;
	}

	/**
	 * Avant de masquer ou de retirer : la prévisualisation sort de son plein écran (sinon la classe
	 * markitup-fullscreen resterait sur body) et revient sur l'onglet Éditer ; markItUp oublie ce
	 * textarea comme cible de ses insertions externes.
	 */
	quitter() {
		const conteneur = this.textarea.parentElement;
		if (conteneur?.matches('.markItUpContainer')) {
			if (conteneur.classList.contains('fullscreen')) conteneur.querySelector(':scope > .markItUpTabs .fullscreen')?.click();
			const editer = conteneur.querySelector(':scope > .markItUpTabs .previsuEditer');
			if (editer && !editer.classList.contains('on')) editer.click();
		}
		const $ = globalThis.jQuery;
		if ($?.markItUp?.focused === this.textarea) $.markItUp.focused = null;
	}

	/** Retire le porte-plume (destruction de l'instance) : textarea rendu dans l'état du montage. */
	retirer() {
		if (!this.pose) return;
		this.quitter();
		this.nettoyer();
		this.etat = 'attente';
	}

	/** markItUp retiré, classes du montage remises (pp_previsualisation, que markItUpRemove laisse). */
	nettoyer() {
		const $ = globalThis.jQuery;
		try {
			if (this.textarea.classList.contains('markItUpEditor')) $?.(this.textarea).markItUpRemove();
		} catch (error) {
			console.warn('tiptap_spip : retrait du porte-plume incomplet', error);
		}
		this.enveloppe = null;
		this.textarea.classList.remove('pp_previsualisation');
		this.textarea.classList.add('no_barre', 'no_previsualisation');
		if ($?.markItUp?.focused === this.textarea) $.markItUp.focused = null;
	}
}
