# S02 : filtre au rendu et rattachement des documents d’un forum

Essai jetable exécuté le 27 novembre 2026 en PHP 8.4 CLI, sur des sites de test, pour S02 du
[suivi de sécurité](../../../diagnostics/2026-11-27-securite-depot-forum-discourse.md) et la
[proposition de dépôt en forum](../../specs/2026-11-27-depot-forum-public-design.md). Le prototype
([options.php](options.php)) n’est pas l’implémentation : il vérifie les points d’intervention.

## Résultat

Le **filtre au rendu** et le **rattachement en `post_edition`** fonctionnent sur SPIP 4.4.23,
4.4.31 et 5.0-dev. SPIP 4.4.21 ne permet pas le rendu de `doc` dans un forum sans autoriser tous
les modèles : la version minimale à viser est **4.4.23** (4.4.22 non vérifiée).

| Site | Forum | Politique des modèles | Rendu `doc` possible | Filtre au rendu | Rattachement |
| --- | --- | --- | --- | --- | --- |
| `/src/jetables/v4.4.21` (4.4.21) | 3.1.15 | `_FORUM_INTERDIRE_MODELES` : tous les modèles ou aucun | Non, sauf à autoriser tous les modèles | Sans objet | Conforme |
| `/src/spip/v4.4.21` (**4.4.23**, répertoire mal nommé) | 3.1.17 | Pipeline `modeles_publics_autorises`, neutralisation dans `interdit_html()` | Oui | Conforme | Conforme |
| `/src/jetables/v4.4.31` (4.4.31) | 3.1.20 | Pipeline, `contexte_public` passé à `propre()` | Oui | Conforme | Conforme |
| `/src/jetables/v5.0-dev` | 4.0.0-dev | Pipeline, `contexte_public` | Oui | Conforme, filtre posé dans le processus (voir « Ordre des plugins ») | Conforme |

« Conforme » veut dire que tous les cas ci-dessous donnent l’attendu.

### Le trou sans filtre

Sans le filtre, autoriser `doc` dans le contexte `forum` rend **tout** document par son numéro,
dans le message comme dans la prévisualisation native, pour un membre comme pour un anonyme :
document lié seulement à l’article (D3), document en attente d’un autre membre (D4). Constaté sur
4.4.23, 4.4.31 et 5.0-dev.

### Cas vérifiés avec le filtre

Documents : D1 lié au message M1 ; D2, D5, D6 en attente du membre X (`forum` / `-X`) ; D3 lié à
l’article seul ; D4 en attente du membre Y.

| Chemin | Texte | Attendu et constaté |
| --- | --- | --- |
| Boucle `FORUMS` sur M1 | `<docD1>`, `<imgD1\|left>`, `<docD3>`, `<docD2>`, `<code><docD3></code>`, `<embD3>` | D1 rendu ; D2 et D3 littéraux |
| Prévisualisation native, membre X | `<docD2>`, `<docD3>`, `<docD4>`, `<code><docD2></code>`, `<imgD5>` | D2 et D5 rendus ; D3 et D4 littéraux |
| Prévisualisation native, anonyme | même texte | Tout littéral |
| `forum_insert_base()` par X | `<docD2>`, `<code><docD6></code>`, `<docD4>` | D2 seul rattaché (`vu=oui`), sa liaison `-X` supprimée ; D6 (en code) et D4 (de Y) non rattachés |
| `revision_forum()` ultérieure par Y | ajout de `<docD5>` | Rien rattaché ; D5 reste en attente de X |
| Boucle sur le nouveau message | même texte | D2 rendu ; D4, D5, D6 littéraux |

### Ordre d’enregistrement

Le journal du prototype, identique sur les quatre sites :

1. `post_insertion` de `spip_forum` : le texte en base est **vide** ;
2. `post_edition` (`action=modifier`), appelé par `revision_forum()` : texte définitif ; le
   rattachement a lieu ici ;
3. notifications : D2 est **déjà lié** au message.

Une modification ultérieure déclenche `post_edition` sans `post_insertion` préalable dans la
requête : le prototype ne rattache rien. Le marqueur « message créé dans cette requête » est une
variable de processus.

### Variantes d’espacement (correction après la relecture de Codex)

Le collecteur de SPIP reconnaît `<doc 123>`, `<img⇥123>`, `<emb↵123>` et `<DOC123>` comme modèles du
document 123 (`\s*([0-9]*)\s*` dans `Spip\Texte\Collecteur\Modeles`, motif insensible à la casse).
La première version du prototype sautait le filtre si le texte ne contenait pas un nom de modèle
**immédiatement** suivi d’un chiffre. Reproduit sur 4.4.23 et 4.4.31 avec un message et une
prévisualisation qui ne contiennent que ces variantes : documents de l’article et d’un autre membre
**rendus**, même pour un anonyme. Le test rapide accepte désormais tout `<doc`, `<img` ou `<emb` ; seul
le collecteur décide. Après correction : ces variantes restent littérales, sauf un document en attente
du membre en prévisualisation. Les textes de `render` et `previsu` contiennent ces variantes, seules ou
mêlées à des raccourcis ordinaires. Relancé sur SPIP 5 le 28/11 avec Q05 : même résultat.

## Q05 : reconnaissance commune, contournements et garde à l’inclusion (28/11)

Phase `q05` : un message par cas, D1 lié au message, D3 lié à l’article seul ; le même texte est
placé dans `texte`, `titre` et `nom_site`, et le squelette rend `#TITRE`, `#TEXTE`, `#NOTES`,
`#INTRODUCTION` et `#NOM_SITE`. Exécutée sur 4.4.23, 4.4.31 et 5.0-dev (filtre forcé dans le
processus), avec et sans le filtre, puis avec la garde seule (`TTS_S02_TEXTE=0`).

### Contournements trouvés dans le prototype du 27/11

Tous reproduits avec le prototype précédent (masquage du code par `echappe_html()`, filtre sur
`TEXTE` seul) ; D3 est un document de l’article, jamais permis.

| Cas | Texte | Constat avant correction | Cause |
| --- | --- | --- | --- |
| Titre, nom du site | `<docD3>` dans `titre` ou `nom_site` | D3 rendu (4.4.23, 4.4.31, 5) | `TITRE` et `NOM_SITE` des forums passent par `typo()` avec `contexte_public = forum`, et `typo()` calcule les modèles : la liste `doc`, `img`, `emb` du contexte s’y applique, mais le filtre n’enveloppait que `TEXTE` |
| Paramètre `id` | `<docD1\|id=D3>` | D3 rendu | `inclure_modele()` fusionne les paramètres **après** `id` : `id=…` remplace le document désigné ; le filtre ne regardait que le numéro |
| Espace de largeur nulle | `<doc` U+200B `D3>` | D3 rendu sur 4.4.23 | le collecteur ne voit pas de modèle, puis `interdit_html()` retire les U+200B avant `propre()` |
| Bloc vide | `<do<html></html>cD3>`, `<doc<code></code>D3>` | D3 rendu (4.4.23, 4.4.31, 5) | le bloc vide disparaît à l’échappement de `propre()` / `typo()`, ce qui recolle le raccourci après le filtre |
| Cadre en titre | `<cadre><docD3></cadre>` dans `titre` | D3 rendu | `typo()` ne protège pas `<cadre>` ; le masquage du filtre, si |

Le dernier cas montre que **masquer les blocs protégés n’est pas sûr** : chaque traitement protège
des blocs différents (`typo()` ne protège pas `<cadre>`, `propre()` transforme les accents graves en
`<code>`, un plugin peut ajouter ses propres blocs par `pre_echappe_html_propre`). Les deux
précédents montrent qu’**un filtre sur le texte ne voit pas toujours ce que verra le collecteur**.

### Prototype corrigé

- **Tous les champs de forums du contexte `forum`** : le filtre enveloppe `TEXTE`, `NOTES`,
  `TITRE` et `NOM_SITE`, c’est-à-dire chaque traitement de `forums` qui contient `interdit_html(%s)`
  (forme commune à 4.4.23, 4.4.31 et 5). Il est placé **autour de `interdit_html()`**, juste avant
  `propre()` / `typo()` : en 4.4.23, le retrait des U+200B a donc déjà eu lieu.
- **Texte brut, sans masquage** : le collecteur de SPIP lit le texte entier. Un raccourci en code est
  traité comme les autres : rattaché s’il est en attente pour l’auteur, neutralisé sinon ; le rendu
  l’affiche de toute façon littéral.
- **Neutralisation par `<` + U+200B**, la technique de `neutraliser_modeles_publics()` en 4.4.23 : ce
  n’est plus un modèle, y compris dans un bloc de code, et un nettoyage qui enveloppe le traitement
  la rend en `&lt;` (dans le code, `&lt;`+U+200B devient `&lt;`). Le raccourci s’affiche tel qu’il a
  été écrit, paramètres compris, aussi dans `<code>` et `<cadre>`.
- **Désignation** : un `doc`, `img` ou `emb` ne désigne un document que si son identifiant est
  numérique **et** qu’aucun paramètre n’a pour clé `id` ou `id_…` (clé lue comme
  `creer_contexte_de_modele()` : avant `=`, sans espaces, ici sans tenir compte de la casse). Sinon il
  est neutralisé et n’est pas rattaché.
- **Garde à l’inclusion** : pendant le traitement d’un champ de forum (entre le filtre et le
  nettoyage), le pipeline `recuperer_fond` contrôle **chaque modèle de document calculé**
  (`modeles/doc|img|emb|document|image|audio|video|file…`), à toute profondeur : `id` et
  `id_document` de son contexte doivent être des documents permis pour ce champ ; sinon son rendu
  est remplacé par `&lt;docN&gt;`. La garde est posée pour tout champ, même sans raccourci visible
  (le bloc vide n’en montre aucun). Elle couvre aussi un document permis dont le titre ou le
  descriptif contiendrait `<docD3>` (cas `titre_document`).

### Résultats après correction

| Cas | Reconnus | 4.4.23 | 4.4.31 | 5.0-dev |
| --- | --- | --- | --- | --- |
| `<docD1> <docD3>`, majuscules, espace, paramètres d’alignement | D1, D3 | D1 seul rendu, dans les trois champs | idem | idem |
| `<doc` U+00A0 `D3>` | aucun | rien | rien | rien |
| `<doc` U+200B `D3>`, `<` U+200B `docD3>` | aucun | littéral | littéral | littéral |
| Blocs vides `<do<html></html>cD3>`, `<doc<code></code>D3>` | aucun | littéral (garde) | littéral (garde) | littéral (garde) |
| `<docD1\|id=D3>`, `<docD1\|id_document=D3>`, `<doc\|id_document=D3>` | aucun | littéral | littéral | littéral |
| `<docD1\|<docD3>>` | D1 | D1 rendu | D1 rendu | D1 rendu |
| `[<docD3>->url]`, `[[note <docD3>]]`, `<multi>`, `<quote>`, `{{…}}`, `<<docD3>>`, `<docD3 />`, `<doc0D3>` | D3 | littéral | littéral | littéral |
| `<code>`, `<code class>`, `<cadre>`, `<html>`, `<pre>`, `<script>`, accents graves autour de `<docD3>` | D3 | littéral, sans U+200B résiduel | idem | idem |
| D5 lié au message, `<docD3>` dans son titre et son descriptif | D5 | D5 rendu, `<docD3>` imbriqué littéral (garde) | idem | idem |
| Texte de plus de 8 000 caractères | D3, D1 | D1 rendu dans `TITRE` et `NOM_SITE` ; `TEXTE` tout littéral (4.4.23 neutralise tous les `<` au-delà de 8 000 caractères) | D1 seul rendu | D1 seul rendu |
| `[voir->docD3]` | aucun | lien vers le fichier de D3 | idem | idem |

Avec la garde seule (`TTS_S02_TEXTE=0`), aucun document non permis n’est rendu non plus ; le
littéral perd alors les paramètres (`&lt;docN&gt;`). Le filtre sur le texte reste utile pour un
affichage exact et pour éviter le calcul ; la garde est la garantie.

`render`, `previsu` et `insert` donnent l’attendu sur les trois sites avec le prototype corrigé.
Changement voulu par la nouvelle règle : dans `insert`, D6, cité dans un bloc de code et en attente
de X, est désormais rattaché (et reste affiché littéral dans le code).

### Hors du filtre

- **`[texte->docN]`** est un lien natif vers l’URL du document, pas un modèle : SPIP le résout pour
  tout document, depuis tout message, avant comme après ce lot. Il révèle l’adresse du fichier d’un
  document existant ; c’est la question de la confidentialité de `IMG/` (Q01, S03), pas du rendu.
- **`#INTRODUCTION`** d’un forum n’a rendu aucun document dans aucun cas.
- **Titre tiré du nom de fichier** : Médias ne titre les documents que si `_TITRER_DOCUMENTS` est vrai
  (faux par défaut), et retire alors la ponctuation, dont `<`. La garde couvre de toute façon un titre
  ou un descriptif qui contiendrait un raccourci.
- **Artefact d’essai sur SPIP 5** : charger `inc/session` vide `$GLOBALS['visiteur_session']` ; la
  phase `previsu` le charge maintenant avant de poser la session fictive (sans cela, la seconde
  prévisualisation du membre perdait sa session et neutralisait ses propres documents : échec sûr).

## Constats pour la réalisation

- **`id_forum` dans le traitement.** Une boucle `FORUMS` ne sélectionne que les champs utilisés :
  sans ajout, la ligne ne contient que `texte`, et le filtre ne peut rien autoriser (il neutralise
  alors tout, y compris D1 : l’échec est sûr). Le pipeline `pre_boucle` ajoute `id_forum` à la
  sélection des boucles `forums`. Le traitement distingue la boucle (`$SP` défini, ligne
  `$Pile[$SP]`) de `appliquer_traitement_champ()` (pas de `$SP`, donc prévisualisation).
- **Ordre des plugins.** Le traitement `TEXTE`/`forums` est **affecté** par forum dans
  `declarer_tables_interfaces` : le pipeline du plugin doit passer après. En 4.4, le prototype le
  garantit par « || ». Sur SPIP 5, `tts_test` (et `tiptap_spip`) sont chargés avant `forum` : la
  fonction du prototype est appelée, puis écrasée. Le plugin devra déclarer sa dépendance à forum
  (`utilise` ou `necessite`) et S02 vérifier l’ordre obtenu sur SPIP 5 après activation ; l’ajout
  de `utilise` dans `tts_test` sans réactivation n’a pas changé l’ordre de `var/state/plugins.php`.
- **Aucun test plus étroit que le collecteur (Q05).** Un test rapide ne peut servir qu’à éviter une
  requête, et doit être plus large que le motif de SPIP.
- **Code et échappements (Q05, revu le 28/11).** La première version masquait `<code>`, `<cadre>`,
  `<html>` par `echappe_html(…, true)` avant le collecteur. Abandonné : les traitements ne protègent
  pas tous les mêmes blocs (voir « Q05 » ci-dessus). Le collecteur lit le texte brut ; un raccourci en
  code est rattaché ou neutralisé comme les autres.
- **Réutilisation.** Un document rattaché à un message n’est plus en attente : le citer dans un
  autre message le laisse littéral, même pour son auteur. C’est la règle « par message » appliquée
  au rendu ; comportement voulu (Gilles, 27/11).
- **SPIP 5 et pipelines dynamiques.** SPIP 5 ignore `$GLOBALS['spip_pipeline']` complété par un
  fichier d’options (`DynamicPipelineDeclarationDetector`) : un vrai plugin est nécessaire, ce que
  le plugin Tiptap est déjà.

## Compléments de S02

### Ordre des plugins (lecture du code)

SPIP 5 ordonne les plugins avec le même `plugin_trier()` que SPIP 4.4 (`ecrire/inc/plugin.php`,
appelé par `SpipLeague\Component\PluginManager\Discovery\PluginOrderResolver`) : un plugin qui
déclare `utilise nom="forum"` est classé après forum quand forum est actif. L’ordre n’est
recalculé qu’à l’activation ou à l’actualisation des plugins : ajouter `utilise` au `paquet.xml` de
`tts_test` et reconstruire les caches (`cache:warmup`) n’a pas changé `var/state/plugins.php`.
Supprimer ce fichier pour le régénérer n’est **pas** une méthode : la régénération n’a gardé que
les plugins de la distribution ; l’état sauvegardé a été restauré à l’identique (`cmp`). La
vérification de bout en bout se fera à la recette, après activation du plugin modifié. Sur SPIP 5,
un écouteur natif (`AsPipelineListener`) offre aussi une priorité (toutes à 0 aujourd’hui,
`bin/spip pipeline:listeners`).

### Coût du filtre

Phase `cout` sur 4.4.31 : un fil de 200 messages, dont 100 citent un document **lié** à chacun
d’eux (même rendu avec ou sans filtre), boucle `FORUMS` complète, médiane de 5 rendus après
compilation. Le filtre ne requête les liaisons que si le texte contient `<doc`, `<img` ou `<emb`
(une requête indexée sur `id_objet` par message concerné). Mesure faite avant les corrections du
28/11 (test rapide élargi, quatre champs filtrés, garde à l’inclusion) : la garde ne requête que
lorsqu’un modèle de document est effectivement calculé, mais la mesure est à refaire avec
l’implémentation.

| Paire | Sans filtre (ms) | Avec filtre (ms) |
| --- | --- | --- |
| 1 | 190,9 | 199,4 |
| 2 | 217,7 | 238,2 |
| 3 | 193,3 | 197,6 |
| 4 | 197,3 | 192,1 |
| 5 | 195,5 | 206,1 |

L’écart (de −3 % à +9 %) reste du même ordre que la variation entre exécutions. Mesure en CLI,
SQLite, sans cache de page ; une mesure sur MySQL/MariaDB reste à faire si le site cible l’utilise.

### Audit Médias (lecture, 4.4.23, 4.4.31, 5.0-dev)

| Contrôle | Comportement de Médias | Conséquence pour le dépôt en forum |
| --- | --- | --- |
| Type | Par l’extension, dans `spip_types_documents` avec `upload='oui'` (`verifier_upload_autorise()`) ; extension inconnue : **mise en zip** si `zip` est envoyable | Le service refuse avant Médias toute extension hors des formats du forum ∩ envoyables ; jamais de mise en zip implicite |
| Contenu d’image | Si le type réel diffère de l’extension, Médias **renomme** le fichier avec le type réel (un `.jpg` contenant un PNG devient `.png`) | Un forum limité à `jpg` serait contourné : le contrôle actuel du plugin (`finfo` concordant avec l’extension, `tiptap_spip_controler_document()`) doit rester avant Médias |
| Nettoyage | `sanitizer_document()` : SVG et HTML nettoyés par `safehtml` (`sanitizer/svg.php`, `sanitizer/html.php`) ; autres formats non traités | SVG et HTML acceptables seulement si `safehtml` est actif ; sinon les refuser (Q02) |
| Poids | `_IMG_MAX_SIZE` (images) ou `_DOC_MAX_SIZE` (autres), en Ko, **non définies par défaut** | Seules les limites PHP s’appliquent par défaut ; les quotas du membre bornent le volume |
| Dimensions | `_IMG_MAX_WIDTH`/`_IMG_MAX_HEIGHT`, **non définies par défaut**, ignorées pour SVG | Aucune borne de pixels par défaut : risque de coût de traitement (vignettes) ; borne à arbitrer (Q02) |
| Formats `*` du forum | `forum_documents_acceptes()` rend toutes les clés de `$GLOBALS['tables_mime']`, sans tenir compte de `upload='oui'` | Recouper avec les types envoyables ; `*` n’élargit pas la liste de Médias |

## Méthode

- **SPIP 4.4** : [essai.php](essai.php) définit `_NOM_CONFIG` pour charger [options.php](options.php)
  à la place de `mes_options`, et redirige les caches de plugins et de pipelines (`_CACHE_*`) vers un
  répertoire jetable : les pipelines sont recompilés avec le prototype sans toucher au `tmp/` du site.
- **SPIP 5** : le prototype est branché temporairement sur le plugin de test `tts_test` du site
  jetable ([spip5_tts_test.php](spip5_tts_test.php), pipelines ajoutés à son `paquet.xml`, dont
  `recuperer_fond` pour la garde depuis le 28/11, fichier `tts_s02.php` qui inclut
  `spip5_tts_test.php`), puis `bin/spip cache:clear --boot` et `cache:warmup`. `TTS_S02_FORCER=1` pose le
  filtre dans le processus pour contourner l’ordre des plugins. `paquet.xml` a ensuite été restauré,
  le lien supprimé et les caches reconstruits.
- `inc_notifications()` est surchargée pour constater les liaisons au moment de la notification.
- Les rendus utilisent un squelette temporaire par exécution (`<BOUCLE_m(FORUMS){id_forum}{statut==.*}>#TEXTE`)
  et le vrai `inclure_previsu()`. Les membres X et Y sont des identifiants de session fictifs
  (900001, 900002), sans ligne `spip_auteurs`.

Rejouer, sur un site jetable seulement :

```bash
e=docs/superpowers/experiments/2026-11-27-forum-s02/essai.php
s=/chemin/jetable/s02
php8.4 "$e" /src/jetables/v4.4.31 "$s/caches" setup "$s/f.json"
TTS_S02_FILTRE=0 TTS_S02_SELECT=0 php8.4 "$e" /src/jetables/v4.4.31 "$s/caches" render "$s/f.json"  # référence
php8.4 "$e" /src/jetables/v4.4.31 "$s/caches" render "$s/f.json"
php8.4 "$e" /src/jetables/v4.4.31 "$s/caches" previsu "$s/f.json"
php8.4 "$e" /src/jetables/v4.4.31 "$s/caches" insert "$s/f.json"
TTS_S02_FILTRE=0 TTS_S02_SELECT=0 php8.4 "$e" /src/jetables/v4.4.31 "$s/caches" q05 "$s/f.json"  # référence
php8.4 "$e" /src/jetables/v4.4.31 "$s/caches" q05 "$s/f.json"
TTS_S02_TEXTE=0 php8.4 "$e" /src/jetables/v4.4.31 "$s/caches" q05 "$s/f.json"  # garde seule
TTS_S02_FILTRE=0 php8.4 "$e" /src/jetables/v4.4.31 "$s/caches" cout "$s/f.json"  # 200 messages, supprimés en fin de phase
php8.4 "$e" /src/jetables/v4.4.31 "$s/caches" cout "$s/f.json"
php8.4 "$e" /src/jetables/v4.4.31 "$s/caches" cleanup "$s/f.json"
```

`insert` consomme D2 : le relancer sur les mêmes fixtures ne rattache plus rien, ce qui est attendu.
`q05` modifie le titre et le descriptif de D5. Chaque `cleanup` a rendu `documents_restants=0` et
`forums_restants=0` sur les quatre sites le 27/11, et sur 4.4.23, 4.4.31 et 5.0-dev le 28/11 ; le
`paquet.xml` de `tts_test` et `var/state/plugins.php` du site SPIP 5 ont été restaurés à l’identique.

## Portée de la preuve

L’essai vérifie, en PHP CLI sur de vraies bases SPIP, les points d’intervention du rendu et de
l’enregistrement. Il ne teste ni le POST du formulaire de forum, ni un navigateur, ni le service
d’envoi, ni les quotas, ni la modération a priori, ni les vignettes d’Escal, ni les caches de page
(`#CACHE{0}`). Le coût de la garde à l’inclusion n’a pas été mesuré. La phase `q05` ne couvre que
les plugins de la distribution : un plugin du site qui transforme le texte avant le calcul des
modèles (Markdown, par exemple) reste couvert par la garde, pas par le filtre sur le texte.
