// Outils des tests de bout en bout : pilote du site SPIP JETABLE (tests/e2e/site.php) et page
// d'édition d'un article.
import { expect } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';

export const repo = fileURLToPath(new URL('../../../../../', import.meta.url));

/** À appeler avant la navigation, puis à attendre : contrôler les octets réellement reçus. */
export async function verifierBundleServi(page) {
	const variante = (url) => new URL(url).pathname.match(/\/prive\/javascript\/(tiptap_spip(?:\.min)?\.js)$/)?.[1];
	const reponse = await page.waitForResponse((r) => Boolean(variante(r.url())));
	const nom = variante(reponse.url());
	assert.equal(reponse.status(), 200, 'Le bundle servi doit être reçu intégralement');
	assert.ok((await reponse.body()).equals(readFileSync(`${repo}prive/javascript/${nom}`)),
		`Le bundle servi (${nom}) diffère du checkout ${repo}`);
}
const driver = `${repo}tests/e2e/site.php`;
const env = { ...process.env, SPIP_ROOT: process.env.TTS_SITE };
// binaire PHP du site (php8.3 pour SPIP 4.2, par exemple)
const binaire = process.env.TTS_PHP || 'php';

export const php = (args, input) => execFileSync(binaire, [driver, ...args], { env, input, encoding: 'utf8' });
export const texte = (id) => php(['texte', String(id)]);
export const ecrireTexte = (id, source, champ = 'texte') => php(['modifier', String(id), champ], source);
export const creerDocument = (id) => Number(php(['document', String(id)]));
export const creerAuteur = (statut) => Number(php(['auteur', statut]));
export const inserer = (table, champs) => Number(php(['inserer', table, JSON.stringify(champs)]));
export const activer = (...prefixes) => php(['activer', ...prefixes]);
export const publier = (id) => php(['publier', String(id)]);
export const configurer = (cle, valeur) => php(['config', cle, valeur]);
export const effacerConfig = (cle) => php(['effacer_config', cle]);
export const lireConfig = (cle) => php(['lire_config', cle]);
export const documents = (objet, id) => JSON.parse(php(['documents', objet, String(id)]));
export const forum = (id, accepter = 'pos', formats = 'jpg,png,gif') => php(['forum', String(id), accepter, formats]);
export const messages = (id) => JSON.parse(php(['messages', String(id)]));
export const enAttente = (idAuteur) => JSON.parse(php(['en_attente', String(idAuteur)]));
export const imageBase64 = (format = 'png') => php(['image', format]);
export const statutForum = (id, statut) => php(['statut_forum', String(id), statut]);
export const restaurerForum = () => php(['forum_restaurer']);

/** Fins de ligne telles que le navigateur les soumet. */
export const crlf = (s) => s.replace(/\r?\n/g, '\r\n');

export const configure = (test) => test.skip(!process.env.TTS_SITE || !process.env.TTS_URL, 'TTS_SITE et TTS_URL requis');

/**
 * Champs équipés des articles pendant les tests : le seul texte, un éditeur par page, même sur un site
 * qui affiche le chapeau ou le post-scriptum. Clé effacée en fin de suite (nettoyage.js).
 */
export const CHAMPS_ARTICLE = 'tiptap_spip/champs/article';

/**
 * Crée un article, ouvre une session et charge sa page d'édition.
 * @param {{ sansEditeur?: boolean, source?: boolean, suggestions?: boolean, avant?: (id: number) => void, titre?: string, auteur?: number, champs?: 'texte'|'defaut'|'garder' }} options
 *        sansEditeur : bundle bloqué, textarea natif ; source : éditeur attendu en mode source ; avant : préparation après la création de
 *        l'article (document lié…) ; titre : titre de l'article (défaut « Test tiptap_spip ») ;
 *        suggestions : charge les fournisseurs fictifs via tts_suggestions=oui (défaut false) ;
 *        auteur : auteur de l'article et de la session (1, l'administrateur, par défaut) ;
 *        champs : champs équipés des articles, le seul texte (défaut), ceux de la configuration par
 *        défaut (réglage effacé) ou ceux de la configuration en place (garder)
 */
export async function editer(page, source, { sansEditeur = false, source: modeSource = false, suggestions = false, avant, titre = 'Test tiptap_spip', auteur = 1, champs = 'texte' } = {}) {
	if (champs === 'texte') configurer(CHAMPS_ARTICLE, 'texte');
	else if (champs === 'defaut') effacerConfig(CHAMPS_ARTICLE);
	const { id_article: id, cookie } = JSON.parse(php(['preparer', 'tts-e2e', titre, String(auteur)], source));
	avant?.(id);
	const url = new URL(process.env.TTS_URL);
	await page.context().addCookies([{ name: 'spip_session', value: cookie, domain: url.hostname, path: '/' }]);
	if (sansEditeur) await page.route(/tiptap_spip(\.min)?\.js/, (route) => route.abort());
	await page.goto(`/ecrire/?exec=article_edit&id_article=${id}${suggestions ? '&tts_suggestions=oui' : ''}`);
	if (!sansEditeur) await expect(page.locator(modeSource ? '.tts-editor textarea' : '.tts-editor .ProseMirror').first()).toBeVisible();
	return id;
}

export const enregistrer = async (page) => {
	await Promise.all([
		page.waitForURL(/exec=article&/),
		page.locator('.formulaire_editer_article .boutons [type=submit]').first().click(),
	]);
};

/**
 * Attend que ProseMirror ait pris en compte la sélection du navigateur (événement selectionchange,
 * asynchrone) : Playwright enchaîne les touches plus vite qu'un humain.
 */
export const selectionStable = (page) => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0))));

/** Le module de l'éditeur chargé par la page (même URL, donc même instance de module). */
export const module = (page) => page.evaluate(async () => {
	const source = [...document.scripts].map((s) => s.textContent).join('\n');
	window.__tts = await import(source.match(/from '([^']*tiptap_spip(?:\.min)?\.js[^']*)'/)[1]);
});
