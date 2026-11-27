# Durcissement de l’éditeur — plan de réalisation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Corriger trois défauts de l’éditeur relevés par le suivi de sécurité du dépôt :

- O1 : un glisser interne ne doit jamais devenir un dépôt de fichier ;
- O2 : un modèle lu depuis du HTML est reconstruit à partir de sa source, et un contenu imbriqué
  collé perd ses attributs techniques ;
- O3 : un raccourci renvoyé n’est inséré que s’il correspond au document créé.

**Architecture:**

- Un nouveau module `src/editor/collageSur.js` regroupe la lecture sûre des contenus venus du
  HTML :
  - fonctions pures de reconstruction et d’assainissement ;
  - extension `SpipCollageSur`, dont le plugin applique l’assainissement dans `transformPasted`.
- `extensions.js` branche ces fonctions sur les nœuds de modèle et charge l’extension.
- `deposer.js` reconnaît les glissers internes à leur `dragstart`.
- `envois.js` contrôle la réponse du serveur.

**Tech Stack:** JavaScript ES modules, Tiptap 3.31.4, ProseMirror, Vitest 3.2.4 sous jsdom 30.1.2.

**Spécification :** `docs/superpowers/specs/2026-11-27-durcissement-editeur-design.md`
(révision `296091b`).

## Global Constraints

- Toutes les commandes `npx vitest` s’exécutent depuis `prive/javascript/tiptap_spip/`.
- Branche de travail : `fix/durcissement-editeur`, créée depuis `docs/depot-forum-public` (Task 1).
- Messages de commit en français, à l’impératif, sans préfixe pour le code (style du dépôt :
  « Ajouter les boutons emoji aux éditeurs »), `docs: …` pour la documentation seule. Jamais de
  trailer (`Co-Authored-By`, etc.).
- Ne commiter que les fichiers de la tâche : l’arbre contient des modifications étrangères à ce
  lot (`.gitignore`, `README.md`, copies non suivies de Codex). Ne jamais utiliser `git add -A`.
- Commentaires en français, brefs, qui disent pourquoi ; renvoyer à la spec quand c’est utile.
- Indentation par tabulations, guillemets simples, points-virgules : comme le code existant.
- Aucun changement de comportement légitime : fichier externe déposé, modèle créé ou copié dans
  l’éditeur, envoi réussi.

---

### Task 1: Fonctions pures de `collageSur.js`

**Files:**
- Create: `prive/javascript/tiptap_spip/src/editor/collageSur.js`
- Test: `prive/javascript/tiptap_spip/tests/editor/collageSur.test.js`

**Interfaces:**
- Produces:
  - `reconstruireModele(valeur: unknown): Model | null` — `parseModel(valeur.source)` si
    `valeur` est un objet dont `source` est une chaîne, `null` sinon.
  - `lireModeleHtml(element: Element): Model | null` — décode `data-tts-model`, puis
    `reconstruireModele`.
  - `techniquesDe(attributs: { type: string, name: string, attribute: { rendered?: boolean } }[]): Map<string, Set<string>>`
    — type → noms des attributs `rendered: false`.
  - `assainirContenu(contenu: unknown, techniques: Map<string, Set<string>>): object[]` — nœuds
    JSON assainis à toute profondeur.
  - `assainirParties(parties: unknown, techniques: Map<string, Set<string>>): { lang?: string|null, content: object[] }[]`.
  - `Model` est le type renvoyé par `parseModel` (`src/spip/models.js`) :
    `{ name, id, params, source }`.

- [ ] **Step 1: Créer la branche**

```bash
cd /src/tiptap-spip
git switch -c fix/durcissement-editeur
```

Expected: `Switched to a new branch 'fix/durcissement-editeur'`.

- [ ] **Step 2: Écrire les tests en échec**

Créer `prive/javascript/tiptap_spip/tests/editor/collageSur.test.js` :

```js
// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { assainirContenu, assainirParties, lireModeleHtml, reconstruireModele, techniquesDe } from '../../src/editor/collageSur.js';

const doc999999 = { name: 'doc', id: '999999', params: [], source: '<doc1>' };
const element = (valeur) => {
	const el = document.createElement('span');
	el.setAttribute('data-tts-model', valeur);
	return el;
};
const TECHNIQUES = new Map([['paragraph', new Set(['spipSrc', 'spipHash'])], ['codeBlock', new Set(['openTag'])]]);

describe('reconstruireModele (spec durcissement, O2)', () => {
	it('la source fait foi : champs contradictoires ignorés', () => {
		expect(reconstruireModele(doc999999)).toEqual({ name: 'doc', id: '1', params: [], source: '<doc1>' });
	});

	it('null, non-objet, source absente, non textuelle ou invalide : null', () => {
		for (const valeur of [null, undefined, 3, '<doc1>', {}, { source: 1 }, { source: 'pas un modèle' }]) {
			expect(reconstruireModele(valeur)).toBeNull();
		}
	});
});

describe('lireModeleHtml', () => {
	it('JSON valide : modèle reconstruit ; JSON invalide ou null : null', () => {
		expect(lireModeleHtml(element(JSON.stringify(doc999999))).id).toBe('1');
		expect(lireModeleHtml(element('{pas du json'))).toBeNull();
		expect(lireModeleHtml(element('null'))).toBeNull();
		expect(lireModeleHtml(document.createElement('span'))).toBeNull();
	});
});

describe('techniquesDe', () => {
	it('regroupe par type les attributs rendered: false', () => {
		const t = techniquesDe([
			{ type: 'paragraph', name: 'spipSrc', attribute: { rendered: false } },
			{ type: 'paragraph', name: 'textAlign', attribute: { rendered: true } },
			{ type: 'paragraph', name: 'spipHash', attribute: { rendered: false } },
			{ type: 'link', name: 'href', attribute: {} },
		]);
		expect([...t.keys()]).toEqual(['paragraph']);
		expect([...t.get('paragraph')]).toEqual(['spipSrc', 'spipHash']);
	});
});

describe('assainirContenu', () => {
	it('retire les attributs techniques à toute profondeur, garde les autres', () => {
		const contenu = [{
			type: 'bulletList',
			content: [{ type: 'listItem', content: [{ type: 'paragraph', attrs: { spipSrc: 'injecté', spipHash: 'h', autre: 1 }, content: [{ type: 'text', text: 'a' }] }] }],
		}, { type: 'codeBlock', attrs: { openTag: '<doc999999><code>', language: null }, content: [{ type: 'text', text: 'x' }] }];
		const propre = assainirContenu(contenu, TECHNIQUES);
		expect(propre[0].content[0].content[0].attrs).toEqual({ autre: 1 });
		expect(propre[1].attrs).toEqual({ language: null });
	});

	it('attributs techniques des marks retirés aussi', () => {
		const t = new Map([['link', new Set(['spipSrc'])]]);
		const [texte] = assainirContenu([{ type: 'text', text: 'a', marks: [{ type: 'link', attrs: { href: '#x', spipSrc: 'y' } }] }], t);
		expect(texte.marks).toEqual([{ type: 'link', attrs: { href: '#x' } }]);
	});

	it('modèle imbriqué : reconstruit depuis sa source ; sinon texte de sa source, ou retiré', () => {
		const propre = assainirContenu([{ type: 'paragraph', content: [
			{ type: 'spipModel', attrs: { model: doc999999 } },
			{ type: 'spipModel', attrs: { model: { source: 'pas un modèle' } } },
			{ type: 'spipModel', attrs: { model: null } },
		] }], TECHNIQUES);
		expect(propre[0].content).toEqual([
			{ type: 'spipModel', attrs: { model: { name: 'doc', id: '1', params: [], source: '<doc1>' } } },
			{ type: 'text', text: 'pas un modèle' },
		]);
	});

	it('modèle bloc invalide : paragraphe portant sa source, ou retiré', () => {
		const propre = assainirContenu([
			{ type: 'spipModelBlock', attrs: { model: { source: 'texte' } } },
			{ type: 'spipModelBlock', attrs: { model: null } },
		], TECHNIQUES);
		expect(propre).toEqual([{ type: 'paragraph', content: [{ type: 'text', text: 'texte' }] }]);
	});

	it('note dans un multi dans une note : parcourus', () => {
		const note = (content) => ({ type: 'spipNote', attrs: { content } });
		const multi = { type: 'spipMultiInline', attrs: { parts: [{ lang: 'fr', content: [note([{ type: 'paragraph', content: [{ type: 'spipModel', attrs: { model: doc999999 } }] }])] }] } };
		const [externe] = assainirContenu([note([{ type: 'paragraph', content: [multi] }])], TECHNIQUES);
		const modele = externe.attrs.content[0].content[0].attrs.parts[0].content[0].attrs.content[0].content[0];
		expect(modele.attrs.model.id).toBe('1');
	});

	it('entrées invalides : liste vide, nœuds non conformes retirés', () => {
		expect(assainirContenu(null, TECHNIQUES)).toEqual([]);
		expect(assainirContenu([null, 3, { text: 'sans type' }, { type: 'text', text: 'ok' }], TECHNIQUES)).toEqual([{ type: 'text', text: 'ok' }]);
		expect(assainirParties(null, TECHNIQUES)).toEqual([]);
		expect(assainirParties([null, { lang: 'fr' }], TECHNIQUES)).toEqual([{ lang: 'fr', content: [] }]);
	});
});
```

- [ ] **Step 3: Vérifier l’échec**

Run: `npx vitest run tests/editor/collageSur.test.js`
Expected: FAIL — `Failed to resolve import "../../src/editor/collageSur.js"`.

- [ ] **Step 4: Écrire le module**

Créer `prive/javascript/tiptap_spip/src/editor/collageSur.js` :

```js
import { parseModel } from '../spip/models.js';

/**
 * Lecture sûre des contenus venus du HTML (spec durcissement de l'éditeur, O2) : un modèle est
 * reconstruit depuis sa source, et un contenu imbriqué (note, multi) n'obtient pas plus que le HTML
 * de premier niveau, qui ne transporte jamais les attributs rendered: false.
 */

const MODELES = new Set(['spipModel', 'spipModelBlock']);

/** @returns {ReturnType<typeof parseModel>} null si `valeur` n'a pas de source valide */
export function reconstruireModele(valeur) {
	return valeur && typeof valeur === 'object' && typeof valeur.source === 'string' ? parseModel(valeur.source) : null;
}

/** Modèle porté par data-tts-model, reconstruit depuis sa source ; null si absent ou invalide. */
export function lireModeleHtml(element) {
	try {
		return reconstruireModele(JSON.parse(element.getAttribute('data-tts-model')));
	} catch {
		return null;
	}
}

/**
 * @param {{ type: string, name: string, attribute: { rendered?: boolean } }[]} attributs  ceux de
 *        editor.extensionManager.attributes
 * @returns {Map<string, Set<string>>} type → attributs rendered: false
 */
export function techniquesDe(attributs) {
	const techniques = new Map();
	for (const { type, name, attribute } of attributs) {
		if (attribute?.rendered !== false) continue;
		if (!techniques.has(type)) techniques.set(type, new Set());
		techniques.get(type).add(name);
	}
	return techniques;
}

function sansTechniques(type, attrs, techniques) {
	const propres = { ...(attrs ?? {}) };
	for (const nom of techniques.get(type) ?? []) delete propres[nom];
	return propres;
}

/** Remplaçant d'un modèle sans source valide : sa source en texte, ou rien. */
function texteDuModele(type, model) {
	const source = typeof model?.source === 'string' ? model.source : '';
	if (!source) return [];
	const texte = { type: 'text', text: source };
	return type === 'spipModel' ? [texte] : [{ type: 'paragraph', content: [texte] }];
}

function assainirNoeud(noeud, techniques) {
	if (!noeud || typeof noeud !== 'object' || typeof noeud.type !== 'string') return [];
	const attrs = sansTechniques(noeud.type, noeud.attrs, techniques);
	if (MODELES.has(noeud.type)) {
		const model = reconstruireModele(attrs.model);
		return model ? [{ ...noeud, attrs: { ...attrs, model } }] : texteDuModele(noeud.type, attrs.model);
	}
	if (noeud.type === 'spipNote') attrs.content = assainirContenu(attrs.content, techniques);
	if (noeud.type === 'spipMultiInline') attrs.parts = assainirParties(attrs.parts, techniques);
	const propre = { ...noeud };
	if (noeud.attrs !== undefined || Object.keys(attrs).length) propre.attrs = attrs;
	if (Array.isArray(noeud.content)) propre.content = assainirContenu(noeud.content, techniques);
	if (Array.isArray(noeud.marks)) propre.marks = noeud.marks.map((m) => ({ ...m, attrs: sansTechniques(m.type, m.attrs, techniques) }));
	return [propre];
}

/** @returns {object[]} nœuds JSON assainis ; [] si `contenu` n'est pas une liste */
export function assainirContenu(contenu, techniques) {
	return Array.isArray(contenu) ? contenu.flatMap((noeud) => assainirNoeud(noeud, techniques)) : [];
}

/** Parties d'un multi en ligne : { lang, content }. */
export function assainirParties(parties, techniques) {
	if (!Array.isArray(parties)) return [];
	return parties
		.filter((partie) => partie && typeof partie === 'object')
		.map((partie) => ({ ...partie, content: assainirContenu(partie.content, techniques) }));
}
```

Note : le test « marks » attend `{ type: 'link', attrs: { href: '#x' } }`. `sansTechniques` renvoie
toujours un objet `attrs`, ce qui convient.

- [ ] **Step 5: Vérifier le succès**

Run: `npx vitest run tests/editor/collageSur.test.js`
Expected: PASS, 10 tests.

- [ ] **Step 6: Commit**

```bash
git add prive/javascript/tiptap_spip/src/editor/collageSur.js prive/javascript/tiptap_spip/tests/editor/collageSur.test.js
git commit -m "Reconstruire les modèles et assainir les contenus venus du HTML"
```

---

### Task 2: Modèles de premier niveau reconstruits à la lecture du HTML

**Files:**
- Modify: `prive/javascript/tiptap_spip/src/editor/extensions.js` (import vers la ligne 30 ;
  `modelAttributes` vers la ligne 332 ; `parseHTML` de `SpipModel` vers la ligne 354 et de
  `SpipModelBlock` vers la ligne 366)
- Test: `prive/javascript/tiptap_spip/tests/editor/collageSur.test.js` (ajout)

**Interfaces:**
- Consumes: `lireModeleHtml(element)` (Task 1).
- Produces: pas de nouvelle API. `spipModel` et `spipModelBlock` lus depuis du HTML portent
  toujours un modèle reconstruit, ou ne sont pas reconnus.

- [ ] **Step 1: Écrire les tests en échec**

Ajouter en tête de `tests/editor/collageSur.test.js` les imports :

```js
import { afterEach } from 'vitest';
import { DOMSerializer } from '@tiptap/pm/model';
import { createEditor } from '../../src/editor/createEditor.js';
import { serialize } from '../../src/spip/index.js';
```

Fusionner `afterEach` dans l’import existant de `vitest`. Ajouter à la fin du fichier
(`htmlDe` sert aussi à la Task 3) :

```js
let editor;
afterEach(() => {
	editor?.destroy();
	editor = null;
	document.body.innerHTML = '';
});

const monter = (source, options = {}) => {
	document.body.innerHTML = '<div></div>';
	editor = createEditor({ element: document.body.firstChild, source, ...options });
	return editor;
};
/** Colle `html` en fin de document, comme un collage du navigateur (jsdom n'a pas ClipboardEvent). */
const coller = (html) => {
	editor.commands.setTextSelection(editor.state.doc.content.size - 1);
	editor.view.pasteHTML(html, new Event('paste'));
};
const balise = (tag, attribut, valeur, texte = 'contenu externe') => {
	const el = document.createElement(tag);
	el.setAttribute(attribut, typeof valeur === 'string' ? valeur : JSON.stringify(valeur));
	el.textContent = texte;
	return el.outerHTML;
};
const source = () => serialize(editor.getJSON());
/**
 * HTML des éléments du document qui correspondent à `selecteur`, produit comme pour le
 * presse-papiers (DOMSerializer, sans les NodeViews).
 */
const htmlDe = (selecteur) => {
	const div = document.createElement('div');
	div.append(DOMSerializer.fromSchema(editor.schema).serializeFragment(editor.state.doc.content));
	return [...div.querySelectorAll(selecteur)].map((el) => el.outerHTML).join('');
};

describe('modèle collé depuis du HTML (O2, premier niveau)', () => {
	it('cohérent : conservé', () => {
		monter('Avant');
		coller(balise('span', 'data-tts-model', { name: 'doc', id: '999999', params: [], source: '<doc999999>' }));
		expect(source()).toContain('<doc999999>');
	});

	it('champs contredisant la source : la source fait foi, malgré le parseHTML de l’attribut', () => {
		monter('Avant');
		coller(balise('span', 'data-tts-model', doc999999));
		expect(source()).toContain('<doc1>');
		expect(source()).not.toContain('999999');
	});

	it('en bloc : même règle', () => {
		monter('Avant');
		coller(balise('div', 'data-tts-model', doc999999));
		expect(source()).toContain('<doc1>');
		expect(source()).not.toContain('999999');
	});

	it('null, JSON invalide, source absente ou invalide : texte, sans erreur de sérialisation', () => {
		for (const valeur of ['null', '{pas du json', '{}', JSON.stringify({ source: 'pas un modèle' })]) {
			monter('Avant');
			coller(balise('span', 'data-tts-model', valeur));
			expect(source()).toContain('contenu externe');
			expect(source()).not.toContain('<doc');
			editor.destroy();
			editor = null;
		}
	});

	it('copier-coller interne d’un modèle, en ligne et en bloc : inchangé', () => {
		monter('a <doc3|left> b\n\n<doc4>\n\nfin');
		coller(htmlDe('[data-tts-model]'));
		expect(source().match(/<doc3\|left>/g)).toHaveLength(2);
		expect(source().match(/<doc4>/g)).toHaveLength(2);
	});
});
```

- [ ] **Step 2: Vérifier l’échec**

Run: `npx vitest run tests/editor/collageSur.test.js -t "premier niveau"`
Expected: FAIL sur « champs contredisant la source » et « en bloc » (la sérialisation contient
`999999`), et sur « null… » (`TypeError: Cannot read properties of null (reading 'source')`).

- [ ] **Step 3: Brancher la lecture sûre dans `extensions.js`**

Après `import { SpipPasteImage } from './marqueurEnvoi.js';`, ajouter :

```js
import { lireModeleHtml, SpipCollageSur } from './collageSur.js';
```

`SpipCollageSur` sera créée à la Task 3. Pour cette tâche, importer seulement `lireModeleHtml` ;
la Task 3 complétera l’import.

Remplacer `modelAttributes` :

```js
/**
 * Attribut model (spec 03 §4), transporté en JSON dans le HTML pour le copier-coller interne. La
 * source fait foi (spec durcissement, O2) : contrôlé ici, car Tiptap applique ce parseHTML après le
 * getAttrs de la règle et l'écraserait.
 */
const modelAttributes = () => ({
	model: {
		default: null,
		parseHTML: lireModeleHtml,
		renderHTML: (a) => ({ 'data-tts-model': JSON.stringify(a.model) }),
	},
});
```

Dans `SpipModel`, remplacer `parseHTML: () => [{ tag: 'span[data-tts-model]' }],` par :

```js
	// sans source valide : pas un modèle, ProseMirror garde le texte
	parseHTML: () => [{ tag: 'span[data-tts-model]', getAttrs: (el) => (lireModeleHtml(el) ? {} : false) }],
```

Dans `SpipModelBlock`, remplacer `parseHTML: () => [{ tag: 'div[data-tts-model]' }],` par :

```js
	parseHTML: () => [{ tag: 'div[data-tts-model]', getAttrs: (el) => (lireModeleHtml(el) ? {} : false) }],
```

- [ ] **Step 4: Vérifier le succès et l’absence de régression**

Run: `npx vitest run tests/editor/collageSur.test.js tests/editor/edition.test.js tests/editor/roundtrip.test.js`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add prive/javascript/tiptap_spip/src/editor/extensions.js prive/javascript/tiptap_spip/tests/editor/collageSur.test.js
git commit -m "Reconstruire depuis sa source un modèle collé depuis du HTML"
```

---

### Task 3: Contenus imbriqués assainis au collage (`SpipCollageSur`)

**Files:**
- Modify: `prive/javascript/tiptap_spip/src/editor/collageSur.js` (ajout de l’extension)
- Modify: `prive/javascript/tiptap_spip/src/editor/extensions.js` (import ; liste de
  `extensionsDuCoeur`, après `SpipPasteImage.configure({ ui }),` vers la ligne 812)
- Test: `prive/javascript/tiptap_spip/tests/editor/collageSur.test.js` (ajout)

**Interfaces:**
- Consumes: `assainirContenu`, `assainirParties`, `techniquesDe` (Task 1).
- Produces:
  - `SpipCollageSur` : `Extension` Tiptap nommée `spipCollageSur` ;
  - `cleCollageSur` : `PluginKey('spipCollageSur')`, exportée pour les tests.
  - Comme `noteExtensions` et `partieExtensions` dérivent de `coreExtensions`, l’extension est
    chargée par les trois éditeurs.

- [ ] **Step 1: Écrire les tests en échec**

Ajouter aux imports de `tests/editor/collageSur.test.js` :

```js
import { Extension } from '@tiptap/core';
import { Fragment, Slice } from '@tiptap/pm/model';
import { cleCollageSur } from '../../src/editor/collageSur.js';
import { canon } from '../../src/spip/index.js';
```

`cleCollageSur` rejoint l’import existant de `collageSur.js`, `canon` celui de `spip/index.js`,
et `Fragment` et `Slice` celui de `@tiptap/pm/model`, où figure déjà `DOMSerializer`.
Ajouter à la fin du fichier :

```js
/** Note dont le paragraphe affiche « anodin » mais dont la carte de segments dit autre chose. */
const noteForgee = () => {
	const blocs = [{ type: 'paragraph', content: [{ type: 'text', text: 'anodin' }] }];
	return [{ ...blocs[0], attrs: { spipSep: '', spipSrc: 'injecté <doc999999>', spipGroup: 1, spipHash: canon(blocs) } }];
};

describe('contenus imbriqués collés (O2, notes et multis)', () => {
	it('note forgée avec spipSrc et son empreinte : texte enregistré conforme au contenu affiché', () => {
		monter('Avant');
		coller(balise('sup', 'data-tts-note', noteForgee(), '1'));
		expect(source()).toContain('[[anodin]]');
		expect(source()).not.toContain('injecté');
	});

	it('bloc de code imbriqué portant openTag : retiré', () => {
		monter('Avant');
		coller(balise('sup', 'data-tts-note', [{ type: 'codeBlock', attrs: { openTag: '<doc999999><code>' }, content: [{ type: 'text', text: 'x' }] }], '1'));
		expect(source()).not.toContain('999999');
	});

	it('modèle incohérent dans une note : source <doc1>, jamais [[<doc999999>]]', () => {
		monter('Avant');
		coller(balise('sup', 'data-tts-note', [{ type: 'paragraph', content: [{ type: 'spipModel', attrs: { model: doc999999 } }] }], '1'));
		expect(source()).toContain('[[<doc1>]]');
		expect(source()).not.toContain('999999');
	});

	it('modèle null dans une note ou un multi : retiré, sans erreur de sérialisation', () => {
		monter('Avant');
		coller(balise('sup', 'data-tts-note', [{ type: 'paragraph', content: [{ type: 'text', text: 'n' }, { type: 'spipModel', attrs: { model: null } }] }], '1'));
		coller(balise('span', 'data-tts-multi', [{ lang: 'fr', content: [{ type: 'text', text: 'm' }, { type: 'spipModel', attrs: { model: null } }] }]));
		expect(() => source()).not.toThrow();
		expect(source()).not.toContain('<doc');
	});

	it('modèle incohérent dans une note elle-même dans un multi', () => {
		monter('Avant');
		const note = { type: 'spipNote', attrs: { content: [{ type: 'paragraph', content: [{ type: 'spipModel', attrs: { model: doc999999 } }] }] } };
		coller(balise('span', 'data-tts-multi', [{ lang: 'fr', content: [{ type: 'text', text: 'm' }, note] }]));
		expect(source()).toContain('<doc1>');
		expect(source()).not.toContain('999999');
	});

	it('attribut rendered: false d’une extension tierce : retiré lui aussi', () => {
		const Tierce = Extension.create({
			name: 'tierceCachee',
			addGlobalAttributes: () => [{ types: ['paragraph'], attributes: { secret: { default: null, rendered: false } } }],
		});
		monter('Avant', { tierces: [Tierce] });
		coller(balise('sup', 'data-tts-note', [{ type: 'paragraph', attrs: { secret: 'x' }, content: [{ type: 'text', text: 'n' }] }], '1'));
		const note = editor.getJSON().content[0].content.find((n) => n.type === 'spipNote');
		expect(note.attrs.content[0].attrs?.secret).toBeUndefined();
	});

	it('copier-coller interne d’une note et d’un multi contenant un modèle : même texte enregistré', () => {
		monter('a[[note <doc1> fin]] b<multi>[fr]x <doc2>[en]y</multi>');
		coller(htmlDe('[data-tts-note], [data-tts-multi]'));
		expect(source().match(/\[\[note <doc1> fin\]\]/g)).toHaveLength(2);
		expect(source().match(/<doc2>/g)).toHaveLength(2);
	});

	it('glisser interne à la même vue (view.dragging défini) : tranche laissée intacte', () => {
		monter('Avant');
		const plugin = cleCollageSur.get(editor.state);
		const note = editor.schema.nodes.spipNote.create({ content: noteForgee() });
		const tranche = new Slice(Fragment.from(note), 0, 0);
		editor.view.dragging = { slice: tranche, move: true };
		try {
			expect(plugin.props.transformPasted(tranche, editor.view)).toBe(tranche);
		} finally {
			editor.view.dragging = null;
		}
		const assainie = plugin.props.transformPasted(tranche, editor.view);
		expect(assainie.content.firstChild.attrs.content[0].attrs.spipSrc).toBeUndefined();
	});
});
```

- [ ] **Step 2: Vérifier l’échec**

Run: `npx vitest run tests/editor/collageSur.test.js -t "imbriqués"`
Expected: FAIL. `cleCollageSur` n’est pas exporté (`undefined`), et la note forgée enregistre
`[[injecté <doc999999>]]`.

- [ ] **Step 3: Ajouter l’extension à `collageSur.js`**

En tête du fichier, ajouter :

```js
import { Extension } from '@tiptap/core';
import { Fragment, Slice } from '@tiptap/pm/model';
import { Plugin, PluginKey } from '@tiptap/pm/state';
```

À la fin du fichier, ajouter :

```js
export const cleCollageSur = new PluginKey('spipCollageSur');

/** Nœuds de la tranche : contenus JSON des notes et des multis assainis, le reste inchangé. */
function assainirFragment(fragment, techniques) {
	const enfants = [];
	fragment.forEach((noeud) => {
		let { attrs } = noeud;
		if (noeud.type.name === 'spipNote') attrs = { ...attrs, content: assainirContenu(attrs.content, techniques) };
		else if (noeud.type.name === 'spipMultiInline') attrs = { ...attrs, parts: assainirParties(attrs.parts, techniques) };
		if (attrs === noeud.attrs && !noeud.content.size) enfants.push(noeud);
		else enfants.push(noeud.type.create(attrs, assainirFragment(noeud.content, techniques), noeud.marks));
	});
	return Fragment.from(enfants);
}

/**
 * Collage, dépôt de HTML et glisser depuis un sous-éditeur (transformPasted) : les contenus JSON des
 * notes et des multis échappent au parseHTML de leurs nœuds. Un glisser interne à la même vue
 * (view.dragging) vient du document lui-même : laissé intact.
 */
export const SpipCollageSur = Extension.create({
	name: 'spipCollageSur',
	addProseMirrorPlugins() {
		const { editor } = this;
		let techniques = null;
		return [new Plugin({
			key: cleCollageSur,
			props: {
				transformPasted: (slice, view) => {
					if (view.dragging) return slice;
					techniques ??= techniquesDe(editor.extensionManager.attributes);
					return new Slice(assainirFragment(slice.content, techniques), slice.openStart, slice.openEnd);
				},
			},
		})];
	},
});
```

- [ ] **Step 4: Charger l’extension**

Dans `src/editor/extensions.js`, compléter l’import de la Task 2 :

```js
import { lireModeleHtml, SpipCollageSur } from './collageSur.js';
```

Dans la liste renvoyée par `extensionsDuCoeur`, juste après `SpipPasteImage.configure({ ui }),`,
ajouter :

```js
		// collage sûr des notes et des multis (spec durcissement, O2)
		SpipCollageSur,
```

- [ ] **Step 5: Vérifier le succès et l’absence de régression**

Run: `npx vitest run tests/editor/collageSur.test.js tests/editor/notes.test.js tests/editor/multi.test.js tests/editor/edition.test.js tests/editor/roundtrip.test.js`
Expected: PASS.

Si « copier-coller interne d’une note et d’un multi » échoue sur l’égalité exacte des
occurrences, comparer la forme sérialisée et la forme normalisée. La spec admet la
normalisation de la source collée ; adapter alors l’assertion pour vérifier les modèles et le
texte, et le consigner dans le message de commit.

- [ ] **Step 6: Commit**

```bash
git add prive/javascript/tiptap_spip/src/editor/collageSur.js prive/javascript/tiptap_spip/src/editor/extensions.js prive/javascript/tiptap_spip/tests/editor/collageSur.test.js
git commit -m "Retirer les attributs techniques des notes et multis collés"
```

---

### Task 4: Glisser interne reconnu à son origine (O1)

**Files:**
- Modify: `prive/javascript/tiptap_spip/src/editor/deposer.js` (classe `DepotFichiers`, lignes 54
  à 141)
- Test: `prive/javascript/tiptap_spip/tests/editor/deposer.test.js` (ajout)

**Interfaces:**
- Consumes: rien des tâches précédentes.
- Produces: pas de nouvelle API. `DepotFichiers` ignore en capture, et cache en remontée, tout
  glisser commencé dans une zone d’édition de la page.

- [ ] **Step 1: Écrire les tests en échec**

Dans `tests/editor/deposer.test.js`, ajouter aux imports :

```js
import { createEditor } from '../../src/editor/createEditor.js';
```

À la fin du fichier, ajouter :

```js
describe('glisser interne (spec durcissement, O1)', () => {
	const debut = (cible) => cible.dispatchEvent(new Event('dragstart', { bubbles: true }));
	/** Écouteur sur un ancêtre de la zone, comme la zone étendue de Bigup sur #contenu. */
	const ancetre = () => {
		const vus = [];
		for (const type of ['dragenter', 'dragover', 'drop']) document.body.addEventListener(type, () => vus.push(type));
		return vus;
	};
	/** Sous-éditeur placé dans la zone, comme ceux des popovers de note et de multi. */
	const sousEditeur = (instance) => {
		const zone = document.createElement('div');
		instance.wrapper.append(zone);
		const sous = createEditor({ element: zone, source: 'Note' });
		sous.view.posAtCoords = () => null;
		return sous;
	};

	it('depuis l’éditeur principal : atteint la vue, ni envoi ni survol ni propagation', async () => {
		const s = services({ id_document: 1, raccourci: 'doc1' });
		const instance = monterInstance('Texte', s);
		const vus = ancetre();
		const recus = [];
		instance.editor.view.dom.addEventListener('drop', () => recus.push('drop'));
		debut(instance.editor.view.dom);
		glisser(instance.editor.view.dom, 'dragover');
		glisser(instance.editor.view.dom, 'drop', [fichier('a.png', 'image/png')]);
		await tick();
		expect(recus).toEqual(['drop']);
		expect(vus).toEqual([]);
		expect(instance.wrapper.classList.contains('tts-editor--depot')).toBe(false);
		expect(s.call).not.toHaveBeenCalled();
	});

	it('depuis un sous-éditeur de la zone : atteint sa vue, sans envoi ni propagation', async () => {
		const s = services({ id_document: 1, raccourci: 'doc1' });
		const instance = monterInstance('Texte', s);
		const sous = sousEditeur(instance);
		try {
			const vus = ancetre();
			const recus = [];
			sous.view.dom.addEventListener('dragover', () => recus.push('dragover'));
			sous.view.dom.addEventListener('drop', () => recus.push('drop'));
			debut(sous.view.dom);
			glisser(sous.view.dom, 'dragover');
			glisser(sous.view.dom, 'drop', [fichier('a.png', 'image/png')]);
			await tick();
			expect(recus).toEqual(['dragover', 'drop']);
			expect(vus).toEqual([]);
			expect(s.call).not.toHaveBeenCalled();
		} finally {
			sous.destroy();
		}
	});

	it('dépôt interne hors de la zone éditable : annulé, le navigateur n’ouvre pas le fichier', () => {
		const s = services();
		const instance = monterInstance('Texte', s);
		debut(instance.editor.view.dom);
		const event = glisser(instance.wrapper, 'drop', [fichier('a.png', 'image/png')]);
		expect(event.defaultPrevented).toBe(true);
		expect(s.call).not.toHaveBeenCalled();
	});

	it('d’une instance à une autre : ni envoi ni propagation', async () => {
		document.body.innerHTML = '<form><textarea class="inserer_barre_edition" name="a">A</textarea></form><form><textarea class="inserer_barre_edition" name="b">B</textarea></form>';
		tiptap_spip_init();
		const [a, b] = [...instances];
		const s = services({ id_document: 1, raccourci: 'doc1' });
		a.services = services();
		b.services = s;
		b.editor.view.posAtCoords = () => null;
		const vus = ancetre();
		debut(a.editor.view.dom);
		glisser(b.editor.view.dom, 'drop', [fichier('a.png', 'image/png')]);
		await tick();
		expect(vus).toEqual([]);
		expect(s.call).not.toHaveBeenCalled();
	});

	it('état effacé après drop, dragend ou dépôt hors zone : un vrai fichier est ensuite envoyé', async () => {
		const s = services({ id_document: 1, raccourci: 'doc1' }, { id_document: 2, raccourci: 'doc2' }, { id_document: 3, raccourci: 'doc3' });
		const instance = monterInstance('Texte', s);
		const vue = instance.editor.view.dom;
		const fin = [
			() => glisser(vue, 'drop', [fichier('x.png', 'image/png')]),
			() => vue.dispatchEvent(new Event('dragend', { bubbles: true })),
			() => glisser(document.body, 'drop', [fichier('x.png', 'image/png')]),
		];
		for (const [i, terminer] of fin.entries()) {
			debut(vue);
			terminer();
			glisser(vue, 'drop', [fichier('a.pdf', 'application/pdf')]);
			await vi.waitFor(() => expect(s.call).toHaveBeenCalledTimes(i + 1));
		}
	});

	it('sans glisser interne : comportement inchangé, propagation arrêtée en capture', () => {
		const instance = monterInstance('Texte', services());
		const vus = ancetre();
		expect(glisser(instance.editor.view.dom, 'dragover').defaultPrevented).toBe(true);
		expect(instance.wrapper.classList.contains('tts-editor--depot')).toBe(true);
		expect(vus).toEqual([]);
	});

	it('destroy : écouteurs du document retirés avec la dernière instance seulement', () => {
		document.body.innerHTML = '<form><textarea class="inserer_barre_edition" name="a">A</textarea></form><form><textarea class="inserer_barre_edition" name="b">B</textarea></form>';
		tiptap_spip_init();
		const [a, b] = [...instances];
		const retraits = vi.spyOn(document, 'removeEventListener');
		try {
			a.destroy();
			expect(retraits.mock.calls.filter(([type]) => type === 'drop')).toHaveLength(0);
			b.destroy();
			expect(retraits.mock.calls.filter(([type]) => type === 'drop')).toHaveLength(1);
			expect(retraits.mock.calls.filter(([type]) => type === 'dragend')).toHaveLength(1);
		} finally {
			retraits.mockRestore();
		}
	});
});
```

- [ ] **Step 2: Vérifier l’échec**

Run: `npx vitest run tests/editor/deposer.test.js -t "glisser interne"`
Expected: FAIL. Les glissers internes sont envoyés (`s.call` appelé), et « destroy » ne voit
aucun retrait d’écouteur du document.

- [ ] **Step 3: Implémenter dans `deposer.js`**

Après `const porteFichiers = …;`, ajouter :

```js
/**
 * Glisser commencé dans une zone d'édition de la page (spec durcissement, O1) : éditeur principal,
 * sous-éditeur de note ou de multi, autre instance. Partagé par les instances. view.dragging ne
 * suffit pas : celui de l'éditeur principal ignore les sous-éditeurs, et ProseMirror le remet à null
 * avant la remontée du drop. Un dragstart ne vient jamais d'un fichier du système.
 */
const glisserEnCours = { interne: false };
const finGlisser = () => {
	glisserEnCours.interne = false;
};
let instancesActives = 0;
const REMONTEE = ['dragenter', 'dragover', 'drop'];
```

Compléter le commentaire de la classe `DepotFichiers` par cette phrase, avant la fermeture `*/` :

```js
 * Un glisser interne est laissé à la vue ProseMirror ciblée, puis caché en remontée aux zones
 * englobantes : Bigup traite un drop portant des fichiers même annulé.
```

Dans le constructeur, remplacer les deux premières lignes de `onSurvol` et de `onDepot` :

```js
			if (!porteFichiers(event)) return;
```

par :

```js
			if (glisserEnCours.interne || !porteFichiers(event)) return;
```

Puis, juste avant `wrapper.addEventListener('dragenter', this.onSurvol, true);`, ajouter :

```js
		this.onDebutGlisser = () => {
			glisserEnCours.interne = true;
		};
		// remontée, après la vue ciblée : hors de la zone éditable, le navigateur n'ouvre pas le fichier
		this.onRemontee = (event) => {
			if (!glisserEnCours.interne) return;
			event.stopPropagation();
			if (!event.defaultPrevented) event.preventDefault();
			if (event.type === 'drop') finGlisser();
		};
		wrapper.addEventListener('dragstart', this.onDebutGlisser, true);
		wrapper.addEventListener('dragend', finGlisser, true);
		for (const type of REMONTEE) wrapper.addEventListener(type, this.onRemontee);
		// glisser terminé hors de toute zone d'édition
		if (instancesActives++ === 0) {
			document.addEventListener('drop', finGlisser);
			document.addEventListener('dragend', finGlisser, true);
		}
```

Remplacer la méthode `destroy()` par :

```js
	destroy() {
		if (this.detruit) return;
		this.detruit = true;
		this.survol(false);
		this.wrapper.removeEventListener('dragenter', this.onSurvol, true);
		this.wrapper.removeEventListener('dragover', this.onSurvol, true);
		this.wrapper.removeEventListener('dragleave', this.onSortie, true);
		this.wrapper.removeEventListener('drop', this.onDepot, true);
		this.wrapper.removeEventListener('dragstart', this.onDebutGlisser, true);
		this.wrapper.removeEventListener('dragend', finGlisser, true);
		for (const type of REMONTEE) this.wrapper.removeEventListener(type, this.onRemontee);
		if (--instancesActives === 0) {
			document.removeEventListener('drop', finGlisser);
			document.removeEventListener('dragend', finGlisser, true);
			finGlisser();
		}
	}
```

- [ ] **Step 4: Vérifier le succès et l’absence de régression**

Run: `npx vitest run tests/editor/deposer.test.js tests/editor/main.test.js`
Expected: PASS.

Si un test « depuis l’éditeur principal » ou « depuis un sous-éditeur » rapporte une erreur
venue du gestionnaire `dragstart` ou `drop` de ProseMirror sous jsdom, simuler la donnée
manquante, comme le fait `glisser()` avec `dataTransfer`. Ne jamais affaiblir l’assertion.

- [ ] **Step 5: Commit**

```bash
git add prive/javascript/tiptap_spip/src/editor/deposer.js prive/javascript/tiptap_spip/tests/editor/deposer.test.js
git commit -m "Laisser les glissers internes aux vues de l’éditeur, hors de Bigup"
```

---

### Task 5: Raccourci renvoyé contrôlé (O3)

**Files:**
- Modify: `prive/javascript/tiptap_spip/src/editor/envois.js` (méthode `envoyer`, lignes 94 à
  115)
- Test: `prive/javascript/tiptap_spip/tests/editor/envois.test.js` (ajout)

**Interfaces:**
- Consumes: rien des tâches précédentes.
- Produces: `raccourciDocument(resultat: unknown): string | null`, exportée de `envois.js`.
  Elle renvoie `<docN>` si `resultat.id_document` est un entier `N > 0` et si
  `resultat.raccourci === 'docN'`, `null` sinon.

- [ ] **Step 1: Écrire les tests en échec**

Dans `tests/editor/envois.test.js`, ajouter `raccourciDocument` aux imports :

```js
import { raccourciDocument } from '../../src/editor/envois.js';
```

À la fin du fichier, ajouter :

```js
describe('raccourci renvoyé (spec durcissement, O3)', () => {
	it('raccourciDocument : docN de l’identifiant renvoyé, sinon null', () => {
		expect(raccourciDocument({ id_document: 7, raccourci: 'doc7' })).toBe('<doc7>');
		for (const r of [{ id_document: 7, raccourci: 'doc8' }, { id_document: 7, raccourci: 'img7' }, { id_document: 0, raccourci: 'doc0' }, { id_document: -1, raccourci: 'doc-1' }, { id_document: '7', raccourci: 'doc7' }, { raccourci: 'doc7' }, null, undefined]) {
			expect(raccourciDocument(r)).toBeNull();
		}
	});

	it('réponse incohérente : échec, marqueur retiré, document-erreur, aucun <docN>', async () => {
		const instance = monterInstance('Texte', services({ id_document: 7, raccourci: 'doc8' }));
		instance.editor.commands.setTextSelection(6);
		const erreurs = [];
		const inserees = [];
		instance.textarea.addEventListener('tiptap-spip:document-erreur', (e) => erreurs.push(e.detail.message));
		instance.textarea.addEventListener('tiptap-spip:document-insere', (e) => inserees.push(e.detail.raccourci));
		coller(instance.editor.view.dom, presse({ files: [fichier('', 'image/png')] }));
		await vi.waitFor(() => expect(instance.envois.enCours()).toBe(0));
		instance.bridge.flush();
		expect(instance.textarea.value).toBe('Texte');
		expect(instance.editor.view.dom.querySelector('[data-tts-envoi]')).toBeNull();
		expect(inserees).toEqual([]);
		expect(erreurs).toEqual(['Le fichier n’a pas pu être envoyé (session expirée ou connexion perdue).']);
		expect(instance.etat.message.textContent).toBe(erreurs[0]);
	});
});
```

- [ ] **Step 2: Vérifier l’échec**

Run: `npx vitest run tests/editor/envois.test.js -t "raccourci renvoyé"`
Expected: FAIL. `raccourciDocument` n’est pas exportée, et la réponse incohérente insère
`<doc8>`.

- [ ] **Step 3: Implémenter dans `envois.js`**

Après `const marqueurSource = …;`, ajouter :

```js
/**
 * Raccourci à insérer pour une réponse de deposer_document (spec durcissement, O3) : celui du document
 * créé, docN avec N = id_document ; null pour toute autre réponse.
 */
export function raccourciDocument(resultat) {
	const id = resultat?.id_document;
	return Number.isInteger(id) && id > 0 && resultat.raccourci === `doc${id}` ? `<doc${id}>` : null;
}
```

Dans `envoyer`, remplacer :

```js
			if (signal.aborted) return;
			// marqueur supprimé par le rédacteur : rien d'inséré, pas d'événement
			if (!this.inserer(envoi, `<${resultat.raccourci}>`)) return;
```

par :

```js
			if (signal.aborted) return;
			const raccourci = raccourciDocument(resultat);
			if (!raccourci) {
				this.echouer(envoi, label('envoi_echec'));
				return;
			}
			// marqueur supprimé par le rédacteur : rien d'inséré, pas d'événement
			if (!this.inserer(envoi, raccourci)) return;
```

Dans le `catch` de `envoyer`, remplacer :

```js
			this.retirer(envoi);
			const message = erreur instanceof ServiceUnavailable || !erreur?.message ? label('envoi_echec') : erreur.message;
			this.signaler(message);
			this.emettre('document-erreur', { fichier: envoi.fichier, message });
```

par :

```js
			this.echouer(envoi, erreur instanceof ServiceUnavailable || !erreur?.message ? label('envoi_echec') : erreur.message);
```

Ajouter la méthode, juste après `envoyer` :

```js
	/** Échec d'un envoi : marqueur retiré, message dans la barre d'état, événement document-erreur. */
	echouer(envoi, message) {
		this.retirer(envoi);
		this.signaler(message);
		this.emettre('document-erreur', { fichier: envoi.fichier, message });
	}
```

- [ ] **Step 4: Vérifier le succès et l’absence de régression**

Run: `npx vitest run tests/editor/envois.test.js tests/editor/deposer.test.js tests/editor/soumission.test.js`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add prive/javascript/tiptap_spip/src/editor/envois.js prive/javascript/tiptap_spip/tests/editor/envois.test.js
git commit -m "N’insérer que le raccourci du document créé par l’envoi"
```

---

### Task 6: Essai de Codex, documentation et vérification complète

**Files:**
- Modify: `docs/superpowers/experiments/2026-11-27-model-html/essai.mjs` (assertions)
- Modify: `docs/superpowers/experiments/2026-11-27-model-html/RESULTATS.md` (section datée)
- Modify: `docs/specs/10-coller-images.md` (§1 point 4 et §8 « Fichiers traités »)
- Modify: `docs/diagnostics/2026-11-27-securite-depot-forum-discourse.md` (états S10 à S12, S13,
  journal)

**Interfaces:**
- Consumes: le comportement livré par les Tasks 2 à 5.
- Produces: aucune API.

Les fichiers `docs/superpowers/experiments/2026-11-27-model-html/` et
`docs/diagnostics/2026-11-27-securite-depot-forum-discourse.md` ne sont **pas suivis** par git
(copies de travail de Codex et de Claude). Les modifier, mais ne les commiter qu’avec l’accord
explicite de Gilles. Seule `docs/specs/10-coller-images.md` est commitée dans cette tâche.

- [ ] **Step 1: Lancer l’essai de Codex sur le code corrigé**

Run, depuis `/src/tiptap-spip` : `node docs/superpowers/experiments/2026-11-27-model-html/essai.mjs`
Expected: FAIL d’assertion sur `results[1]` : `Avant <doc1>` au lieu de `Avant <doc999999>`.
C’est le signe que O2 est corrigé.

- [ ] **Step 2: Mettre l’essai à jour**

Dans `essai.mjs`, remplacer :

```js
	assert.equal(results[0].source, 'Avant <doc999999>');
	assert.equal(results[1].source, 'Avant <doc999999>');
	assert.match(results[2].error, /Cannot read properties of null/);
```

par :

```js
	// modèle cohérent : conservé ; l'appartenance au brouillon reste un contrôle serveur
	assert.equal(results[0].source, 'Avant <doc999999>');
	// la source fait foi (spec durcissement, O2)
	assert.equal(results[1].source, 'Avant <doc1>');
	// null : texte, sans erreur de sérialisation
	assert.equal(results[2].error, undefined);
	assert.match(results[2].source, /contenu externe/);
	assert.doesNotMatch(results[2].source, /<doc/);
```

Remplacer le dernier `console.log` par :

```js
	console.log('Constats après correction : modèle cohérent conservé, source qui fait foi, null réduit à du texte.');
```

Run: `node docs/superpowers/experiments/2026-11-27-model-html/essai.mjs`
Expected: sortie JSON, puis `Constats après correction : …`, code de sortie 0.

Run: `node docs/superpowers/experiments/2026-11-27-model-html/apercus.mjs`
Expected: `Trois demandes d’aperçu constatées ; …`, code de sortie 0. Un modèle cohérent
déclenche toujours son aperçu.

- [ ] **Step 3: Compléter `RESULTATS.md`**

À la fin de `docs/superpowers/experiments/2026-11-27-model-html/RESULTATS.md`, ajouter (en
remplaçant `<commit>` par l’identifiant court du commit de la Task 3, obtenu avec
`git log --format=%h -1 -- prive/javascript/tiptap_spip/src/editor/collageSur.js`) :

```markdown
## Après le durcissement de l’éditeur

Essai relancé le 27 novembre 2026 sur la branche `fix/durcissement-editeur` (commit `<commit>`),
avec les mêmes commandes. `essai.mjs` vérifie désormais les résultats corrigés :

| Valeur de `data-tts-model` | Résultat après collage et sérialisation |
| --- | --- |
| Modèle cohérent `doc`, ID `999999`, source `<doc999999>` | `Avant <doc999999>`, inchangé |
| Modèle `doc`, ID `999999`, source incohérente `<doc1>` | `Avant <doc1>` : la source fait foi |
| Valeur JSON `null` | Texte collé, sans erreur de sérialisation |

`apercus.mjs` est inchangé : un modèle cohérent déclenche toujours `previsu_modele`. Le contrôle
de visibilité de ce service reste à faire côté serveur (S02, Q07).
```

- [ ] **Step 4: Mettre à jour la spécification des dépôts**

Dans `docs/specs/10-coller-images.md`, §1 point 4, après la phrase qui se termine par « comme
après un ajout par la boîte « Documents ») », ajouter sur la ligne suivante, avec la même
indentation de trois espaces :

```markdown
   Seul le raccourci du document créé est inséré : `docN` avec `N` l'`id_document` renvoyé ; toute
   autre réponse est un échec d'envoi (marqueur retiré, message, `document-erreur`).
```

Au §8, remplacer :

```markdown
  HTML ou de texte (image glissée depuis une page web). Un glisser sans fichier (texte, déplacement interne)
  reste à ProseMirror et au navigateur.
```

par :

```markdown
  HTML ou de texte (image glissée depuis une page web). Un glisser sans fichier (texte) reste à ProseMirror
  et au navigateur. Un glisser commencé dans une zone d'édition de la page (éditeur principal,
  sous-éditeur de note ou de multi, autre instance) n'est jamais un dépôt, même si le navigateur
  l'expose comme fichier : il est laissé à la vue ProseMirror ciblée, puis caché aux zones de dépôt
  englobantes (Bigup traite un `drop` portant des fichiers même annulé).
```

- [ ] **Step 5: Mettre à jour le suivi**

Dans `docs/diagnostics/2026-11-27-securite-depot-forum-discourse.md` :

- Ligne `S10` : remplacer l’état `À faire` par `Garde réalisée ; essai navigateur à faire`.
- Ligne `S11` : remplacer l’état `À faire (défaut reproduit sous jsdom)` par `Terminé (branche
  fix/durcissement-editeur)`.
- Ligne `S12` : remplacer l’état `À faire` par `O3 terminé ; O4 hors lot, à arbitrer`.
- Ajouter à la fin du tableau du journal, en remplaçant `<commits>` par la liste produite par
  `git log --format=%h --reverse docs/depot-forum-public..HEAD` :

```markdown
| 2026-11-27 | Claude | S10, S11, S12 | Durcissement de l’éditeur réalisé sur `fix/durcissement-editeur` (<commits>) : glisser interne reconnu à son `dragstart` et caché à Bigup ; modèle reconstruit depuis sa source au premier niveau et dans les notes et multis collés ; attributs `rendered: false` retirés des contenus imbriqués ; raccourci renvoyé contrôlé. Suite Vitest complète réussie ; `essai.mjs` mis à jour ; aucun essai navigateur | S10 : essai navigateur ; S13 : attributs rendus des nœuds imbriqués |
```

- [ ] **Step 6: Lancer la suite complète**

Run: `npx vitest run`
Expected: PASS, aucun test en échec. Noter le nombre total de tests dans le compte rendu.

- [ ] **Step 7: Commit de la spécification des dépôts**

```bash
git add docs/specs/10-coller-images.md
git commit -m "docs: glisser interne et raccourci contrôlé dans la spec des dépôts"
```

Vérifier enfin que rien d’autre n’a été commité :

Run: `git status --short`
Expected: seuls restent `.gitignore`, `README.md`, les fichiers non suivis de Codex et du suivi,
dont `essai.mjs` et `RESULTATS.md` modifiés.
