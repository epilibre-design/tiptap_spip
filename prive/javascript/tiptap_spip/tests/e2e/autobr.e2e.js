// Le rendu des blancs dépend du moteur HTML. Charger le bundle et la CSS livrés avec le plugin.
import { expect, test } from '@playwright/test';
import { repo } from './site.js';

for (const autobr of [true, false]) {
	test(`retours automatiques, manuels et vers avec autobr=${autobr}`, async ({ page }) => {
		const source = 'Un\ndeux\n_ trois\n\n<poesie>Vers un\nVers deux</poesie>';
		await page.route('http://tts.test/', (route) => route.fulfill({
			contentType: 'text/html',
			body: '<textarea data-tts-toolbar="edition"></textarea>',
		}));
		await page.route('http://tts.test/editeur.js', (route) => route.fulfill({
			contentType: 'text/javascript', path: repo + 'prive/javascript/tiptap_spip.min.js',
		}));
		await page.goto('http://tts.test/');
		await page.addStyleTag({ path: repo + 'css/tiptap_spip.css' });
		await page.locator('textarea').fill(source);
		await page.evaluate(async (autobr) => {
			window.spipConfig = { tiptap_spip: { prive: true, autobr } };
			const { tiptap_spip_init } = await import('/editeur.js');
			tiptap_spip_init();
		}, autobr);

		const editeur = page.locator('.tts-prosemirror');
		expect(await editeur.locator(':scope > p').innerText()).toBe(autobr ? 'Un\ndeux\ntrois' : 'Un deux\ntrois');
		expect(await editeur.locator('.spip_poesie p').innerText()).toBe('Vers un\nVers deux');

		await editeur.press('Control+Home');
		await page.keyboard.type('Avant ');
		await page.locator('.tts-outil--source').click();
		await expect(page.locator('textarea')).toHaveValue('Avant ' + source);
	});
}
