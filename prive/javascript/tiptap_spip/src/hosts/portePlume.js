import { config } from '../config.js';
import { raccourciLisible } from '../ui/boutons.js';
import { ICONES } from '../ui/icones.js';
import { label } from '../ui/labels.js';

/**
 * Porte-plume de SPIP en mode source (docs/superpowers/specs/2026-11-30-porte-plume-mode-source-design.md).
 *
 * Seule la barre du porte-plume est utilisée, telle qu'elle est, par son API jQuery
 * ($.fn.barre_outils, $.fn.markItUpRemove) : posée au premier passage en source, masquée en visuel,
 * retirée à la destruction de l'instance. Seul un bouton « Mode visuel » lui est ajouté. Sa
 * prévisualisation n'est jamais posée : son plein écran laisse un temporisateur et des écouteurs
 * qu'on ne peut pas retirer, qui agiraient encore après le retour au visuel.
 */

/**
 * Suite d'appels de porte_plume_start.js.html (SPIP 4.4 et 5.0), dans son ordre : [sélecteur,
 * barre]. La prévisualisation (`inserer_previsualisation`) pose la barre `vide` quand aucune barre ne
 * la précède. `auto_texte` : _PORTE_PLUME_INSERER_AUTO_NAME_TEXTE ; `forum` : méta
 * forums_afficher_barre différente de « non ».
 */
function etapes({ auto_texte = true, forum = true } = {}) {
	const liste = [
		['.formulaire_spip textarea.inserer_barre_forum', 'forum'],
		['.formulaire_spip textarea.inserer_barre_edition', 'edition'],
		['.formulaire_spip textarea.inserer_previsualisation', 'vide'],
	];
	if (auto_texte) {
		liste.push(['textarea.textarea_forum', 'forum']);
		if (forum) liste.push(['.formulaire_forum textarea[name="texte"]', 'forum']);
		liste.push([`.formulaire_spip${forum ? '' : ':not(#formulaire_forum)'} textarea[name="texte"]`, 'edition']);
	}
	return liste;
}

/**
 * Barre que le porte-plume aurait posée sur ce textarea : celle du premier appel qui le touche (chaque
 * appel du porte-plume ignore un textarea déjà équipé) ; null si aucun ne le touche.
 *
 * @param {HTMLTextAreaElement} textarea
 * @param {{ auto_texte?: boolean, forum?: boolean }} [reglages]
 * @returns {string|null}
 */
export function barrePortePlume(textarea, reglages) {
	return etapes(reglages).find(([selecteur]) => textarea.matches(selecteur))?.[1] ?? null;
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

	/** Barre du porte-plume pour le textarea, avec ses fonctions et sa définition chargées ; sinon null. */
	choix() {
		if (this.barre === 'modele') return null;
		const barre = barrePortePlume(this.textarea, config().porte_plume);
		const $ = globalThis.jQuery;
		if (!barre || !$?.fn?.barre_outils || !$.fn.markItUpRemove) return null;
		return globalThis[`barre_outils_${barre}`] ? barre : null;
	}

	/**
	 * Pose le porte-plume s'il est disponible et ne l'a pas encore été (ni n'a échoué).
	 *
	 * @returns {boolean} porte-plume posé
	 */
	poser() {
		if (this.etat !== 'attente') return this.pose;
		const barre = this.choix();
		if (!barre) return false;
		try {
			this.textarea.classList.remove('no_barre');
			globalThis.jQuery(this.textarea).barre_outils(barre);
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

	/** Avant de masquer ou de retirer : markItUp oublie ce textarea comme cible de ses insertions externes. */
	quitter() {
		const $ = globalThis.jQuery;
		if ($?.markItUp?.focused === this.textarea) $.markItUp.focused = null;
	}

	/** Retire le porte-plume (destruction de l'instance) : textarea rendu dans l'état du montage. */
	retirer() {
		if (!this.pose) return;
		this.nettoyer();
		this.etat = 'attente';
	}

	/** markItUp retiré, classe du montage remise, focus de markItUp oublié. */
	nettoyer() {
		const $ = globalThis.jQuery;
		try {
			if (this.textarea.classList.contains('markItUpEditor')) $?.(this.textarea).markItUpRemove();
		} catch (error) {
			console.warn('tiptap_spip : retrait du porte-plume incomplet', error);
		}
		this.enveloppe = null;
		this.textarea.classList.add('no_barre');
		this.quitter();
	}
}
