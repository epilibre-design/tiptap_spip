## [Non publié]

## [2.1.0] - 2026-11-30

### Ajouté

- En mode source, le porte-plume de SPIP remplace la barre de l’éditeur, là où SPIP l’aurait posé
  (barre d’édition ou de forum, prévisualisation). Un bouton **Mode visuel** (crayon) en fin de sa
  barre ramène à l’éditeur visuel. Le porte-plume est utilisé tel quel : la configuration des
  boutons de tiptap_spip ne le modifie pas. Sans porte-plume chargé, la barre de l’éditeur reste
  affichée comme avant.

### Corrigé

- Au retour du mode source au mode visuel, le curseur revient dans l’éditeur, y compris par
  Ctrl+Maj+E depuis la source : le focus ne reste plus sur la zone source masquée.
- Les paragraphes alignés (centre, droite, justifié) se voient dans l’éditeur, dans l’espace privé
  et sur les sites dont le squelette ne définit pas les classes `text-left`, `text-center`,
  `text-right` et `text-justify` (#26).
- Un lien collé depuis une page web ou un traitement de texte garde son adresse : il devient un
  raccourci `[texte->adresse]`, au lieu de perdre sa cible. Seules les adresses absolues `http`,
  `https`, `mailto` et `ftp` sont reprises ; un lien relatif, une ancre ou un `javascript:` ne
  laissent que leur texte. La bulle et la langue de la page d’origine ne sont pas reprises.

### Modifié

- Le plugin passe en état stable (`etat="stable"` dans `paquet.xml`).

### Documentation

- Nouvelle page « Référence de l’API des extensions » : pipelines PHP, exports JavaScript, niveaux
  de lecture (dont `echappe`), aides (dont `lignes`), composants de barre, événements des fichiers
  et harnais `allerRetour`.
- Contenu SPIP : retours à la ligne (Maj+Entrée, `_AUTOBR`), collage de texte, déplacement d’un
  passage, modèles flottants, zones de texte des formulaires de modèle et tableau complet des
  raccourcis clavier.
- Boutons de raccourci de la boîte Documents ; plugins Citations bien balisées, Enluminures
  typographiques, Intertitres hiérarchiques et Crayons.
- Version anglaise : dépôt de documents dans les forums publics (utilisation et configuration).

## [2.0.0] - 2026-11-29

### Rupture de compatibilité

- Le plugin demande désormais SPIP 4.4.23 au moins (jusqu’à SPIP 5) : SPIP 4.2, 4.3 et les versions
  de SPIP 4.4 antérieures à 4.4.23 ne sont plus prises en charge.

### Ajouté

- Le bouton **Ajouter une image** permet de sélectionner plusieurs images depuis la barre, en mode visuel ou source. Dans les forums, son filtre suit les formats autorisés pour le message.
- Citations courtes avec le plugin Citations bien balisées : `<quote>…</quote>` au fil du texte
  s’affiche entre guillemets dans l’éditeur, et le bouton **Citation** entoure la sélection d’une
  citation courte (sans sélection, il crée toujours une citation de bloc).
- Configuration : choix des boutons de la barre d’outils, séparément pour l’espace privé, le site
  public et les forums (#18). Un bouton retiré l’est aussi avec son raccourci clavier, sa saisie
  automatique et la suggestion d’emojis, y compris dans les notes et les multis ; le contenu
  existant n’est pas restreint. Gras et italique restent toujours affichés, le mode source aussi
  dans l’espace privé.
- Forums publics : un membre connecté peut coller ou glisser des images et des documents dans le
  texte de son message. Les fichiers suivent les formats acceptés par le forum, hors SVG, HTML, XML
  et JavaScript, avec des quotas par membre. Ils restent en attente jusqu’à la publication du
  message, auquel ils sont alors rattachés. Le dépôt est indisponible pour les visiteurs non
  connectés et sur un site qui protège ses documents par `.htaccess`.
- Forums publics : `doc`, `img` et `emb` s’affichent dans un message pour les seuls documents de ce
  message ; les autres modèles suivent la règle de SPIP pour les forums.
- Tâche horaire de nettoyage : les documents déposés et jamais publiés sont supprimés après
  48 heures, avec leurs vignettes.

### Corrigé

- Les modèles flottants intégrés à un paragraphe (notamment les exergues et les documents
  alignés à gauche ou à droite) flottent dans la largeur du texte, au lieu d’être enfermés
  dans une petite boîte d’aperçu (#20).
- Les documents alignés à gauche ou à droite restent contenus dans l’éditeur, même lorsqu’ils
  constituent tout le contenu (#25).
- Avec les retours à la ligne automatiques désactivés (`define('_AUTOBR', '')`), l’éditeur affiche
  un retour simple comme une espace, comme le site public, et le conserve dans la source (#23). Les
  vers d’une `<poesie>` restent sur des lignes distinctes ; les sauts manuels `_ ` ne changent pas.
- Les boutons de raccourci de la colonne des documents joints (`<docN>`, `left`, `center`,
  `right`) insèrent le modèle au curseur de l’éditeur visuel actif, ou à la place de la sélection,
  au lieu de passer par le porte-plume (#24). Une note ou un multi en cours d’édition reçoit le
  modèle ; si le focus a quitté les champs, il va dans le dernier éditeur visuel utilisé. En mode
  source, ou quand un autre champ a le focus, SPIP traite toujours le clic.
- Collage : un modèle collé depuis du HTML est reconstruit depuis sa source, au premier niveau
  comme dans les notes et les multis. Les attributs techniques de l’éditeur (carte de segments,
  texte autour d’une note, balise d’origine d’un bloc de code) et le niveau d’un intertitre ne sont
  plus lus depuis le HTML collé.
- Glisser-déposer : un glisser commencé dans l’éditeur, un sous-éditeur de note ou de multi ou
  une autre instance n’est plus traité comme un dépôt de fichier, ni transmis à la zone de dépôt
  de la boîte Documents. Le glisser de texte du mode source reste natif. Seuls la sélection et
  les modèles en bloc se glissent : le glisser natif d’une image ou d’un lien d’un aperçu, d’un
  modèle en ligne ou d’un lien sans sélection est annulé.
- Dépôt de documents : seul le raccourci du document créé est inséré ; une réponse incohérente du
  serveur est traitée comme un échec d’envoi.

### Modifié

- Le bouton Emoji utilise `emotion-add-line` de Remix Icon 4.8.0, comme les autres icônes
  de la barre. L’ancien SVG Microsoft et sa notice dédiée sont retirés.

## [1.6.0] - 2026-11-26

### Ajouté

- Emojis : bouton dans les barres d’édition, de forum et minimale, ainsi que dans les notes et
  chaque langue d’un multi ; sélecteur local `emoji-picker-element` et suggestions dès un caractère
  autorisé après `:`. Six résultats et « Plus… », recherche dans le catalogue anglais partagé,
  insertion de texte Unicode avec les marques et un historique isolé.

- Extensions tierces : `ui.creerSuggestions` et `ui.filtrerSuggestions` permettent de proposer
  des suggestions pendant la saisie, avec navigation clavier, recherches asynchrones et
  insertion isolée dans l’historique. Les fournisseurs sont repris dans les notes et multis.

## [1.5.0] - 2026-11-23

### Ajouté

- Extensions tierces : l'aide `helpers.lignes` découpe une source en lignes sans couper un code, une
  note ou un modèle.

## [1.4.0] - 2026-11-19

### Ajouté

- Blocs `<md>…</md>` du plugin Markdown : quand le plugin est actif, l'éditeur les affiche en
  texte brut marqué « Markdown », au lieu de lire leur contenu comme des raccourcis SPIP. Le
  Markdown s'y modifie tel quel, et la barre n'y écrit plus de raccourcis SPIP que le Markdown
  afficherait tels quels. Comme le plugin, l'éditeur lit ces blocs avant le code en backticks, et
  refuse d'y écrire `</md>`, qui fermerait le bloc ; la barre d'état explique ce refus.
- Extensions tierces : niveau de règle `echappe`, lu avant les backticks, pour les syntaxes
  traitées au pipeline `pre_echappe_html_propre`.

### Corrigé

- Les libellés français de secours de l’interface JavaScript reprennent les espaces insécables
  du fichier de langue de référence. L’exemple de raccourci d’idiome conserve sa syntaxe exacte.

## [1.3.6] - 2026-11-18

### Documentation

- Précision de l'utilisation de l'IA lors de la conception et l'amélioration de tiptap-spip.
  L'échelle DALIA distingue la phase de prototypage initial de la phase de maintenance et
  perfectionnement, dans lesquelles l'utilisation de l'IA a changé. Le README et la page
  « Les principes de l'éditeur » du site de documentation la présentent.

## [1.3.5] - 2026-11-14

### Ajouté

- Intertitres hiérarchiques des plugins Enluminures typographiques et Intertitres hiérarchiques
  (ticket #17) : `{{{**…}}}`, `{{{***…}}}`… sont lus et écrits comme des titres, au niveau que le
  site leur donne. Avec Enluminures typographiques, `{{{…}}}` est ainsi un titre de niveau 3, et
  non plus 2. Le menu **Titre** propose par défaut les niveaux de ces raccourcis. Les titres
  numérotés (`{{{#…}}}`) et les rendus qui ne sont pas des titres restent en source.

## [1.3.4] - 2026-11-12

### Modifié

- Dans le formulaire d’un modèle (plugin Insérer modèles), chaque zone de texte reçoit une barre
  d’outils réduite : gras, italique, exposant, liste, citation et source. Les liens, notes,
  abréviations, tableaux et modèles, que le raccourci d’un modèle ne peut pas contenir, n’y
  sont plus proposés.
- Dans ces zones, `|`, `<` et `>` sont écrits en entités HTML (`&#124;`, `&lt;`, `&gt;`) : ils ne
  coupent plus le raccourci produit, et SPIP les affiche tels quels.

### Corrigé

- Un modèle dont un paramètre tient sur plusieurs lignes (texte avec des paragraphes) se modifie
  à nouveau par son formulaire Insérer modèles : la saisie n’était pas prise en compte, et le
  raccourci gardait sa valeur d’origine. SPIP laissait cette valeur dans l’adresse du
  formulaire, et elle l’emportait sur la saisie.

## [1.3.3] - 2026-11-11

### Modifié

- Le raccourci d’un modèle se saisit dans une zone de texte de 5 lignes, plus large, que l’on
  peut agrandir en hauteur et en largeur : il peut s’écrire sur plusieurs lignes, un paramètre
  par ligne. Entrée passe à la ligne, Ctrl+Entrée (Cmd+Entrée sur Mac) ou le bouton Appliquer
  valide (ticket #15).
- paquet.xml : le plugin déclare PHP 8.1 comme version minimale, comme composer.json.

## [1.3.2] - 2026-10-28

### Corrigé

- Une note nommée peut être rappelée en saisissant le même nom et en laissant son texte vide
  (`[[<A>]]`). Les rappels importés restent modifiables et ne créent plus d’entrées vides dans
  le panneau des notes (ticket #13).

## [1.3.1] - 2026-10-26

### Modifié

- paquet.xml : le lien de la documentation pointe vers la page de contrib.spip.net.
- Documentation : l'installation se fait d'abord depuis le catalogue SPIP, avec des pages dédiées
  à l'archive et à Git. Le rôle du porte-plume est précisé (l'éditeur visuel le remplace sans
  s'appuyer sur lui, et le bouton Source affiche une simple zone de texte). Les libellés cités
  correspondent à ceux de l'interface, notamment le bouton Multilingue et les réglages en anglais,
  et les pages anglaises montrent des captures de l'interface anglaise.
- Interface en anglais : « catalog » remplace « catalogue » (menu du bouton Model et page de
  configuration), comme dans la documentation.

## [1.3.0] - 2026-10-17

### Ajouté

- Interface de l'éditeur en anglais : barre d'outils, menus, fenêtres, barre d'état, messages
  d'erreur et page de configuration suivent la langue de l'interface SPIP (préférence de l'auteur
  dans l'espace privé, langue de la page sur le site public). Les autres langues affichent le
  français. Les libellés de l'exemple FAQ sont aussi traduits.

### Modifié

- Documentation en français et en anglais : ajout d'un guide illustré pour saisir les notes de bas
  de page et correction des prérequis indiqués pour l'envoi de fichiers.

### Corrigé

- Le panneau « Notes (0) » ne s'affiche plus sous l'éditeur d'un texte sans note : il n'apparaît
  que lorsque le texte contient des notes.
- Le formulaire d'une note n'a plus de boutons au-dessus de sa zone de texte (gras, italique, lien,
  glossaire, modèle) : seulement la zone de texte, avec Appliquer, Supprimer la note et Annuler.
- Le panneau des notes sous l'éditeur est lisible : texte gris foncé sur une zone gris clair, séparée
  du texte par un filet, avec un survol discret. Dans l'espace privé, les notes s'affichaient en blanc
  sur blanc.
- Dans les crayons et les autres éditeurs sans formulaire SPIP, les erreurs renvoyées par le serveur
  (recherche, modèle, glossaire…) s'affichent dans la langue de la page, et non plus dans celle
  retenue par le navigateur ou un cookie de langue.
- Un guillemet ou une balise `</script>` dans une traduction ne peut plus empêcher l'éditeur de
  démarrer.

## [1.2.0] - 2026-10-15

### Ajouté

- Coller une ou plusieurs images (capture d'écran, image copiée), ou glisser-déposer des fichiers de tout
  type accepté par SPIP, dans l'éditeur, visuel ou source : chaque fichier devient un document de l'objet,
  inséré en `<docN>` à l'endroit du collage ou du dépôt. Réglage « Coller des images et déposer des
  documents » dans la configuration de l'éditeur (actif par défaut). Dans un crayon où l'envoi de
  documents de Crayons est activé, un dépôt sur l'éditeur, visuel ou source, passe aussi par l'éditeur
  (un seul envoi, `<docN>` inséré) ; le panneau latéral de Crayons garde sa propre zone de dépôt.
- Guide d’utilisation des passages multilingues, avec captures du formulaire Multi en français et
  en anglais.
- Nom, slogan et description du plugin dans la liste des plugins (`lang/paquet-tiptap_spip_fr.php`).

### Modifié

- Le bouton **Multi** n'apparaît plus sur un site monolingue (une seule langue dans la
  configuration du multilinguisme), sauf si le texte contient déjà un multi.
- Fenêtre du multi : la langue de chaque version se choisit dans une liste des langues activées
  dans la configuration du multilinguisme, au lieu d'un code à saisir.
- Remix Icon est fixé à la version 4.8.0, la dernière distribuée sous licence Apache-2.0 (les icônes
  ne changent pas). Les reprises de code de SPIP, de TextWheel, du porte-plume et de Coloration Code
  portent une notice de provenance, et sont recensées avec les autres crédits dans `CREDITS.md`.

### Corrigé

- Champs équipés : les champs cochés dans la configuration (descriptif, chapeau, post-scriptum,
  biographie…) s'ouvrent bien dans l'éditeur, et pas seulement le Texte. Ils étaient ignorés
  faute de porter les classes du porte-plume.
- Crayons : un texte modifié sans saisie au clavier (document ou modèle inséré, fichier déposé…) puis
  enregistré aussitôt, sans quitter l'éditeur, partait avec l'ancien texte. Il est maintenant bien
  enregistré.
- Code en ligne près d'un backtick ou d'une balise `<code>` restés bruts, même dans un autre
  paragraphe : le texte enregistré relit désormais le même contenu (le code s'écrit en `<code>`,
  éventuellement coupé, ou avec d'autres backticks).
- Une accolade orpheline (`{` ou `}}` sans partenaire) ne compte plus qu'une anomalie : seule
  elle reste brute, et le gras ou l'italique correctement fermés du même paragraphe s'affichent
  normalement.

## [1.1.0] - 2026-10-14

### Ajouté

- Coloration syntaxique des blocs de code pendant la saisie, uniquement quand le plugin
  Coloration Code est actif : mêmes langages et même thème que sur le site public.
- Version anglaise du guide utilisateur, accessible sous `/en/`.
- Documentation des plugins complémentaires Porte-plume, Insérer modèles et Coloration Code, avec
  des liens vers leur documentation sur SPIP-Contrib.

### Modifié

- Code inline dans l'éditeur : espacement, bordure et fond proches du rendu SPIP.
- Tailles distinctes pour les intertitres `h2` et `h3` dans l'éditeur.
- Mise en forme des blocs de poésie dans l'éditeur.
- Langue affichée par les multis : un bouton de menu « [fr] » remplace la liste déroulante,
  comme les autres menus de la barre d'outils.
- Blocs de code : le langage (```` ```php ````) s'affiche en étiquette à droite, comme dans
  l'espace privé de SPIP.

### Corrigé

- Texte de l'éditeur aligné selon le sens de la langue dans une page centrée, par exemple
  dans le formulaire des crayons.
- Affichage de l'icône du menu de configuration dans l'espace privé.

## [1.0.0] - 2026-10-13

### Ajouté

- Première version publiée de l'éditeur visuel pour SPIP 4.2 à 5, fondé sur Tiptap et
  ProseMirror. Le contenu est enregistré avec les raccourcis typographiques SPIP.
- Édition visuelle et mode source pour les champs compatibles, avec configuration des champs
  équipés et des contextes d'affichage.
- Outils de mise en forme, liens, notes, glossaires, tableaux, modèles SPIP et passages
  multilingues.
- API d'extension pour les plugins tiers et exemple d'un bloc FAQ.
- Guide utilisateur en français et documentation des points d'extension.

[Non publié]: https://git.spip.net/spip-contrib-extensions/tiptap_spip/-/compare/2.1.0...main
[2.1.0]: https://git.spip.net/spip-contrib-extensions/tiptap_spip/-/compare/2.0.0...2.1.0
[2.0.0]: https://git.spip.net/spip-contrib-extensions/tiptap_spip/-/compare/1.6.0...2.0.0
[1.6.0]: https://git.spip.net/spip-contrib-extensions/tiptap_spip/-/compare/1.5.0...1.6.0
[1.5.0]: https://github.com/epilibre-design/tiptap_spip/compare/1.4.0...1.5.0
[1.4.0]: https://github.com/epilibre-design/tiptap_spip/compare/1.3.6...1.4.0
[1.3.6]: https://github.com/epilibre-design/tiptap_spip/compare/1.3.5...1.3.6
[1.3.5]: https://github.com/epilibre-design/tiptap_spip/compare/1.3.4...1.3.5
[1.3.4]: https://github.com/epilibre-design/tiptap_spip/compare/1.3.3...1.3.4
[1.3.3]: https://github.com/epilibre-design/tiptap_spip/compare/1.3.2...1.3.3
[1.3.2]: https://github.com/epilibre-design/tiptap_spip/compare/1.3.1...1.3.2
[1.3.1]: https://github.com/epilibre-design/tiptap_spip/compare/1.3.0...1.3.1
[1.3.0]: https://github.com/epilibre-design/tiptap_spip/compare/1.2.0...1.3.0
[1.2.0]: https://github.com/epilibre-design/tiptap_spip/compare/1.1.0...1.2.0
[1.1.0]: https://github.com/epilibre-design/tiptap_spip/compare/1.0.0...1.1.0
[1.0.0]: https://github.com/epilibre-design/tiptap_spip/releases/tag/1.0.0
