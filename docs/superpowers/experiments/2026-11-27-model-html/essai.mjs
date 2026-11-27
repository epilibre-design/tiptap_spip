// Reproduction locale de O2, sans serveur ni modification du code du plugin.
// Depuis la racine du dépôt :
// node docs/superpowers/experiments/2026-11-27-model-html/essai.mjs
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const appRoot = new URL('../../../../prive/javascript/tiptap_spip/', import.meta.url);
const require = createRequire(new URL('package.json', appRoot));
const { JSDOM } = require('jsdom');
const dom = new JSDOM('<!doctype html><html><body></body></html>', {
	url: 'https://tiptap.test', pretendToBeVisual: true,
});

const bound = ['getComputedStyle', 'requestAnimationFrame', 'cancelAnimationFrame'];
for (const key of ['window', 'document', 'navigator', 'Node', 'Text', 'HTMLElement', 'Element',
	'MutationObserver', 'DOMParser', 'CustomEvent', 'Event', 'File', ...bound]) {
	const value = dom.window[key];
	Object.defineProperty(globalThis, key, {
		configurable: true, writable: true,
		value: bound.includes(key) ? value.bind(dom.window) : value,
	});
}

const eventErrors = [];
dom.window.addEventListener('error', (event) => {
	eventErrors.push(event.message);
	event.preventDefault();
});

try {
	const { createEditor } = await import(new URL('src/editor/createEditor.js', appRoot));
	const { serialize } = await import(new URL('src/spip/serialize.js', appRoot));
	const { parseModel } = await import(new URL('src/spip/models.js', appRoot));
	const cases = [
		['document_syntaxiquement_valide', { name: 'doc', id: '999999', params: [], source: '<doc999999>' }],
		['source_et_champs_incoherents', { name: 'doc', id: '999999', params: [], source: '<doc1>' }],
		['modele_null', null],
	];
	const results = [];
	for (const [name, model] of cases) {
		const element = document.createElement('div');
		document.body.append(element);
		const editor = createEditor({ element, source: 'Avant ' });
		try {
			editor.commands.setTextSelection(7);
			const container = document.createElement('div');
			const span = document.createElement('span');
			span.dataset.ttsModel = JSON.stringify(model);
			span.textContent = 'contenu externe';
			container.append(span);
			const event = new dom.window.Event('paste', { bubbles: true, cancelable: true });
			Object.defineProperty(event, 'clipboardData', {
				value: {
					files: [], types: ['text/html', 'text/plain'],
					getData: (type) => type === 'text/html' ? container.innerHTML : type === 'text/plain' ? 'contenu externe' : '',
				},
			});
			const result = { name, model };
			try {
				editor.view.dom.dispatchEvent(event);
				result.source = serialize(editor.getJSON(), { regles: editor.tiptapSpip.regles });
			} catch (error) {
				result.error = error.message;
			}
			results.push(result);
		} finally {
			editor.destroy();
			element.remove();
		}
	}
	assert.deepEqual(eventErrors, [], 'Le harnais de collage doit fonctionner sans erreur DOM');
	// modèle cohérent : conservé ; l'appartenance au brouillon reste un contrôle serveur
	assert.equal(results[0].source, 'Avant <doc999999>');
	// la source fait foi (spec durcissement, O2)
	assert.equal(results[1].source, 'Avant <doc1>');
	// null : texte, sans erreur de sérialisation
	assert.equal(results[2].error, undefined);
	assert.match(results[2].source, /contenu externe/);
	assert.doesNotMatch(results[2].source, /<doc/);
	assert.equal(parseModel('<doc999999>').id, '999999');
	console.log(JSON.stringify(results, null, 2));
	console.log('Constats après correction : modèle cohérent conservé, source qui fait foi, null réduit à du texte.');
} finally {
	dom.window.close();
}
