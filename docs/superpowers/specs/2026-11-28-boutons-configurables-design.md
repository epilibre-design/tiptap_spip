# Boutons de la barre d'outils configurables : espace privé, site public, forums

Statut : proposition de spécifications **révisée** après les décisions de Gilles du 28 novembre
2026. Aucune implémentation dans cette livraison.

Ticket : [#18 « Avoir une configuration des éléments de la barre »](https://git.spip.net/spip-contrib-extensions/tiptap_spip/-/work_items/18).

**Décisions de Gilles du 28 novembre 2026**

1. Trois espaces réglés séparément : espace privé, site public, forums (Q2 initiale) ;
2. boutons non désactivables : `gras` et `italique` partout, `source` dans l'espace privé ;
3. `source` désactivable sur le site public et dans les forums (Q1) ;
4. `multi` et `langues` restent dans la liste, avec la mention de leur affichage conditionnel (Q3).

**Revue Codex du 28 novembre 2026**, intégrée : règles de saisie et de collage retirées avec leur
bouton, héritage du réglage par les éditeurs secondaires (notes, multis), conservation à
l'enregistrement des noms absents du catalogue courant.

## Objectif

Chaque site doit pouvoir adapter l'éditeur à ses usages en retirant les boutons qu'il n'emploie pas,
**séparément dans l'espace privé, sur le site public et dans les forums**. Exemples tirés de la
demande :

| Besoin | Réglage attendu |
| --- | --- |
| Emojis inutiles pour les rédacteurs, mais voulus dans les forums | `emoji` désactivé dans le privé, activé dans les forums |
| Pas d'insertion de modèle par l'éditeur | `modele` désactivé dans les trois espaces |
| Site littéraire sans code ni caractères spéciaux | `code`, `cadre` et `caracteres` désactivés partout |
| Pas d'exposants (ticket #18) | `exposant` (et au besoin `indice`) désactivés |

Sans réglage, l'éditeur reste identique à aujourd'hui : la mise à jour ne retire aucun bouton.

## Périmètre

**Dans le périmètre**

- Un choix par bouton et par espace (privé, public, forums) dans la page `configurer_tiptap_spip`.
- Le retrait du bouton de la barre de chaque éditeur de cet espace, quelle que soit la barre
  (`edition`, `forum`, `minimale`, `modele` ou une barre ajoutée par le pipeline
  `tiptap_spip_toolbars`).
- Le retrait des **déclencheurs associés** au bouton : son raccourci clavier et, pour les emojis, la
  suggestion déclenchée par `:`. Un bouton retiré ne doit pas rester accessible au clavier.
- Les composants de barre des plugins tiers (`registerComponent`) placés dans une barre par le
  pipeline : ils sont proposés au même titre que ceux du cœur.

**Hors périmètre**

- **Aucune restriction du contenu.** Le parseur et le sérialiseur ne changent pas : un `<code>`, un
  modèle ou un emoji déjà présent dans le texte s'affiche, se modifie et s'enregistre comme avant ;
  le mode source, s'il est affiché, permet toujours de l'écrire. Le réglage façonne l'interface, ce
  n'est ni un droit ni un filtre : un visiteur peut toujours envoyer un raccourci saisi sans
  l'éditeur. La documentation le dit explicitement : pour interdire les modèles dans les forums, le
  réglage est celui de SPIP (politique des modèles par contexte, voir la
  [spec du dépôt en forum](2026-11-27-depot-forum-public-design.md)).
- Le réglage des entrées d'un menu (puces / numérotée, liste des caractères, des guillemets, des
  alignements, actions du tableau). Les niveaux de titre gardent leur réglage actuel (`niveaux`).
- Un ordre ou une composition de barre propre au site : cela reste le rôle du pipeline
  `tiptap_spip_toolbars`.
- Un réglage par auteur, par statut, par objet ou par champ.

## Les trois espaces

L'espace s'apprécie **par textarea**, dans le navigateur, dans cet ordre :

1. **Privé** : la page est de l'espace privé (`spipConfig.tiptap_spip.prive`, posé par le fond
   `prive/javascript/tiptap_spip_config.js.html` avec `prive=oui`). Les forums internes de l'espace
   privé en font partie.
2. **Forums** : sur une page publique, textarea d'un formulaire de forum — classe
   `inserer_barre_forum` ou ancêtre `.formulaire_forum`, les mêmes repères que `barreDuTextarea()`
   (`src/hosts/contexte.js`). Une fonction `espaceDuTextarea()` est ajoutée à côté de
   `barreDuTextarea()` et partage ces repères. Un `data-tts-toolbar` posé par un squelette change la
   barre, pas l'espace.
3. **Public** : tout autre éditeur d'une page publique (formulaires de contribution, Crayons, services
   chargés à la demande depuis une page publique).

La modalbox d'Insérer modèles suit l'espace de la page qui l'ouvre.

Les colonnes « Site public » et « Forums » restent réglables même quand l'éditeur n'est activé ni
dans les formulaires publics ni dans Crayons : une explication indique qu'elles n'ont d'effet qu'une
fois l'un d'eux coché.

## Stockage

Nouvelle clé de la méta `tiptap_spip` :

```php
'boutons_desactives' => [
	'prive' => ['emoji', 'code'],
	'public' => ['modele'],
	'forum' => ['modele', 'source'],
],
```

On enregistre les boutons **désactivés**, pas les activés : un bouton apparu dans une version
ultérieure du plugin, ou apporté par un plugin tiers activé plus tard, est visible par défaut.

`tiptap_spip_config()` renvoie `boutons_desactives` normalisé : trois listes `prive`, `public` et
`forum` (absentes → vides), noms conformes à `/^\w+$/`, sans doublon, **sans les boutons non
désactivables de l'espace** (une méta écrite à la main ne peut pas les retirer). Un nom qui ne
correspond plus à aucun bouton est conservé (plugin tiers désactivé temporairement) mais sans effet.

## Boutons proposés

La liste est calculée par `tiptap_spip_boutons_configurables()` à partir de `tiptap_spip_barres()`
(donc **après** le pipeline `tiptap_spip_toolbars`) : l'union des noms de composants de toutes les
barres, dans l'ordre de première apparition, sans les séparateurs `|`. Un élément objet d'une barre
est identifié par son nom.

Libellé de chaque bouton : celui de l'interface (`gras`, `outil_barre`, `outil_caracteres`…), par une
table nom → clé de langue tenue côté PHP (`TIPTAP_SPIP_LIBELLES_BOUTONS`) pour les composants du
cœur. Pour un composant tiers : la chaîne `outil_<nom>`, sinon `<nom>` (cas du plugin FAQ), du
pipeline `tiptap_spip_i18n`, sinon le nom brut. Un test vérifie
que chaque composant du cœur présent dans `barres.json` a son libellé en français et en anglais.

### Boutons non désactivables

Une constante `TIPTAP_SPIP_BOUTONS_FIXES` les déclare par espace :

| Bouton | Privé | Public | Forums | Raison |
| --- | --- | --- | --- | --- |
| `gras` | fixe | fixe | fixe | mise en forme de base, présente dans toutes les barres |
| `italique` | fixe | fixe | fixe | idem |
| `source` | fixe | réglable | réglable | dans le privé, recours pour tout contenu que l'éditeur visuel ne représente pas (blocs bruts, raccourcis invalides) |

`annuler` et `retablir` sont désactivables ; Ctrl+Z / Ctrl+Maj+Z restent actifs (raccourcis
d'historique de ProseMirror, non liés au bouton).

### Boutons à affichage conditionnel

`multi` se masque déjà de lui-même sur un site monolingue dont le texte n'a pas de multi, et
`langues` n'apparaît que si le texte en contient (`src/ui/composants.js`). Ils restent dans la liste,
avec la mention « affiché seulement si le site est multilingue ou si le texte contient un multi » :
on peut ainsi les retirer même d'un site multilingue. Le réglage s'ajoute à leur condition actuelle
sans la remplacer.

## Application

L'espace d'un éditeur n'est connu que par textarea (forums), donc **le filtrage se fait dans le
navigateur**, en un seul endroit.

### Côté serveur

`tiptap_spip_config_js()` ajoute `boutonsDesactives`, objet des listes utiles à la page : `{ prive }`
sur une page privée, `{ public, forum }` sur une page publique. Les barres envoyées
(`tiptap_spip_barres_json()`) restent les barres complètes, inchangées.

Le fond garde `#CACHE{0}`, la configuration s'applique donc dès son enregistrement.

### Côté navigateur

- Une fonction pure `filtrerBarre(barre, desactives)` (`src/ui/`) :
  1. retire les composants désactivés, éléments objets compris (par leur nom) ;
  2. normalise les séparateurs : pas de `|` en tête, en fin, ni deux à la suite ;
  3. rend une liste vide si plus rien ne reste (l'éditeur s'affiche sans barre d'outils, la barre
     d'état reste).
- `main.js` : après le choix de la barre (barres reçues, sinon `BARRES` du bundle, sinon
  `minimale`), la barre est filtrée par la liste de `espaceDuTextarea()`. Le repli du bundle est donc
  filtré lui aussi. Les boutons fixes ne sont jamais retirés, même si la configuration reçue les cite.
- La liste désactivée de l'éditeur est conservée sur son instance ; les déclencheurs la consultent.
- **Raccourcis clavier** : ceux portés par un bouton (Mod-Shift-S, Mod-., Mod-,, Mod-E, Mod-K,
  Mod-Alt-N, Mod-Alt-G, Mod-Alt-M, Mod-Shift-E, F11) sont inactifs quand le bouton est désactivé.
  Ceux des extensions (`addKeyboardShortcuts` de `src/editor/extensions.js`) et ceux du mode source et
  du plein écran (`main.js`) consultent la liste ; ceux des marks Tiptap (barré, exposant, indice,
  code) sont neutralisés par une extension de priorité supérieure qui renvoie `true` sans agir.
- **Emojis** : quand `emoji` est désactivé, le fournisseur de suggestions `ttsEmojis` (déclencheur
  `:`) n'est pas installé et le catalogue n'est pas chargé pour cet éditeur.
- **Modèles** : `modele` désactivé retire le bouton et Mod-Alt-M, mais un modèle existant reste
  modifiable par sa vue dans le texte (le contenu n'est pas restreint).
- **Source** désactivé (public, forums) : ni bouton ni Mod-Shift-E ; un textarea configuré pour
  s'ouvrir en mode source (`mode=source`) s'ouvre en mode visuel. Un contenu que l'éditeur visuel ne
  sait pas représenter reste éditable par la saisie brute (`RawPopover`).
- **Règles de saisie et de collage** (input rules, paste rules) : celles d'un bouton désactivé sont
  retirées, faute de quoi son interface resterait accessible au clavier. Règles actuelles, par
  bouton :

  | Bouton | Règle | Origine |
  | --- | --- | --- |
  | `note` | `[[` ouvre une note vide | `SpipUi` (`src/editor/extensions.js`) |
  | `glossaire` | `[?terme]` marque le terme | `SpipGlossary` |
  | `code` | `` `texte` `` tapé ou collé | `@tiptap/extension-code` |
  | `cadre` | ` ``` ` en début de ligne | `@tiptap/extension-code-block` |
  | `barre` | `~~texte~~` tapé ou collé | `@tiptap/extension-strike` |
  | `citation` | `> ` en début de ligne | `@tiptap/extension-blockquote` |
  | `liste` | `- `, `* `, `+ ` en début de ligne | `@tiptap/extension-list` (la liste numérotée n'en a déjà plus) |
  | `titre` | `#` à `######` suivis d'une espace | `@tiptap/extension-heading` |

  La table est tenue dans le code (`REGLES_PAR_BOUTON`, nom de bouton → noms d'extensions dont les
  règles sont retirées) et l'extension concernée est recréée par `extend({ addInputRules: () => [],
  addPasteRules: () => [] })`, le schéma restant identique. Les règles de `gras` et `italique` ne sont
  pas concernées (boutons fixes). Un test parcourt les extensions du cœur et échoue si l'une d'elles
  a une règle de saisie ou de collage sans figurer dans la table, ou dans une liste explicite de
  règles sans bouton (aujourd'hui `horizontalRule`, `---`, et celles de `bold` et `italic`). Le collage d'un HTML qui contient déjà la mise en forme (`<code>`, `<s>`…) n'est
  pas filtré : le contenu n'est pas restreint.
- **Éditeurs secondaires** : les popovers de note (`src/ui/NotePopover.js`) et de multi
  (`src/ui/MultiPopover.js`) créent leur propre éditeur, avec leurs extensions
  (`coreExtensions()`, `partieExtensions()`), leur propre bouton emoji et leurs popovers (lien,
  glossaire, saisie brute). Ils **héritent de la liste désactivée de l'éditeur parent** :
  - `coreExtensions()` et `partieExtensions()` reçoivent la liste en option et l'appliquent
    (raccourcis, règles, fournisseur emoji) ; l'éditeur principal et les éditeurs secondaires passent
    par elles ;
  - la liste est portée par le contexte partagé `editor.tiptapSpip`, déjà recopié sur l'éditeur
    secondaire (`sous.tiptapSpip = editor.tiptapSpip`), d'où les popovers la lisent ;
  - le bouton emoji d'accès (`tts-emoji-acces`) n'est pas créé quand `emoji` est désactivé ;
  - un éditeur secondaire ouvert depuis un éditeur secondaire (note dans un multi) hérite de la même
    liste.
- **API des plugins tiers** : `toolbars` d'une extension enregistrée (`api.js`) n'est pas modifié. Une
  extension tierce dont le seul composant est désactivé reste chargée (son contenu doit pouvoir
  s'afficher).

## Page de configuration

Nouveau fieldset « Barre d'outils », après « Édition » :

- explication courte : retirer un bouton allège l'éditeur sans interdire le contenu correspondant ;
- un tableau accessible : une ligne par bouton (son libellé), trois colonnes de
  cases « Espace privé », « Site public », « Forums », **cochée = bouton affiché** ;
- en-têtes de colonnes en `<th scope="col">`, libellé de ligne en `<th scope="row">`, chaque case
  nommée par les deux (`aria-labelledby`) ;
- les boutons fixes apparaissent cochés et `disabled` dans leurs espaces, avec la raison en
  explication ; `multi` et `langues` portent la mention de leur affichage conditionnel.

Le formulaire envoie les cases **affichées** (`boutons[prive][]`, `boutons[public][]`,
`boutons[forum][]`) et un champ caché `boutons_envoyes=oui` : sans lui, le réglage est gardé tel
quel (un formulaire sans case cochée n'envoie aucun `boutons`). Avec lui, `traiter()` enregistre,
par espace :

```
désactivés = (anciens désactivés ∖ boutons proposés)   // noms absents du catalogue courant, gardés
           ∪ (boutons proposés ∖ cases cochées)         // choix de ce formulaire
           ∖ boutons fixes de l'espace
```

Ainsi, un bouton d'un plugin tiers désactivé dans la configuration, puis dont le plugin est
désactivé, reste désactivé après un enregistrement de la configuration et à la réactivation du
plugin.

`verifier()` refuse un espace inconnu ou un nom absent des boutons proposés (`cfg_erreur_choix`).
Décocher toutes les cases réglables d'un espace est permis.

## Langues

Nouvelles clés dans `lang/tiptap_spip_fr.php` et `lang/tiptap_spip_en.php` : titre du fieldset,
explication, en-têtes des trois colonnes, raison des boutons fixes, mention de l'affichage
conditionnel, explication des colonnes publiques sans hôte public. Le test de couverture des clés
(spec 11) s'applique.

## Tests

- **PHP unitaires** : normalisation de `boutons_desactives` (absence, espace inconnu, valeurs
  invalides, doublons, boutons fixes retirés de la liste) ; boutons proposés après le pipeline, avec
  un composant tiers ; `tiptap_spip_config_js()` n'expose que les listes de l'espace de la page.
- **PHP intégration** : `charger` / `verifier` / `traiter` du formulaire, dont un nom inconnu refusé,
  un bouton fixe décoché par une requête forgée et ignoré, l'enregistrement du complément ; un nom
  désactivé absent du catalogue courant (composant tiers retiré du pipeline) conservé après
  enregistrement, puis appliqué quand le composant revient.
- **JS (vitest)** :
  - `filtrerBarre()` : bouton en tête, en fin, entre deux `|`, barre vidée, élément objet, bouton fixe
    cité par la configuration conservé ;
  - `espaceDuTextarea()` : page privée (forum interne compris), formulaire de forum public, classe
    `inserer_barre_forum`, `data-tts-toolbar` sur un forum, autre formulaire public ;
  - raccourci d'un bouton désactivé sans effet (Mod-E, Mod-K, Mod-Alt-M, Mod-Shift-E) ;
  - fournisseur `:` absent quand `emoji` est désactivé ;
  - règles de saisie : `[[` n'ouvre pas de note quand `note` est désactivé (et l'ouvre sinon),
    `` `x` `` ne crée pas de code, `[?terme]` ne marque pas de glossaire ; test de complétude de
    `REGLES_PAR_BOUTON` sur les extensions du cœur ;
  - éditeurs secondaires de note et de multi : pas de bouton emoji d'accès ni de suggestion `:` quand
    `emoji` est désactivé, Mod-K inactif quand `lien` l'est, `[[` inactif dans un multi quand `note`
    l'est ; héritage dans une note ouverte depuis un multi ;
  - `mode=source` avec `source` désactivé : ouverture en visuel ;
  - un `<code>`, un modèle et un emoji existants intacts à l'aller-retour.
- **e2e (Playwright)** : `emoji` désactivé dans le privé, activé dans les forums et désactivé dans le
  public — absent de l'édition d'un article et d'un formulaire public de contribution, présent dans
  un formulaire de forum ; `modele` désactivé dans les trois espaces ; `gras`, `italique` et `source`
  (privé) non décochables ; la page de configuration se navigue au clavier.

## Recette

1. Sans réglage après mise à jour : barres identiques à la version précédente.
2. Cas de la demande : emojis privé off / forums on ; modèles off partout ; code, cadre et caractères
   off partout ; source off dans les forums. Vérifier l'édition d'un article, un forum interne du
   privé, un formulaire de forum public, un formulaire public hors forum, Crayons sur une page
   publique, la modalbox d'Insérer modèles.
3. Contenu existant avec `<code>`, modèle et emoji : affiché, éditable, enregistré sans perte.
4. Plugin FAQ d'exemple activé : son bouton est proposé, puis retiré par le réglage.
5. SPIP 4.4.23 et 5.

## Documentation et livraison

- Page « Configurer » du guide (`docs/site/configurer.md` et `.en.md`) : nouveau réglage, les trois
  espaces, les boutons fixes, et la précision « interface, pas droit ».
- `CHANGELOG.md`, section « Non publié », dans la même branche.
- Version mineure après la 2.0.0 : ajout de réglage sans rupture.

## Questions ouvertes

Aucune après les décisions du 28 novembre 2026.
