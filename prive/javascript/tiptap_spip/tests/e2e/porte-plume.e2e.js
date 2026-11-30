// Porte-plume de SPIP en mode source (docs/superpowers/specs/2026-11-30-porte-plume-mode-source-design.md)
// sur un site SPIP JETABLE, avec le vrai porte-plume : sa barre et sa prévisualisation à la place de la
// barre de l'éditeur ; bouton « Mode visuel » déclaré par l'API du porte-plume
// (porte_plume_barre_pre_charger), construit et géré par lui ; repli sans porte-plume.
// Usage et serveur : cf. article.e2e.js.
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { activer, configure, configurer, creerDocument, editer, enregistrer, lireConfig, module, php, publier, texte } from './site.js';

configure(test);

const zone = '.editer_texte';
const pp = `${zone} .tts-porte-plume`;
// bouton déclaré côté serveur ; le porte-plume en fait un li.outil_tiptap_spip_visuel > a
const crayon = `${pp} .outil_tiptap_spip_visuel a`;
const barreEditeur = `${zone} .tts-toolbar`;
const textareaTexte = `${zone} textarea[name=texte]`;

/**
 * Passe en source avec le porte-plume. Le plugin markdown (spip-contrib-extensions/markdown, 2.1.0)
 * désactive la pose automatique sur les champs texte (_PORTE_PLUME_INSERER_AUTO_NAME_TEXTE à false)
 * et pose lui-même les classes du porte-plume sur le textarea `texte`, dans son formulaire_fond.
 * Sous SPIP 5, ce pipeline est déclaré par $GLOBALS['spip_pipeline'], que SPIP 5 ignore
 * (ecrire/inc_version.php) : le textarea reste sans classe et SPIP ne pose aucune barre, avec ou sans
 * l'éditeur. Le test ajoute alors les classes que le plugin markdown aurait posées.
 */
async function passerEnSource(page, selecteur = textareaTexte) {
	await page.evaluate((selecteur) => {
		const textarea = document.querySelector(selecteur);
		if (window.spipConfig.tiptap_spip.porte_plume?.auto_texte === false && !textarea.matches('.inserer_barre_edition')) {
			textarea.classList.add('inserer_barre_edition', 'inserer_previsualisation');
		}
	}, selecteur);
	await page.locator(selecteur).locator('xpath=ancestor::div[contains(@class,"tts-editor")][1]').locator('.tts-outil--source').click();
	await expect(page.locator(selecteur)).toBeVisible();
}

/** Laisse passer les traitements différés de markItUp (setTimeout 0 et 1 ms) et ceux de l'éditeur. */
const traitementsDifferes = (page) => page.waitForTimeout(300);

test('source : barre et prévisualisation du porte-plume, gras par le porte-plume, retour par le crayon', async ({ page }) => {
	const id = await editer(page, 'Avant');
	await passerEnSource(page);
	await expect(page.locator(`${pp} .markItUpHeader`)).toBeVisible();
	await expect(page.locator(`${pp} .markItUpTabs`)).toBeVisible();
	await expect(page.locator(barreEditeur)).toBeHidden();
	await expect(page.locator(crayon)).toBeVisible();
	await expect(page.locator(crayon)).toHaveAttribute('title', 'Mode visuel');

	const textarea = page.locator(textareaTexte);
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

test('prévisualisation du porte-plume : Voir masque ses boutons, crayon compris ; Éditer puis crayon', async ({ page }) => {
	await editer(page, '{{gras}}');
	await passerEnSource(page);
	await page.locator(`${pp} .previsuVoir`).click();
	await expect(page.locator(`${pp} .markItUpPreview strong`)).toHaveText('gras');
	await expect(page.locator(crayon)).toBeHidden();
	await page.locator(`${pp} .previsuEditer`).click();
	await page.locator(crayon).click();
	await expect(page.locator(`${zone} .ProseMirror strong`)).toHaveText('gras');
});

test('plein écran de la prévisualisation : géré par le porte-plume, Échap en sort', async ({ page }) => {
	await editer(page, 'Texte');
	await passerEnSource(page);
	await page.locator(`${pp} .markItUpTabs .fullscreen`).click();
	await expect(page.locator('body')).toHaveClass(/markitup-fullscreen/);
	await page.locator(textareaTexte).press('Escape');
	await expect(page.locator('body')).not.toHaveClass(/markitup-fullscreen/);
	await page.locator(crayon).click();
	await expect(page.locator(`${zone} .ProseMirror`)).toBeVisible();
});

test('crayon : contenu inchangé, focus final dans l’éditeur visuel après les traitements différés de markItUp', async ({ page }) => {
	await editer(page, 'Un {{texte}} à garder.');
	await module(page);
	await passerEnSource(page);
	const textarea = page.locator(textareaTexte);
	const avant = await textarea.inputValue();
	// sélection au milieu du texte : le bouton ne déclare rien à insérer, rien ne doit changer
	await textarea.evaluate((t) => t.setSelectionRange(3, 10));
	let inputs = 0;
	await page.exposeFunction('compterInput', () => { inputs += 1; });
	await textarea.evaluate((t) => t.addEventListener('input', () => window.compterInput()));
	await page.locator(crayon).click();
	await traitementsDifferes(page);
	expect(await textarea.inputValue()).toBe(avant);
	await expect(page.locator(`${zone} .ProseMirror`)).toBeFocused();
	await expect(page.locator(`${zone} .ProseMirror strong`)).toHaveText('texte');
	expect(await page.evaluate(() => [...window.__tts.instances][0].mode())).toBe('visual');
	// l'événement input de markItUp part avant la bascule, en mode source : il ne change rien
	expect(inputs).toBeLessThanOrEqual(1);
});

test('retour refusé (source non représentable) : texte, sélection, focus et porte-plume inchangés', async ({ page }) => {
	await editer(page, 'Texte');
	await module(page);
	await passerEnSource(page);
	await page.evaluate(() => {
		const instance = [...window.__tts.instances][0];
		instance.bridge.load = () => {
			throw new Error('source non représentable (test)');
		};
	});
	const textarea = page.locator(textareaTexte);
	await textarea.fill('modifié en source');
	await textarea.evaluate((t) => t.setSelectionRange(2, 7));
	await page.locator(crayon).click();
	await traitementsDifferes(page);
	await expect(textarea).toBeVisible();
	await expect(textarea).toHaveValue('modifié en source');
	expect(await textarea.evaluate((t) => [t.selectionStart, t.selectionEnd])).toEqual([2, 7]);
	await expect(textarea).toBeFocused();
	await expect(page.locator(`${pp} .markItUpHeader`)).toBeVisible();
	await expect(page.locator(barreEditeur)).toBeHidden();
	expect(await page.evaluate(() => [...window.__tts.instances][0].mode())).toBe('source');
});

test('dix allers-retours : un seul porte-plume, Ctrl+B appliqué une fois', async ({ page }) => {
	await editer(page, 'Texte');
	const textarea = page.locator(textareaTexte);
	for (let i = 0; i < 10; i++) {
		await passerEnSource(page);
		await page.locator(crayon).click();
		await expect(page.locator(`${zone} .ProseMirror`)).toBeVisible();
	}
	await passerEnSource(page);
	await expect(page.locator(`${zone} .markItUp`)).toHaveCount(1);
	await expect(page.locator(`${zone} .outil_tiptap_spip_visuel`)).toHaveCount(1);
	await textarea.fill('mot');
	await textarea.selectText();
	await textarea.press('Control+b');
	await expect(textarea).toHaveValue('{{mot}}');
});

test('Ctrl+Maj+E depuis la source : retour au visuel, focus dans l’éditeur', async ({ page }) => {
	await editer(page, 'Texte');
	await passerEnSource(page);
	await page.locator(textareaTexte).press('Control+Shift+E');
	await expect(page.locator(`${zone} .ProseMirror`)).toBeFocused();
	await expect(page.locator(pp)).toBeHidden();
});

test('deux éditeurs et un porte-plume hors éditeur : chacun garde son état', async ({ page }) => {
	await editer(page, 'Premier');
	await module(page);
	// second éditeur et porte-plume posé par SPIP sur un textarea que l'éditeur n'équipe pas
	await page.evaluate(() => {
		// formulaire SPIP à part : celui de l'article n'équipe que ses champs configurés (data-tts-champs)
		document.body.insertAdjacentHTML('beforeend', '<div class="formulaire_spip formulaire_second"><form>'
			+ '<div class="editer editer_second"><textarea name="second" class="inserer_barre_edition" rows="4">Second</textarea></div>'
			+ '<div class="editer editer_hors"><textarea id="hors" name="hors" rows="4">Hors</textarea></div></form></div>');
		window.__tts.tiptap_spip_init(document.querySelector('.formulaire_second'));
		window.jQuery('#hors').barre_outils('edition');
	});
	const hors = '.editer_hors';
	await expect(page.locator(`${hors} .markItUpHeader`)).toBeVisible();
	// bouton déclaré dans la barre partagée, mais masqué hors de l'éditeur
	await expect(page.locator(`${hors} .outil_tiptap_spip_visuel`)).toHaveCount(1);
	await expect(page.locator(`${hors} .outil_tiptap_spip_visuel`)).toBeHidden();

	await passerEnSource(page);
	await passerEnSource(page, '.editer_second textarea[name=second]');
	await page.locator(crayon).click();
	await traitementsDifferes(page);
	const modes = await page.evaluate(() => [...window.__tts.instances].map((i) => [i.textarea.name, i.mode()]));
	expect(Object.fromEntries(modes)).toEqual({ texte: 'visual', second: 'source' });
	await expect(page.locator('.editer_second .tts-porte-plume .markItUpHeader')).toBeVisible();
	// le porte-plume hors éditeur n'est pas touché
	await expect(page.locator(`${hors} .markItUpHeader`)).toBeVisible();
	await expect(page.locator('#hors')).toBeVisible();
	await expect(page.locator('#hors')).toHaveValue('Hors');
	await page.locator('#hors').fill('mot');
	await page.locator('#hors').selectText();
	await page.locator(`${hors} .outil_bold a`).click();
	await expect(page.locator('#hors')).toHaveValue('{{mot}}');
	expect(await page.evaluate(() => [...window.__tts.instances].map((i) => i.mode()))).toEqual(['visual', 'source']);
});

test('insertion d’un document joint en source, textarea focalisé', async ({ page }) => {
	let doc;
	const id = await editer(page, 'Texte', { avant: (idArticle) => { doc = creerDocument(idArticle); } });
	await passerEnSource(page);
	const textarea = page.locator(textareaTexte);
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

test('plein écran de l’éditeur quitté au passage en source ; F11 laissé au navigateur', async ({ page }) => {
	await editer(page, 'Texte');
	await page.locator('.tts-outil--pleinEcran').click();
	await expect(page.locator(`${zone} .tts-editor`)).toHaveClass(/tts-editor--plein-ecran/);
	await passerEnSource(page);
	await expect(page.locator(`${zone} .tts-editor`)).not.toHaveClass(/tts-editor--plein-ecran/);
	const annule = await page.locator(textareaTexte).evaluate((t) => {
		const event = new KeyboardEvent('keydown', { key: 'F11', bubbles: true, cancelable: true });
		t.dispatchEvent(event);
		return event.defaultPrevented;
	});
	expect(annule).toBe(false);
});

test('dépôt et collage d’une image en source, sur le textarea et sur la barre du porte-plume', async ({ page }) => {
	configurer('tiptap_spip/coller_images', 'oui');
	const id = await editer(page, 'Texte');
	await passerEnSource(page);
	const textarea = page.locator(textareaTexte);
	await textarea.press('End');
	const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
	const fichier = (PNG) => {
		const dt = new DataTransfer();
		dt.items.add(new File([Uint8Array.from(atob(PNG), (c) => c.charCodeAt(0))], 'image.png', { type: 'image/png' }));
		return dt;
	};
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
		// l'ancien textarea ne réagit plus au bouton
		ancien.dispatchEvent(new CustomEvent('tiptap_spip:visuel'));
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
	await expect(page.locator(`${zone} .outil_tiptap_spip_visuel`)).toHaveCount(1);
	await expect(page.locator(textareaTexte)).toHaveValue('Rechargé');
	await page.locator(crayon).click();
	await expect(page.locator(`${zone} .ProseMirror`)).toHaveText('Rechargé');
});

test('axe : pas de violation propre à l’éditeur en source avec le porte-plume', async ({ page }) => {
	await editer(page, 'Texte');
	await passerEnSource(page);
	await expect(page.locator(`${pp} .markItUpHeader`)).toBeVisible();
	// barre et onglets du porte-plume exclus : ses défauts sont relevés pour ses mainteneurs, pas corrigés ici
	const { violations } = await new AxeBuilder({ page }).include(`${zone} .tts-editor`).exclude(`${pp} .markItUpHeader`).exclude(`${pp} .markItUpTabs`).analyze();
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
	await expect(page.locator(textareaTexte)).toBeVisible();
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
