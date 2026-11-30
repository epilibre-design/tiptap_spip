// #26 : les alignements (<div class="text-center">) se voient dans l'éditeur et dans l'espace privé,
// qui ne définit pas ces classes. Usage : voir article.e2e.js.
import { expect, test } from '@playwright/test';
import { configure, editer } from './site.js';

configure(test);

const source = '<div class="text-center">\n\nCentré\n\n</div>\n\n<div class="text-right">\n\nÀ droite\n\n</div>\n\n<div class="text-justify">\n\nJustifié\n\n</div>';
const attendus = { 'Centré': 'center', 'À droite': 'right', 'Justifié': 'justify' };

test('paragraphes alignés dans l\'éditeur puis sur la page de l\'article', async ({ page }) => {
	const id = await editer(page, source);
	for (const [texte, alignement] of Object.entries(attendus))
		await expect(page.locator('.ProseMirror p', { hasText: texte })).toHaveCSS('text-align', alignement);

	await page.goto(`/ecrire/?exec=article&id_article=${id}`);
	for (const [texte, alignement] of Object.entries(attendus))
		await expect(page.locator('#wysiwyg .texte p', { hasText: texte })).toHaveCSS('text-align', alignement);
});
