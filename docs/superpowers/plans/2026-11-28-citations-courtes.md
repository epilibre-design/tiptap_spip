# Citations courtes — plan d'implémentation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal :** lire et écrire les citations courtes `<quote>…</quote>` en ligne du plugin citations_bb
comme une mark `spipQuote` rendue `<q>`, avec un bouton Citation qui s'adapte à la sélection.

**Architecture :** la mark `spipQuote` est toujours dans le schéma ; avec l'option `citations`
(plugin actif), l'extension déclare sa règle d'écriture SPIP (`renderSpip`), et la présence de
cette règle active la lecture dans le parseur, comme les règles tierces se propagent déjà aux
analyses imbriquées. Le parseur reconnaît les balises `<quote>` dans le découpage en jetons du
texte en ligne, puis rejoue les trois passes du plugin ligne par ligne pour décider des paires.
Un filtre de transactions refuse toute modification qui rendrait une citation multiligne.

**Tech Stack :** JavaScript (ESM), Tiptap 3.31 / ProseMirror, vitest 3 (jsdom), Playwright,
squelette SPIP de configuration, fichiers de langue SPIP.

**Spec :** [`docs/superpowers/specs/2026-11-28-citations-courtes-design.md`](../specs/2026-11-28-citations-courtes-design.md)

## Global Constraints

- La citation courte n'est lue et proposée que si le plugin `citations_bb` est actif ; sans lui,
  rien ne change (lecture, bouton, collage, anomalies).
- Seules les balises exactes `<quote>` et `</quote>`, en minuscules, sans attribut, sont lues
  (regex du plugin : `/<quote>(.*?)<\/quote>/`, trois passes, sans drapeau `s`).
- Ouverture et fermeture sur la même ligne visible ; seuls les retours à la ligne de `<html>` et
  des backticks ne comptent pas (oracle : rendus corrects) ; ceux de `<code>`, `<cadre>` (rendus en
  bloc, paragraphe coupé), `<math>` (non protégé), des blocs `<md>`, des notes, liens, modèles,
  multis comptent.
- `spipQuote` : première mark du schéma et de `MARK_ORDER`.
- Le texte écrit d'une citation courte ne contient aucun retour à la ligne visible : un
  `hardBreak` y s'écrit `<br />`, les autres contenus multilignes sont refusés dans l'éditeur.
- Messages de commit en français, sans trailer.
- Commandes vitest lancées depuis `prive/javascript/tiptap_spip/`.

## Structure des fichiers

| Fichier | Rôle |
|---|---|
| `prive/javascript/tiptap_spip/src/spip/citations.js` (nouveau) | constantes, activation de la lecture, simulation du plugin, sauts de ligne visibles |
| `src/spip/inline.js` | jetons `<quote>`, `</quote>`, `<br />` ; paires selon le plugin |
| `src/spip/blocks.js` | un paragraphe `<quote>x</quote>` n'est plus un bloc citation quand la lecture est active |
| `src/spip/json.js` | `spipQuote` en tête de `MARK_ORDER` |
| `src/spip/serialize.js` | délimiteurs de `spipQuote`, `hardBreak` écrit `<br />` dans une citation |
| `src/editor/citations.js` (nouveau) | écriture multiligne, filtre de refus, citation autour d'une position |
| `src/editor/extensions.js` | marks `SpipQuote` / `SpipQuoteLu`, option `citations`, commande `basculerCitation` |
| `src/editor/anomalies.js`, `src/ui/RawPopover.js` | balise de citation imbriquée non signalée |
| `src/ui/NotePopover.js` | note insérée ou modifiée dans une citation courte |
| `src/ui/composants.js` | bouton Citation |
| `src/ui/labels.js`, `lang/tiptap_spip_fr.php`, `lang/tiptap_spip_en.php` | chaîne `citation_multiligne` |
| `prive/javascript/tiptap_spip_config.js.html` | option `citations`, chaîne de langue |
| `css/tiptap_spip.css` | guillemets français dans l'éditeur |
| tests : `tests/spip/citations.test.js`, `tests/spip/citations-lecture.test.js`, `tests/spip/citations-ecriture.test.js`, `tests/editor/citations.test.js`, `tests/ui/citations.test.js`, `tests/e2e/citations.e2e.js` | |

Chemins `src/…` et `tests/…` relatifs à `prive/javascript/tiptap_spip/`.

---

### Task 1 : Oracle — rendu de citations_bb sur le site 4.4.31

Vérifier, avant d'écrire du code, les comportements du plugin dont dépendent les règles de
lecture. Aucun code du dépôt ne change ; une note d'expérience est commitée.

**Files :**
- Create : `docs/superpowers/experiments/2026-11-28-citations-oracle.md`

- [ ] **Step 1 : installer et activer le plugin sur le site jetable 4.4.31**

Ne jamais supprimer ce site. Vérifier d'abord qu'aucun e2e ne tourne (`pgrep -fa playwright`).

```bash
git clone https://git.spip.net/spip-contrib-extensions/citations_bien_balisees.git /src/jetables/v4.4.31/plugins/citations_bb
cd /src/tiptap-spip && SPIP_ROOT=/src/jetables/v4.4.31 php tests/e2e/site.php activer citations_bb
rm -rf /src/jetables/v4.4.31/tmp/cache/skel
```

- [ ] **Step 2 : rendre les cas avec l'oracle**

Écrire chaque cas dans un fichier du scratchpad, puis :
`SPIP_ROOT=/src/jetables/v4.4.31 php tests/equivalence/propre.php < cas.spip`

| # | Source | Rendu attendu (prévision) |
|---|---|---|
| 1 | `De Proust on connaît la phrase <quote>Longtemps…</quote> qui est la première.` | `<p>… <q>Longtemps…</q> qui …</p>` |
| 2 | `<quote>Longtemps</quote>` | `<p><q>Longtemps</q></p>` (pas de `<blockquote>`) |
| 3 | `x <quote>a <quote>b</quote> c</quote> y` | `<q>a <q>b</q> c</q>` |
| 4 | `x <quote>1<quote>2<quote>3</quote></quote></quote> y` | trois `<q>` bien imbriqués |
| 5 | `x <quote>1<quote>2<quote>3<quote>4</quote></quote></quote></quote> y` | un `<quote>` reste : bloc `<blockquote>` cassé |
| 6 | `x <quote>a<br />b</quote> y` | `<q>a<br />b</q>` |
| 7 | `x <quote>a [[note\n\nsuite]]</quote> y` | aucun `<q>` |
| 8 | `x <quote>a <code>u\nv</code> b</quote> y` | `<q>` présent (code mis de côté) — relevé : bloc de code qui coupe le paragraphe |
| 9 | `x <quote>a\nb</quote> y` | aucun `<q>` |
| 10 | `x [Il dit <quote>oui</quote>->https://example.org] y` | `<a …>Il dit <q>oui</q></a>` |
| 11 | `x <QUOTE>a</QUOTE> y` | aucun `<q>` |

- [ ] **Step 3 : consigner et décider**

Écrire `docs/superpowers/experiments/2026-11-28-citations-oracle.md` : version de SPIP et du
plugin, chaque source, le rendu obtenu, l'écart éventuel avec la prévision. **Si un rendu
diffère de la prévision, s'arrêter et le signaler avant la Task 2** : les règles de lecture en
dépendent.

- [ ] **Step 4 : commit**

```bash
git add docs/superpowers/experiments/2026-11-28-citations-oracle.md
git commit -m "docs: rendus de citations_bb relevés avec l'oracle SPIP 4.4.31"
```

---

### Task 2 : module `citations.js` — simulation du plugin

**Files :**
- Create : `src/spip/citations.js`
- Test : `tests/spip/citations.test.js`

**Interfaces :**
- Produces :
  - `CITATION = 'spipQuote'`, `OUVRANTE = '<quote>'`, `FERMANTE = '</quote>'`, `ECRITURE = { open, close }`
  - `citationsLues(): boolean`
  - `conversionsDuPlugin(balises: ('open'|'close')[]): (('ouvre'|'ferme'|'interieure'|'reste')[] | null)`
  - `sautsVisibles(source: string, regions: Region[]): number[]` (positions des `\n` qui coupent une ligne pour le plugin)

- [ ] **Step 1 : tests**

```js
import { describe, expect, it } from 'vitest';
import { CITATION, ECRITURE, citationsLues, conversionsDuPlugin, sautsVisibles } from '../../src/spip/citations.js';
import { protect } from '../../src/spip/protect.js';
import { avecRegles, creerRegle } from '../../src/spip/regles.js';

const balises = (s) => [...s].map((c) => (c === 'o' ? 'open' : 'close'));

describe('conversionsDuPlugin', () => {
	it('paire simple, paires successives', () => {
		expect(conversionsDuPlugin(balises('oc'))).toEqual(['ouvre', 'ferme']);
		expect(conversionsDuPlugin(balises('ococ'))).toEqual(['ouvre', 'ferme', 'ouvre', 'ferme']);
	});
	it('profondeurs 2 et 3 : converties en trois passes, la plus extérieure seule ouvre et ferme', () => {
		expect(conversionsDuPlugin(balises('oocc'))).toEqual(['ouvre', 'interieure', 'interieure', 'ferme']);
		expect(conversionsDuPlugin(balises('oooccc'))).toEqual(['ouvre', 'interieure', 'interieure', 'interieure', 'interieure', 'ferme']);
	});
	it('profondeur 4 ou ouverture sans fermeture : une ouverture reste, toute la ligne est refusée', () => {
		expect(conversionsDuPlugin(balises('oooocccc'))).toBeNull();
		expect(conversionsDuPlugin(balises('ooc'))).toBeNull();
		expect(conversionsDuPlugin(balises('o'))).toBeNull();
	});
	it('fermeture en trop : elle reste, les paires sont gardées', () => {
		expect(conversionsDuPlugin(balises('occ'))).toEqual(['ouvre', 'ferme', 'reste']);
		expect(conversionsDuPlugin(balises('c'))).toEqual(['reste']);
	});
});

describe('sautsVisibles', () => {
	const sauts = (s) => sautsVisibles(s, protect(s).regions);
	it('les sauts de html et des backticks sont mis de côté, ceux du code et d\'une note comptent', () => {
		expect(sauts('a\nb')).toEqual([1]);
		expect(sauts('a <html>u\nv</html> b')).toEqual([]);
		expect(sauts('a `u\nv` b')).toEqual([]);
		expect(sauts('a <code>u\nv</code> b')).toEqual([9]);
		expect(sauts('a [[n\n\nm]] b')).toEqual([5, 6]);
	});
});

describe('citationsLues', () => {
	it('vraie quand la règle d\'écriture de spipQuote est active', () => {
		expect(citationsLues()).toBe(false);
		expect(avecRegles([creerRegle({ name: CITATION, type: 'mark', renderSpip: ECRITURE })], citationsLues)).toBe(true);
	});
});
```

- [ ] **Step 2 : vérifier l'échec**

Run : `npx vitest run tests/spip/citations.test.js`
Expected : FAIL, module `citations.js` introuvable.

- [ ] **Step 3 : implémentation**

`src/spip/citations.js` :

```js
import { regleDe } from './regles.js';

/**
 * Citations courtes du plugin citations_bb (spec citations courtes) : au pipeline pre_propre, il
 * remplace /<quote>(.*?)<\/quote>/ par <q>$1</q>, trois passes au plus. Sans drapeau s, ouverture
 * et fermeture sont sur la même ligne ; la casse compte, aucun attribut n'est lu.
 */
export const CITATION = 'spipQuote';
export const OUVRANTE = '<quote>';
export const FERMANTE = '</quote>';
export const ECRITURE = { open: OUVRANTE, close: FERMANTE };

/**
 * Lecture des citations courtes : l'extension spipQuote ne déclare son écriture SPIP (renderSpip)
 * qu'avec l'option citations (plugin actif). La présence de cette règle active la lecture ; les
 * analyses imbriquées (note, lien, conteneur, relecture) en héritent comme de toute règle.
 */
export const citationsLues = () => regleDe(CITATION) !== null;

/**
 * Balises d'une ligne converties par le plugin. Chaque passe prend la première ouverture non
 * convertie, puis la première fermeture non convertie qui la suit, et reprend après elle.
 *
 * @param {('open'|'close')[]} balises  dans l'ordre de la ligne
 * @returns {(('ouvre'|'ferme'|'interieure'|'reste')[])|null}  ouvre / ferme : citation la plus
 *          extérieure ; interieure : <q> imbriqué ; reste : fermeture non convertie. null si une
 *          ouverture reste : SPIP la rendrait en bloc, la ligne n'est pas lue
 */
export function conversionsDuPlugin(balises) {
	const convertie = balises.map(() => false);
	for (let passe = 0; passe < 3; passe++) {
		let depuis = 0;
		for (;;) {
			const a = balises.findIndex((b, k) => k >= depuis && b === 'open' && !convertie[k]);
			const b = a < 0 ? -1 : balises.findIndex((x, k) => k > a && x === 'close' && !convertie[k]);
			if (b < 0) break;
			convertie[a] = true;
			convertie[b] = true;
			depuis = b + 1;
		}
	}
	if (balises.some((b, k) => b === 'open' && !convertie[k])) return null;
	// chaque fermeture convertie suit son ouverture : les <q> produits s'imbriquent toujours bien
	let profondeur = 0;
	return balises.map((b, k) => {
		if (!convertie[k]) return 'reste';
		if (b === 'open') return profondeur++ === 0 ? 'ouvre' : 'interieure';
		return --profondeur === 0 ? 'ferme' : 'interieure';
	});
}

/**
 * Zones dont les sauts de ligne ne coupent pas une citation : <html> et backticks, mis de côté
 * avant pre_propre et rendus en ligne. <code> et <cadre> multilignes sont aussi mis de côté, mais
 * rendus en bloc, ce qui coupe le paragraphe au milieu du <q> (oracle, cas 8) : leurs sauts
 * comptent, comme ceux de <math> (non protégé) et des blocs <md>.
 */
const aPart = (r) => r.kind === 'backtick' || (r.kind === 'block' && r.data.tag === 'html');

/**
 * Positions des sauts de ligne qui empêchent une citation courte : tous, sauf ceux de <html> et
 * des backticks.
 *
 * @param {string} source
 * @param {import('./protect.js').Region[]} regions  positions relatives à source
 * @returns {number[]}
 */
export function sautsVisibles(source, regions) {
	const zones = regions.filter(aPart);
	const out = [];
	for (let i = source.indexOf('\n'); i >= 0; i = source.indexOf('\n', i + 1)) {
		if (!zones.some((z) => z.start <= i && i < z.end)) out.push(i);
	}
	return out;
}
```

- [ ] **Step 4 : vérifier**

Run : `npx vitest run tests/spip/citations.test.js` — Expected : PASS.

- [ ] **Step 5 : commit**

```bash
git add src/spip/citations.js tests/spip/citations.test.js
git commit -m "Simuler les trois passes de citations_bb sur une ligne"
```

---

### Task 3 : lecture des citations courtes

**Files :**
- Modify : `src/spip/inline.js` (`tokenize`, nouvelle fonction `lireCitations`)
- Modify : `src/spip/blocks.js:30` et `containerBlock` (l. 104-120)
- Modify : `src/spip/json.js:7` (`MARK_ORDER`)
- Create : `tests/spip/citations-regles.js` (règles de test avec le plugin)
- Test : `tests/spip/citations-lecture.test.js`

**Interfaces :**
- Consumes : Task 2 (`CITATION`, `OUVRANTE`, `citationsLues`, `conversionsDuPlugin`, `sautsVisibles`).
- Produces : `AVEC` (`tests/spip/citations-regles.js`), règles actives quand citations_bb l'est.
- Produces : JSON où le texte cité porte `{ type: 'spipQuote' }` (première mark) ; `hardBreak`
  `{ syntax: 'manual' }` pour `<br />` dans une citation ; balises imbriquées en `spipRawInline`
  portant la mark.

- [ ] **Step 1 : tests**

`tests/spip/citations-regles.js` (pas un fichier de test : importé par les tests de lecture et
d'écriture) :

```js
import { CITATION, ECRITURE } from '../../src/spip/citations.js';
import { creerRegle } from '../../src/spip/regles.js';

/** Règles de l'éditeur quand citations_bb est actif : écriture de spipQuote, qui active la lecture. */
export const AVEC = [creerRegle({ name: CITATION, type: 'mark', renderSpip: ECRITURE })];
```

`tests/spip/citations-lecture.test.js` :

```js
import { describe, expect, it } from 'vitest';
import { CITATION } from '../../src/spip/citations.js';
import { node, stripTech, text } from '../../src/spip/json.js';
import { parse } from '../../src/spip/parse.js';
import { AVEC } from './citations-regles.js';

const Q = { type: CITATION };
const lire = (source, regles = AVEC) => stripTech(parse(source, { regles }).content);
const p = (...content) => node('paragraph', null, content);
const brut = (source, marks = []) => ({ type: 'spipRawInline', attrs: { source }, ...(marks.length ? { marks } : {}) });
const marques = (blocs) => JSON.stringify(blocs).includes('"spipQuote"');

const PROUST = 'De Proust on connaît évidemment la phrase <quote>Longtemps, je me suis couché de bonne heure…</quote> qui est la première de son œuvre.';

describe('lecture des citations courtes', () => {
	it('exemple du ticket ; sans le plugin, balises brutes', () => {
		expect(lire(PROUST)).toEqual([p(
			text('De Proust on connaît évidemment la phrase '),
			text('Longtemps, je me suis couché de bonne heure…', [Q]),
			text(' qui est la première de son œuvre.'),
		)]);
		expect(marques(lire(PROUST, []))).toBe(false);
		expect(lire(PROUST, [])[0].content.filter((n) => n.type === 'spipRawInline').map((n) => n.attrs.source)).toEqual(['<quote>', '</quote>']);
	});

	it('paragraphe réduit à une citation : paragraphe, pas bloc citation (bloc sans le plugin)', () => {
		expect(lire('<quote>Longtemps</quote>')).toEqual([p(text('Longtemps', [Q]))]);
		expect(lire('<quote>a</quote> <quote>b</quote>')).toEqual([p(text('a', [Q]), text(' '), text('b', [Q]))]);
		expect(lire('<quote>Longtemps</quote>', [])[0].type).toBe('blockquote');
	});

	it('bloc citation multiligne inchangé, citation courte à l\'intérieur', () => {
		expect(lire('<quote>\nIl dit <quote>oui</quote>.\n</quote>')).toEqual([
			node('blockquote', null, [p(text('Il dit '), text('oui', [Q]), text('.'))]),
		]);
	});

	it('marks à l\'intérieur : citation extérieure ; dans un lien ; dans une note', () => {
		expect(lire('x <quote>{{a}} b</quote>')).toEqual([p(text('x '), text('a', [Q, { type: 'bold' }]), text(' b', [Q]))]);
		const lien = lire('x [Il dit <quote>oui</quote>->art1]')[0].content;
		expect(lien.map((n) => n.marks?.map((m) => m.type))).toEqual([undefined, ['spipLink'], [CITATION, 'spipLink']]);
		const note = lire('Texte[[Il dit <quote>oui</quote>.]]')[0].content[1];
		expect(note.attrs.content[0].content).toEqual([text('Il dit '), text('oui', [Q]), text('.')]);
	});

	it('<br /> dans une citation : saut de ligne ; hors citation, brut', () => {
		expect(lire('x <quote>a<br />b</quote> y')).toEqual([p(
			text('x '), text('a', [Q]), { type: 'hardBreak', attrs: { syntax: 'manual' }, marks: [Q] }, text('b', [Q]), text(' y'),
		)]);
		expect(lire('x <quote><br />a<br /></quote> y')[0].content.map((n) => n.type)).toEqual(['text', 'hardBreak', 'text', 'hardBreak', 'text']);
		expect(lire('a<br />b')).toEqual([p(text('a'), brut('<br />'), text('b'))]);
	});

	it('imbrication : profondeurs 2 et 3 lues, l\'intérieur brut sous la mark ; profondeur 4 brute', () => {
		expect(lire('x <quote>a <quote>b</quote> c</quote> y')).toEqual([p(
			text('x '), text('a ', [Q]), brut('<quote>', [Q]), text('b', [Q]), brut('</quote>', [Q]), text(' c', [Q]), text(' y'),
		)]);
		expect(lire('x <quote>1<quote>2<quote>3</quote></quote></quote> y')[0].content.filter((n) => n.type === 'text' && n.marks).length).toBe(3);
		expect(marques(lire('x <quote>1<quote>2<quote>3<quote>4</quote></quote></quote></quote> y'))).toBe(false);
	});

	it('non lues : deux lignes, note multiligne, majuscules, attribut, code', () => {
		for (const source of [
			'x <quote>a\nb</quote> y',
			'x <quote>a [[note\n\nsuite]]</quote> y',
			'x <QUOTE>a</QUOTE> y',
			'x <quote lang="en">a</quote> y',
			'x <code><quote>a</quote></code> y',
			'x `<quote>a</quote>` y',
			'x <quote>a <code>u\nv</code> b</quote> y',
		]) expect(marques(lire(source)), source).toBe(false);
	});

	it('html multiligne dans une citation : ses sauts sont mis de côté, la citation est lue', () => {
		expect(marques(lire('x <quote>a <html>u\nv</html> b</quote> y'))).toBe(true);
	});
});
```

Ajuster les tests `profondeur`, `note multiligne`, `code multiligne` aux rendus relevés à la
Task 1 s'ils diffèrent des prévisions (et seulement après l'arbitrage demandé à cette étape).

- [ ] **Step 2 : vérifier l'échec**

Run : `npx vitest run tests/spip/citations-lecture.test.js` — Expected : FAIL (aucune mark `spipQuote`).

- [ ] **Step 3 : `MARK_ORDER`**

`src/spip/json.js:5-7` :

```js
/** Ordre canonique des marks, de la plus externe à la plus interne. */
// citation courte en tête : une seule enveloppe <q> autour des liens et mises en forme qu'elle contient
// glossaire et abréviation juste avant le code : leur texte ne porte aucune autre mark écrite à l'intérieur
export const MARK_ORDER = ['spipQuote', 'spipLink', 'bold', 'italic', 'strike', 'superscript', 'subscript', 'spipAbbr', 'spipGlossary', 'code'];
```

- [ ] **Step 4 : jetons dans `tokenize`**

`src/spip/inline.js`, imports :

```js
import { CITATION, citationsLues, conversionsDuPlugin, sautsVisibles } from './citations.js';
```

Dans `tokenize`, après `const entities = …` :

```js
	// citations courtes du plugin citations_bb (citations.js) : balises lues seulement avec lui
	const citations = citationsLues();
```

Dans la boucle, juste avant la branche `uneLigne && rest.startsWith('<br />')` :

```js
		} else if (citations && c === '<' && (m = rest.match(/^<(\/?)quote>/))) {
			push({ t: m[1] ? 'close' : 'open', mark: CITATION, src: m[0], pos: i });
			i += m[0].length;
		} else if (citations && !uneLigne && rest.startsWith('<br />')) {
			// saut de ligne d'une citation courte, sinon brut (lireCitations)
			push({ t: 'raw', v: '<br />', br: true });
			i += 6;
```

En fin de `tokenize`, remplacer `flush();\n\treturn tokens;` par :

```js
	flush();
	return citations ? lireCitations(tokens, source, regions) : tokens;
```

Ajouter après `tokenize` :

```js
/**
 * Balises <quote> que le plugin convertit (conversionsDuPlugin, ligne par ligne) : la citation la
 * plus extérieure devient une mark, les <q> imbriqués et les balises non converties restent
 * brutes. Une ligne où une ouverture resterait n'est pas lue. Un <br /> dans une citation est un
 * saut de ligne (écrit ainsi pour qu'elle tienne sur une ligne).
 */
function lireCitations(tokens, source, regions) {
	const sauts = sautsVisibles(source, regions);
	const ligne = (pos) => sauts.filter((s) => s < pos).length;
	const parLigne = new Map();
	for (const tk of tokens) {
		if (tk.mark !== CITATION) continue;
		const l = ligne(tk.pos);
		if (!parLigne.has(l)) parLigne.set(l, []);
		parLigne.get(l).push(tk);
	}
	const roles = new Map();
	for (const balises of parLigne.values()) {
		const r = conversionsDuPlugin(balises.map((tk) => tk.t));
		balises.forEach((tk, k) => roles.set(tk, r ? r[k] : 'reste'));
	}
	let dedans = false;
	return tokens.map((tk) => {
		if (tk.mark === CITATION) {
			const role = roles.get(tk);
			if (role === 'ouvre') dedans = true;
			if (role === 'ferme') dedans = false;
			return role === 'ouvre' || role === 'ferme' ? tk : { t: 'raw', v: tk.src };
		}
		return tk.br && dedans ? { t: 'br', syntax: 'manual' } : tk;
	});
}
```

Les jetons `open`/`close` de `spipQuote` passent ensuite par `marksVides` et `appariement`
existants : citation vide et croisement avec une autre mark restent bruts, comme pour le gras.

- [ ] **Step 5 : paragraphe réduit à une citation**

`src/spip/blocks.js`, import :

```js
import { OUVRANTE, citationsLues, conversionsDuPlugin, sautsVisibles } from './citations.js';
```

Ligne 30 : `containerBlock(src, msk)` → `containerBlock(src, msk, regions)` ; signature
`function containerBlock(src, msk, regions)`. Avant la fonction :

```js
/**
 * Le <quote> de tête du segment est-il une citation courte (plugin citations_bb, citations.js) ?
 * Le plugin le convertit en <q> avant que SPIP ne voie un bloc : le segment est un paragraphe.
 */
function citationEnTete(src, msk, regions) {
	if (!citationsLues() || !msk.startsWith(OUVRANTE)) return false;
	const fin = sautsVisibles(src, regions)[0] ?? src.length;
	const balises = [...msk.slice(0, fin).matchAll(/<(\/?)quote>/g)].map((m) => (m[1] ? 'close' : 'open'));
	return conversionsDuPlugin(balises)?.[0] === 'ouvre';
}
```

Dans `containerBlock`, la branche quote devient :

```js
	if ((m = msk.match(/^<quote>([\s\S]*)<\/quote>$/i)) && !citationEnTete(src, msk, regions)) {
```

- [ ] **Step 6 : vérifier**

Run : `npx vitest run tests/spip/citations-lecture.test.js` — Expected : PASS.
Run : `npx vitest run tests/spip` — Expected : PASS (aucune régression : sans la règle, rien ne change).

- [ ] **Step 7 : commit**

```bash
git add src/spip/inline.js src/spip/blocks.js src/spip/json.js tests/spip/citations-regles.js tests/spip/citations-lecture.test.js
git commit -m "Lire les citations courtes <quote> en ligne avec citations_bb"
```

---

### Task 4 : écriture des citations courtes

**Files :**
- Modify : `src/spip/serialize.js` (`OPEN` l. 291, branche `hardBreak` l. 493-502)
- Test : `tests/spip/citations-ecriture.test.js`

**Interfaces :**
- Consumes : Task 2 (`CITATION`, `OUVRANTE`, `FERMANTE`), Task 3 (`AVEC` de `tests/spip/citations-regles.js`).

- [ ] **Step 1 : tests**

```js
import { describe, expect, it } from 'vitest';
import { CITATION } from '../../src/spip/citations.js';
import { node, text } from '../../src/spip/json.js';
import { parse } from '../../src/spip/parse.js';
import { serialize } from '../../src/spip/serialize.js';
import { AVEC } from './citations-regles.js';

const Q = { type: CITATION };
const conserve = (source) => serialize(parse(source, { regles: AVEC }), { regles: AVEC });
const canonique = (source) => serialize(parse(source, { regles: AVEC }), { conservative: false, regles: AVEC });
const doc = (...content) => node('doc', null, [node('paragraph', null, content)]);
const saut = { type: 'hardBreak', attrs: { syntax: 'manual' }, marks: [Q] };

const SOURCES = [
	'De Proust on connaît la phrase <quote>Longtemps, je me suis couché de bonne heure…</quote> qui est la première.',
	'<quote>Longtemps</quote>',
	'x <quote>{{a}} b</quote> y',
	'x <quote>avant [lien->art1] après</quote> y',
	'x <quote>a<br />b</quote> y',
	'x <quote><br />a<br /></quote> y',
	'x <quote>a <quote>b</quote> c</quote> y',
	'<quote>\nIl dit <quote>oui</quote>.\n</quote>',
	'Texte[[Il dit <quote>oui</quote>.]]',
];

describe('écriture des citations courtes', () => {
	it('sources restituées ; forme canonique identique', () => {
		for (const source of SOURCES) {
			expect(conserve(source), source).toBe(source);
			expect(canonique(source), source).toBe(source);
		}
	});

	it('sauts de ligne saisis au début, au milieu, à la fin : <br />, relus en sauts', () => {
		const json = doc(text('x '), saut, text('a', [Q]), saut, text('b', [Q]), saut, text(' y'));
		const ecrit = serialize(json, { conservative: false, regles: AVEC });
		expect(ecrit).toBe('x <quote><br />a<br />b<br /></quote> y');
		expect(serialize(parse(ecrit, { regles: AVEC }), { conservative: false, regles: AVEC })).toBe(ecrit);
	});

	it('citation contenant un lien et du gras : une seule enveloppe', () => {
		const lien = { type: 'spipLink', attrs: { href: 'art1' } };
		const json = doc(text('a ', [Q]), text('b', [Q, lien]), text(' ', [Q]), text('c', [Q, { type: 'bold' }]));
		expect(serialize(json, { conservative: false, regles: AVEC })).toBe('<quote>a [b->art1] {{c}}</quote>');
	});

	it('sans la règle (plugin absent), la mark s\'écrit aussi <quote>', () => {
		expect(serialize(doc(text('a', [Q])), { conservative: false })).toBe('<quote>a</quote>');
	});

	it('note multiligne venue d\'un JSON : écrite telle quelle', () => {
		const note = { type: 'spipNote', attrs: { content: [node('paragraph', null, [text('n')]), node('paragraph', null, [text('m')])] }, marks: [Q] };
		expect(serialize(doc(text('a', [Q]), note), { conservative: false, regles: AVEC })).toBe('<quote>a[[n\n\nm]]</quote>');
	});
});
```

- [ ] **Step 2 : vérifier l'échec**

Run : `npx vitest run tests/spip/citations-ecriture.test.js` — Expected : FAIL (`mark inconnue « spipQuote »` sans la règle ; `\n_ ` au lieu de `<br />`).

- [ ] **Step 3 : implémentation**

`src/spip/serialize.js`, import : `import { CITATION, FERMANTE, OUVRANTE } from './citations.js';`

Ligne 291 :

```js
const OPEN = { [CITATION]: [OUVRANTE, FERMANTE], bold: ['{{', '}}'], italic: ['{', '}'], strike: ['<del>', '</del>'], superscript: ['<sup>', '</sup>'], subscript: ['<sub>', '</sub>'] };
```

Branche `hardBreak` :

```js
		} else if (n.type === 'hardBreak') {
			// … (commentaire existant)
			const suivant = nodes[i + 1];
			const colle = suivant?.type === 'hardBreak' && JSON.stringify(marksOf(suivant)) === JSON.stringify(marksOf(n));
			const autobr = n.attrs?.syntax === 'autobr' && (!colle || inLink);
			// citation courte : le plugin ne la convertit que sur une ligne
			const enCitation = stack.some((s) => s.mark.type === CITATION);
			// contenu d'une seule ligne (cellule, intertitre) : un saut de ligne le couperait
			out += uneLigne || enCitation ? '<br />' : autobr ? '\n' : '\n_ ';
			atLineStart = enCitation ? false : autobr;
```

`inLink` est déclaré plus haut dans la même itération (`const inLink = stack.some(…)`) : le
réutiliser tel quel.

- [ ] **Step 4 : vérifier**

Run : `npx vitest run tests/spip` — Expected : PASS.

- [ ] **Step 5 : commit**

```bash
git add src/spip/serialize.js tests/spip/citations-ecriture.test.js
git commit -m "Écrire les citations courtes sur une ligne, sauts de ligne en <br />"
```

---

### Task 5 : mark `spipQuote` dans l'éditeur, option `citations`

**Files :**
- Modify : `src/editor/extensions.js` (marks, `coreExtensions`, `extensionsDuCoeur`)
- Modify : `css/tiptap_spip.css` (racine du dépôt)
- Test : `tests/editor/citations.test.js`

**Interfaces :**
- Consumes : Task 2 (`CITATION`, `ECRITURE`).
- Produces : `coreExtensions({ citations?: boolean })` (défaut `Boolean(config().citations)`) ;
  mark `spipQuote` option `lue` ; commande `basculerCitation` déclarée (Task 8 la complète) ;
  plugin de refus ajouté à la Task 7.

- [ ] **Step 1 : tests**

```js
// @vitest-environment jsdom
import { getSchema } from '@tiptap/core';
import { afterEach, describe, expect, it } from 'vitest';
import { createEditor } from '../../src/editor/createEditor.js';
import { coreExtensions } from '../../src/editor/extensions.js';
import { reglesSpip } from '../../src/editor/regles.js';
import { serialize } from '../../src/spip/serialize.js';

let editor = null;
afterEach(() => editor?.destroy());

const monterCitations = (source, citations = true) => {
	editor?.destroy();
	editor = createEditor({ element: document.createElement('div'), source, extensions: coreExtensions({ citations }) });
	return editor;
};
const ecrit = () => serialize(editor.getJSON(), { regles: editor.tiptapSpip.regles });

describe('mark spipQuote', () => {
	it('première mark du schéma, avec ou sans l\'option', () => {
		for (const citations of [true, false]) expect(Object.keys(getSchema(coreExtensions({ citations })).marks)[0]).toBe('spipQuote');
	});

	it('règle d\'écriture seulement avec l\'option', () => {
		const noms = (citations) => reglesSpip(coreExtensions({ citations })).map((r) => [r.name, r.type]);
		expect(noms(true)).toContainEqual(['spipQuote', 'mark']);
		expect(noms(false).map(([n]) => n)).not.toContain('spipQuote');
	});

	it('une seule enveloppe <q> autour d\'un lien et d\'un gras ; source restituée', () => {
		monterCitations('avant <quote>a [b->art1] {{c}} d</quote> après');
		const q = editor.view.dom.querySelectorAll('q.spip');
		expect(q).toHaveLength(1);
		expect(q[0].textContent).toBe('a b c d');
		expect(ecrit()).toBe('avant <quote>a [b->art1] {{c}} d</quote> après');
	});

	it('sans l\'option : balises brutes, pas de <q>', () => {
		monterCitations('avant <quote>a</quote> après', false);
		expect(editor.view.dom.querySelector('q')).toBeNull();
		expect(ecrit()).toBe('avant <quote>a</quote> après');
	});

	it('HTML collé : <q> lu seulement avec l\'option', () => {
		// collage réel (presse-papiers ProseMirror) : insertContent refuse les éléments inconnus
		const coller = (html) => editor.view.pasteHTML(html, new Event('paste'));
		monterCitations('x');
		coller('<p>dit <q>oui</q></p>');
		expect(ecrit()).toContain('<quote>oui</quote>');
		monterCitations('x', false);
		coller('<p>dit <q>oui</q></p>');
		expect(ecrit()).not.toContain('quote');
		expect(ecrit()).toContain('oui');
	});
});
```

- [ ] **Step 2 : vérifier l'échec**

Run : `npx vitest run tests/editor/citations.test.js` — Expected : FAIL.

- [ ] **Step 3 : extensions**

`src/editor/extensions.js`, imports :

```js
import { CITATION, ECRITURE } from '../spip/citations.js';
```

Après `SpipAbbr` (vers la l. 320) :

```js
/**
 * Citation courte du plugin citations_bb (src/spip/citations.js), rendue <q> : guillemets du
 * navigateur selon la langue. Toujours dans le schéma ; lue (source et HTML collé) et proposée par
 * le bouton Citation seulement avec l'option citations, qui déclare son écriture SPIP : la
 * présence de cette règle active la lecture dans le parseur.
 */
const SpipQuote = Mark.create({
	name: CITATION,
	addOptions: () => ({ lue: false }),
	parseHTML() {
		return this.options.lue ? [{ tag: 'q' }] : [];
	},
	renderHTML: () => ['q', { class: 'spip' }, 0],
	addCommands() {
		return {
			/** Bouton Citation (spec citations courtes §5) ; sans l'option : bloc citation seul. */
			basculerCitation: () => ({ commands }) => commands.toggleBlockquote(),
		};
	},
});
const SpipQuoteLu = SpipQuote.configure({ lue: true }).extend({ renderSpip: ECRITURE });
```

`coreExtensions` : ajouter `citations = Boolean(config().citations)` à la déstructuration, le
passer à `extensionsDuCoeur({ headingLevels, ui, markdown, citations })`, compléter la JSDoc
(`citations?: boolean` ; « citations : citations courtes <quote> lues (plugin citations_bb actif,
configuration du serveur) »). Dans `extensionsDuCoeur`, signature `({ headingLevels, ui, markdown, citations })`
et en tête des marks :

```js
		// marks : ordre canonique de MARK_ORDER ; citation en tête, une seule enveloppe <q>
		citations ? SpipQuoteLu : SpipQuote,
		SpipLink,
```

Vérifier que `getExtensionField(…, 'renderSpip')` lit bien l'objet `ECRITURE` sur une extension
configurée puis étendue (test « règle d'écriture » ci-dessus).

- [ ] **Step 4 : guillemets français**

`css/tiptap_spip.css`, à la fin :

```css
/* Citation courte (plugin citations_bb) : guillemets français, comme css/citations_bb.css du plugin */
.tts-content q.spip:lang(fr) {
	quotes: "\00AB\00A0" "\00A0\00BB" "\201C" "\201D";
}
```

- [ ] **Step 5 : vérifier**

Run : `npx vitest run tests/editor/citations.test.js tests/ui/tierces.test.js tests/spip/markdown.test.js` — Expected : PASS.

- [ ] **Step 6 : commit**

```bash
git add src/editor/extensions.js tests/editor/citations.test.js ../../../css/tiptap_spip.css
git commit -m "Ajouter la mark des citations courtes, lue avec l'option citations"
```

---

### Task 6 : anomalies — balises imbriquées non signalées

**Files :**
- Modify : `src/editor/anomalies.js`
- Modify : `src/ui/RawPopover.js:54`
- Test : `tests/editor/citations.test.js` (ajout)

**Interfaces :**
- Produces : `anomalieDe(brut: PMNode): string|null` (exportée de `src/editor/anomalies.js`).

- [ ] **Step 1 : tests** (ajouter à `tests/editor/citations.test.js`, l'import en tête du fichier)

```js
import { anomaliesDuDocument } from '../../src/editor/anomalies.js';

describe('anomalies et citations courtes', () => {
	const cles = () => anomaliesDuDocument(editor.state.doc).map((a) => a.cle);
	it('citation lue : aucune anomalie ; balises imbriquées non signalées', () => {
		monterCitations('x <quote>a</quote> y');
		expect(cles()).toEqual([]);
		monterCitations('x <quote>a <quote>b</quote> c</quote> y');
		expect(cles()).toEqual([]);
	});
	it('profondeur 4, sans l\'option : signalées', () => {
		monterCitations('x <quote>1<quote>2<quote>3<quote>4</quote></quote></quote></quote> y');
		expect(cles()).toContain('citation');
		monterCitations('x <quote>a</quote> y', false);
		expect(cles()).toEqual(['citation', 'fermeture']);
	});
});
```

- [ ] **Step 2 : vérifier l'échec** — `npx vitest run tests/editor/citations.test.js` : FAIL sur
« balises imbriquées non signalées ».

- [ ] **Step 3 : implémentation**

`src/editor/anomalies.js` :

```js
import { CITATION } from '../spip/citations.js';

/**
 * Anomalie d'un fragment brut en ligne. Une balise <quote> ou </quote> sous une citation courte
 * est un <q> imbriqué, que le plugin convertit : ce n'en est pas une.
 *
 * @param {import('@tiptap/pm/model').Node} brut  nœud spipRawInline
 */
export function anomalieDe(brut) {
	if (/^<\/?quote>$/.test(brut.attrs.source) && brut.marks.some((m) => m.type.name === CITATION)) return null;
	return anomalie(brut.attrs.source);
}
```

Dans `anomaliesDuDocument` : `const cle = anomalieDe(node);`. Dans `src/ui/RawPopover.js:54` :
`const cle = brut.type.name === 'spipRawInline' ? anomalieDe(brut) : null;` (importer
`anomalieDe` de `../editor/anomalies.js` et retirer l'import d'`anomalie` s'il ne sert plus).

- [ ] **Step 4 : vérifier** — `npx vitest run tests/editor tests/ui/brut.test.js tests/spip/anomalies.test.js` : PASS.

- [ ] **Step 5 : commit**

```bash
git add src/editor/anomalies.js src/ui/RawPopover.js tests/editor/citations.test.js
git commit -m "Ne pas signaler les citations imbriquées que citations_bb convertit"
```

---

### Task 7 : refus des citations multilignes

**Files :**
- Create : `src/editor/citations.js`
- Modify : `src/editor/extensions.js` (`SpipQuoteLu` : plugin de refus)
- Modify : `src/ui/NotePopover.js` (`appliquer`, l. 133-153)
- Modify : `src/ui/labels.js`, `lang/tiptap_spip_fr.php`, `lang/tiptap_spip_en.php`, `prive/javascript/tiptap_spip_config.js.html` (bloc `i18n`, après `markdown_fermeture`)
- Test : `tests/editor/citations.test.js` (ajout), `tests/ui/citations.test.js`

**Interfaces :**
- Consumes : Task 2 (`CITATION`, `sautsVisibles`), Task 4 (écriture).
- Produces (`src/editor/citations.js`) :
  - `ecritureMultiligne(nodes: object[] /* JSON */, regles?: object[]): boolean`
  - `citationsCassees(doc: PMNode, regles?: object[]): number`
  - `porteCitation(n: PMNode|null|undefined): boolean`
  - `citationAutour(state: EditorState, from: number, to: number): boolean`
  - `refusCitations(editor: Editor): Plugin`

- [ ] **Step 1 : tests éditeur** (ajouter à `tests/editor/citations.test.js`, l'import en tête du fichier)

```js
import { node, text } from '../../src/spip/json.js';

describe('citation multiligne refusée', () => {
	const noteDe = (...paragraphes) => ({ type: 'spipNote', attrs: { content: paragraphes.map((t) => node('paragraph', null, [text(t)])) }, marks: [{ type: 'spipQuote' }] });
	// position ProseMirror : indice dans le texte + 1 (ouverture du paragraphe) ; + 1 : après le « o »
	const dans = () => editor.state.doc.textContent.indexOf('oui') + 2;

	it('note de deux paragraphes dans une citation : refusée, message ; d\'un paragraphe : acceptée', () => {
		monterCitations('Il dit <quote>oui</quote>.');
		const refus = [];
		editor.on('refus', ({ message }) => refus.push(message));
		editor.commands.insertContentAt(dans(), noteDe('n', 'm'));
		expect(ecrit()).toBe('Il dit <quote>oui</quote>.');
		expect(refus).toEqual(['Une citation courte doit tenir sur une ligne : retirez la citation ou simplifiez cet élément.']);
		editor.commands.insertContentAt(dans(), noteDe('n'));
		expect(ecrit()).toBe('Il dit <quote>o[[n]]ui</quote>.');
	});

	it('document entier remplacé (API) : accepté tel quel', () => {
		monterCitations('x');
		editor.commands.setContent({ type: 'doc', content: [node('paragraph', null, [text('a', [{ type: 'spipQuote' }]), noteDe('n', 'm')])] });
		expect(ecrit()).toBe('<quote>a[[n\n\nm]]</quote>');
	});
});
```

- [ ] **Step 2 : tests interface**

`tests/ui/citations.test.js` :

```js
// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Popover } from '../../src/ui/popover.js';
import { apres, demonter, editor, erreur, monter, notePos, source, valider } from './outils.js';

beforeEach(() => { globalThis.spipConfig = { tiptap_spip: { citations: true } }; });
afterEach(() => { demonter(); delete globalThis.spipConfig; });

const sousEditeur = () => Popover.current?.parent?.sous ?? Popover.current?.sous;
const ecrireNote = (html) => sousEditeur().commands.setContent(html, { emitUpdate: true });

describe('note dans une citation courte', () => {
	it('nouvelle note au milieu : elle prend la citation ; deux paragraphes : erreur, popover ouvert', () => {
		const { ui } = monter('Il dit <quote>oui</quote>.');
		// après le « o » cité (« Il dit » et « oui » sont deux nœuds de texte)
		editor.commands.setTextSelection(apres('Il dit ') + 1);
		ui.editNote(null);
		ecrireNote('<p>n</p><p>m</p>');
		valider();
		expect(erreur().textContent).toBe('Une citation courte doit tenir sur une ligne : retirez la citation ou simplifiez cet élément.');
		ecrireNote('<p>n</p>');
		valider();
		expect(source()).toBe('Il dit <quote>o[[n]]ui</quote>.');
	});

	it('note existante d\'une citation rendue multiligne : erreur', () => {
		const { ui } = monter('Il dit <quote>oui[[n]]</quote>.');
		ui.editNote(notePos());
		ecrireNote('<p>n</p><p>m</p>');
		valider();
		expect(erreur().textContent).toContain('tenir sur une ligne');
		expect(source()).toBe('Il dit <quote>oui[[n]]</quote>.');
	});
});
```

Vérifier dans `tests/ui/outils.js` et `tests/ui/notes.test.js` la signature de `ui.editNote`
(position de la note) et de `notePos` avant de figer ce test.

- [ ] **Step 3 : vérifier l'échec**

Run : `npx vitest run tests/editor/citations.test.js tests/ui/citations.test.js` — Expected : FAIL.

- [ ] **Step 4 : `src/editor/citations.js`**

```js
import { Plugin, PluginKey } from '@tiptap/pm/state';
import { CITATION, sautsVisibles } from '../spip/citations.js';
import { protect } from '../spip/protect.js';
import { avecRegles } from '../spip/regles.js';
import { serializeInline } from '../spip/serialize.js';
import { label } from '../ui/labels.js';

/**
 * Le plugin citations_bb ne convertit une citation courte que sur une ligne (src/spip/citations.js).
 * Ces fonctions repèrent les contenus qui la couperaient, pour les refuser dans l'éditeur.
 */

/**
 * L'écriture SPIP de ces nœuds en ligne (JSON) compte-t-elle un saut de ligne visible pour le
 * plugin ? Les sauts de ligne (hardBreak) n'en font pas : ils s'écrivent <br /> dans une citation.
 */
export function ecritureMultiligne(nodes, regles = []) {
	const sans = nodes.filter((n) => n.type !== 'hardBreak').map(({ marks: _, ...n }) => n);
	let ecrit;
	try {
		ecrit = avecRegles(regles, () => serializeInline(sans));
	} catch {
		return false;
	}
	return sautsVisibles(ecrit, protect(ecrit).regions).length > 0;
}

export const porteCitation = (n) => Boolean(n?.marks.some((m) => m.type.name === CITATION));

/** Suites de nœuds sous une citation courte dont l'écriture serait multiligne. */
export function citationsCassees(doc, regles = []) {
	let n = 0;
	doc.descendants((bloc) => {
		if (!bloc.isTextblock) return true;
		let suite = [];
		const finir = () => {
			if (suite.length && ecritureMultiligne(suite, regles)) n++;
			suite = [];
		};
		bloc.forEach((enfant) => (porteCitation(enfant) ? suite.push(enfant.toJSON()) : finir()));
		finir();
		return false;
	});
	return n;
}

/** [from, to] est-il à l'intérieur d'une citation courte (nœuds voisins cités des deux côtés) ? */
export function citationAutour(state, from, to) {
	return porteCitation(state.doc.resolve(from).nodeBefore) && porteCitation(state.doc.resolve(to).nodeAfter);
}

/** Remplacement de tout le document (chargement, API) : écrit tel quel, jamais refusé. */
const remplaceTout = (tr, avant) => tr.steps.some((s) => s.from === 0 && s.to === avant.content.size);

/**
 * Refus d'une modification qui rendrait une citation courte multiligne (note, modèle, fragment
 * brut, collage) : événement refus de l'éditeur, affiché par la barre d'état.
 */
export const refusCitations = (editor) => new Plugin({
	key: new PluginKey('spipCitationsUneLigne'),
	filterTransaction: (tr, state) => {
		if (!tr.docChanged || remplaceTout(tr, state.doc)) return true;
		const regles = editor.tiptapSpip?.regles ?? [];
		if (citationsCassees(tr.doc, regles) <= citationsCassees(state.doc, regles)) return true;
		editor.emit('refus', { message: label('citation_multiligne') });
		return false;
	},
});
```

- [ ] **Step 5 : brancher le refus**

`src/editor/extensions.js` : importer `refusCitations` de `./citations.js` ;

```js
const SpipQuoteLu = SpipQuote.configure({ lue: true }).extend({
	renderSpip: ECRITURE,
	addProseMirrorPlugins() {
		return [refusCitations(this.editor)];
	},
});
```

- [ ] **Step 6 : popover de note**

`src/ui/NotePopover.js`, imports : `import { CITATION } from '../spip/citations.js';` et
`import { citationAutour, ecritureMultiligne, porteCitation } from '../editor/citations.js';`.
Fin de `appliquer` (après le contrôle `noteSeRelit`) :

```js
		const attrs = { name: nouveau, content: texte };
		const p = existante ? note() : null;
		const to = existante ? null : fin.pos() ?? editor.state.selection.to;
		const from = existante ? null : Math.min(debut.pos() ?? to, to);
		// note dans une citation courte : elle la garde, et doit tenir sur une ligne (citations_bb)
		const citee = existante ? p !== null && porteCitation(editor.state.doc.nodeAt(p)) : citationAutour(editor.state, from, to);
		if (citee && ecritureMultiligne([{ type: 'spipNote', attrs }], editor.tiptapSpip?.regles)) {
			popover.error(label('citation_multiligne'));
			return false;
		}
		if (existante) {
			if (p !== null) editor.chain().focus().setNodeSelection(p).updateSpipNote(attrs).run();
		} else {
			editor.chain().focus().insertContentAt({ from, to }, { type: 'spipNote', attrs, ...(citee ? { marks: [{ type: CITATION }] } : {}) }).run();
		}
		return true;
```

- [ ] **Step 7 : chaîne de langue**

- `src/ui/labels.js`, après `markdown_fermeture` :
  `citation_multiligne: 'Une citation courte doit tenir sur une ligne : retirez la citation ou simplifiez cet élément.',`
- `lang/tiptap_spip_fr.php`, à sa place alphabétique :
  `'citation_multiligne' => 'Une citation courte doit tenir sur une ligne : retirez la citation ou simplifiez cet élément.',`
- `lang/tiptap_spip_en.php` :
  `'citation_multiligne' => 'A short quotation must fit on one line: remove the quotation or simplify this item.',`
- `prive/javascript/tiptap_spip_config.js.html`, bloc `i18n`, après `markdown_fermeture` :
  `citation_multiligne: <:tiptap_spip:citation_multiligne|tiptap_spip_js_string:>,`

- [ ] **Step 8 : vérifier**

Run : `npx vitest run tests/editor tests/ui` — Expected : PASS (dont `tests/ui/i18n.test.js`).

- [ ] **Step 9 : commit**

```bash
git add src/editor/citations.js src/editor/extensions.js src/ui/NotePopover.js src/ui/labels.js tests/editor/citations.test.js tests/ui/citations.test.js ../../../lang/tiptap_spip_fr.php ../../../lang/tiptap_spip_en.php ../tiptap_spip_config.js.html
git commit -m "Refuser ce qui rendrait une citation courte multiligne"
```

---

### Task 8 : bouton Citation

**Files :**
- Modify : `src/editor/extensions.js` (commande `basculerCitation` de `SpipQuoteLu`)
- Modify : `src/ui/composants.js:121-126`
- Test : `tests/editor/citations.test.js` (ajout)

**Interfaces :**
- Consumes : Task 7 (`ecritureMultiligne`), Task 5 (`SpipQuote`).
- Produces : commande `basculerCitation()`.

- [ ] **Step 1 : tests**

```js
describe('commande basculerCitation', () => {
	const pos = (texte) => editor.state.doc.textContent.indexOf(texte) + 1;
	it('sélection vide hors citation : bloc citation', () => {
		monterCitations('Il dit oui.');
		editor.commands.setTextSelection(pos('dit'));
		editor.commands.basculerCitation();
		expect(ecrit()).toBe('<quote>\nIl dit oui.\n</quote>');
	});
	it('sélection dans un paragraphe : citation courte, puis retirée', () => {
		monterCitations('Il dit oui.');
		editor.commands.setTextSelection({ from: pos('oui'), to: pos('oui') + 3 });
		editor.commands.basculerCitation();
		expect(ecrit()).toBe('Il dit <quote>oui</quote>.');
		expect(editor.isActive('spipQuote')).toBe(true);
		editor.commands.basculerCitation();
		expect(ecrit()).toBe('Il dit oui.');
	});
	it('curseur dans une citation courte : retirée entière', () => {
		monterCitations('Il dit <quote>oui</quote>.');
		editor.commands.setTextSelection(pos('oui') + 1);
		editor.commands.basculerCitation();
		expect(ecrit()).toBe('Il dit oui.');
	});
	it('sélection sur deux paragraphes : bloc citation', () => {
		monterCitations('un\n\ndeux');
		editor.commands.setTextSelection({ from: 2, to: editor.state.doc.content.size - 2 });
		editor.commands.basculerCitation();
		expect(ecrit()).toBe('<quote>\nun\n\ndeux\n</quote>');
	});
	it('possible selon la situation : sélection avec une note multiligne, impossible', () => {
		monterCitations('a[[n\n\nm]] b');
		editor.commands.setTextSelection({ from: 1, to: editor.state.doc.content.size - 1 });
		expect(editor.can().basculerCitation()).toBe(false);
	});
	it('sans l\'option : bloc citation, même avec une sélection', () => {
		monterCitations('Il dit oui.', false);
		editor.commands.setTextSelection({ from: pos('oui'), to: pos('oui') + 3 });
		editor.commands.basculerCitation();
		expect(ecrit()).toBe('<quote>\nIl dit oui.\n</quote>');
	});
});
```

Contrôler en lançant les tests les sources attendues des blocs citation (forme canonique de
`blockquote` : `<quote>\n…\n</quote>`, `serialize.js:194`).

- [ ] **Step 2 : vérifier l'échec** — `npx vitest run tests/editor/citations.test.js` : FAIL.

- [ ] **Step 3 : commande**

`src/editor/extensions.js` : importer `isMarkActive` de `@tiptap/core` et `ecritureMultiligne`
de `./citations.js`.

```js
const SpipQuoteLu = SpipQuote.configure({ lue: true }).extend({
	renderSpip: ECRITURE,
	addCommands() {
		const nom = this.name;
		return {
			/**
			 * Bouton Citation : sélection vide, bloc citation, ou citation courte retirée entière si le
			 * curseur y est ; sélection dans un bloc de texte, citation courte (impossible si elle
			 * deviendrait multiligne) ; sur plusieurs blocs, bloc citation.
			 */
			basculerCitation: () => ({ state, commands, editor }) => {
				const { empty, $from, $to, from, to } = state.selection;
				const active = isMarkActive(state, nom);
				if (empty) return active ? commands.unsetMark(nom, { extendEmptyMarkRange: true }) : commands.toggleBlockquote();
				if (!$from.sameParent($to) || !$from.parent.isTextblock) return commands.toggleBlockquote();
				if (!active) {
					const noeuds = [];
					state.doc.nodesBetween(from, to, (n) => {
						if (n.isInline) noeuds.push(n.toJSON());
					});
					if (ecritureMultiligne(noeuds, editor.tiptapSpip?.regles)) return false;
				}
				return commands.toggleMark(nom);
			},
		};
	},
	addProseMirrorPlugins() {
		return [refusCitations(this.editor)];
	},
});
```

- [ ] **Step 4 : bouton**

`src/ui/composants.js:121-126` :

```js
	// sans le plugin citations_bb, basculerCitation est le bloc citation seul (extensions.js)
	citation: bascule({
		nom: 'citation',
		commande: (c) => c.basculerCitation(),
		actif: (editor) => editor.isActive('blockquote') || editor.isActive('spipQuote'),
		possible: (editor) => editor.can().basculerCitation(),
	}),
```

- [ ] **Step 5 : vérifier** — `npx vitest run` (toute la suite) : PASS.

- [ ] **Step 6 : commit**

```bash
git add src/editor/extensions.js src/ui/composants.js tests/editor/citations.test.js
git commit -m "Bouton Citation : citation courte sur une sélection dans un paragraphe"
```

---

### Task 9 : option serveur et bout en bout avec citations_bb

**Files :**
- Modify : `prive/javascript/tiptap_spip_config.js.html` (après `markdown:`, l. 21)
- Create : `tests/e2e/citations.e2e.js`
- Modify : `prive/javascript/tiptap_spip.js`, `prive/javascript/tiptap_spip.min.js` (bundle reconstruit)

- [ ] **Step 1 : option**

```
		[(#REM) citations courtes <quote> en ligne du plugin citations_bb ]
		citations: [(#PLUGIN{citations_bb}|?{true,false})],
```

- [ ] **Step 2 : test e2e**

`tests/e2e/citations.e2e.js` :

```js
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
```

Vérifier dans `site.js` les signatures d'`editer`, `selectionStable`, `enregistrer` (utilisées
comme dans `markdown.e2e.js`).

- [ ] **Step 3 : reconstruire le bundle**

Run : `npm run build` — Expected : `prive/javascript/tiptap_spip.js` et `.min.js` régénérés.

- [ ] **Step 4 : lancer l'e2e**

Prérequis (mémoire du projet) : aucun `git switch` pendant l'e2e ; vider
`/src/jetables/v4.4.31/tmp/cache/skel` ; vérifier la charge (`uptime`, passes vitest
orphelines). Serveur : `PHP_CLI_SERVER_WORKERS=4 php -d opcache.revalidate_freq=0 -S 127.0.0.1:<port> -t /src/jetables/v4.4.31`.

Run : `TTS_SITE=/src/jetables/v4.4.31 TTS_URL=http://127.0.0.1:<port> npx playwright test tests/e2e/citations.e2e.js tests/e2e/markdown.e2e.js tests/e2e/article.e2e.js -- --project=chromium`
Expected : PASS (article.e2e.js : aucune régression avec le plugin actif).

- [ ] **Step 5 : commit**

```bash
git add ../tiptap_spip_config.js.html tests/e2e/citations.e2e.js ../tiptap_spip.js ../tiptap_spip.min.js ../tiptap_spip.LICENSES.txt
git commit -m "Activer les citations courtes avec citations_bb et les tester de bout en bout"
```

---

### Task 10 : documentation, journal, spec

**Files :**
- Modify : `docs/site/utiliser/contenus-spip.md` et `.en.md` (section « Citations et poésie »)
- Modify : `docs/specs/05-extensions-spip.md` (§7 « Divers » ou nouvelle sous-section), `docs/specs/03-schema-json.md` (« Inline » : mark `spipQuote`)
- Modify : `CHANGELOG.md`
- Modify : `docs/superpowers/specs/2026-11-28-citations-courtes-design.md` (statut, précisions)

- [ ] **Step 1 : documentation utilisateur**

Après le premier paragraphe de « Citations et poésie » (fr) :

```markdown
**Citation courte**. Avec le plugin
[Citations bien balisées](https://contrib.spip.net/Citations-bien-balisees), sélectionnez
quelques mots dans un paragraphe puis cliquez sur **Citation** : ils sont entourés de
`<quote>…</quote>` et s’affichent entre guillemets. Le curseur placé dans une citation courte,
**Citation** la retire. Une citation courte tient sur une ligne : une note de plusieurs
paragraphes n’y est pas acceptée.
```

Équivalent anglais dans `contenus-spip.en.md` (« **Short quotation**. With the … plugin, select a
few words in a paragraph and click **Quotation**… »).

- [ ] **Step 2 : specs de référence**

- `03-schema-json.md`, « Inline » : ligne pour `spipQuote` (mark sans attribut, `<quote>…</quote>`,
  lue avec citations_bb, première mark).
- `05-extensions-spip.md` : sous-section « Citations courtes (citations_bb) » : lecture
  conditionnée (règle d'écriture), trois passes, ligne visible, `<br />`, refus ; un JSON fourni
  par l'API qui contient la mark sans le plugin est de la responsabilité de l'appelant.

- [ ] **Step 3 : CHANGELOG**

En tête de `CHANGELOG.md`, créer `## [Non publié]` s'il n'existe pas, avec :

```markdown
### Ajouté

- Citations courtes avec le plugin Citations bien balisées : `<quote>…</quote>` au fil du texte
  s’affiche entre guillemets dans l’éditeur, et le bouton **Citation** entoure la sélection d’une
  citation courte (sans sélection, il crée toujours une citation de bloc).
```

- [ ] **Step 4 : spec de design**

Statut : « implémentée ». Ajouter les précisions de l'implémentation : lecture activée par la
règle d'écriture de `spipQuote` ; balises analysées dans leur contexte (texte d'un lien, d'une
note), où une divergence avec le plugin laisse une anomalie ; une note insérée au milieu d'une
citation courte prend la mark.

- [ ] **Step 5 : vérifier et commit**

Run : `npx vitest run` — Expected : PASS.

```bash
git add ../../../docs ../../../CHANGELOG.md
git commit -m "docs: citations courtes avec citations_bb"
```

- [ ] **Step 6 : pousser et ouvrir la demande de fusion**

Après accord de l'utilisateur : `git push -u origin feat/citations-courtes`, puis demande de
fusion vers `main` sur git.spip.net, description terminée par « Closes #21 ».
