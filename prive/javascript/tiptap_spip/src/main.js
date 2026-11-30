import { allerRetour, core, extensionsTierces, registerExtension, registerToolbarComponent, ui } from './api.js';
import { config } from './config.js';
import { fermerSuggestions, lierContexteSuggestions, suggestionsOuvertes } from './suggestions/sessions.js';
import { createEditor as defaultCreateEditor } from './editor/createEditor.js';
import { DepotFichiers } from './editor/deposer.js';
import { Envois } from './editor/envois.js';
import { SoumissionRetenue } from './editor/soumission.js';
import { TextareaBridge } from './editor/TextareaBridge.js';
import { servicesALaDemande } from './hosts/aLaDemande.js';
import { PortePlume } from './hosts/portePlume.js';
import { barreDuTextarea, contexte as contexteHote, dansFormulaireModele, espaceDuTextarea } from './hosts/contexte.js';
import { boutonsDesactives, filtrerBarre } from './editor/boutons.js';
import { echapperParametre, lireParametre } from './spip/parametre.js';
import { parseModel } from './spip/models.js';
import { poserModele } from './ui/ModelPopover.js';
import { Services } from './services/cvt.js';
import { catalogueDe } from './ui/catalogue.js';
import { creerInterface } from './ui/interface.js';
import BARRES from './ui/barres.json';
import { label } from './ui/labels.js';
import './ui/composants.js';
import { NotesPanel } from './ui/NotesPanel.js';
import { Popover } from './ui/popover.js';
import { StatusBar } from './ui/StatusBar.js';
import { Toolbar } from './ui/Toolbar.js';

/**
 * Textareas équipés (spec 02 §6) : ceux du porte-plume (classes, et champ texte des formulaires
 * SPIP comme le fait son option inserer_auto_name_texte), ceux des formulaires d'objet (leurs
 * champs configurés, data-tts-champs, avec ou sans les classes du porte-plume) ou data-tts-toolbar.
 */
const SELECTOR = [
	'textarea.inserer_barre_edition',
	'textarea.inserer_barre_forum',
	'.formulaire_spip textarea[name="texte"]',
	'form[data-tts-champs] textarea',
	'textarea[data-tts-toolbar]',
	// paramètres d'un modèle (plugin Insérer modèles), quel que soit leur nom ; pas le raccourci produit
	'.formulaire_inserer_modeles textarea:not([readonly])',
].join(', ');

/** Textareas des crayons (plugin Crayons), équipés si la configuration l'active (tiptap_spip/crayons). */
const CRAYONS = '.formulaire_crayon textarea.crayon-active';

/**
 * Textareas à équiper selon la configuration : formulaires (sauf dans le site public sans l'option
 * publique : le bundle y est chargé pour les seuls crayons), crayons si l'option les active.
 */
const selecteur = () => {
	const { prive, public: formulairesPublics, crayons } = config();
	const formulaires = prive !== false || formulairesPublics !== false;
	return [formulaires && SELECTOR, crayons && CRAYONS].filter(Boolean).join(', ');
};

/** Mode choisi par l'auteur (spec 06 §3), gardé par le navigateur ; stockage indisponible : ignoré. */
const PREFERENCE = 'tiptap_spip.mode';
const lirePreference = () => {
	try {
		return globalThis.localStorage?.getItem(PREFERENCE) ?? null;
	} catch {
		return null;
	}
};
const ecrirePreference = (mode) => {
	try {
		globalThis.localStorage?.setItem(PREFERENCE, mode);
	} catch {
		// navigation privée, stockage bloqué : préférence non gardée
	}
};

/** Nom accessible du champ : son <label>, sinon son aria-label ou sa bulle, sinon un nom générique. */
const nomDuChamp = (textarea) => textarea.labels?.[0]?.textContent.replace(/\s+/g, ' ').trim()
	|| textarea.getAttribute('aria-label')
	|| textarea.title
	|| label('zone_texte');

/**
 * Champ retenu par la configuration (page configurer_tiptap_spip) : dans un formulaire d'objet, ceux
 * de son attribut data-tts-champs (posé par formulaire_fond) ; pour un crayon d'un objet connu, ceux
 * de config().champs. Les autres textareas sont toujours retenus.
 */
function champConfigure(textarea) {
	const champs = textarea.form?.dataset.ttsChamps;
	if (champs !== undefined) return champs.split(' ').includes(textarea.name);
	if (!textarea.matches(CRAYONS)) return true;
	const { objet, champ } = contexteHote(textarea);
	const retenus = config().champs?.[objet];
	return !retenus || retenus.includes(champ);
}

/** Textareas pris par markdown_editor : jamais touchés. */
const MARKDOWN_EDITOR = '[class*="inserer_md_barre"], [data-md-editor-toolbar]';

/** Éditeurs montés dans la page. */
export const instances = new Set();

/**
 * Éditeur visuel (principal, ou sous-éditeur de note ou de multi, dont le popover est dans le wrapper)
 * contenant l'élément, avec son instance ; null hors d'un éditeur visuel monté.
 */
function editeurVisuel(element) {
	const editor = element?.closest?.('.ProseMirror')?.editor;
	if (!editor || editor.isDestroyed) return null;
	for (const instance of instances) {
		if (instance.mode() === 'visual' && instance.wrapper.contains(element)) return { instance, editor };
	}
	return null;
}

/**
 * Dernier éditeur visuel où le rédacteur écrivait : le raccourci d'un document y va même si le focus
 * a quitté la page d'édition (clic hors champ). Oublié dès qu'un autre champ de saisie prend le focus :
 * le raccourci est alors pour lui, comme avec barre_inserer().
 */
let dernierEditeur = null;
const champDeSaisie = (element) => Boolean(element?.setRangeText) || Boolean(element?.isContentEditable);

function suivreFocus(event) {
	const visuel = editeurVisuel(event.target);
	if (visuel) dernierEditeur = visuel;
	else if (champDeSaisie(event.target)) dernierEditeur = null;
}

/** Éditeur qui reçoit le raccourci : celui qui a le focus, sinon le dernier, s'il est toujours monté. */
function editeurCible() {
	const actif = document.activeElement;
	const visuel = editeurVisuel(actif);
	if (visuel) return visuel.editor;
	if (champDeSaisie(actif) || !dernierEditeur) return null;
	const { instance, editor } = dernierEditeur;
	if (!instances.has(instance) || instance.mode() !== 'visual') return null;
	// sous-éditeur fermé depuis : l'éditeur principal de son instance
	return editor.isDestroyed ? instance.editor : editor;
}

/**
 * Les boutons du plugin Médias appellent barre_inserer(), qui écrit dans le champ ayant le focus
 * (prive/javascript/spip_barre.js) : dans un éditeur visuel, Tiptap insère le modèle lui-même.
 */
function insererDocumentJoint(event) {
	const bouton = event.target.closest?.('#documents_joints button[onmousedown]');
	if (!bouton || event.button !== 0) return;
	const appel = bouton.getAttribute('onmousedown').trim().match(/^barre_inserer\(\s*(['"])(<[^'"<>]+>)\1\s*\);\s*return false;?$/);
	if (!appel) return;
	const modele = parseModel(appel[2]);
	const editor = modele && editeurCible();
	if (!editor) return;
	event.preventDefault();
	event.stopPropagation();
	poserModele(editor, modele);
}

let observer = null;

/** Détruit les éditeurs dont le textarea a quitté le DOM (rechargement AJAX, crayon fermé). */
function watchRemovals() {
	if (observer || typeof MutationObserver === 'undefined') return;
	observer = new MutationObserver(() => {
		for (const instance of [...instances]) {
			if (!instance.wrapper.isConnected) instance.destroy({ restore: false });
		}
	});
	observer.observe(document.documentElement, { childList: true, subtree: true });
}

/**
 * Retire le porte-plume du textarea : avant son lancement (classes) ou après (markItUp, et la classe
 * pp_previsualisation que markItUpRemove laisse). Il revient en mode source (src/hosts/portePlume.js).
 */
function releasePortePlume(textarea) {
	textarea.classList.add('no_barre', 'no_previsualisation');
	const $ = globalThis.jQuery;
	if (textarea.classList.contains('markItUpEditor') && $?.fn?.markItUpRemove) $(textarea).markItUpRemove();
	textarea.classList.remove('pp_previsualisation');
}

class Instance {
	constructor(textarea, { createEditor }) {
		this.textarea = textarea;
		const rows = Number(textarea.getAttribute('rows')) || 10;

		this.wrapper = document.createElement('div');
		this.wrapper.className = 'tts-editor';
		// styles de contenu de l'éditeur : espace privé ; dans le site public, ceux du site (spec 02 §6)
		const styles = textarea.dataset.ttsStyles ?? (config().prive ? 'contenu' : 'site');
		if (styles === 'contenu') this.wrapper.classList.add('tts-styles-contenu');
		this.toolbarElement = document.createElement('div');
		this.toolbarElement.className = 'tts-toolbar';
		this.content = document.createElement('div');
		this.content.className = 'tts-content';
		this.wrapper.append(this.toolbarElement, this.content);

		// formulaire de services du champ : rendu après le formulaire hôte (formulaire_fond), sinon
		// chargé à la demande pour le contexte du textarea ; null : mode dégradé. Le formulaire chargé
		// à la demande appartient à l'instance : retiré à sa destruction (destroy)
		this.services = Services.forTextarea(textarea);
		this.chargement = this.services ? null : new AbortController();
		this.servicesPrets = this.services
			? Promise.resolve(this.services)
			: servicesALaDemande(textarea, contexteHote(textarea), { signal: this.chargement.signal });
		this.servicesPrets.then((s) => {
			this.services = s;
			if (instances.has(this)) {
				if (s) s.surChangementDepot = this.majBarre;
				this.toolbar.maj();
			}
		});
		// les popovers reçoivent la promesse : ouverts avant l'arrivée des services, leurs appels
		// (recherche de liens, glossaire) fonctionnent dès qu'ils sont là
		this.ui = creerInterface({ editor: () => this.editor, wrapper: this.wrapper, services: this.servicesPrets, catalogue: catalogueDe(textarea) });

		// barre du textarea : elle décide aussi des extensions tierces (registerExtension, toolbars)
		const nomBarre = barreDuTextarea(textarea);
		// boutons désactivés de l'espace du textarea (privé, public, forums) : retirés de la barre,
		// avec leurs raccourcis, règles de saisie et suggestions, ici et dans les sous-éditeurs
		this.desactives = boutonsDesactives(espaceDuTextarea(textarea, config()));
		// paramètre d'un modèle : |, < et > en entités dans le textarea (src/spip/parametre.js)
		const codec = dansFormulaireModele(textarea) ? { lire: lireParametre, ecrire: echapperParametre } : undefined;
		// l'éditeur est créé avant de toucher au DOM : en cas d'échec, rien n'a changé
		this.editor = createEditor({
			element: this.content,
			source: codec ? codec.lire(textarea.value) : textarea.value,
			ui: this.ui,
			tierces: extensionsTierces(nomBarre),
			desactives: this.desactives,
			// zone éditable nommée comme le champ SPIP (spec 06 §7)
			editorProps: { attributes: { class: 'tts-prosemirror', style: `min-height: ${rows * 1.5}em`, 'aria-label': nomDuChamp(textarea), 'aria-multiline': 'true' } },
		});
		this.bridge = new TextareaBridge({ textarea, editor: this.editor, codec });
		// porte-plume de SPIP en mode source, posé au premier passage (spec 2026-11-30)
		this.portePlume = new PortePlume({ textarea, barre: nomBarre, visuel: () => this.mode() === 'source' && this.toggleMode() });
		lierContexteSuggestions(this.editor, { wrapper: this.wrapper });
		this.notes = new NotesPanel({ editor: this.editor, editNote: (pos) => this.ui.editNote(pos), editMulti: (pos) => this.ui.editMulti(pos) });
		// barre d'outils déclarée (spec 06 §2) : celle de la configuration (pipeline tiptap_spip_toolbars),
		// sinon celle du bundle ; une barre inconnue donne la barre minimale ; sans les boutons désactivés
		const barres = config().toolbars ?? BARRES;
		this.toolbar = new Toolbar({
			ctx: { editor: this.editor, ui: this.ui, instance: this },
			barre: filtrerBarre(barres[nomBarre] ?? barres.minimale ?? BARRES.minimale, this.desactives),
			element: this.toolbarElement,
		});
		this.majBarre = () => this.toolbar.maj();
		this.editor.on('transaction', this.majBarre);
		this.content.after(this.notes.element);

		// barre d'état (mots, anomalies) en bas, sous le textarea du mode source
		this.etat = new StatusBar({ editor: this.editor, editRaw: (pos) => this.ui.editRaw(pos) });
		// modification refusée par l'éditeur (</md> dans un bloc Markdown) : message effacé à la
		// modification suivante, s'il est encore affiché
		let refus = null;
		this.editor.on('refus', ({ message }) => {
			this.etat.signaler(message);
			refus = message;
		});
		this.editor.on('transaction', ({ transaction }) => {
			if (!refus || !transaction.docChanged) return;
			if (this.etat.message.textContent === refus) this.etat.effacer();
			refus = null;
		});

		// fichiers collés ou déposés (spec 10) : capture toujours installée, disponibilité décidée à chaque fois
		let soumission = null;
		this.envois = new Envois({
			textarea,
			editor: this.editor,
			services: () => this.services,
			mode: () => this.bridge.mode,
			signaler: (texte) => this.etat.signaler(texte),
			effacer: () => this.etat.effacer(),
			// formulaire de forum : clé native de dépôt, vérifiée par le service de contribution
			parametres: () => {
				const cle = textarea.form?.querySelector('input[name="cle_ajouter_document"]')?.value;
				return cle ? { cle_ajouter_document: cle } : {};
			},
			surChangement: () => {
				this.toolbar.maj();
				soumission?.verifier();
			},
		});
		this.ui.collerImages = (view, event) => this.envois.collerVisuel(view, event);
		// glisser-déposer de fichiers (spec 10 §8)
		this.depot = new DepotFichiers({
			wrapper: this.wrapper,
			editor: this.editor,
			envois: this.envois,
			focus: () => (this.bridge.mode === 'source' ? textarea : this.editor.view).focus(),
			services: () => this.services,
			mode: () => this.bridge.mode,
			signaler: (texte) => this.etat.signaler(texte),
		});
		// soumission retenue pendant les envois (spec 10 §3)
		soumission = textarea.form ? new SoumissionRetenue({
			form: textarea.form,
			enCours: () => this.envois.enCours() > 0,
			signaler: (texte, action) => this.etat.signaler(texte, action),
			effacer: () => this.etat.effacer(),
			abandonner: () => this.envois.abandonner(),
		}) : null;
		this.soumission = soumission;

		textarea.before(this.wrapper);
		this.wrapper.append(textarea, this.etat.element);
		textarea.hidden = true;

		// raccourcis de l'instance (spec 06 §6), depuis l'éditeur comme depuis le textarea ; en capture :
		// Échap doit voir si un popover ou un menu est ouvert avant que celui-ci ne se ferme
		this.wrapper.addEventListener('keydown', (event) => this.raccourci(event), true);
		// mode mémorisé (spec 06 §3) : préférence du navigateur, sinon mode par défaut de la configuration ;
		// toujours visuel quand le bouton source est désactivé
		if (!this.desactives.has('source') && (lirePreference() ?? config().mode) === 'source') this.toggleMode({ focus: false });
		// porte-plume chargé après le montage : nouvel essai au chargement de la page (et à chaque
		// tiptap_spip_init, voir reessayerPortePlume)
		if (document.readyState !== 'complete') globalThis.addEventListener?.('load', () => this.reessayerPortePlume(), { once: true });
	}

	/** Porte-plume posé et affiché : mode source avec sa barre. */
	portePlumeActif() {
		return this.bridge.mode === 'source' && this.portePlume.pose;
	}

	/**
	 * Mode source : pose le porte-plume (une fois) et l'affiche ; il remplace le plein écran de
	 * l'éditeur, quitté s'il était actif.
	 */
	appliquerPortePlume() {
		if (!this.portePlume.poser()) return;
		this.portePlume.afficher(true);
		if (this.pleinEcran()) this.togglePleinEcran(false);
	}

	/** Instance en source restée sans porte-plume (arrivé après sa bascule) : nouvel essai. */
	reessayerPortePlume() {
		if (!instances.has(this) || this.bridge.mode !== 'source' || this.portePlume.etat !== 'attente') return;
		this.appliquerPortePlume();
		this.toolbar.maj();
	}

	/** Mode affiché : visual ou source. */
	mode() {
		return this.bridge.mode;
	}

	/** Langue de l'objet édité (guillemets) : attribut lang le plus proche, sinon celle de la page. */
	langue() {
		return this.textarea.closest('[lang]')?.lang || document.documentElement.lang;
	}

	pleinEcran() {
		return this.wrapper.classList.contains('tts-editor--plein-ecran');
	}

	/**
	 * Plein écran (spec 06 §3) par CSS, pas par l'API Fullscreen : celle-ci n'affiche que l'élément en
	 * plein écran, la modalbox des modèles (posée dans body) serait cachée.
	 */
	togglePleinEcran(plein = !this.pleinEcran()) {
		this.wrapper.classList.toggle('tts-editor--plein-ecran', plein);
		document.documentElement.classList.toggle('tts-plein-ecran', plein);
		this.toolbar.maj();
	}

	/**
	 * Mod-Shift-E : bascule source ; F11 : plein écran ; Échap : sortie du plein écran. Les deux
	 * premiers sont inactifs avec leur bouton désactivé.
	 */
	raccourci(event) {
		const mod = event.ctrlKey || event.metaKey;
		if (mod && event.shiftKey && !event.altKey && event.key.toLowerCase() === 'e') {
			if (this.desactives.has('source')) return;
			event.preventDefault();
			this.toggleMode();
		} else if (this.portePlumeActif()) {
			// F11 et Échap laissés au navigateur et au porte-plume : pas de plein écran de l'éditeur en source
		} else if (event.key === 'F11' && !mod && !event.altKey && !event.shiftKey) {
			if (this.desactives.has('pleinEcran')) return;
			event.preventDefault();
			this.togglePleinEcran();
		} else if (event.key === 'Escape' && this.pleinEcran()) {
			// un popover ou un menu ouvert se ferme d'abord (ProseMirror empêche l'action par défaut de
			// toute touche Échap : defaultPrevented ne dit rien)
			const ouvert = suggestionsOuvertes(this.wrapper) || Popover.current?.wrapper === this.wrapper || this.toolbarElement.querySelector('[aria-expanded="true"]');
			if (ouvert) return;
			event.preventDefault();
			this.togglePleinEcran(false);
		}
	}

	/** @param {{ focus?: boolean }} options  focus : donner le focus à la zone affichée */
	toggleMode({ focus = true } = {}) {
		// un envoi appartient au mode où l'image a été collée (spec 10 §3)
		if (this.envois.enCours()) {
			this.etat.signaler(label('envoi_en_cours'));
			return;
		}
		const mode = this.bridge.mode === 'visual' ? 'source' : 'visual';
		if (!this.bridge.setMode(mode)) return;
		fermerSuggestions({ wrapper: this.wrapper, reason: 'mode' });
		const source = mode === 'source';
		if (source) this.appliquerPortePlume();
		else this.portePlume.quitter();
		this.portePlume.afficher(source);
		this.textarea.hidden = !source;
		this.content.hidden = source;
		this.notes.setMode(source);
		this.etat.setMode(source);
		this.toolbar.maj();
		ecrirePreference(mode);
		// Editor de Tiptap sans méthode focus : celle de sa vue, immédiate
		if (focus) (source ? this.textarea : this.editor.view).focus();
	}

	/** @param {{ restore?: boolean }} options  restore : remettre le textarea à sa place */
	destroy({ restore = true } = {}) {
		instances.delete(this);
		if (dernierEditeur?.instance === this) dernierEditeur = null;
		if (!instances.size) {
			document.removeEventListener('mousedown', insererDocumentJoint, true);
			document.removeEventListener('focusin', suivreFocus, true);
		}
		if (this.services) this.services.surChangementDepot = null;
		fermerSuggestions({ wrapper: this.wrapper, reason: 'destroy' });
		// popovers de l'instance (et sous-éditeur d'une note) fermés
		while (Popover.current?.wrapper === this.wrapper) Popover.current.close({ refocus: false });
		this.notes.destroy();
		// soumission d'abord : son destroy() bloque toute relance, même si l'abandon des envois
		// appelle encore verifier()
		this.depot.destroy();
		this.soumission?.destroy();
		this.envois.destroy();
		this.etat.destroy();
		this.editor.off('transaction', this.majBarre);
		if (this.pleinEcran()) this.togglePleinEcran(false);
		this.bridge.destroy();
		this.portePlume.retirer();
		if (this.chargement) {
			this.chargement.abort();
			this.services?.container.remove();
		}
		if (restore && this.wrapper.isConnected) {
			this.wrapper.before(this.textarea);
			this.wrapper.remove();
			this.textarea.hidden = false;
			delete this.textarea.dataset.ttsMounted;
		}
	}
}

/**
 * Monte l'éditeur sur les textareas équipés de `racine` (document par défaut). Idempotent :
 * appelée au chargement puis à chaque onAjaxLoad (rechargements AJAX de SPIP et Crayons).
 *
 * @param {ParentNode|ParentNode[]|{ jquery: string }} [racine]
 * @param {{ createEditor?: typeof defaultCreateEditor }} [options]
 */
export function tiptap_spip_init(racine = document, { createEditor = defaultCreateEditor } = {}) {
	// porte-plume arrivé depuis (rechargement AJAX) : instances en source restées sans lui
	for (const instance of [...instances]) instance.reessayerPortePlume();
	const sel = selecteur();
	// rien d'activé (site public sans formulaires ni crayons)
	if (!sel) return;
	const textareas = new Set();
	for (const root of racines(racine)) {
		if (root.matches?.(sel)) textareas.add(root);
		root.querySelectorAll(sel).forEach((t) => textareas.add(t));
	}
	for (const textarea of textareas) {
		if (textarea.dataset.ttsMounted || textarea.matches(MARKDOWN_EDITOR) || !champConfigure(textarea)) continue;
		textarea.dataset.ttsMounted = 'oui';
		releasePortePlume(textarea);
		try {
			instances.add(new Instance(textarea, { createEditor }));
		} catch (error) {
			textarea.dataset.ttsMounted = 'erreur';
			console.warn('tiptap_spip : éditeur non monté, le textarea reste en saisie directe', error);
		}
	}
	if (instances.size) {
		watchRemovals();
		document.addEventListener('mousedown', insererDocumentJoint, true);
		document.addEventListener('focusin', suivreFocus, true);
	}
}

/**
 * Racines où chercher : onAjaxLoad passe la racine rechargée dans this, parfois sous forme d'objet
 * jQuery ou de tableau d'éléments (Crayons : triggerAjaxLoad(tous.get())).
 */
function racines(racine) {
	const liste = racine?.jquery || Array.isArray(racine) ? Array.from(racine) : [racine];
	const noeuds = liste.filter((n) => n?.querySelectorAll);
	return noeuds.length ? noeuds : [document];
}

let chargement = null;

/**
 * Importe les scripts des extensions tierces (config().extensions, pipeline tiptap_spip_extensions)
 * dans leur ordre, une seule fois : ils enregistrent leurs extensions avant le premier
 * tiptap_spip_init(). Un script qui ne se charge pas est signalé et n'arrête pas les autres.
 *
 * @param {{ importer?: (src: string) => Promise<unknown> }} options  importer : pour les tests
 * @returns {Promise<void>}
 */
export function chargerExtensions({ importer = (src) => import(/* @vite-ignore */ src) } = {}) {
	chargement ??= (async () => {
		for (const src of config().extensions ?? []) {
			try {
				await importer(src);
			} catch (erreur) {
				console.warn('tiptap_spip : extension non chargée', src, erreur);
			}
		}
	})();
	return chargement;
}

/**
 * API des plugins tiers (spec 07 §2) : exports du module (SPIP 5, importmap) et window.tiptapSpip
 * (SPIP 4, scripts chargés après le bundle).
 */
export { allerRetour, core, label, registerExtension, registerToolbarComponent, ui };
globalThis.tiptapSpip = Object.freeze({ registerExtension, registerToolbarComponent, core, ui, label, allerRetour });
