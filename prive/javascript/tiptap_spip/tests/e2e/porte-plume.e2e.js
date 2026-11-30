// Porte-plume de SPIP en mode source (docs/superpowers/specs/2026-11-30-porte-plume-mode-source-design.md)
// sur un site SPIP JETABLE, avec le vrai porte-plume : sa barre (sans sa prévisualisation) à la place de
// la barre de l'éditeur, retour au visuel par le bouton crayon, repli sans porte-plume.
// Usage et serveur : cf. article.e2e.js.
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { activer, configure, configurer, creerDocument, editer, enregistrer, lireConfig, module, texte } from './site.js';

configure(test);

const zone = '.editer_texte';
const pp = `${zone} .tts-porte-plume`;
const crayon = `${pp} .tts-pp-visuel a`;
const barreEditeur = `${zone} .tts-toolbar`;

/**
 * Passe en source avec le porte-plume. Site où sa pose automatique sur les champs texte est
 * désactivée (_PORTE_PLUME_INSERER_AUTO_NAME_TEXTE à false, comme le fait le plugin markdown) et dont
 * le formulaire ne demande pas la barre par une classe (SPIP 5) : la classe est ajoutée au textarea,
 * comme le ferait un formulaire qui demande la barre.
 */
async function passerEnSource(page) {
	await page.evaluate(() => {
		const textarea = document.querySelector('.editer_texte textarea[name=texte]');
		if (window.spipConfig.tiptap_spip.porte_plume?.auto_texte === false && !textarea.matches('.inserer_barre_edition')) {
			textarea.classList.add('inserer_barre_edition');
		}
	});
	await page.locator('.tts-outil--source').click();
}

test('source : barre du porte-plume sans prévisualisation, gras par le porte-plume, retour par le crayon', async ({ page }) => {
	const id = await editer(page, 'Avant');
	await passerEnSource(page);
	await expect(page.locator(`${pp} .markItUpHeader`)).toBeVisible();
	await expect(page.locator(`${zone} .markItUpTabs`)).toHaveCount(0);
	await expect(page.locator(barreEditeur)).toBeHidden();
	await expect(page.locator(crayon)).toHaveAttribute('aria-label', 'Mode visuel');

	const textarea = page.locator('textarea[name=texte]');
	await textarea.fill('mot');
	await textarea.selectText();
	await page.locator(`${pp} .outil_bold a`).click();
	await expect(textarea).toHaveValue('{{mot}}');

	await page.locator(crayon).click();

	await expect(page.locator(`${zone} .ProseMirror strong`)).toHaveText('mot');
	await expect(page.locator(pp)).toBeHidden();
	await expect(page.locator(barreEditeur)).toBeVisible();
	await enregistrer(page);
	expect(texte(id)).toBe('{{mot}}');
});

test('crayon activé par Espace : focus dans l’éditeur visuel', async ({ page }) => {
	await editer(page, 'Texte');
	await passerEnSource(page);
	// hors de l'ordre de tabulation (règle du porte-plume) : focus donné directement
	await page.locator(crayon).focus();
	await page.keyboard.press('Space');
	await expect(page.locator(`${zone} .ProseMirror`)).toBeFocused();
});

test('insertion d’un document joint en source, textarea focalisé', async ({ page }) => {
	let doc;
	const id = await editer(page, 'Texte', { avant: (idArticle) => { doc = creerDocument(idArticle); } });
	await passerEnSource(page);
	const textarea = page.locator('textarea[name=texte]');
	await textarea.click();
	await textarea.press('End');
	await expect(page.locator('#documents_joints button').first()).toBeAttached({ timeout: 10_000 });
	// SPIP 5 : boutons data-barre_inserer, sans onmousedown (hors du périmètre de ce test)
	test.skip(await page.locator('#documents_joints button[data-barre_inserer]').count() > 0, 'boutons data-barre_inserer (SPIP 5)');
	const bouton = page.locator(`#documents_joints button[onmousedown*="doc${doc}"]`).first();
	await expect(bouton).toBeAttached();
	await bouton.dispatchEvent('mousedown');
	await expect(textarea).toHaveValue(new RegExp(`^Texte<doc${doc}(\\|\\w+)?>$`));
	await page.locator(crayon).click();
	await enregistrer(page);
	expect(texte(id)).toMatch(new RegExp(`^Texte<doc${doc}(\\|\\w+)?>$`));
});

test('dix allers-retours : un seul porte-plume, Ctrl+B appliqué une fois', async ({ page }) => {
	await editer(page, 'Texte');
	const textarea = page.locator('textarea[name=texte]');
	for (let i = 0; i < 10; i++) {
		await passerEnSource(page);
		await expect(textarea).toBeVisible();
		await page.locator(crayon).click();
		await expect(page.locator(`${zone} .ProseMirror`)).toBeVisible();
	}
	await passerEnSource(page);
	await expect(page.locator(`${zone} .markItUp`)).toHaveCount(1);
	await expect(page.locator(`${zone} .tts-pp-visuel`)).toHaveCount(1);
	await textarea.fill('mot');
	await textarea.selectText();
	await textarea.press('Control+b');
	await expect(textarea).toHaveValue('{{mot}}');
});

test('plein écran de l’éditeur quitté au passage en source ; F11 laissé au navigateur', async ({ page }) => {
	await editer(page, 'Texte');
	await page.locator('.tts-outil--pleinEcran').click();
	await expect(page.locator(`${zone} .tts-editor`)).toHaveClass(/tts-editor--plein-ecran/);
	await passerEnSource(page);
	await expect(page.locator(`${zone} .tts-editor`)).not.toHaveClass(/tts-editor--plein-ecran/);
	const annule = await page.locator('textarea[name=texte]').evaluate((t) => {
		const event = new KeyboardEvent('keydown', { key: 'F11', bubbles: true, cancelable: true });
		t.dispatchEvent(event);
		return event.defaultPrevented;
	});
	expect(annule).toBe(false);
});

test('retour refusé (source non représentable) : on reste en source avec le porte-plume', async ({ page }) => {
	await editer(page, 'Texte');
	await module(page);
	await passerEnSource(page);
	await page.evaluate(() => {
		const instance = [...window.__tts.instances][0];
		instance.bridge.load = () => {
			throw new Error('source non représentable (test)');
		};
	});
	const textarea = page.locator('textarea[name=texte]');
	await textarea.fill('modifié');
	await page.locator(crayon).click();
	await expect(textarea).toBeVisible();
	await expect(page.locator(`${pp} .markItUpHeader`)).toBeVisible();
	await expect(page.locator(barreEditeur)).toBeHidden();
});

test('dépôt et collage d’une image en source, sur le textarea et sur la barre du porte-plume', async ({ page }) => {
	configurer('tiptap_spip/coller_images', 'oui');
	const id = await editer(page, 'Texte');
	await passerEnSource(page);
	const textarea = page.locator('textarea[name=texte]');
	await textarea.press('End');
	const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
	const fichier = (PNG) => {
		const dt = new DataTransfer();
		dt.items.add(new File([Uint8Array.from(atob(PNG), (c) => c.charCodeAt(0))], 'image.png', { type: 'image/png' }));
		return dt;
	};
	// dépôt sur la barre du porte-plume
	const annule = await page.locator(`${pp} .markItUpHeader`).evaluate((cible, [PNG, source]) => {
		const dt = new Function(`return (${source})`)()(PNG);
		let drop = false;
		for (const type of ['dragenter', 'dragover', 'drop']) {
			const event = new Event(type, { bubbles: true, cancelable: true });
			Object.defineProperty(event, 'dataTransfer', { value: dt });
			cible.dispatchEvent(event);
			if (type === 'drop') drop = event.defaultPrevented;
		}
		return drop;
	}, [PNG, fichier.toString()]);
	expect(annule).toBe(true);
	await expect(textarea).toHaveValue(/^Texte<doc\d+>$/, { timeout: 10_000 });

	// collage dans le textarea
	await textarea.press('End');
	await textarea.evaluate((t, [PNG, source]) => {
		const event = new Event('paste', { bubbles: true, cancelable: true });
		Object.defineProperty(event, 'clipboardData', { value: new Function(`return (${source})`)()(PNG) });
		t.dispatchEvent(event);
	}, [PNG, fichier.toString()]);
	await expect(textarea).toHaveValue(/^Texte<doc\d+><doc\d+>$/, { timeout: 10_000 });
	await enregistrer(page);
	expect(texte(id)).toMatch(/^Texte<doc\d+><doc\d+>$/);
});

test('formulaire remplacé par un rechargement AJAX en mode source : ancien porte-plume parti, un seul sur le nouveau', async ({ page }) => {
	await editer(page, 'Texte');
	await module(page);
	await passerEnSource(page);
	await expect(page.locator(`${pp} .markItUpHeader`)).toBeVisible();
	// le bloc du texte est remplacé par un nouveau textarea, puis les rappels AJAX de SPIP sont lancés
	// (onAjaxLoad du porte-plume et de l'éditeur) : SPIP 4 par jQuery.spip, SPIP 5 par l'importmap
	const etat = await page.evaluate(async () => {
		const ancien = [...window.__tts.instances][0].textarea;
		const bloc = document.querySelector('.editer_texte');
		bloc.innerHTML = '<textarea name="texte" class="inserer_barre_edition" rows="10">Rechargé</textarea>';
		const trigger = window.jQuery.spip?.triggerAjaxLoad ?? (await import('ajaxCallback.js')).triggerAjaxLoad;
		trigger(bloc);
		await new Promise((r) => setTimeout(r, 100));
		const instances = [...window.__tts.instances];
		return {
			instances: instances.length,
			ancienMonte: instances.some((i) => i.textarea === ancien),
			focusAncien: window.jQuery.markItUp?.focused === ancien,
			mode: instances[0]?.mode(),
		};
	});
	expect(etat).toEqual({ instances: 1, ancienMonte: false, focusAncien: false, mode: 'source' });
	await expect(page.locator(`${zone} .markItUp`)).toHaveCount(1);
	await expect(page.locator(`${zone} .tts-pp-visuel`)).toHaveCount(1);
	await expect(page.locator(`${zone} textarea[name=texte]`)).toHaveValue('Rechargé');
	await page.locator(crayon).click();
	await expect(page.locator(`${zone} .ProseMirror`)).toHaveText('Rechargé');
});

test('axe : pas de violation propre à l’éditeur en source avec le porte-plume', async ({ page }) => {
	await editer(page, 'Texte');
	await passerEnSource(page);
	await expect(page.locator(`${pp} .markItUpHeader`)).toBeVisible();
	const { violations } = await new AxeBuilder({ page }).include(`${zone} .tts-editor`).exclude(`${pp} .markItUpHeader li:not(.tts-pp-visuel)`).analyze();
	expect(violations.map((v) => `${v.id} : ${v.nodes.map((n) => n.target).join(', ')}`)).toEqual([]);
});

test('pose automatique désactivée et formulaire sans classe : pas de porte-plume, comme dans SPIP', async ({ page }) => {
	await editer(page, 'Texte');
	const { auto, classe } = await page.evaluate(() => ({
		auto: window.spipConfig.tiptap_spip.porte_plume?.auto_texte,
		classe: document.querySelector('.editer_texte textarea[name=texte]').matches('.inserer_barre_edition'),
	}));
	test.skip(auto !== false || classe, 'pose automatique active, ou classe du porte-plume sur le texte');
	await page.locator('.tts-outil--source').click();
	await expect(page.locator('textarea[name=texte]')).toBeVisible();
	await expect(page.locator(pp)).toHaveCount(0);
	await expect(page.locator(barreEditeur)).toBeVisible();
});

test.describe('forum public sans le script du porte-plume', () => {
	let avant;
	test.beforeAll(() => {
		activer('tts_test');
		configurer('tiptap_spip/public', 'oui');
		avant = lireConfig('barre_outils_public').trim();
		configurer('barre_outils_public', 'non');
	});
	test.afterAll(() => configurer('barre_outils_public', avant || 'oui'));

	test('repli : la barre de l’éditeur reste en source, boutons hors source grisés', async ({ page }) => {
		const { php, publier } = await import('./site.js');
		const { id_article: id } = JSON.parse(php(['preparer', 'tts-e2e', 'Forum porte-plume', '1'], ''));
		publier(id);
		php(['forum', String(id), 'pos', 'jpg,png,gif']);
		await page.goto(`/spip.php?page=tts_forum&id_article=${id}&var_mode=calcul`);
		const editeur = page.locator('.formulaire_forum .tts-editor');
		await expect(editeur.locator('.ProseMirror')).toBeVisible();
		await editeur.locator('.tts-outil--source').click();
		await expect(editeur.locator('textarea[name=texte]')).toBeVisible();
		await expect(editeur.locator('.tts-porte-plume')).toHaveCount(0);
		await expect(editeur.locator('.tts-toolbar')).toBeVisible();
		await expect(editeur.locator('.tts-outil--gras')).toBeDisabled();
		await editeur.locator('.tts-outil--source').click();
		await expect(editeur.locator('.ProseMirror')).toBeVisible();
	});
});
