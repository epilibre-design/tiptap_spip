import { label } from '../ui/labels.js';
import { nommer } from './collerImage.js';

/**
 * Glisser-déposer de fichiers (spec 10 §8) : arbitrage du dépôt, état de survol de la zone d'édition,
 * position du dépôt, et partage avec le dépôt expérimental de Crayons.
 */

/**
 * Extension telle que medias la cherche. Provenance : table de corriger_extension()
 * (ecrire/inc/documents.php, SPIP 4.4.21), © Arnaud Martin, Antoine Pitrou, Philippe Rivière,
 * Emmanuel Saint-James, licence GNU GPL ; recopiée en JavaScript le 2026-10-15.
 */
const CORRECTIONS = { htm: 'html', jpeg: 'jpg', tiff: 'tif', aif: 'aiff', mpeg: 'mpg' };
export const corrigerExtension = (extension) => {
	const e = extension.replace(/[^a-z0-9]/gi, '');
	return CORRECTIONS[e] ?? e;
};

const extensionDe = (nom) => corrigerExtension((nom.match(/\.([^.]+)$/)?.[1] ?? '').toLowerCase());

/** Filtre du sélecteur natif, limité aux images annoncées pour ce champ. */
export function acceptImages(config) {
	const jetons = new Set();
	for (const type of config.images) {
		jetons.add(type);
		const extension = config.extensions[type];
		if (!extension) continue;
		jetons.add(`.${extension}`);
		for (const [alias, canonique] of Object.entries(CORRECTIONS)) {
			if (canonique === extension) jetons.add(`.${alias}`);
		}
	}
	return [...jetons].join(',');
}

/**
 * Arbitrage d'un dépôt : chaque fichier est traité, dans l'ordre, même accompagné de HTML ou de texte.
 * Une image de la liste blanche est renommée comme au collage ; un autre fichier est accepté si son
 * extension est déposable, et garde son nom.
 *
 * @param {DataTransfer|null} donnees
 * @param {{ images: string[], extensions: Record<string, string>, taille_image: number,
 *           documents: string[], documents_limite_image: string[], taille_document: number }} config
 *        tailles 0 : sans limite ; documents_limite_image : extensions que medias borne par
 *        _IMG_MAX_SIZE (liste de limite de taille, pas de types d'images)
 * @returns {{ envoyer: File[], refuses: { fichier: File, raison: 'type'|'taille' }[] } | null}
 *          null : pas de fichier (le dépôt n'est pas pour l'éditeur)
 */
export function trierDepot(donnees, config) {
	return trierFichiers(donnees?.files ?? [], config);
}

export function trierFichiers(fichiers, config, { imagesSeules = false } = {}) {
	if (!fichiers.length) return null;
	const envoyer = [];
	const refuses = [];
	for (const fichier of fichiers) {
		let type = fichier.type;
		if (imagesSeules && type === '') {
			const extension = extensionDe(fichier.name);
			type = config.images.find(mime => config.extensions[mime] === extension);
		}
		const image = config.images.includes(type);
		const extension = image ? config.extensions[type] : extensionDe(fichier.name);
		// limite de medias : _IMG_MAX_SIZE pour les extensions qu'il borne ainsi (svg, swf…), _DOC_MAX_SIZE sinon
		const taille = image || config.documents_limite_image.includes(extension) ? config.taille_image : config.taille_document;
		if (!image && (imagesSeules || !config.documents.includes(extension))) refuses.push({ fichier, raison: 'type' });
		else if (taille && fichier.size > taille) refuses.push({ fichier, raison: 'taille' });
		else if (image) {
			const original = type === fichier.type ? fichier : new File([fichier], fichier.name, { type, lastModified: fichier.lastModified });
			envoyer.push(nommer(original, new Date(), config.extensions));
		} else envoyer.push(fichier);
	}
	return { envoyer, refuses };
}

const porteFichiers = (event) => [...(event.dataTransfer?.types ?? [])].includes('Files');

/**
 * Glisser commencé dans une zone d'édition de la page (spec durcissement, O1) : éditeur principal,
 * sous-éditeur de note ou de multi, autre instance. Partagé par les instances. view.dragging ne
 * suffit pas : celui de l'éditeur principal ignore les sous-éditeurs, et ProseMirror le remet à null
 * avant la remontée du drop. Un dragstart ne vient jamais d'un fichier du système. Le textarea du mode
 * source n'est pas une zone d'édition ProseMirror : son glisser de texte reste natif.
 */
const glisserEnCours = { interne: false };
const finGlisser = () => {
	glisserEnCours.interne = false;
};
let instancesActives = 0;
const REMONTEE = ['dragenter', 'dragover', 'drop'];

/**
 * Glisser-déposer de fichiers sur la zone d'une instance (spec 10 §8). Écouteurs en capture sur le
 * wrapper : ils passent avant ProseMirror, qui ne voit pas un dépôt de fichiers, et arrêtent la
 * propagation : une zone de dépôt englobante (Bigup étend celle de la boîte Documents à #contenu) ne
 * voit pas un glisser de fichiers au-dessus de l'éditeur. dragleave remonte : en entrant dans
 * l'éditeur, elle retire son état de survol. Tout survol ou dépôt
 * de fichiers est annulé (preventDefault), même refusé : sinon le navigateur ouvrirait le fichier à la
 * place de la page. Le textarea de la zone en fait partie : en mode source, les écouteurs que
 * crayons/upload y pose ne voient pas le glisser, l'éditeur seul traite le dépôt.
 * Un glisser interne est laissé à la vue ProseMirror ciblée, puis caché en remontée aux zones
 * englobantes : Bigup traite un drop portant des fichiers même annulé.
 */
export class DepotFichiers {
	/**
	 * @param {{ wrapper: HTMLElement, editor: import('@tiptap/core').Editor,
	 *           envois: import('./envois.js').Envois, services: () => ?import('../services/cvt.js').Services,
	 *           mode: () => 'visual'|'source', focus: () => void, signaler: (texte: string) => void }} options
	 */
	constructor({ wrapper, editor, envois, services, mode, focus, signaler }) {
		Object.assign(this, { wrapper, editor, envois, services, mode, focus, signaler });
		this.onSurvol = (event) => {
			if (glisserEnCours.interne || !porteFichiers(event)) return;
			event.preventDefault();
			// les zones de dépôt englobantes (Bigup, boîte Documents : #contenu) ne voient pas un glisser
			// que l'éditeur prend : leur état de survol resterait affiché, le dépôt ne leur parvenant pas
			event.stopPropagation();
			// dépôt indisponible (anonyme, services en chargement ou refusés) : ni invitation, ni
			// ouverture du fichier par le navigateur (spec dépôt en forum, « Parcours »)
			const disponible = Boolean(this.configuration());
			if (event.dataTransfer) event.dataTransfer.dropEffect = disponible ? 'copy' : 'none';
			this.survol(disponible);
		};
		this.onSortie = (event) => {
			// sortie de la zone : pas vers un de ses descendants
			if (!this.wrapper.contains(event.relatedTarget)) this.survol(false);
		};
		this.onDepot = (event) => {
			if (glisserEnCours.interne || !porteFichiers(event)) return;
			event.preventDefault();
			event.stopPropagation();
			this.survol(false);
			this.deposer(event);
		};
		// remontée, après les vues : un glisser qu'elles annulent (SpipGlisserInterne) n'a pas de dragend
		this.onDebutGlisser = (event) => {
			if (event.defaultPrevented) return;
			const origine = event.target?.nodeType === Node.ELEMENT_NODE ? event.target : event.target?.parentElement;
			if (origine?.closest('.ProseMirror')) glisserEnCours.interne = true;
		};
		// remontée, après la vue ciblée : hors de la zone éditable, le navigateur n'ouvre pas le fichier.
		// Sans Files (texte seul), rien à cacher ni à annuler : un textarea en mode source le reçoit
		this.onRemontee = (event) => {
			if (!glisserEnCours.interne) return;
			if (event.type === 'drop') finGlisser();
			if (!porteFichiers(event)) return;
			event.stopPropagation();
			if (!event.defaultPrevented) event.preventDefault();
		};
		wrapper.addEventListener('dragstart', this.onDebutGlisser);
		wrapper.addEventListener('dragend', finGlisser, true);
		for (const type of REMONTEE) wrapper.addEventListener(type, this.onRemontee);
		// glisser terminé hors de toute zone d'édition
		if (instancesActives++ === 0) {
			document.addEventListener('drop', finGlisser);
			document.addEventListener('dragend', finGlisser, true);
		}
		wrapper.addEventListener('dragenter', this.onSurvol, true);
		wrapper.addEventListener('dragover', this.onSurvol, true);
		wrapper.addEventListener('dragleave', this.onSortie, true);
		wrapper.addEventListener('drop', this.onDepot, true);
	}

	survol(actif) {
		this.wrapper.classList.toggle('tts-editor--depot', actif);
		if (actif) this.wrapper.dataset.ttsDepot = label('depot_indication');
		else delete this.wrapper.dataset.ttsDepot;
	}

	/** Annonce du dépôt par des services disponibles, null sinon. */
	configuration() {
		const services = this.services();
		return services?.available ? services.depot() : null;
	}

	deposer(event) {
		this.traiter(event.dataTransfer?.files ?? [], { event });
	}

	choisirImages() {
		const config = this.configuration();
		if (this.detruit || !config?.images.length) return;
		if (!this.champ) {
			const champ = document.createElement('input');
			champ.type = 'file';
			champ.hidden = true;
			champ.multiple = true;
			champ.onchange = () => {
				this.traiter(champ.files, { imagesSeules: true });
				// fichiers déjà transmis : le champ, dans le formulaire hôte, ne doit pas rester renseigné
				champ.value = '';
				this.focus();
			};
			champ.oncancel = this.focus;
			this.wrapper.append(champ);
			this.champ = champ;
		}
		this.champ.accept = acceptImages(config);
		this.champ.value = '';
		this.champ.click();
	}

	traiter(fichiers, { event, imagesSeules = false }) {
		const config = this.configuration();
		if (!config) {
			this.signaler(label('depot_indisponible'));
			return;
		}
		const tri = trierFichiers(fichiers, config, { imagesSeules });
		if (!tri) return;
		this.envois.signalerRefus(tri.refuses);
		if (!tri.envoyer.length) return;
		const mode = this.mode();
		this.envois.lancer(tri.envoyer, mode, mode === 'visual' ? this.position(event) : undefined);
	}

	/**
	 * Visuel : point du dépôt dans le contenu ; dans un bloc de code, après ce bloc ; hors du contenu ou
	 * sans position, après la sélection.
	 */
	position(event) {
		const { view } = this.editor;
		const trouve = event && view.dom.contains(event.target) ? view.posAtCoords({ left: event.clientX, top: event.clientY }) : null;
		const $pos = trouve ? view.state.doc.resolve(trouve.pos) : view.state.selection.$to;
		for (let d = $pos.depth; d > 0; d--) {
			if ($pos.node(d).type.spec.code) return $pos.after(d);
		}
		return $pos.pos;
	}

	destroy() {
		if (this.detruit) return;
		this.detruit = true;
		if (this.champ) {
			this.champ.onchange = null;
			this.champ.oncancel = null;
			this.champ.remove();
		}
		this.survol(false);
		this.wrapper.removeEventListener('dragenter', this.onSurvol, true);
		this.wrapper.removeEventListener('dragover', this.onSurvol, true);
		this.wrapper.removeEventListener('dragleave', this.onSortie, true);
		this.wrapper.removeEventListener('drop', this.onDepot, true);
		this.wrapper.removeEventListener('dragstart', this.onDebutGlisser);
		this.wrapper.removeEventListener('dragend', finGlisser, true);
		for (const type of REMONTEE) this.wrapper.removeEventListener(type, this.onRemontee);
		if (--instancesActives === 0) {
			document.removeEventListener('drop', finGlisser);
			document.removeEventListener('dragend', finGlisser, true);
			finGlisser();
		}
	}
}
