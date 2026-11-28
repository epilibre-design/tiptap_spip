// Citations courtes du plugin citations_bb sur un site SPIP JETABLE 4.4 (le plugin s'arrête à 4.*).
// Usage et serveur : cf. article.e2e.js ; le site doit contenir citations_bien_balisees dans
// plugins/citations_bb (Task 1 du plan).
import { expect, test } from '@playwright/test';
import { activer, configure, crlf, editer, enregistrer, publier, selectionStable, texte } from './site.js';

configure(test);
test.beforeAll(() => activer('citations_bb'));

const PROUST = 'De Proust on connaît évidemment la phrase <quote>Longtemps, je me suis couché de bonne heure…</quote> qui est la première de son œuvre.';

test('citation courte lue, restituée, rendue <q> par le plugin', async ({ page }) => {
	const id = await editer(page, PROUST);
	expect(await page.evaluate(() => window.spipConfig.tiptap_spip.citations)).toBe(true);
	await expect(page.locator('.ProseMirror q.spip')).toHaveText('Longtemps, je me suis couché de bonne heure…');
	await expect(page.locator('.tts-anomalie')).toHaveCount(0);
	await enregistrer(page);
	expect(texte(id)).toBe(crlf(PROUST));
	publier(id);
	await page.goto(`/spip.php?page=article&id_article=${id}&var_mode=calcul`);
	await expect(page.locator('q', { hasText: 'Longtemps' })).toBeVisible();
	await expect(page.locator('blockquote')).toHaveCount(0);
});

test('bouton Citation : sélection → citation courte ; curseur seul → bloc', async ({ page }) => {
	const id = await editer(page, 'Il dit oui.\n\nSuite.');
	await page.locator('.ProseMirror p').first().click();
	await page.keyboard.press('End');
	await page.keyboard.press('ArrowLeft');
	for (let i = 0; i < 3; i++) await page.keyboard.press('Shift+ArrowLeft');
	await selectionStable(page);
	await page.locator('.tts-outil--citation').click();
	await page.locator('.ProseMirror p').nth(1).click();
	await page.locator('.tts-outil--citation').click();
	await enregistrer(page);
	expect(texte(id)).toBe(crlf('Il dit <quote>oui</quote>.\n\n<quote>\nSuite.\n</quote>'));
});
