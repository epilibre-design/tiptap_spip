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
