// Dépôt dans les forums publics (spec dépôt en forum) sur un site SPIP JETABLE : membre connecté,
// anonyme, autre membre ; prévisualisation et confirmation natives, rattachement au nouveau message.
// Usage et serveur : cf. article.e2e.js ; le plugin tts_test fournit les pages tts_forum(_ajax).
import { expect, test } from '@playwright/test';
import { activer, configure, configurer, creerAuteur, enAttente, forum, imageBase64, messages, module, php, publier, statutForum } from './site.js';

configure(test);

// formats des forums réglés par forum() : remis à leur valeur d'origine en fin de suite (nettoyage.js)
test.beforeAll(() => {
	activer('tts_test');
	configurer('tiptap_spip/public', 'oui');
});

/** Article publié à forum ouvert, et session du membre (ou aucune) dans le navigateur. */
async function ouvrir(page, { membre = true, accepter = 'pos', ajax = false, formats, idAuteur } = {}) {
	const auteur = idAuteur ?? creerAuteur('6forum');
	const { id_article: id, cookie } = JSON.parse(php(['preparer', 'tts-e2e', 'Forum tiptap_spip', String(auteur)], ''));
	publier(id);
	forum(id, accepter, formats);
	if (membre) {
		const url = new URL(process.env.TTS_URL);
		await page.context().addCookies([{ name: 'spip_session', value: cookie, domain: url.hostname, path: '/' }]);
	}
	await page.goto(`/spip.php?page=tts_forum${ajax ? '_ajax' : ''}&id_article=${id}&var_mode=calcul`);
	return { id, auteur };
}

const zone = '.formulaire_forum .tts-editor';
// images de l'éditeur, sans le séparateur que ProseMirror place après un nœud en ligne
const images = `${zone} img:not(.ProseMirror-separator)`;

/** Dépôt d'un fichier sur l'éditeur, comme depot.e2e.js. */
const deposer = (page, fichiers) => page.evaluate(([selecteur, fichiers]) => {
	const cible = document.querySelector(selecteur).querySelector('.ProseMirror');
	const rect = cible.getBoundingClientRect();
	const dt = new DataTransfer();
	for (const { nom, type, base64 } of fichiers) {
		dt.items.add(new File([Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))], nom, { type }));
	}
	const etats = {};
	for (const type of ['dragenter', 'dragover', 'drop']) {
		const event = new Event(type, { bubbles: true, cancelable: true });
		Object.assign(event, { clientX: rect.right - 2, clientY: rect.top + 8 });
		Object.defineProperty(event, 'dataTransfer', { value: dt });
		cible.dispatchEvent(event);
		etats[type] = { annule: event.defaultPrevented, effet: dt.dropEffect };
	}
	return etats;
}, [zone, fichiers]);

const jpg = () => ({ nom: 'photo.jpg', type: 'image/jpeg', base64: imageBase64('jpg') });
const source = (page) => page.locator('.formulaire_forum textarea[name="texte"]').inputValue();

/** Envois terminés : plus de marqueur, ni dans l'éditeur visuel ni, en mode source, dans le texte. */
async function envoisTermines(page) {
	await expect(page.locator('.tts-envoi')).toHaveCount(0, { timeout: 10_000 });
	await expect.poll(() => source(page), { timeout: 10_000 }).not.toContain('<!-- envoi ');
}

/**
 * Raccourci saisi en mode source : tapé dans l'éditeur visuel, « < » reste du texte littéral et
 * n'arriverait jamais au serveur comme modèle. Le forum exige dix caractères au moins
 * (_FORUM_LONGUEUR_MINI) : le raccourci est précédé d'une phrase.
 */
async function saisirEnSource(page, texte) {
	await module(page);
	await page.evaluate(() => [...window.__tts.instances][0].toggleMode());
	const textarea = page.locator('.formulaire_forum textarea[name="texte"]');
	await textarea.click();
	await textarea.pressSequentially(`Voici le document ${texte}`);
}

async function previsualiserPuisConfirmer(page) {
	await page.locator('.formulaire_forum input[name="previsualiser_message"]').click();
	await expect(page.locator('input[name="confirmer_previsu_forum"]')).toBeVisible();
	await page.locator('input[name="confirmer_previsu_forum"]').click();
}

test.describe('membre connecté', () => {
	test('PNG + PDF puis PDF seul : filtre du bouton et pièce jointe SPIP', async ({ page }) => {
		const { id, auteur } = await ouvrir(page, { formats: 'png,pdf' });
		const bouton = page.locator(`${zone} .tts-outil--ajouterImage`);
		const [choix] = await Promise.all([page.waitForEvent('filechooser'), bouton.click()]);
		expect(await choix.element().getAttribute('accept')).toBe('image/png,.png');
		await choix.setFiles({ name: 'photo.png', mimeType: 'image/png', buffer: Buffer.from(imageBase64(), 'base64') });
		await expect(page.locator(images)).toHaveCount(1);
		expect(enAttente(auteur)).toHaveLength(1);
		forum(id, 'pos', 'pdf');
		await page.reload();
		await expect(page.locator(`${zone} .ProseMirror`)).toBeVisible();
		await expect(bouton).toBeHidden();
		const jointe = page.locator('.formulaire_forum input[name="ajouter_document"]');
		await jointe.setInputFiles({ name: 'notes.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\n%%EOF') });
		expect(await jointe.evaluate(champ => champ.files[0].name)).toBe('notes.pdf');
	});

	test('nouveau sujet : dépôt JPG, <docN>, aperçu, prévisualisation puis confirmation, rattachement', async ({ page }) => {
		const { id, auteur } = await ouvrir(page);
		await page.locator('.formulaire_forum input[name="titre"]').fill('Un sujet');
		await page.locator(`${zone} .ProseMirror`).click();
		await page.keyboard.type('Voici la photo');
		const etats = await deposer(page, [jpg()]);
		expect(etats.drop.annule).toBe(true);
		await envoisTermines(page);
		const [doc] = enAttente(auteur);
		expect(doc).toBeGreaterThan(0);
		await expect(page.locator(images)).toHaveCount(1);
		await previsualiserPuisConfirmer(page);
		const [message] = messages(id);
		expect(message.texte).toContain(`<doc${doc}>`);
		expect(message.documents).toEqual([{ id_document: doc, vu: 'oui', statut: 'publie' }]);
		expect(enAttente(auteur)).toEqual([]);
		await page.goto(`/spip.php?page=tts_forum&id_article=${id}&var_mode=calcul`);
		await expect(page.locator(`.tts-message[data-id="${message.id_forum}"] img`)).toHaveCount(1);
	});

	test('mode source et soumission AJAX : même parcours', async ({ page }) => {
		const { id, auteur } = await ouvrir(page, { ajax: true });
		await page.locator('.formulaire_forum input[name="titre"]').fill('En source');
		// bascule en mode source, comme depot.e2e.js
		await module(page);
		await page.evaluate(() => [...window.__tts.instances][0].toggleMode());
		// dix caractères au moins (_FORUM_LONGUEUR_MINI), dépôt à la fin du texte
		await page.locator('.formulaire_forum textarea[name="texte"]').fill('Voici le document ');
		await page.locator('.formulaire_forum textarea[name="texte"]').evaluate((t, base64) => {
			t.setSelectionRange(t.value.length, t.value.length);
			const dt = new DataTransfer();
			dt.items.add(new File([Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))], 'photo.jpg', { type: 'image/jpeg' }));
			for (const type of ['dragenter', 'dragover', 'drop']) {
				const event = new Event(type, { bubbles: true, cancelable: true });
				Object.defineProperty(event, 'dataTransfer', { value: dt });
				t.dispatchEvent(event);
			}
		}, imageBase64('jpg'));
		await envoisTermines(page);
		const docs = enAttente(auteur);
		expect(docs.length).toBeGreaterThan(0);
		expect(await source(page)).toContain(`<doc${docs.at(-1)}>`);
		await previsualiserPuisConfirmer(page);
		await expect.poll(() => messages(id).length).toBe(1);
		expect(messages(id)[0].documents.map((d) => d.id_document)).toEqual(expect.arrayContaining([docs.at(-1)]));
	});

	test('réponse à un message, forum sur abonnement et modération a priori', async ({ page }) => {
		const { id, auteur } = await ouvrir(page, { accepter: 'pri' });
		await page.locator('.formulaire_forum input[name="titre"]').fill('Modéré');
		await page.locator(`${zone} .ProseMirror`).click();
		await deposer(page, [jpg()]);
		await envoisTermines(page);
		await previsualiserPuisConfirmer(page);
		const [message] = messages(id);
		expect(message.statut).toBe('prop');
		expect(message.documents).toEqual([expect.objectContaining({ vu: 'oui', statut: 'prop' })]);
		// validation par un modérateur : documents publiés avec le message (Médias)
		statutForum(message.id_forum, 'publie');
		await expect.poll(() => messages(id)[0].documents[0].statut).toBe('publie');
		// réponse au message, forum passé sur abonnement
		forum(id, 'abo');
		await page.goto(`/spip.php?page=tts_forum&id_article=${id}&id_forum=${message.id_forum}&var_mode=calcul`);
		await page.locator(`${zone} .ProseMirror`).click();
		await deposer(page, [jpg()]);
		await envoisTermines(page);
		await previsualiserPuisConfirmer(page);
		const reponse = messages(id).find((m) => Number(m.id_parent) === Number(message.id_forum));
		expect(reponse.documents).toHaveLength(1);
		expect(enAttente(auteur)).toEqual([]);
	});

	test('nouvelle image après prévisualisation ; l’ancien aperçu confirmé ne rattache que son texte', async ({ page }) => {
		const { id, auteur } = await ouvrir(page);
		await page.locator('.formulaire_forum input[name="titre"]').fill('Deux images');
		await page.locator(`${zone} .ProseMirror`).click();
		await deposer(page, [jpg()]);
		await envoisTermines(page);
		await page.locator('.formulaire_forum input[name="previsualiser_message"]').click();
		await expect(page.locator('input[name="confirmer_previsu_forum"]')).toBeVisible();
		await page.locator(`${zone} .ProseMirror`).click();
		await deposer(page, [jpg()]);
		await envoisTermines(page);
		const [premier, second] = enAttente(auteur);
		await page.locator('input[name="confirmer_previsu_forum"]').click();
		await expect.poll(() => messages(id).length).toBe(1);
		expect(messages(id)[0].documents.map((d) => d.id_document)).toEqual([premier]);
		expect(enAttente(auteur)).toEqual([second]);
	});

	test('plusieurs images et pièce jointe native : images dans le texte (vu=oui), pièce jointe séparée (vu=non)', async ({ page, browserName }) => {
		const { id } = await ouvrir(page);
		await page.locator('.formulaire_forum input[name="titre"]').fill('Avec pièce jointe');
		await page.locator(`${zone} .ProseMirror`).click();
		await deposer(page, [jpg(), { nom: 'b.png', type: 'image/png', base64: imageBase64('png') }]);
		await envoisTermines(page);
		const jointe = page.locator('.formulaire_forum input[name="ajouter_document"]');
		if (await jointe.count()) {
			await jointe.setInputFiles({ name: 'jointe.png', mimeType: 'image/png', buffer: Buffer.from(imageBase64('png'), 'base64') });
		}
		await previsualiserPuisConfirmer(page);
		const [message] = messages(id);
		expect(message.documents.filter((d) => d.vu === 'oui')).toHaveLength(2);
		// SPIP 4.4.31 et 5 abandonnent la pièce jointe native (essai S04, medias#5049) :
		// constater, sans l'imputer au plugin
		test.info().annotations.push({ type: 'pièce jointe native', description: `${browserName} : ${message.documents.filter((d) => d.vu === 'non').length} pièce(s) jointe(s)` });
	});

	test('deux onglets du même membre : un document de l’un sert dans l’autre', async ({ page, context }) => {
		const { id, auteur } = await ouvrir(page);
		await page.locator(`${zone} .ProseMirror`).click();
		await deposer(page, [jpg()]);
		await envoisTermines(page);
		const [doc] = enAttente(auteur);
		const autre = await context.newPage();
		await autre.goto(`/spip.php?page=tts_forum&id_article=${id}&var_mode=calcul`);
		await autre.locator('.formulaire_forum input[name="titre"]').fill('Depuis l’autre onglet');
		await saisirEnSource(autre, `<doc${doc}>`);
		await previsualiserPuisConfirmer(autre);
		await expect.poll(() => messages(id).length).toBe(1);
		expect(messages(id)[0].texte).toContain(`<doc${doc}>`);
		expect(messages(id)[0].documents.map((d) => d.id_document)).toEqual([doc]);
	});
});

test.describe('autres contributeurs', () => {
	test('anonyme sur un forum ouvert : pas de dépôt dans l’éditeur, pièce jointe native inchangée', async ({ page }) => {
		await ouvrir(page, { membre: false });
		await expect(page.locator(zone)).toBeVisible();
		expect(await page.locator('.tts-services').count()).toBe(0);
		const etats = await deposer(page, [jpg()]);
		expect(etats.dragover).toEqual({ annule: true, effet: 'none' });
		expect(etats.drop.annule).toBe(true);
		await expect(page.locator(zone)).not.toHaveClass(/tts-editor--depot/);
		expect(await source(page)).not.toContain('<doc');
	});

	test('autre membre : ni aperçu ni rattachement du document d’un membre', async ({ page, context }) => {
		const { id, auteur } = await ouvrir(page);
		await page.locator(`${zone} .ProseMirror`).click();
		await deposer(page, [jpg()]);
		await envoisTermines(page);
		const [doc] = enAttente(auteur);
		await context.clearCookies();
		const autreAuteur = creerAuteur('6forum');
		const { cookie } = JSON.parse(php(['preparer', 'tts-e2e', 'Autre', String(autreAuteur)], ''));
		const url = new URL(process.env.TTS_URL);
		await context.addCookies([{ name: 'spip_session', value: cookie, domain: url.hostname, path: '/' }]);
		await page.goto(`/spip.php?page=tts_forum&id_article=${id}&var_mode=calcul`);
		await page.locator('.formulaire_forum input[name="titre"]').fill('Emprunt');
		await saisirEnSource(page, `<doc${doc}>`);
		await page.evaluate(() => [...window.__tts.instances][0].toggleMode());
		await expect(page.locator(images)).toHaveCount(0);
		await page.locator('.formulaire_forum input[name="previsualiser_message"]').click();
		await expect(page.locator('.previsu img')).toHaveCount(0);
		await page.locator('input[name="confirmer_previsu_forum"]').click();
		await expect.poll(() => messages(id).length).toBe(1);
		// le raccourci est bien arrivé au serveur : seul le rattachement est refusé
		expect(messages(id)[0].texte).toContain(`<doc${doc}>`);
		expect(messages(id)[0].documents).toEqual([]);
		expect(enAttente(auteur)).toEqual([doc]);
	});
});
