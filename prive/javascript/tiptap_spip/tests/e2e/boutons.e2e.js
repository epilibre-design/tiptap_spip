// Boutons de la barre configurables par espace (spec boutons configurables, 2026-11-28) sur un site
// SPIP JETABLE : tableau de la page configurer_tiptap_spip, puis barre de l'édition d'un article
// (espace privé) et d'un formulaire de forum (site public). Usage et serveur : cf. article.e2e.js ;
// le plugin tts_test fournit la page tts_forum.
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { activer, configure, configurer, creerAuteur, editer, effacerConfig, forum, php, publier } from './site.js';

configure(test);
test.beforeAll(() => {
	activer('tts_test');
	configurer('tiptap_spip/public', 'oui');
});
// les autres fichiers de tests partent de la configuration par défaut
test.afterAll(() => effacerConfig('tiptap_spip'));

/** Outils de la barre d'un éditeur, par nom de composant. */
const outils = (editeur) => editeur.locator('.tts-toolbar .tts-outil').evaluateAll((boutons) => boutons
	.map((b) => [...b.classList].find((c) => c.startsWith('tts-outil--'))?.slice(11)).filter(Boolean));

test('tableau des boutons : réglage par espace, boutons fixes, appliqué au privé et aux forums', async ({ page }) => {
	await editer(page, 'x');
	await page.goto('/ecrire/?exec=configurer_tiptap_spip');
	const tableau = page.locator('.formulaire_configurer_tiptap_spip .tts-cfg-boutons');
	const ligne = (nom) => tableau.getByRole('row', { name: new RegExp(`^${nom}`) });
	const caseDe = (nom, espace) => ligne(nom).getByRole('checkbox', { name: new RegExp(espace) });

	// gras et italique fixes partout, source fixe dans le privé seulement
	for (const espace of ['Espace privé', 'Site public', 'Forums']) {
		await expect(caseDe('Gras', espace)).toBeChecked();
		await expect(caseDe('Gras', espace)).toBeDisabled();
	}
	await expect(caseDe('Source', 'Espace privé')).toBeDisabled();
	await expect(caseDe('Source', 'Forums')).toBeEnabled();

	const { violations } = await new AxeBuilder({ page }).include('.tts-cfg-boutons').analyze();
	expect(violations.map((v) => v.id)).toEqual([]);

	// emojis retirés du privé, gardés dans les forums ; modèles retirés partout ; source retiré des forums
	await caseDe('Emoji', 'Espace privé').uncheck();
	for (const espace of ['Espace privé', 'Site public', 'Forums']) await caseDe('Modèle', espace).uncheck();
	await caseDe('Source', 'Forums').uncheck();
	await caseDe('Ajouter une image', 'Espace privé').uncheck();
	await page.locator('.formulaire_configurer_tiptap_spip [type=submit]').click();
	await expect(page.locator('.formulaire_configurer_tiptap_spip .reponse_formulaire_ok')).toBeVisible();
	await expect(caseDe('Emoji', 'Espace privé')).not.toBeChecked();
	await expect(caseDe('Emoji', 'Forums')).toBeChecked();
	// relu depuis la méta
	await page.goto('/ecrire/?exec=configurer_tiptap_spip');
	await expect(caseDe('Emoji', 'Espace privé')).not.toBeChecked();
	await expect(caseDe('Modèle', 'Forums')).not.toBeChecked();
	await expect(caseDe('Source', 'Forums')).not.toBeChecked();
	await expect(caseDe('Source', 'Site public')).toBeChecked();

	// espace privé : ni emoji ni modèle, gras et source présents
	await editer(page, 'Un <code>code</code> et <doc1>.');
	const article = page.locator('.editer_texte .tts-editor');
	const prive = await outils(article);
	expect(prive).toEqual(expect.arrayContaining(['gras', 'italique', 'source']));
	expect(prive).not.toContain('ajouterImage');
	expect(prive).not.toContain('emoji');
	expect(prive).not.toContain('modele');

	// forum public : emoji présent, ni modèle ni source
	const { id_article: id } = JSON.parse(php(['preparer', 'tts-e2e', 'Forum boutons', String(creerAuteur('6forum'))], ''));
	publier(id);
	forum(id);
	await page.goto(`/spip.php?page=tts_forum&id_article=${id}&var_mode=calcul`);
	const zone = page.locator('.formulaire_forum .tts-editor');
	await expect(zone.locator('.ProseMirror')).toBeVisible();
	const public_ = await outils(zone);
	expect(public_).toContain('ajouterImage');
	expect(public_).toContain('emoji');
	expect(public_).not.toContain('modele');
	expect(public_).not.toContain('source');
});
