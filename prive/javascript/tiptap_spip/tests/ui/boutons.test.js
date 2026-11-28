// @vitest-environment jsdom
import { getExtensionField, getSchemaTypeByName } from '@tiptap/core';
import { afterEach, describe, expect, it } from 'vitest';
import { boutonsDesactives, EXTENSIONS_PAR_BOUTON, filtrerBarre } from '../../src/editor/boutons.js';
import { coreExtensions } from '../../src/editor/extensions.js';
import { createEditor } from '../../src/editor/createEditor.js';
import { barreDuTextarea, espaceDuTextarea } from '../../src/hosts/contexte.js';
import { Popover } from '../../src/ui/popover.js';
import { apres, demonter, editor, monter, notePos, popovers, source, wrapper } from './outils.js';

afterEach(() => {
	demonter();
	delete globalThis.spipConfig;
});

const sans = (...noms) => new Set(noms);

/** Texte tapé au clavier : passe par les règles de saisie (handleTextInput), sinon inséré. */
const taper = (ed, texte) => {
	for (const caractere of texte) {
		const { from, to } = ed.state.selection;
		const fait = ed.view.someProp('handleTextInput', (f) => f(ed.view, from, to, caractere, () => ed.state.tr.insertText(caractere, from, to)));
		if (!fait) ed.view.dispatch(ed.state.tr.insertText(caractere, from, to));
	}
};

describe('filtrerBarre', () => {
	it('retire les composants désactivés et normalise les séparateurs', () => {
		const barre = ['annuler', '|', 'gras', 'code', '|', '|', 'emoji', '|', 'source'];
		expect(filtrerBarre(barre, sans('annuler', 'code'))).toEqual(['gras', '|', 'emoji', '|', 'source']);
		expect(filtrerBarre(barre, sans('source'))).toEqual(['annuler', '|', 'gras', 'code', '|', 'emoji']);
		expect(filtrerBarre(barre, sans('emoji'))).toEqual(['annuler', '|', 'gras', 'code', '|', 'source']);
		expect(filtrerBarre(barre, sans())).toEqual(['annuler', '|', 'gras', 'code', '|', 'emoji', '|', 'source']);
	});

	it('éléments objets identifiés par leur composant, barre vidée', () => {
		const barre = [{ composant: 'titre', niveaux: [2] }, '|', 'faq'];
		expect(filtrerBarre(barre, sans('titre'))).toEqual(['faq']);
		expect(filtrerBarre(barre, sans('titre', 'faq'))).toEqual([]);
		expect(filtrerBarre(undefined, sans())).toEqual([]);
	});
});

describe('boutonsDesactives', () => {
	it('liste de l\'espace, sans les boutons fixes', () => {
		globalThis.spipConfig = { tiptap_spip: { boutonsDesactives: { prive: ['emoji', 'gras', 'source', 3], forum: ['source', 'italique', 'modele'] } } };
		expect([...boutonsDesactives('prive')]).toEqual(['emoji']);
		expect([...boutonsDesactives('forum')]).toEqual(['source', 'modele']);
		expect([...boutonsDesactives('public')]).toEqual([]);
	});

	it('sans configuration : aucun', () => {
		expect(boutonsDesactives('prive').size).toBe(0);
	});
});

describe('espaceDuTextarea', () => {
	const textarea = (html) => {
		document.body.innerHTML = html;
		return document.querySelector('textarea');
	};

	it('page privée, forums internes compris', () => {
		expect(espaceDuTextarea(textarea('<div class="formulaire_forum"><form><textarea name="texte"></textarea></form></div>'), { prive: true })).toBe('prive');
		expect(espaceDuTextarea(textarea('<form><textarea name="texte"></textarea></form>'), { prive: true })).toBe('prive');
	});

	it('formulaire de forum du site public, classe du porte-plume comprise', () => {
		expect(espaceDuTextarea(textarea('<div class="formulaire_forum"><form><textarea name="texte"></textarea></form></div>'))).toBe('forum');
		expect(espaceDuTextarea(textarea('<form><textarea class="inserer_barre_forum" name="texte"></textarea></form>'))).toBe('forum');
	});

	it('data-tts-toolbar change la barre, pas l\'espace', () => {
		const t = textarea('<div class="formulaire_forum"><form><textarea name="texte" data-tts-toolbar="edition"></textarea></form></div>');
		expect(barreDuTextarea(t)).toBe('edition');
		expect(espaceDuTextarea(t)).toBe('forum');
	});

	it('autre formulaire public', () => {
		expect(espaceDuTextarea(textarea('<div class="formulaire_contact"><form><textarea name="texte"></textarea></form></div>'))).toBe('public');
	});
});

describe('déclencheurs des boutons désactivés', () => {
	it('raccourcis de l\'interface inactifs avec leur bouton', () => {
		monter('Texte', null, { desactives: sans('lien', 'note', 'modele', 'glossaire') });
		editor.commands.setTextSelection(apres('Texte'));
		for (const touche of ['Mod-k', 'Mod-Alt-n', 'Mod-Alt-m', 'Mod-Alt-g']) {
			editor.commands.keyboardShortcut(touche);
			expect(popovers(), touche).toHaveLength(0);
		}
		demonter();
		monter('Texte');
		editor.commands.setTextSelection(apres('Texte'));
		editor.commands.keyboardShortcut('Mod-k');
		expect(popovers()).toHaveLength(1);
	});

	it('raccourcis des marks inactifs avec leur bouton (code, exposant, barré)', () => {
		monter('mot', null, { desactives: sans('code', 'exposant', 'barre') });
		editor.commands.selectAll();
		for (const touche of ['Mod-e', 'Mod-.', 'Mod-Shift-s']) editor.commands.keyboardShortcut(touche);
		expect(source()).toBe('mot');
		editor.commands.keyboardShortcut('Mod-b');
		expect(source()).toBe('{{mot}}');
	});

	it('[[ n\'ouvre pas de note avec note désactivé, l\'ouvre sinon', async () => {
		monter('a', null, { desactives: sans('note') });
		editor.commands.setTextSelection(apres('a'));
		taper(editor, '[[');
		await Promise.resolve();
		expect(popovers()).toHaveLength(0);
		expect(JSON.stringify(editor.getJSON())).not.toContain('spipNote');
		demonter();
		monter('a');
		editor.commands.setTextSelection(apres('a'));
		taper(editor, '[[');
		await Promise.resolve();
		expect(popovers()).toHaveLength(1);
	});

	it('règles de saisie du code et du glossaire retirées ; schéma et contenu existant intacts', () => {
		monter('x <code>a</code> [?terme] <doc1> y', null, { desactives: sans('code', 'glossaire', 'modele', 'emoji') });
		expect(source()).toBe('x <code>a</code> [?terme] <doc1> y');
		editor.commands.setTextSelection(apres('y'));
		taper(editor, ' `b` [?mot]');
		const json = JSON.stringify(editor.getJSON());
		expect(json.match(/"type":"code"/g)).toHaveLength(1);
		expect(json.match(/"type":"spipGlossary"/g)).toHaveLength(1);
	});

	it('titre, liste, citation, cadre : pas de conversion en début de ligne', () => {
		monter('', null, { desactives: sans('titre', 'liste', 'citation', 'cadre') });
		for (const debut of ['## ', '- ', '> ', '```']) {
			editor.commands.setContent('<p></p>');
			taper(editor, debut);
			expect(editor.state.doc.firstChild.type.name, debut).toBe('paragraph');
		}
	});

	it('sans réglage : les règles de saisie restent', () => {
		monter('');
		taper(editor, '## ');
		expect(editor.state.doc.firstChild.type.name).toBe('heading');
	});

	it('emoji désactivé : pas de fournisseur « : »', () => {
		const noms = (desactives) => coreExtensions({ desactives }).map((e) => e.name);
		expect(noms(sans())).toContain('ttsEmojis');
		expect(noms(sans('emoji'))).not.toContain('ttsEmojis');
	});

	it('niveaux de titre conservés par l\'extension sans déclencheurs', () => {
		const ed = createEditor({ element: document.createElement('div'), source: '{{{x}}}', desactives: sans('titre') });
		expect(ed.extensionManager.extensions.find((e) => e.name === 'heading').options.levels).toEqual([2, 3, 4, 5, 6]);
		expect(ed.getHTML()).toContain('class="spip"');
		ed.destroy();
	});
});

describe('éditeurs secondaires', () => {
	const sousNote = () => Popover.current?.sous;
	const sousMulti = () => wrapper.querySelector('.tts-multi__texte .ProseMirror')?.editor;
	const multiPos = () => {
		let pos = null;
		editor.state.doc.descendants((n, p) => {
			if (pos === null && n.type.name === 'spipMultiInline') pos = p;
		});
		return pos;
	};

	it('note : pas de bouton emoji d\'accès, Mod-K inactif', () => {
		const { ui } = monter('a[[Voir.]] b', null, { desactives: sans('emoji', 'lien') });
		ui.editNote(notePos());
		const sous = sousNote();
		expect(wrapper.querySelector('.tts-emoji-acces')).toBeNull();
		expect(sous.extensionManager.extensions.map((e) => e.name)).not.toContain('ttsEmojis');
		sous.commands.selectAll();
		sous.commands.keyboardShortcut('Mod-k');
		expect(popovers()).toHaveLength(1);
	});

	it('note sans réglage : bouton emoji d\'accès présent', () => {
		const { ui } = monter('a[[Voir.]] b');
		ui.editNote(notePos());
		expect(wrapper.querySelector('.tts-emoji-acces')).not.toBeNull();
	});

	it('multi : pas d\'emoji, [[ inactif, réglage partagé', async () => {
		const { ui } = monter('x <multi>[fr]a[en]b</multi>', null, { desactives: sans('emoji', 'note') });
		ui.editMulti(multiPos());
		const sous = sousMulti();
		expect(wrapper.querySelector('.tts-emoji-acces')).toBeNull();
		expect(sous.tiptapSpip.desactives).toBe(editor.tiptapSpip.desactives);
		sous.commands.focus('end');
		taper(sous, '[[');
		await Promise.resolve();
		expect(popovers()).toHaveLength(1);
	});
});

describe('complétude de EXTENSIONS_PAR_BOUTON', () => {
	// déclencheurs sans bouton désactivable : boutons fixes (gras, italique), éléments sans bouton
	// (filet ---), raccourcis d'édition (historique, paragraphe, saut de ligne, suppression dans une
	// liste ou un tableau, tout sélectionner) ; spipUi filtre les siens
	const SANS_BOUTON = new Set(['bold', 'italic', 'horizontalRule', 'spipUi', 'undoRedo', 'paragraph', 'hardBreak',
		'keymap', 'listKeymap', 'listItemBranchingDeleteKeymap', 'table']);

	it('toute extension du cœur à règle de saisie, de collage ou raccourci Mod- appartient à un bouton', () => {
		const ed = createEditor({ element: document.createElement('div'), source: '' });
		const couvertes = new Set(Object.values(EXTENSIONS_PAR_BOUTON).flat());
		const orphelines = [];
		for (const ext of ed.extensionManager.extensions) {
			const ctx = { name: ext.name, options: ext.options, storage: ed.storage[ext.name], editor: ed, type: getSchemaTypeByName(ext.name, ed.schema), parent: undefined };
			const champ = (nom) => getExtensionField(ext, nom, ctx)?.() ?? (nom === 'addKeyboardShortcuts' ? {} : []);
			const regles = champ('addInputRules').length + champ('addPasteRules').length;
			const mod = Object.keys(champ('addKeyboardShortcuts')).filter((t) => t.startsWith('Mod-'));
			if ((regles || mod.length) && !couvertes.has(ext.name) && !SANS_BOUTON.has(ext.name)) orphelines.push(`${ext.name} ${mod.join(' ')}`);
		}
		ed.destroy();
		expect(orphelines).toEqual([]);
	});
});
