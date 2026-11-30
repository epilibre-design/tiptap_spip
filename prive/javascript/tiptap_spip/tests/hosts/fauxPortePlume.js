/**
 * Faux porte-plume pour jsdom : API jQuery ($.fn.barre_outils, $.fn.barre_previsualisation,
 * $.fn.markItUpRemove, $.markItUp.focused) et DOM de markItUp et de sa prévisualisation, tels que
 * dans plugins-dist porte_plume (SPIP 4.4) et spip/porte-plume (SPIP 5.0).
 */
export function installerFauxPortePlume({ barres = ['edition', 'forum', 'vide'], erreur = false, bouton = true } = {}) {
	const appels = [];
	// définitions de barres produites côté serveur, avec le bouton « Mode visuel » de
	// tiptap_spip_porte_plume_barre_pre_charger (sauf bouton: false : caché par une autre extension)
	const visuel = bouton ? [{ name: 'Mode visuel', className: 'outil_tiptap_spip_visuel' }] : [];
	for (const nom of barres) {
		globalThis[`barre_outils_${nom}`] = { markupSet: [...(nom === 'vide' ? [] : [{ name: 'Gras', className: 'outil_gras', key: 'B' }]), ...visuel] };
	}

	function poserBarre(textarea, nom) {
		// comme le porte-plume : eval('barre_outils_' + nom)
		if (!globalThis[`barre_outils_${nom}`]) throw new ReferenceError(`barre_outils_${nom} is not defined`);
		if (erreur) throw new Error('markItUp défaillant');
		appels.push(['barre', nom]);
		const enveloppe = document.createElement('div');
		const markItUp = document.createElement('div');
		markItUp.className = 'markItUp';
		const conteneur = document.createElement('div');
		conteneur.className = 'markItUpContainer';
		const header = document.createElement('div');
		header.className = 'markItUpHeader';
		const ul = document.createElement('ul');
		globalThis[`barre_outils_${nom}`].markupSet.forEach((b, i) => {
			ul.insertAdjacentHTML('beforeend', `<li class="markItUpButton markItUpButton${i + 1} ${b.className}"><a href="#" tabindex="-1" title="${b.name}"><em>${b.name}</em></a></li>`);
		});
		header.append(ul);
		const footer = document.createElement('div');
		footer.className = 'markItUpFooter';
		textarea.before(enveloppe);
		enveloppe.append(markItUp);
		markItUp.append(conteneur);
		conteneur.append(header, textarea, footer);
		textarea.classList.add('markItUpEditor');
		textarea.addEventListener('focus', () => {
			$.markItUp.focused = textarea;
		});
	}

	function poserPrevisu(textarea) {
		appels.push(['previsu']);
		textarea.classList.add('pp_previsualisation');
		if (!textarea.parentElement.matches('.markItUpContainer')) poserBarre(textarea, 'vide');
		const conteneur = textarea.parentElement;
		const onglets = document.createElement('div');
		onglets.className = 'markItUpTabs';
		onglets.innerHTML = '<a href="#fullscreen" class="fullscreen">Plein écran</a><a href="#previsuVoir" class="previsuVoir">Voir</a><a href="#previsuEditer" class="previsuEditer on">Éditer</a>';
		conteneur.prepend(onglets);
		const apercu = document.createElement('div');
		apercu.className = 'markItUpPreview';
		apercu.hidden = true;
		conteneur.querySelector('.markItUpHeader').after(apercu);
		const [plein, voir, editer] = onglets.children;
		const liens = (visible) => conteneur.querySelectorAll('.markItUpHeader a').forEach((a) => { a.style.display = visible ? '' : 'none'; });
		plein.addEventListener('click', (e) => {
			e.preventDefault();
			conteneur.classList.toggle('fullscreen');
			document.body.classList.toggle('markitup-fullscreen', conteneur.classList.contains('fullscreen'));
		});
		voir.addEventListener('click', (e) => {
			e.preventDefault();
			voir.classList.add('on');
			editer.classList.remove('on');
			liens(false);
			textarea.style.display = 'none';
			apercu.hidden = false;
		});
		editer.addEventListener('click', (e) => {
			e.preventDefault();
			editer.classList.add('on');
			voir.classList.remove('on');
			liens(true);
			textarea.style.display = '';
			apercu.hidden = true;
		});
	}

	function $(cible) {
		const elements = cible instanceof Element ? [cible] : [...document.querySelectorAll(cible)];
		return {
			barre_outils(nom) {
				for (const t of elements) if (!t.matches('.markItUpEditor, .no_barre')) poserBarre(t, nom);
				return this;
			},
			barre_previsualisation() {
				for (const t of elements) if (!t.matches('.pp_previsualisation, .no_previsualisation')) poserPrevisu(t);
				return this;
			},
			// écouteurs jQuery des formulaires (jquery.form : form-pre-serialize), sans effet ici
			on() {
				return this;
			},
			off() {
				return this;
			},
			markItUpRemove() {
				for (const t of elements) {
					appels.push(['retrait']);
					t.classList.remove('markItUpEditor');
					t.closest('.markItUp')?.parentElement.replaceWith(t);
				}
				return this;
			},
		};
	}
	$.fn = { barre_outils: true, barre_previsualisation: true, markItUpRemove: true };
	$.markItUp = { focused: null };
	globalThis.jQuery = $;

	return {
		$,
		appels,
		desinstaller() {
			delete globalThis.jQuery;
			for (const nom of ['edition', 'forum', 'vide']) delete globalThis[`barre_outils_${nom}`];
			document.body.classList.remove('markitup-fullscreen');
		},
	};
}
