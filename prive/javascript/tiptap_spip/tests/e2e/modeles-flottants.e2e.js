// Géométrie réelle des NodeViews ; réponses HTML serveur simulées, sans site SPIP.
import { test, expect } from '@playwright/test';
import { build } from 'esbuild';
import { readFileSync } from 'node:fs';
let bundle;
test.beforeAll(async () => {
	const result = await build({
		stdin: {
			contents: `export { createEditor } from './src/editor/createEditor.js'; export { serialize } from './src/spip/serialize.js';`,
			resolveDir: process.cwd(),
		},
		bundle: true,
		write: false,
		format: 'iife',
		globalName: 'ttsTest',
		platform: 'browser',
	});
	bundle = result.outputFiles[0].text;
});
const css = readFileSync(new URL('../../../../../css/tiptap_spip.css', import.meta.url), 'utf8');
// Contrat de rendu d’Exergues et des documents SPIP (dimensions sans images réseau).
const styles = `
.exergue {box-sizing:border-box;width:100%;padding:20px;margin:0}
.exergue.float-left,.exergue.float-right {width:44.4444%}
.float-left {float:left} .float-right {float:right}
/* SPIP 4.4, prive/themes/spip/typo.css.html : flottants logiques et modèle document flex. */
.spip_documents {width:140px;min-width:120px;max-width:100%;margin:0 auto 5px}
.spip_documents_left {float:inline-start;margin-inline-end:15px;max-width:33%}
.spip_documents_right {float:inline-end;margin-inline-start:15px;max-width:33%}
.spip_documents_center {display:block;clear:both;width:100%;margin:1em auto}
.spip_document {display:flex;justify-content:center;align-items:center}
.spip_doc_inner {margin:0 auto;text-align:center;max-width:100%}
`;

async function monter(page, source, html) {
	await page.setContent(`<style>${css}\n${styles}</style><div class="tts-content" style="width:600px"></div>`);
	await page.addScriptTag({ content: bundle });
	await page.evaluate(
		({ source, html }) => {
			window.modifications = 0;
			window.apercu = html;
			window.editor = ttsTest.createEditor({
				element: document.querySelector('.tts-content'),
				source,
				editorProps: { attributes: { class: 'tts-prosemirror' } },
				ui: { previews: { get: async () => window.apercu }, editModel: () => window.modifications++ },
			});
		},
		{ source, html },
	);
	await expect(page.locator('.tts-model--chargement')).toHaveCount(0);
}
const texte = 'Texte qui doit contourner le modèle flottant. '.repeat(20);
for (const type of ['exergue', 'doc'])
	for (const side of ['left', 'right'])
		for (const inline of [true, false]) {
			test(`${type} ${side}, ${inline ? 'dans le paragraphe' : 'seul'}`, async ({ page }) => {
				const modele = type === 'exergue' ? `<exergue|texte=Citation|position=${side}>` : `<doc1|${side}>`;
				const source = `${modele}${inline ? '' : '\n\n'}${texte}`;
				const html =
					type === 'exergue'
						? `<aside class="exergue float-${side}"><p>Citation</p></aside>`
						: `<div class="spip_document spip_documents spip_documents_${side}"><figure class="spip_doc_inner"><img width="140" height="100" alt="Document"></figure></div>`;
				await monter(page, source, html);
				for (const largeur of [600, 400]) {
					await page.locator('.tts-content').evaluate((e, w) => (e.style.width = `${w}px`), largeur);
					const g = await page.evaluate(() => {
						const ed = document.querySelector('.tts-prosemirror'),
							e = ed.getBoundingClientRect();
						const m = document.querySelector('.tts-model__preview > *').getBoundingClientRect();
						const p = [...ed.querySelectorAll(':scope > p')].at(-1);
						const t = [...p.childNodes].find((n) => n.nodeType === Node.TEXT_NODE && n.textContent.length > 10);
						const range = document.createRange();
						range.setStart(t, 0);
						range.setEnd(t, 1);
						const r = range.getBoundingClientRect();
						return {
							left: m.left - e.left,
							right: e.right - m.right,
							width: m.width,
							parent: e.width,
							textLeft: r.left,
							textRight: r.right,
							modelLeft: m.left,
							modelRight: m.right,
							textTop: r.top,
							modelBottom: m.bottom,
						};
					});
					expect(g[side]).toBeLessThan(20);
					expect(g.width).toBeGreaterThan(type === 'exergue' ? (g.parent - 32) * 0.44 : 119);
					expect(g.textTop).toBeLessThan(g.modelBottom);
					if (side === 'left') expect(g.textLeft).toBeGreaterThanOrEqual(g.modelRight - 1);
					else expect(g.textRight).toBeLessThanOrEqual(g.modelLeft + 1);
				}
				await page.locator('.tts-model__preview > *').hover({ position: { x: 5, y: 5 } });
				if (inline) {
					const bouton = await page.locator('.tts-model__modifier').boundingBox();
					const apercu = await page.locator('.tts-model__preview > *').boundingBox();
					expect(bouton.x).toBeGreaterThanOrEqual(apercu.x - 1);
					expect(bouton.x + bouton.width).toBeLessThanOrEqual(apercu.x + apercu.width + 1);
				}
				await page.locator('.tts-model__modifier').click();
				expect(await page.evaluate(() => window.modifications)).toBe(1);
				expect(await page.evaluate(() => ttsTest.serialize(window.editor.getJSON()))).toBe(source);
			});
		}

for (const inline of [true, false]) {
	test(`doc centré, ${inline ? 'dans le paragraphe' : 'seul'}`, async ({ page }) => {
		const source = `<doc1|center>${inline ? '' : '\n\n'}${texte}`;
		await monter(
			page,
			source,
			'<div class="spip_document spip_documents spip_documents_center"><figure class="spip_doc_inner"><img width="140" height="100" alt="Document"></figure></div>',
		);
		const g = await page.evaluate(() => {
			const doc = document.querySelector('figure').getBoundingClientRect();
			const parent = document.querySelector('.tts-model__preview').getBoundingClientRect();
			return { doc: doc.left + doc.width / 2, parent: parent.left + parent.width / 2 };
		});
		expect(Math.abs(g.doc - g.parent)).toBeLessThan(1);
		expect(await page.evaluate(() => ttsTest.serialize(window.editor.getJSON()))).toBe(source);
	});
}

test('un modèle modifié perd son ancien flottement, reste sélectionnable et conserve son bouton', async ({ page }) => {
	await monter(
		page,
		`<exergue|texte=Citation|position=left>${texte}`,
		'<aside class="exergue float-left"><p>Citation</p></aside>',
	);
	await expect(page.locator('.tts-model')).toHaveCSS('display', 'inline');
	await page.locator('aside').click();
	await expect(page.locator('.tts-model')).toHaveClass(/ProseMirror-selectednode/);
	await page.evaluate(() => {
		window.apercu = '<strong>Autre</strong>';
		const pos = window.editor.state.selection.from;
		const ancien = window.editor.state.doc.nodeAt(pos);
		const source = '<exemple|texte=Autre>';
		window.editor.commands.command(({ tr, dispatch }) => {
			if (dispatch)
				tr.setNodeMarkup(pos, undefined, {
					...ancien.attrs,
					model: { name: 'exemple', id: '', params: [{ key: 'texte', value: 'Autre' }], source },
				});
			return true;
		});
	});
	await expect(page.locator('.tts-model')).toHaveCSS('display', 'inline-block');
	await page.locator('.tts-model').hover();
	await page.locator('.tts-model__modifier').click();
	expect(await page.evaluate(() => window.modifications)).toBe(1);
	expect(await page.evaluate(() => ttsTest.serialize(window.editor.getJSON()))).toBe(`<exemple|texte=Autre>${texte}`);
});


test('un aperçu constitué directement d’une image garde son contrôle visible', async ({ page }) => {
 await monter(page, `<exemple|image=oui>${texte}`, '<img style="float:left" width="140" height="100" alt="Image">');
 await page.locator('.tts-model').hover({ position: { x: 5, y: 5 } });
 await page.locator('.tts-model__modifier').click();
 expect(await page.evaluate(() => window.modifications)).toBe(1);
});
