// Glisser interne (spec durcissement de l'éditeur, O1 ; suivi S10) sur un site SPIP JETABLE : vrais
// glissers à la souris, dont le navigateur remplit lui-même le dataTransfer, dans l'éditeur principal,
// les sous-éditeurs de note et de multi et le mode source, sous la zone de dépôt étendue de Bigup
// (#contenu). Aucun glisser interne n'envoie de fichier ni n'atteint Bigup avec des fichiers ; le
// contenu glissé est déplacé.
// Usage et serveur : cf. article.e2e.js.
import { expect, test } from '@playwright/test';
import { configure, configurer, creerDocument, crlf, documents, ecrireTexte, editer, enregistrer, lireConfig, module, texte } from './site.js';

configure(test);

const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

test.beforeAll(() => configurer('tiptap_spip/coller_images', 'oui'));

/**
 * Observe la page : types du dataTransfer par événement (capture sur window, avant tout écouteur),
 * événements portant des fichiers reçus par #contenu (zone étendue de Bigup), classe drag-over de
 * Bigup, annulation finale de chaque événement, documents reçus par l'éditeur.
 */
const observer = (page) => page.evaluate(() => {
	const s10 = { types: {}, contenuFichiers: [], dragOver: false, recus: 0, annules: {} };
	window.__s10 = s10;
	const fichiers = (e) => [...(e.dataTransfer?.types ?? [])].includes('Files');
	for (const type of ['dragstart', 'dragenter', 'dragover', 'drop', 'dragend']) {
		window.addEventListener(type, (e) => {
			const liste = (s10.types[type] ??= []);
			const vus = [...(e.dataTransfer?.types ?? [])].join(',');
			if (!liste.includes(vus)) liste.push(vus);
		}, true);
		// dernier écouteur atteint : annulé ou non par l'éditeur et ProseMirror
		window.addEventListener(type, (e) => {
			s10.annules[type] = e.defaultPrevented;
		});
	}
	const contenu = document.querySelector('#contenu');
	for (const type of ['dragenter', 'dragover', 'drop']) {
		contenu.addEventListener(type, (e) => {
			if (fichiers(e) && !s10.contenuFichiers.includes(type)) s10.contenuFichiers.push(type);
		});
	}
	new MutationObserver(() => {
		if (contenu.classList.contains('drag-over')) s10.dragOver = true;
	}).observe(contenu, { attributes: true, attributeFilter: ['class'] });
	document.addEventListener('tiptap-spip:document-recu', () => s10.recus++);
});
const releve = (page) => page.evaluate(() => window.__s10);

/** Glisser à la souris de `depuis` ({ x, y }) à `vers` ({ x, y }), coordonnées de la fenêtre. */
const glisser = async (page, depuis, vers) => {
	await page.mouse.move(depuis.x, depuis.y);
	await page.mouse.down();
	await page.mouse.move(depuis.x + 6, depuis.y + 6, { steps: 3 });
	await page.mouse.move(vers.x, vers.y, { steps: 10 });
	await page.mouse.up();
	await page.waitForTimeout(300);
};
const centre = async (locator) => {
	const b = await locator.boundingBox();
	return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
};
/** Point juste après le dernier texte de l'élément, hors des aperçus de modèles. */
const finDe = (locator) => locator.evaluate((el) => {
	const marche = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, {
		acceptNode: (n) => (n.textContent.trim() && !n.parentElement.closest('.tts-model') ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP),
	});
	let dernier = null;
	while (marche.nextNode()) dernier = marche.currentNode;
	const range = document.createRange();
	range.selectNodeContents(dernier);
	const rects = [...range.getClientRects()];
	const r = rects[rects.length - 1];
	return { x: r.right - 1, y: r.top + r.height / 2 };
});
/** Contenu du premier paragraphe : textes et modèles, dans l'ordre. */
const ordre = (locator) => locator.evaluate((el) => [...el.querySelector('p').childNodes]
	.map((n) => (n.nodeType === Node.TEXT_NODE ? n.textContent.trim() : n.classList?.contains('tts-model') ? 'MODELE' : ''))
	.filter(Boolean));

/**
 * Un glisser a eu lieu, rien n'a quitté la page : pas d'envoi de l'éditeur, Bigup jamais atteint par
 * un fichier ni mis en survol, documents inchangés. Types relevés consignés en annotation.
 */
const aucunDepot = async (page, id, avant, etape) => {
	const r = await releve(page);
	test.info().annotations.push({ type: `dataTransfer ${etape}`, description: JSON.stringify(r.types) });
	expect(r.types.dragstart, 'le navigateur a commencé un glisser').toBeDefined();
	expect(r.types.drop, 'le navigateur a déposé').toBeDefined();
	expect(r.recus).toBe(0);
	expect(r.contenuFichiers).toEqual([]);
	expect(r.dragOver).toBe(false);
	await expect(page.locator('.tts-envoi')).toHaveCount(0);
	expect(documents('article', id)).toHaveLength(avant);
	return r;
};

/** Article dont le texte référence un document image créé pour lui ; zone d'édition à l'écran. */
const editerAvecImage = async (page, gabarit) => {
	let doc;
	const id = await editer(page, '', { avant: (id) => {
		doc = creerDocument(id);
		ecrireTexte(id, gabarit(doc));
	} });
	await page.locator('.tts-editor').scrollIntoViewIfNeeded();
	return { id, doc, docs: documents('article', id).length };
};
const principal = '.tts-editor > .tts-content .ProseMirror';

test('éditeur principal : modèle en bloc avec aperçu image déplacé, ni envoi ni Bigup', async ({ page }) => {
	const { id, doc, docs } = await editerAvecImage(page, (doc) => `Avant\n\n<doc${doc}>\n\nAprès`);
	const image = page.locator(`${principal} .tts-model-block img`);
	await expect(image).toBeVisible({ timeout: 10_000 });
	await observer(page);
	await glisser(page, await centre(image), await finDe(page.locator(`${principal} > p`).last()));
	await aucunDepot(page, id, docs, 'bloc');
	await enregistrer(page);
	expect(texte(id)).toBe(crlf(`Avant\n\nAprès\n\n<doc${doc}>`));
});

test('éditeur principal : image d\'un modèle en ligne, aucun glisser ne commence', async ({ page }) => {
	// spipModel n'est pas draggable : ProseMirror sélectionne le nœud au mousedown, le navigateur ne
	// commence pas de glisser de l'image (constaté dans les trois moteurs) ; sinon SpipGlisserInterne
	// l'annulerait (cf. multi)
	const { id, doc, docs } = await editerAvecImage(page, (doc) => `Un <doc${doc}|left> deux trois`);
	const image = page.locator(`${principal} p .tts-model img`);
	await expect(image).toBeVisible({ timeout: 10_000 });
	await observer(page);
	await glisser(page, await centre(image), await finDe(page.locator(`${principal} > p`)));
	const r = await releve(page);
	test.info().annotations.push({ type: 'dataTransfer en ligne', description: JSON.stringify(r.types) });
	expect(r.types).toEqual({});
	expect(r.recus).toBe(0);
	expect(documents('article', id)).toHaveLength(docs);
	await enregistrer(page);
	expect(texte(id)).toBe(`Un <doc${doc}|left> deux trois`);
});

test('éditeur principal : texte sélectionné glissé, ni envoi ni Bigup', async ({ page }) => {
	const id = await editer(page, 'Premier mot\n\nSecond');
	await page.locator('.tts-editor').scrollIntoViewIfNeeded();
	const docs = documents('article', id).length;
	const depuis = await page.locator(`${principal} p`).first().evaluate((p) => {
		const range = document.createRange();
		range.setStart(p.firstChild, 0);
		range.setEnd(p.firstChild, 'Premier'.length);
		window.getSelection().removeAllRanges();
		window.getSelection().addRange(range);
		const r = range.getBoundingClientRect();
		return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
	});
	await page.waitForTimeout(100);
	await observer(page);
	await glisser(page, depuis, await finDe(page.locator(`${principal} p`).last()));
	await aucunDepot(page, id, docs, 'texte');
	await enregistrer(page);
	expect(texte(id)).toMatch(/^ ?mot\r\n\r\nSecond ?Premier$/);
});

test('sous-éditeur de note : modèle glissé dans la note puis vers l\'éditeur principal, ni envoi ni Bigup', async ({ page }) => {
	const { id, docs } = await editerAvecImage(page, (doc) => `Texte[[Note un deux\n\n<doc${doc}>]] fin`);
	await page.locator(`${principal} .tts-note`).first().click();
	const sous = page.locator('.tts-note__texte .ProseMirror');
	const image = sous.locator('.tts-model-block img');
	await expect(image).toBeVisible({ timeout: 10_000 });
	await observer(page);
	await glisser(page, await centre(image), await finDe(sous.locator('p').first()));
	await aucunDepot(page, id, docs, 'dans la note');
	expect(await ordre(sous)).toEqual(['Note un deux']);
	await expect(sous.locator('.tts-model')).toHaveCount(1);
	await observer(page);
	await glisser(page, await centre(sous.locator('.tts-model img')), await finDe(page.locator(`${principal} > p`).first()));
	await aucunDepot(page, id, docs, 'note vers principal');
});

test('sous-éditeur de multi : image d\'un modèle en ligne, glisser annulé dès son début', async ({ page }) => {
	// spipModel n'est pas draggable : glisser natif de l'image, hors du modèle ProseMirror, annulé
	// par SpipGlisserInterne (décision de Gilles)
	const langues = lireConfig('langues_multilingue');
	configurer('langues_multilingue', 'fr,en');
	try {
		const { id, docs } = await editerAvecImage(page, (doc) => `Avant <multi>[fr]un <doc${doc}> deux[en]one</multi> après`);
		await page.locator(`${principal} .tts-multi`).first().click();
		const sous = page.locator('.tts-multi__texte .ProseMirror').first();
		const image = sous.locator('.tts-model img');
		await expect(image).toBeVisible({ timeout: 10_000 });
		await observer(page);
		await glisser(page, await centre(image), await finDe(sous.locator('p')));
		const r = await releve(page);
		test.info().annotations.push({ type: 'dataTransfer multi', description: JSON.stringify(r.types) });
		expect(r.annules.dragstart).toBe(true);
		expect(r.types.drop).toBeUndefined();
		expect(r.recus).toBe(0);
		expect(r.contenuFichiers).toEqual([]);
		expect(documents('article', id)).toHaveLength(docs);
		expect(await ordre(sous)).toEqual(['un', 'MODELE', 'deux']);
	} finally {
		configurer('langues_multilingue', langues);
	}
});

/** Glisse à la souris les quatre premiers caractères du textarea vers la fin de sa première ligne. */
const glisserDansTextarea = async (page, textarea) => {
	await textarea.evaluate((t) => {
		t.focus();
		t.setSelectionRange(0, 4);
	});
	const boite = await textarea.boundingBox();
	const style = await textarea.evaluate((t) => {
		const s = getComputedStyle(t);
		return { gauche: parseFloat(s.paddingLeft), haut: parseFloat(s.paddingTop), ligne: parseFloat(s.lineHeight) || parseFloat(s.fontSize) * 1.3 };
	});
	const y = boite.y + style.haut + style.ligne / 2;
	await glisser(page, { x: boite.x + style.gauche + 6, y }, { x: boite.x + boite.width - 30, y });
	return textarea.inputValue();
};

test('mode source : texte glissé dans le textarea, comme sans l\'éditeur', async ({ page }) => {
	// référence : le même glisser dans le textarea natif, éditeur bloqué. Sous Playwright, le texte
	// n'y est pas déplacé (action par défaut du drop non rejouée par l'émulation) : on compare
	const temoin = await page.context().newPage();
	await editer(temoin, 'AAAA BBBB CCCC', { sansEditeur: true });
	const natif = temoin.locator('textarea[name=texte]');
	await natif.scrollIntoViewIfNeeded();
	const reference = await glisserDansTextarea(temoin, natif);
	await temoin.close();

	const id = await editer(page, 'AAAA BBBB CCCC');
	await page.locator('.tts-editor').scrollIntoViewIfNeeded();
	const docs = documents('article', id).length;
	await module(page);
	await page.evaluate(() => [...window.__tts.instances][0].toggleMode());
	const textarea = page.locator('.tts-editor textarea');
	await expect(textarea).toBeVisible();
	await observer(page);
	const valeur = await glisserDansTextarea(page, textarea);
	const r = await aucunDepot(page, id, docs, 'source');
	test.info().annotations.push({ type: 'textarea', description: JSON.stringify({ reference, valeur }) });
	expect(r.annules.drop, 'drop laissé au textarea').toBe(false);
	// Firefox rejoue l'action par défaut de l'émulation (texte déplacé), pas forcément pour le témoin
	expect([reference, ' BBBB CCCCAAAA']).toContain(valeur);
});

test('après un glisser interne : un fichier venu de l\'extérieur est envoyé, Bigup garde sa zone', async ({ page }) => {
	const { id, docs } = await editerAvecImage(page, (doc) => `Avant\n\n<doc${doc}>\n\nAprès`);
	const image = page.locator(`${principal} .tts-model-block img`);
	await expect(image).toBeVisible({ timeout: 10_000 });
	await glisser(page, await centre(image), await finDe(page.locator(`${principal} > p`).last()));
	// dépôt de fichier « système » (DataTransfer construit, sans dragstart) dans l'éditeur
	await page.evaluate((PNG) => {
		const cible = document.querySelector('.tts-editor > .tts-content .ProseMirror p');
		const rect = cible.getBoundingClientRect();
		const dt = new DataTransfer();
		dt.items.add(new File([Uint8Array.from(atob(PNG), (c) => c.charCodeAt(0))], 'image.png', { type: 'image/png' }));
		for (const type of ['dragenter', 'dragover', 'drop']) {
			const e = new Event(type, { bubbles: true, cancelable: true });
			Object.assign(e, { clientX: rect.right - 2, clientY: rect.top + 8 });
			Object.defineProperty(e, 'dataTransfer', { value: dt });
			cible.dispatchEvent(e);
		}
	}, PNG);
	await expect(page.locator(`${principal} .tts-model`)).toHaveCount(2, { timeout: 10_000 });
	await expect(page.locator('.tts-envoi')).toHaveCount(0, { timeout: 10_000 });
	expect(documents('article', id)).toHaveLength(docs + 1);
	// zone de Bigup hors de l'éditeur : un fichier qui la survole est toujours pris par Bigup
	const bigup = await page.evaluate(() => {
		const contenu = document.querySelector('#contenu');
		const hors = [...contenu.querySelectorAll('h1, .titrem, .entete-formulaire')].find((el) => !el.closest('.tts-editor')) ?? contenu;
		const dt = new DataTransfer();
		dt.items.add(new File(['x'], 'a.pdf', { type: 'application/pdf' }));
		const e = new Event('dragover', { bubbles: true, cancelable: true });
		Object.defineProperty(e, 'dataTransfer', { value: dt });
		hors.dispatchEvent(e);
		return { annule: e.defaultPrevented, survol: contenu.classList.contains('drag-over') };
	});
	test.info().annotations.push({ type: 'bigup', description: JSON.stringify(bigup) });
	expect(bigup).toEqual({ annule: true, survol: true });
});
