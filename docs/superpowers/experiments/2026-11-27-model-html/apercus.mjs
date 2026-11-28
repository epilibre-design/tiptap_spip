// Vérifie les demandes d'aperçu côté client avec le service remplacé par un espion.
// Aucun serveur, réseau ou document SPIP réel n'est utilisé.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const appRoot = new URL('../../../../prive/javascript/tiptap_spip/', import.meta.url);
const { JSDOM } = createRequire(new URL('package.json', appRoot))('jsdom');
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

const errors = [];
dom.window.addEventListener('error', (event) => {
	errors.push(event.message);
	event.preventDefault();
});

try {
	const { createEditor } = await import(new URL('src/editor/createEditor.js', appRoot));
	const { TextareaBridge } = await import(new URL('src/editor/TextareaBridge.js', appRoot));
	const { ModelPreviews } = await import(new URL('src/services/cache.js', appRoot));
	const tick = () => new Promise((resolve) => setTimeout(resolve, 0));
	const results = [];
	for (const scenario of ['collage_html', 'source_vers_visuel', 'chargement_initial']) {
		const calls = [];
		const services = {
			call: async (operation, params) => {
				calls.push({ operation, params });
				return '<span>Aperçu simulé</span>';
			},
		};
		const textarea = document.createElement('textarea');
		const element = document.createElement('div');
		document.body.append(textarea, element);
		textarea.value = scenario === 'chargement_initial' ? '<doc456>' : 'Avant ';
		const editor = createEditor({
			element, source: textarea.value,
			ui: { previews: new ModelPreviews(services), editModel() {} },
		});
		const bridge = new TextareaBridge({ textarea, editor });
		try {
			if (scenario === 'collage_html') {
				editor.commands.setTextSelection(7);
				const container = document.createElement('div');
				const span = document.createElement('span');
				span.dataset.ttsModel = JSON.stringify({ name: 'doc', id: '999999', params: [], source: '<doc999999>' });
				span.textContent = 'contenu externe';
				container.append(span);
				const event = new dom.window.Event('paste', { bubbles: true, cancelable: true });
				Object.defineProperty(event, 'clipboardData', {
					value: {
						files: [], types: ['text/html', 'text/plain'],
						getData: (type) => type === 'text/html' ? container.innerHTML : type === 'text/plain' ? 'contenu externe' : '',
					},
				});
				editor.view.dom.dispatchEvent(event);
			} else if (scenario === 'source_vers_visuel') {
				assert.equal(bridge.setMode('source'), true);
				textarea.value = 'Avant <doc123>';
				textarea.dispatchEvent(new Event('input', { bubbles: true }));
				await tick();
				assert.deepEqual(calls, [], 'Pas de demande pour le modèle saisi avant le retour au visuel');
				assert.equal(bridge.setMode('visual'), true);
			}
			await tick();
			const source = scenario === 'collage_html' ? '<doc999999>' : scenario === 'source_vers_visuel' ? '<doc123>' : '<doc456>';
			assert.deepEqual(calls, [{ operation: 'previsu_modele', params: { modele: source } }]);
			results.push({ scenario, calls });
		} finally {
			bridge.destroy();
			textarea.remove();
			element.remove();
		}
	}
	assert.deepEqual(errors, [], 'Aucune erreur du harnais DOM');
	console.log(JSON.stringify(results, null, 2));
	console.log('Trois demandes d’aperçu constatées ; service simulé, aucun calcul PHP ni accès à un document réel.');
} finally {
	dom.window.close();
}
