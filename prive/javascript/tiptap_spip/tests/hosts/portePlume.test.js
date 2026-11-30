// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { instances, tiptap_spip_init } from '../../src/main.js';
import { choixPortePlume } from '../../src/hosts/portePlume.js';
import { Toolbar } from '../../src/ui/Toolbar.js';
import { installerFauxPortePlume } from './fauxPortePlume.js';

const textareaDans = (html) => {
	document.body.innerHTML = html;
	return document.querySelector('textarea');
};

describe('choixPortePlume : suite d’appels de porte_plume_start.js.html', () => {
	afterEach(() => {
		document.body.innerHTML = '';
	});

	it.each([
		['classe inserer_barre_forum', '<form class="formulaire_spip"><textarea class="inserer_barre_forum"></textarea></form>', {}, { barre: 'forum', previsu: false }],
		['inserer_barre_forum avec forum: false (pose explicite)', '<form class="formulaire_spip"><textarea class="inserer_barre_forum"></textarea></form>', { forum: false }, { barre: 'forum', previsu: false }],
		['inserer_barre_forum l’emporte sur inserer_barre_edition', '<form class="formulaire_spip"><textarea class="inserer_barre_edition inserer_barre_forum"></textarea></form>', {}, { barre: 'forum', previsu: false }],
		['inserer_barre_edition avant textarea_forum', '<form class="formulaire_spip"><textarea class="inserer_barre_edition textarea_forum"></textarea></form>', {}, { barre: 'edition', previsu: false }],
		['classe hors .formulaire_spip : ignorée', '<form><textarea class="inserer_barre_edition"></textarea></form>', {}, null],
		['inserer_previsualisation seule : barre vide et prévisualisation', '<form class="formulaire_spip"><textarea class="inserer_previsualisation"></textarea></form>', {}, { barre: 'vide', previsu: true }],
		['texte avec inserer_previsualisation : barre vide, pas edition', '<form class="formulaire_spip"><textarea name="texte" class="inserer_previsualisation"></textarea></form>', {}, { barre: 'vide', previsu: true }],
		['textarea_forum', '<form><textarea class="textarea_forum"></textarea></form>', {}, { barre: 'forum', previsu: false }],
		['textarea_forum sans pose automatique', '<form><textarea class="textarea_forum"></textarea></form>', { auto_texte: false }, null],
		['texte d’un formulaire de forum', '<form class="formulaire_forum"><textarea name="texte"></textarea></form>', {}, { barre: 'forum', previsu: false }],
		['texte d’un formulaire de forum, barre des forums désactivée', '<form class="formulaire_forum"><textarea name="texte"></textarea></form>', { forum: false }, null],
		['texte d’un formulaire SPIP : edition et prévisualisation', '<form class="formulaire_spip"><textarea name="texte"></textarea></form>', {}, { barre: 'edition', previsu: true }],
		['texte de #formulaire_forum, barre des forums désactivée', '<div class="formulaire_spip formulaire_forum" id="formulaire_forum"><textarea name="texte"></textarea></div>', { forum: false }, null],
		['texte d’un formulaire SPIP sans pose automatique', '<form class="formulaire_spip"><textarea name="texte"></textarea></form>', { auto_texte: false }, null],
		['champ sans classe ni name=texte', '<form class="formulaire_spip"><textarea name="descriptif"></textarea></form>', {}, null],
	])('%s', (_cas, html, reglages, attendu) => {
		expect(choixPortePlume(textareaDans(html), reglages)).toEqual(attendu);
	});

	it('le formulaire de forum garde la barre forum même dans un .formulaire_spip', () => {
		const t = textareaDans('<div class="formulaire_spip formulaire_forum"><textarea name="texte"></textarea></div>');
		expect(choixPortePlume(t, {})).toEqual({ barre: 'forum', previsu: true });
	});
});

describe('porte-plume en mode source', () => {
	let pp;

	const monter = (html = '<form class="formulaire_spip"><textarea class="inserer_barre_edition" name="chapo">Texte</textarea></form>') => {
		document.body.innerHTML = html;
		tiptap_spip_init();
		const [instance] = [...instances];
		return instance;
	};
	const enveloppe = () => document.querySelector('.tts-porte-plume');
	const crayon = () => document.querySelector('.tts-porte-plume .outil_tiptap_spip_visuel');
	// action du bouton déclaré côté serveur (beforeInsert) : événement sur le textarea
	const visuel = (instance) => instance.textarea.dispatchEvent(new CustomEvent('tiptap_spip:visuel'));

	beforeEach(() => {
		pp = installerFauxPortePlume();
	});

	afterEach(() => {
		for (const instance of [...instances]) instance.destroy();
		document.body.innerHTML = '';
		localStorage.clear();
		delete globalThis.spipConfig;
		pp.desinstaller();
		Toolbar.registre.delete('tiers');
	});

	it('posé au premier passage en source, masqué au retour, réaffiché sans nouvelle pose', () => {
		const instance = monter();
		const textarea = instance.textarea;
		expect(enveloppe()).toBeNull();
		expect(textarea.classList.contains('no_barre')).toBe(true);

		instance.toggleMode({ focus: false });
		expect(pp.appels).toEqual([['barre', 'edition']]);
		expect(enveloppe().hidden).toBe(false);
		expect(enveloppe().parentElement).toBe(instance.wrapper);
		expect(textarea.closest('.markItUpContainer')).not.toBeNull();
		expect(textarea.classList.contains('no_barre')).toBe(false);
		// barre d'état toujours sous l'enveloppe
		expect(enveloppe().nextElementSibling).toBe(instance.etat.element);

		instance.toggleMode({ focus: false });
		expect(instance.mode()).toBe('visual');
		expect(enveloppe().hidden).toBe(true);

		instance.toggleMode({ focus: false });
		expect(enveloppe().hidden).toBe(false);
		expect(pp.appels).toEqual([['barre', 'edition']]);
	});

	it('destruction : porte-plume retiré, textarea rendu dans l’état du montage', () => {
		const instance = monter();
		instance.toggleMode({ focus: false });
		const textarea = instance.textarea;
		instance.destroy();
		expect(document.querySelector('.markItUp')).toBeNull();
		expect(textarea.parentElement.tagName).toBe('FORM');
		expect(textarea.classList.contains('markItUpEditor')).toBe(false);
		expect(textarea.classList.contains('no_barre')).toBe(true);
		expect(textarea.classList.contains('no_previsualisation')).toBe(true);
		expect(pp.appels.at(-1)).toEqual(['retrait']);
	});

	it('prévisualisation posée comme SPIP : barre puis prévisualisation, ou prévisualisation seule (barre vide créée par le porte-plume)', () => {
		const instance = monter('<form class="formulaire_spip"><textarea name="texte">Texte</textarea></form>');
		instance.toggleMode({ focus: false });
		expect(pp.appels).toEqual([['barre', 'edition'], ['previsu']]);
		expect(document.querySelector('.markItUpContainer > .markItUpTabs')).not.toBeNull();
		expect(instance.textarea.classList.contains('no_previsualisation')).toBe(false);
		const textarea = instance.textarea;
		instance.destroy();
		expect(textarea.classList.contains('no_previsualisation')).toBe(true);
		// remontage sur le même textarea : pp_previsualisation retirée au montage, prévisualisation reposée
		delete textarea.dataset.ttsMounted;
		tiptap_spip_init();
		[...instances][0].toggleMode({ focus: false });
		expect(pp.appels.slice(-2)).toEqual([['barre', 'edition'], ['previsu']]);
		[...instances][0].destroy();

		const seule = monter('<form class="formulaire_spip"><textarea class="inserer_previsualisation" data-tts-toolbar="edition">a</textarea></form>');
		seule.toggleMode({ focus: false });
		expect(pp.appels.slice(-2)).toEqual([['previsu'], ['barre', 'vide']]);
		expect(crayon()).not.toBeNull();
	});

	it('plein écran et onglet Voir de la prévisualisation : l’éditeur n’y touche pas', () => {
		const instance = monter('<form class="formulaire_spip"><textarea name="texte">Texte</textarea></form>');
		instance.toggleMode({ focus: false });
		document.querySelector('.markItUpTabs .fullscreen').click();
		document.querySelector('.markItUpTabs .previsuVoir').click();
		visuel(instance);
		expect(instance.mode()).toBe('visual');
		expect(document.body.classList.contains('markitup-fullscreen')).toBe(true);
		expect(document.querySelector('.markItUpContainer').classList.contains('fullscreen')).toBe(true);
		expect(document.querySelector('.previsuVoir').classList.contains('on')).toBe(true);
	});

	it('$.markItUp.focused oublié au retour en visuel et à la destruction', () => {
		const instance = monter();
		// focus reçu par markItUp (jsdom ne retire pas le focus d'un élément déplacé)
		const focaliser = () => {
			instance.textarea.blur();
			instance.textarea.focus();
		};
		instance.toggleMode();
		focaliser();
		expect(pp.$.markItUp.focused).toBe(instance.textarea);
		instance.toggleMode({ focus: false });
		expect(pp.$.markItUp.focused).toBeNull();

		instance.toggleMode();
		focaliser();
		expect(pp.$.markItUp.focused).toBe(instance.textarea);
		instance.destroy();
		expect(pp.$.markItUp.focused).toBeNull();
	});

	it('bouton Mode visuel : déclaré dans la barre du porte-plume, son événement ramène au visuel, focus dans l’éditeur', () => {
		const instance = monter();
		instance.toggleMode({ focus: false });
		expect(crayon()).not.toBeNull();
		expect(instance.portePlume.bouton).toBe(true);
		visuel(instance);
		expect(instance.mode()).toBe('visual');
		expect(instance.wrapper.querySelector('.ProseMirror').contains(document.activeElement)).toBe(true);
		// en visuel, l'événement est sans effet ; après destruction, il n'est plus écouté
		visuel(instance);
		expect(instance.mode()).toBe('visual');
		const textarea = instance.textarea;
		const toggle = vi.spyOn(instance, 'toggleMode');
		instance.destroy();
		textarea.dispatchEvent(new CustomEvent('tiptap_spip:visuel'));
		expect(toggle).not.toHaveBeenCalled();
	});

	it('événement d’un autre textarea : sans effet sur l’instance', () => {
		const instance = monter('<form class="formulaire_spip"><textarea class="inserer_barre_edition" name="chapo">a</textarea><textarea id="autre"></textarea></form>');
		instance.toggleMode({ focus: false });
		document.querySelector('#autre').dispatchEvent(new CustomEvent('tiptap_spip:visuel', { bubbles: true }));
		expect(instance.mode()).toBe('source');
	});

	it('bouton Mode visuel caché par une autre extension : le bouton Source de l’éditeur reste seul affiché', () => {
		pp.desinstaller();
		pp = installerFauxPortePlume({ bouton: false });
		const instance = monter();
		instance.toggleMode({ focus: false });
		expect(instance.portePlume.bouton).toBe(false);
		const barre = instance.toolbarElement;
		expect(barre.hidden).toBe(false);
		expect(barre.querySelector('.tts-outil--source').classList.contains('tts-masque-pp')).toBe(false);
		expect(barre.querySelector('.tts-outil--gras').classList.contains('tts-masque-pp')).toBe(true);
		barre.querySelector('.tts-outil--source').click();
		expect(instance.mode()).toBe('visual');
	});

	it('bascule refusée (source non représentable, envoi en cours) : on reste en source avec le porte-plume', () => {
		const instance = monter();
		instance.toggleMode({ focus: false });
		instance.textarea.blur();
		instance.textarea.focus();
		const setMode = vi.spyOn(instance.bridge, 'setMode').mockReturnValue(false);
		visuel(instance);
		expect(instance.mode()).toBe('source');
		expect(enveloppe().hidden).toBe(false);
		expect(document.activeElement).toBe(instance.textarea);
		expect(pp.$.markItUp.focused).toBe(instance.textarea);
		setMode.mockRestore();

		vi.spyOn(instance.envois, 'enCours').mockReturnValue(1);
		visuel(instance);
		expect(instance.mode()).toBe('source');
		expect(enveloppe().hidden).toBe(false);
	});

	it('barre de l’éditeur masquée en source avec le porte-plume, sauf composant tiers actif en source', () => {
		const instance = monter();
		const barre = instance.toolbarElement;
		instance.toggleMode({ focus: false });
		expect(barre.hidden).toBe(true);
		instance.toggleMode({ focus: false });
		expect(barre.hidden).toBe(false);
		expect(barre.querySelector('.tts-masque-pp')).toBeNull();
		instance.destroy();

		Toolbar.registerComponent('tiers', () => {
			const element = document.createElement('button');
			element.className = 'tiers';
			return { element, source: true };
		});
		globalThis.spipConfig = { tiptap_spip: { toolbars: { edition: ['gras', '|', 'tiers', '|', 'source', 'pleinEcran'] } } };
		const autre = monter();
		autre.toggleMode({ focus: false });
		expect(autre.toolbarElement.hidden).toBe(false);
		expect(autre.toolbarElement.querySelector('.tiers').classList.contains('tts-masque-pp')).toBe(false);
		for (const nom of ['gras', 'source', 'pleinEcran']) {
			expect(autre.toolbarElement.querySelector(`.tts-outil--${nom}`).classList.contains('tts-masque-pp')).toBe(true);
		}
		expect([...autre.toolbarElement.querySelectorAll('.tts-separateur')].every((s) => s.hidden)).toBe(true);
	});

	it('plein écran de l’éditeur quitté au passage en source ; F11 et Échap laissés au navigateur', () => {
		const instance = monter();
		instance.togglePleinEcran(true);
		instance.toggleMode({ focus: false });
		expect(instance.pleinEcran()).toBe(false);
		for (const key of ['F11', 'Escape']) {
			const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
			instance.textarea.dispatchEvent(event);
			expect(event.defaultPrevented).toBe(false);
			expect(instance.pleinEcran()).toBe(false);
		}
		// Mod-Shift-E toujours traité
		const bascule = new KeyboardEvent('keydown', { key: 'E', ctrlKey: true, shiftKey: true, bubbles: true, cancelable: true });
		instance.textarea.dispatchEvent(bascule);
		expect(instance.mode()).toBe('visual');
	});

	it('repli : barre modele, porte-plume absent, définition absente, champ sans porte-plume', () => {
		const repli = (instance) => {
			instance.toggleMode({ focus: false });
			expect(instance.mode()).toBe('source');
			expect(enveloppe()).toBeNull();
			expect(instance.toolbarElement.hidden).toBe(false);
			expect(instance.toolbarElement.querySelector('.tts-outil--gras').disabled).toBe(true);
			instance.destroy();
			// préférence de mode écrite par la bascule : l'instance suivante repart en visuel
			localStorage.clear();
		};
		repli(monter('<form class="formulaire_spip formulaire_inserer_modeles"><textarea class="inserer_barre_edition" name="texte">a</textarea></form>'));
		repli(monter('<form class="formulaire_spip"><textarea name="descriptif" data-tts-toolbar="edition">a</textarea></form>'));
		delete globalThis.barre_outils_edition;
		repli(monter());
		pp.desinstaller();
		repli(monter());
	});

	it('erreur pendant la pose : repli, sans nouvel essai', () => {
		pp.desinstaller();
		pp = installerFauxPortePlume({ erreur: true });
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
		const instance = monter();
		instance.toggleMode({ focus: false });
		expect(warn).toHaveBeenCalled();
		expect(instance.portePlume.etat).toBe('erreur');
		expect(enveloppe()).toBeNull();
		expect(instance.textarea.classList.contains('no_barre')).toBe(true);
		expect(instance.toolbarElement.hidden).toBe(false);
		instance.toggleMode({ focus: false });
		instance.toggleMode({ focus: false });
		tiptap_spip_init();
		expect(instance.portePlume.etat).toBe('erreur');
		warn.mockRestore();
	});

	it('porte-plume arrivé après la bascule : nouvel essai à tiptap_spip_init (onAjaxLoad)', () => {
		pp.desinstaller();
		const instance = monter();
		instance.toggleMode({ focus: false });
		expect(enveloppe()).toBeNull();
		pp = installerFauxPortePlume();
		tiptap_spip_init();
		expect(enveloppe().hidden).toBe(false);
		expect(instance.toolbarElement.hidden).toBe(true);
	});

	it('mode source mémorisé : porte-plume posé dès le montage', () => {
		localStorage.setItem('tiptap_spip.mode', 'source');
		const instance = monter();
		expect(instance.mode()).toBe('source');
		expect(enveloppe().hidden).toBe(false);
		expect(instance.toolbarElement.hidden).toBe(true);
	});

	it('configuration de tiptap_spip sans effet sur le porte-plume : bouton désactivé toujours dans sa barre', () => {
		globalThis.spipConfig = { tiptap_spip: { prive: true, boutonsDesactives: { prive: ['barre'] } } };
		const instance = monter();
		expect(instance.toolbarElement.querySelector('.tts-outil--barre')).toBeNull();
		instance.toggleMode({ focus: false });
		expect(document.querySelector('.markItUpHeader .outil_gras')).not.toBeNull();
	});
});
