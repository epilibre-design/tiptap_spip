// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { acceptImages, trierFichiers, corrigerExtension, trierDepot } from '../../src/editor/deposer.js';
import { createEditor } from '../../src/editor/createEditor.js';
import { instances, tiptap_spip_init } from '../../src/main.js';

const CONFIG = { images: ['image/png', 'image/jpeg'], extensions: { 'image/jpeg': 'jpg', 'image/png': 'png' }, taille_image: 1000, documents: ['png', 'jpg', 'pdf', 'odt', 'svg'], documents_limite_image: ['png', 'jpg', 'svg'], taille_document: 5000 };
const fichier = (nom, type, taille = 10) => new File([new Uint8Array(taille)], nom, { type });
const depot = (files, { html = '', texte = '' } = {}) => ({ files, getData: (t) => ({ 'text/html': html, 'text/plain': texte })[t] ?? '' });

describe('corrigerExtension (corriger_extension de SPIP)', () => {
	it('jpeg → jpg, htm → html, tiff → tif, aif → aiff, mpeg → mpg ; autres inchangées', () => {
		expect(['jpeg', 'htm', 'tiff', 'aif', 'mpeg', 'pdf'].map(corrigerExtension)).toEqual(['jpg', 'html', 'tif', 'aiff', 'mpg', 'pdf']);
	});
});

describe('sélection des images annoncées', () => {
	const jpeg = { ...CONFIG, images: ['image/jpeg'] };
	it('filtre les extensions et leurs alias par MIME annoncé', () => {
		expect(acceptImages(jpeg)).toBe('image/jpeg,.jpg,.jpeg');
		expect(acceptImages({ ...CONFIG, images: [] })).toBe('');
	});

	it('résout le MIME vide, garde les octets et applique la limite image', async () => {
		const photo = new File(['abc'], 'PHOTO.JPEG', { lastModified: 10 });
		const pdf = fichier('x.pdf', 'application/pdf');
		const grand = fichier('grand.jpg', '', 1001);
		const faux = fichier('faux.jpg', 'application/pdf');
		const png = fichier('x.png', '');
		const tri = trierFichiers([photo, pdf, grand, faux, png, fichier('fin.jpg', 'image/jpeg')], jpeg, { imagesSeules: true });
		expect(tri.refuses).toEqual([pdf, grand, faux, png].map((fichier) => ({ fichier, raison: fichier === grand ? 'taille' : 'type' })));
		expect(tri.envoyer.map(f => f.name)).toEqual(['PHOTO.jpg', 'fin.jpg']);
		expect(tri.envoyer[0]).toMatchObject({ type: 'image/jpeg', lastModified: 10 });
		const lecteur = new FileReader();
		const contenu = new Promise(resolve => { lecteur.onload = () => resolve(lecteur.result); });
		lecteur.readAsText(tri.envoyer[0]);
		expect(await contenu).toBe('abc');
	});
});

describe('trierDepot (spec 10 §8)', () => {
	it('sans fichier : null (texte glissé, déplacement interne)', () => {
		expect(trierDepot(depot([], { texte: 'x' }), CONFIG)).toBeNull();
		expect(trierDepot(null, CONFIG)).toBeNull();
	});

	it('images et documents dans l\'ordre ; image renommée, document gardant son nom', () => {
		const tri = trierDepot(depot([fichier('', 'image/png'), fichier('Rapport final.PDF', 'application/pdf'), fichier('photo.jpeg', 'image/jpeg')]), CONFIG);
		expect(tri.refuses).toEqual([]);
		expect(tri.envoyer.map((f) => f.name.replace(/\d{8}-\d{6}/, 'D'))).toEqual(['capture-D.png', 'Rapport final.PDF', 'photo.jpg']);
	});

	it('fichiers et HTML (image glissée depuis une page) : les fichiers sont traités', () => {
		expect(trierDepot(depot([fichier('a.png', 'image/png')], { html: '<p>du texte</p>' }), CONFIG).envoyer).toHaveLength(1);
	});

	it('extension non déposable : refusée (type), sans bloquer les autres', () => {
		const exe = fichier('setup.exe', 'application/x-msdownload');
		const tri = trierDepot(depot([exe, fichier('a.pdf', 'application/pdf')]), CONFIG);
		expect(tri.refuses).toEqual([{ fichier: exe, raison: 'type' }]);
		expect(tri.envoyer.map((f) => f.name)).toEqual(['a.pdf']);
	});

	it('image hors liste blanche mais extension déposable (svg) : document, nom gardé', () => {
		expect(trierDepot(depot([fichier('logo.svg', 'image/svg+xml')]), CONFIG).envoyer.map((f) => f.name)).toEqual(['logo.svg']);
	});

	it('extension jpeg d\'un document : corrigée comme par medias', () => {
		const config = { ...CONFIG, images: [] };
		expect(trierDepot(depot([fichier('a.JPEG', 'image/jpeg')]), config).envoyer).toHaveLength(1);
	});

	it('taille d\'un SVG : taille_image, la limite que medias lui applique (getimagesize le reconnaît)', () => {
		const svg = fichier('logo.svg', 'image/svg+xml', 1001);
		expect(trierDepot(depot([svg]), CONFIG).refuses).toEqual([{ fichier: svg, raison: 'taille' }]);
		expect(trierDepot(depot([fichier('logo.svg', 'image/svg+xml', 999)]), CONFIG).envoyer).toHaveLength(1);
	});

	it('tailles : image (taille_image) et document (taille_document) ; 0 = sans limite', () => {
		const image = fichier('a.png', 'image/png', 1001);
		const pdf = fichier('a.pdf', 'application/pdf', 5001);
		expect(trierDepot(depot([image, pdf]), CONFIG).refuses).toEqual([{ fichier: image, raison: 'taille' }, { fichier: pdf, raison: 'taille' }]);
		expect(trierDepot(depot([image, pdf]), { ...CONFIG, taille_image: 0, taille_document: 0 }).envoyer).toHaveLength(2);
	});
});

const tick = () => new Promise((r) => setTimeout(r, 0));

const services = (...reponses) => ({
	container: document.createElement('div'),
	available: true,
	depot: () => CONFIG,
	call: vi.fn(async () => {
		const r = reponses.shift();
		await tick();
		if (r instanceof Error) throw r;
		return r;
	}),
});

const monterInstance = (source, s, { mode = 'visual', classe = '' } = {}) => {
	document.body.innerHTML = `<form><textarea class="inserer_barre_edition ${classe}" name="texte">${source}</textarea></form>`;
	tiptap_spip_init();
	const instance = [...instances][0];
	instance.services = s;
	// jsdom n'a pas de géométrie (elementFromPoint) : position du dépôt introuvable, sauf simulation
	instance.editor.view.posAtCoords = () => null;
	if (mode === 'source') instance.toggleMode({ focus: false });
	return instance;
};

/** Événement de glisser-déposer avec des fichiers (types : ['Files']). */
const glisser = (cible, type, files = [], { x = 0, y = 0 } = {}) => {
	const event = new Event(type, { bubbles: true, cancelable: true });
	Object.assign(event, { clientX: x, clientY: y });
	Object.defineProperty(event, 'dataTransfer', { value: { types: files.length || type !== 'drop' ? ['Files'] : [], files, dropEffect: 'none', getData: () => '' } });
	cible.dispatchEvent(event);
	return event;
};

afterEach(() => {
	for (const instance of [...instances]) instance.destroy();
	document.body.innerHTML = '';
	localStorage.clear();
});

describe('DepotFichiers (spec 10 §8)', () => {
	it('dépôt indisponible (services absents, en chargement ou sans annonce) : ni survol positif ni ouverture du fichier', () => {
		const instance = monterInstance('Texte', null);
		const surface = instance.editor.view.dom;
		for (const s of [null, { ...services(), depot: () => null }, { ...services(), available: false }]) {
			instance.services = s;
			const survol = glisser(surface, 'dragover');
			expect(survol.defaultPrevented).toBe(true);
			expect(survol.dataTransfer.dropEffect).toBe('none');
			expect(instance.wrapper.classList.contains('tts-editor--depot')).toBe(false);
		}
	});

	it('survol avec des fichiers : état visible, retiré à la sortie et après le dépôt', () => {
		const instance = monterInstance('Texte', services({ id_document: 9, raccourci: 'doc9' }));
		const { wrapper } = instance;
		const surface = instance.editor.view.dom;
		expect(glisser(surface, 'dragenter').defaultPrevented).toBe(true);
		expect(glisser(surface, 'dragover').defaultPrevented).toBe(true);
		expect(wrapper.classList.contains('tts-editor--depot')).toBe(true);
		expect(wrapper.dataset.ttsDepot).toBe('Déposer les fichiers');
		const sortie = new Event('dragleave', { bubbles: true });
		Object.defineProperty(sortie, 'relatedTarget', { value: document.body });
		surface.dispatchEvent(sortie);
		expect(wrapper.classList.contains('tts-editor--depot')).toBe(false);
		glisser(surface, 'dragover');
		glisser(surface, 'drop', [fichier('a.pdf', 'application/pdf')]);
		expect(wrapper.classList.contains('tts-editor--depot')).toBe(false);
	});

	it('glisser de fichiers sur l\'éditeur : invisible pour les zones de dépôt englobantes (Bigup sur #contenu)', () => {
		const instance = monterInstance('Texte', services({ id_document: 7, raccourci: 'doc7' }));
		const vus = [];
		for (const type of ['dragenter', 'dragover', 'dragleave', 'drop']) document.body.addEventListener(type, () => vus.push(type));
		const surface = instance.editor.view.dom;
		glisser(surface, 'dragenter');
		glisser(surface, 'dragover');
		const sortie = new Event('dragleave', { bubbles: true });
		Object.defineProperty(sortie, 'relatedTarget', { value: surface });
		surface.dispatchEvent(sortie);
		glisser(surface, 'drop', [fichier('a.pdf', 'application/pdf')]);
		// dragleave remonte : une zone englobante retire son état de survol quand on entre dans l'éditeur
		expect(vus).toEqual(['dragleave']);
	});

	it('glisser du texte (sans fichier) : laissé à ProseMirror, pas d\'état de survol', () => {
		const instance = monterInstance('Texte', services());
		const vus = [];
		instance.editor.view.dom.addEventListener('dragover', () => vus.push('dragover'));
		const event = new Event('dragover', { bubbles: true, cancelable: true });
		Object.defineProperty(event, 'dataTransfer', { value: { types: ['text/plain'], files: [] } });
		instance.editor.view.dom.dispatchEvent(event);
		// l'événement atteint le contenu (ProseMirror l'annule lui-même) ; l'éditeur ne s'en mêle pas
		expect(vus).toEqual(['dragover']);
		expect(instance.wrapper.classList.contains('tts-editor--depot')).toBe(false);
	});

	it('visuel : deux fichiers à la position du dépôt, dans l\'ordre, un appel chacun', async () => {
		const s = services({ id_document: 1, raccourci: 'doc1' }, { id_document: 2, raccourci: 'doc2' });
		const instance = monterInstance('Avant après', s);
		// jsdom n'a pas de géométrie : posAtCoords simulée au point du dépôt
		instance.editor.view.posAtCoords = () => ({ pos: 6, inside: -1 });
		const event = glisser(instance.editor.view.dom, 'drop', [fichier('a.pdf', 'application/pdf'), fichier('', 'image/png')]);
		expect(event.defaultPrevented).toBe(true);
		await vi.waitFor(() => expect(instance.envois.enCours()).toBe(0));
		expect(s.call.mock.calls.map(([op, , { fichier: f }]) => [op, f.name.replace(/\d{8}-\d{6}/, 'D')])).toEqual([['deposer_document', 'a.pdf'], ['deposer_document', 'capture-D.png']]);
		instance.bridge.flush();
		expect(instance.textarea.value).toBe('Avant<doc1><doc2> après');
	});

	it('visuel : dépôt dans un bloc de code : après le bloc', async () => {
		const instance = monterInstance('<code class="php">\n$a;\n</code>', services({ id_document: 3, raccourci: 'doc3' }));
		instance.editor.view.posAtCoords = () => ({ pos: 3, inside: 0 });
		glisser(instance.editor.view.dom, 'drop', [fichier('a.pdf', 'application/pdf')]);
		await vi.waitFor(() => expect(instance.envois.enCours()).toBe(0));
		instance.bridge.flush();
		expect(instance.textarea.value).toMatch(/<\/code>\n\n<doc3>$/);
	});

	it('source : fichiers après la sélection du textarea', async () => {
		const instance = monterInstance('Texte', services({ id_document: 4, raccourci: 'doc4' }), { mode: 'source' });
		instance.textarea.setSelectionRange(0, 3);
		const event = glisser(instance.textarea, 'drop', [fichier('a.pdf', 'application/pdf')]);
		expect(event.defaultPrevented).toBe(true);
		await vi.waitFor(() => expect(instance.envois.enCours()).toBe(0));
		expect(instance.textarea.value).toBe('Tex<doc4>te');
	});

	it('refus (type, services absents ou indisponibles) : preventDefault quand même, message, rien envoyé', () => {
		const s = services();
		const instance = monterInstance('Texte', s);
		const exe = glisser(instance.editor.view.dom, 'drop', [fichier('setup.exe', 'application/x-msdownload')]);
		expect(exe.defaultPrevented).toBe(true);
		expect(instance.etat.message.textContent).toBe('Type de fichier non accepté : setup.exe.');
		instance.services = null;
		expect(glisser(instance.editor.view.dom, 'dragover').defaultPrevented).toBe(true);
		expect(glisser(instance.editor.view.dom, 'drop', [fichier('a.pdf', 'application/pdf')]).defaultPrevented).toBe(true);
		expect(instance.etat.message.textContent).toBe('L’ajout de fichiers n’est pas disponible ici.');
		instance.services = { ...services(), depot: () => null };
		glisser(instance.editor.view.dom, 'drop', [fichier('a.pdf', 'application/pdf')]);
		expect(instance.etat.message.textContent).toBe('L’ajout de fichiers n’est pas disponible ici.');
		expect(s.call).not.toHaveBeenCalled();
	});

	it('mode source d\'un textarea .uploader (Crayons) : Tiptap traite le dépôt, Crayons ne voit aucun événement', async () => {
		const instance = monterInstance('Texte', services({ id_document: 6, raccourci: 'doc6' }), { mode: 'source', classe: 'uploader' });
		const { textarea } = instance;
		textarea.setSelectionRange(5, 5);
		// écouteurs de crayons/upload, posés sur le textarea (cQuery .on)
		const vus = [];
		for (const type of ['dragenter', 'dragover', 'drop']) textarea.addEventListener(type, () => vus.push(type));
		const etats = ['dragenter', 'dragover'].map((type) => glisser(textarea, type).defaultPrevented);
		expect(instance.wrapper.classList.contains('tts-editor--depot')).toBe(true);
		etats.push(glisser(textarea, 'drop', [fichier('a.pdf', 'application/pdf')]).defaultPrevented);
		expect(etats).toEqual([true, true, true]);
		expect(vus).toEqual([]);
		expect(instance.wrapper.classList.contains('tts-editor--depot')).toBe(false);
		await vi.waitFor(() => expect(instance.envois.enCours()).toBe(0));
		expect(textarea.value).toBe('Texte<doc6>');
	});

	it('visuel d\'un textarea .uploader : Tiptap traite le dépôt', async () => {
		const instance = monterInstance('Texte', services({ id_document: 5, raccourci: 'doc5' }), { classe: 'uploader' });
		instance.editor.commands.setTextSelection(6);
		expect(glisser(instance.editor.view.dom, 'drop', [fichier('a.pdf', 'application/pdf')]).defaultPrevented).toBe(true);
		await vi.waitFor(() => expect(instance.envois.enCours()).toBe(0));
		instance.bridge.flush();
		expect(instance.textarea.value).toBe('Texte<doc5>');
	});
});

describe('glisser interne (spec durcissement, O1)', () => {
	// non annulable : glisser permis par l'éditeur (cf. glisserInterne.test.js pour la règle)
	const debut = (cible) => cible.dispatchEvent(new Event('dragstart', { bubbles: true }));
	/** Écouteur sur un ancêtre de la zone, comme la zone étendue de Bigup sur #contenu. */
	const ancetre = () => {
		const vus = [];
		for (const type of ['dragenter', 'dragover', 'drop']) document.body.addEventListener(type, () => vus.push(type));
		return vus;
	};
	/** Sous-éditeur placé dans la zone, comme ceux des popovers de note et de multi. */
	const sousEditeur = (instance) => {
		const zone = document.createElement('div');
		instance.wrapper.append(zone);
		const sous = createEditor({ element: zone, source: 'Note' });
		sous.view.posAtCoords = () => null;
		return sous;
	};

	it('depuis l’éditeur principal : atteint la vue, ni envoi ni survol ni propagation', async () => {
		const s = services({ id_document: 1, raccourci: 'doc1' });
		const instance = monterInstance('Texte', s);
		const vus = ancetre();
		const recus = [];
		instance.editor.view.dom.addEventListener('drop', () => recus.push('drop'));
		debut(instance.editor.view.dom);
		glisser(instance.editor.view.dom, 'dragover');
		glisser(instance.editor.view.dom, 'drop', [fichier('a.png', 'image/png')]);
		await tick();
		expect(recus).toEqual(['drop']);
		expect(vus).toEqual([]);
		expect(instance.wrapper.classList.contains('tts-editor--depot')).toBe(false);
		expect(s.call).not.toHaveBeenCalled();
	});

	it('depuis un sous-éditeur de la zone : atteint sa vue, sans envoi ni propagation', async () => {
		const s = services({ id_document: 1, raccourci: 'doc1' });
		const instance = monterInstance('Texte', s);
		const sous = sousEditeur(instance);
		try {
			const vus = ancetre();
			const recus = [];
			sous.view.dom.addEventListener('dragover', () => recus.push('dragover'));
			sous.view.dom.addEventListener('drop', () => recus.push('drop'));
			debut(sous.view.dom);
			glisser(sous.view.dom, 'dragover');
			glisser(sous.view.dom, 'drop', [fichier('a.png', 'image/png')]);
			await tick();
			expect(recus).toEqual(['dragover', 'drop']);
			expect(vus).toEqual([]);
			expect(s.call).not.toHaveBeenCalled();
		} finally {
			sous.destroy();
		}
	});

	it('dépôt interne hors de la zone éditable : annulé, le navigateur n’ouvre pas le fichier', () => {
		const s = services();
		const instance = monterInstance('Texte', s);
		debut(instance.editor.view.dom);
		const event = glisser(instance.wrapper, 'drop', [fichier('a.png', 'image/png')]);
		expect(event.defaultPrevented).toBe(true);
		expect(s.call).not.toHaveBeenCalled();
	});

	it('d’une instance à une autre : ni envoi ni propagation', async () => {
		document.body.innerHTML = '<form><textarea class="inserer_barre_edition" name="a">A</textarea></form><form><textarea class="inserer_barre_edition" name="b">B</textarea></form>';
		tiptap_spip_init();
		const [a, b] = [...instances];
		a.editor.view.posAtCoords = () => null;
		const s = services({ id_document: 1, raccourci: 'doc1' });
		a.services = services();
		b.services = s;
		b.editor.view.posAtCoords = () => null;
		const vus = ancetre();
		debut(a.editor.view.dom);
		glisser(b.editor.view.dom, 'drop', [fichier('a.png', 'image/png')]);
		await tick();
		expect(vus).toEqual([]);
		expect(s.call).not.toHaveBeenCalled();
	});

	it('état effacé après drop, dragend ou dépôt hors zone : un vrai fichier est ensuite envoyé', async () => {
		const s = services({ id_document: 1, raccourci: 'doc1' }, { id_document: 2, raccourci: 'doc2' }, { id_document: 3, raccourci: 'doc3' });
		const instance = monterInstance('Texte', s);
		// services chargés à la demande : ils remplaceraient les services simulés pendant la boucle
		await instance.servicesPrets;
		instance.services = s;
		const vue = instance.editor.view.dom;
		const fin = [
			() => glisser(vue, 'drop', [fichier('x.png', 'image/png')]),
			() => vue.dispatchEvent(new Event('dragend', { bubbles: true })),
			() => glisser(document.body, 'drop', [fichier('x.png', 'image/png')]),
		];
		for (const [i, terminer] of fin.entries()) {
			debut(vue);
			terminer();
			glisser(vue, 'drop', [fichier('a.pdf', 'application/pdf')]);
			await vi.waitFor(() => expect(s.call).toHaveBeenCalledTimes(i + 1));
		}
	});

	it('sans glisser interne : comportement inchangé, propagation arrêtée en capture', () => {
		const instance = monterInstance('Texte', services());
		const vus = ancetre();
		expect(glisser(instance.editor.view.dom, 'dragover').defaultPrevented).toBe(true);
		expect(instance.wrapper.classList.contains('tts-editor--depot')).toBe(true);
		expect(vus).toEqual([]);
	});

	/** Glisser de texte seul : le dataTransfer ne porte pas Files. */
	const glisserTexte = (cible, type) => {
		const event = new Event(type, { bubbles: true, cancelable: true });
		Object.defineProperty(event, 'dataTransfer', { value: { types: ['text/plain'], files: [], dropEffect: 'none', getData: () => 'mot' } });
		cible.dispatchEvent(event);
		return event;
	};

	it('texte glissé dans le textarea en mode source : déplacement natif préservé', () => {
		const instance = monterInstance('Texte', services(), { mode: 'source' });
		const vus = ancetre();
		debut(instance.textarea);
		expect(glisserTexte(instance.textarea, 'dragover').defaultPrevented).toBe(false);
		expect(glisserTexte(instance.textarea, 'drop').defaultPrevented).toBe(false);
		expect(vus).toEqual(['dragover', 'drop']);
	});

	it('texte glissé de l’éditeur vers le textarea d’une autre instance en mode source : non annulé', () => {
		document.body.innerHTML = '<form><textarea class="inserer_barre_edition" name="a">A</textarea></form><form><textarea class="inserer_barre_edition" name="b">B</textarea></form>';
		tiptap_spip_init();
		const [a, b] = [...instances];
		a.editor.view.posAtCoords = () => null;
		b.toggleMode({ focus: false });
		debut(a.editor.view.dom);
		expect(glisserTexte(b.textarea, 'drop').defaultPrevented).toBe(false);
	});

	it('dragstart annulé par l’éditeur (glisser hors du modèle) : pas d’état interne, un vrai fichier est ensuite envoyé', async () => {
		const s = services({ id_document: 1, raccourci: 'doc1' });
		const instance = monterInstance('Texte', s);
		await instance.servicesPrets;
		instance.services = s;
		// posAtCoords → null (monterInstance) : SpipGlisserInterne annule ce glisser, aucun dragend ne suivra
		const depart = new Event('dragstart', { bubbles: true, cancelable: true });
		instance.editor.view.dom.dispatchEvent(depart);
		expect(depart.defaultPrevented).toBe(true);
		glisser(instance.editor.view.dom, 'drop', [fichier('a.pdf', 'application/pdf')]);
		await vi.waitFor(() => expect(s.call).toHaveBeenCalledTimes(1));
	});

	it('destroy : écouteurs du document retirés avec la dernière instance seulement', () => {
		document.body.innerHTML = '<form><textarea class="inserer_barre_edition" name="a">A</textarea></form><form><textarea class="inserer_barre_edition" name="b">B</textarea></form>';
		tiptap_spip_init();
		const [a, b] = [...instances];
		const retraits = vi.spyOn(document, 'removeEventListener');
		try {
			a.destroy();
			expect(retraits.mock.calls.filter(([type]) => type === 'drop')).toHaveLength(0);
			b.destroy();
			expect(retraits.mock.calls.filter(([type]) => type === 'drop')).toHaveLength(1);
			expect(retraits.mock.calls.filter(([type]) => type === 'dragend')).toHaveLength(1);
		} finally {
			retraits.mockRestore();
		}
	});
});

describe('sélecteur de fichiers', () => {
	it('réutilise le champ pour le même fichier et relit les formats à la validation', () => {
		const instance = monterInstance('Texte', services());
		const lancer = vi.spyOn(instance.envois, 'lancer').mockImplementation(() => {});
		const image = fichier('photo.png', 'image/png');
		instance.depot.choisirImages();
		const champ = instance.wrapper.querySelector('input[type=file]');
		Object.defineProperty(champ, 'files', { value: [image] });
		// jsdom ne renseigne pas value quand on simule le FileList.
		Object.defineProperty(champ, 'value', { writable: true, value: 'photo.png' });
		champ.dispatchEvent(new Event('change'));
		// vidé après traitement : le formulaire hôte ne garde pas de champ fichier renseigné
		expect(champ.value).toBe('');
		champ.value = 'photo.png';
		instance.depot.choisirImages();
		expect(champ.value).toBe('');
		champ.dispatchEvent(new Event('change'));
		expect(lancer).toHaveBeenCalledTimes(2);
		instance.depot.choisirImages();
		instance.services.depot = () => ({ ...CONFIG, images: [] });
		champ.dispatchEvent(new Event('change'));
		expect(instance.etat.message.textContent).toContain('photo.png');
		expect(document.activeElement).toBe(instance.editor.view.dom);
		expect(lancer).toHaveBeenCalledTimes(2);
	});

	it.each(['source', 'visual'])('relit la sélection, restaure le focus et ignore les événements après destruction (%s)', (mode) => {
		const instance = monterInstance('<code class="php">\nabcdef\n</code>', services(), { mode });
		const lancer = vi.spyOn(instance.envois, 'lancer').mockImplementation(() => {});
		const refus = vi.spyOn(instance.envois, 'signalerRefus');
		const cible = mode === 'visual' ? instance.editor.view.dom : instance.textarea;
		instance.depot.choisirImages();
		const champ = instance.wrapper.querySelector('input[type=file]');
		expect(champ.multiple).toBe(true);
		expect(champ.accept).toBe(acceptImages(CONFIG));
		champ.dispatchEvent(new Event('cancel'));
		expect(document.activeElement).toBe(cible);
		instance.depot.choisirImages();
		if (mode === 'visual') instance.editor.commands.setTextSelection(3);
		else instance.textarea.setSelectionRange(1, 3);
		const pdf = fichier('a.pdf', 'application/pdf');
		Object.defineProperty(champ, 'files', { value: [pdf, fichier('a.png', 'image/png'), fichier('b.png', 'image/png')] });
		champ.dispatchEvent(new Event('change'));
		expect(lancer.mock.calls[0][0].map(f => f.name)).toEqual(['a.png', 'b.png']);
		expect(lancer.mock.calls[0].slice(1)).toEqual([mode, mode === 'visual' ? instance.editor.state.doc.firstChild.nodeSize : undefined]);
		expect(refus).toHaveBeenCalledWith([{ fichier: pdf, raison: 'type' }]);
		expect(document.activeElement).toBe(cible);
		instance.destroy();
		champ.dispatchEvent(new Event('change'));
		expect(lancer).toHaveBeenCalledTimes(1);
	});
});
