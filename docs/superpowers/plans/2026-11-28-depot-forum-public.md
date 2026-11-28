# Dépôt de documents dans les forums publics (2.0.0) — plan de réalisation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Permettre à un membre connecté de déposer un fichier dans le texte d’un message de forum
public, d’y insérer `<docN>`, de le prévisualiser et de le publier rattaché au nouveau message, sans
qu’aucun contributeur puisse afficher un document qui n’est pas le sien ou celui du message.

**Architecture:**

- **Rendu** : un filtre enveloppe les traitements `forums` du contexte `forum` (texte, notes, titre,
  nom du site) et neutralise les `doc`/`img`/`emb` non permis ; une garde dans `recuperer_fond`
  contrôle tout modèle de document calculé pendant ces traitements. Une seule fonction de
  reconnaissance (collecteur de SPIP sur le texte brut) sert au rendu, à l’aperçu et au rattachement.
- **Service de contribution** : le formulaire de services `tiptap_spip` reçoit un contexte signé
  `forum` (support, parent, membre) qui n’ouvre que `deposer_document` et `previsu_modele`. Le
  document est créé par Médias en `forum` / `-id_auteur`, sous un verrou `flock` par membre, avec
  quotas, idempotence et nom de fichier non devinable.
- **Cycle de vie** : rattachement en `post_edition` du nouveau message, reprise et nettoyage par une
  tâche horaire sous le même verrou, purge des vignettes à la suppression.
- **Client** : le code de dépôt existant est réutilisé ; il envoie un identifiant d’envoi et la clé
  native du forum, et n’affiche pas de survol positif quand le dépôt est indisponible.

**Tech Stack:** PHP 8.1+ (essais en 8.4), SPIP 4.4.23 à 5.0 avec les plugins `forum` et `medias`,
PHPUnit 12.5, JavaScript ES modules, Vitest 3.2.4 (jsdom), Playwright 1.61.

**Spécification :** `docs/superpowers/specs/2026-11-27-depot-forum-public-design.md` (révision
`99e8aa9`). Essais de référence : `docs/superpowers/experiments/2026-11-27-forum-s02/` (prototype
`options.php`, phase `q05` d’`essai.php`), `2026-11-28-forum-s04/`, `2026-11-28-forum-s03/`.

## Global Constraints

- Compatibilité du plugin : **`[4.4.23;5.*]`** dans `paquet.xml` (actuellement `[4.2.0;5.*]`).
- Version cible : **2.0.0**, publiée d’abord en 2.0.0-beta (décision de Gilles du 28 novembre 2026 : la compatibilité minimale relevée est une rupture). Ni table SQL ni réglage ajoutés.
- Membres connectés seulement (`id_auteur > 0`, tout statut) ; anonymes : ni dépôt dans l’éditeur ni
  service, champ natif « Ajouter un document » inchangé.
- Dépôt **indisponible si la méta `creer_htaccess` vaut `oui`** (exclusion provisoire de la 2.0.0).
- Fichiers déposés accessibles par leur adresse avant modération (conséquence acceptée par Gilles) :
  ne rien ajouter qui le contredise, ne rien promettre de plus dans la documentation.
- Quotas par membre, sans réglage : **10 fichiers et 20 Mio en attente ; 50 fichiers et 100 Mio sur
  24 heures glissantes ; 10 créations par minute glissante**. Pas de plafond serveur de transferts
  simultanés.
- Verrou : `flock(LOCK_EX | LOCK_NB)` répété toutes les 20 ms jusqu’à une échéance, sur
  `_DIR_TMP . 'tiptap_spip_forum/auteur-<id>.lock'` ; **ne jamais supprimer un fichier de verrou en
  production** ; un seul serveur web supposé.
- Formats refusés aux membres même si le forum les autorise : `svg`, `svgz`, `html`, `htm`, `xhtml`,
  `xht`, `shtml`, `xml`, `xsl`, `xslt`, `rss`, `atom`, `js`, `mjs`. Images : type réel égal à
  l’extension corrigée, **40 mégapixels** au plus.
- Nettoyage des documents en attente après **48 heures** sur `maj`.
- Exception `autoriser_exception('joindredocument', 'forum', -id_auteur)` autour du **seul** appel à
  `ajouter_documents`, retirée dans un `finally`.
- Branche de travail : `feat/depot-forum`, créée depuis `docs/depot-forum-public` (Task 1).
- Messages de commit en français, à l’impératif, sans préfixe pour le code (style du dépôt :
  « Ajouter les boutons emoji aux éditeurs »), `docs: …` pour la documentation seule. **Jamais de
  trailer** (`Co-Authored-By`, `Claude-Session`…). Pas de push ni de requête de fusion.
- Ne commiter que les fichiers de la tâche ; **jamais `git add -A`**. Restent hors des commits :
  `.gitignore`, `README.md`, `.graphifyignore`, `graphify-out/`, les copies `*.claude-*` et
  `*.codex-avant-claude.md`, et tout brouillon de signalement en amont.
- Commentaires en français, brefs, qui disent pourquoi ; renvoyer à la spec (« spec dépôt en
  forum ») quand c’est utile. Indentation par tabulations. PHP : `if (!defined('_ECRIRE_INC_VERSION'))
  { return; }` en tête de chaque fichier chargé par SPIP. JS : guillemets simples, points-virgules.
- Chaînes d’interface en français et en anglais (`lang/tiptap_spip_fr.php`, `lang/tiptap_spip_en.php`),
  par ordre alphabétique des clés comme dans ces fichiers.
- Tests d’intégration PHP et Playwright **seulement sur des sites jetables** :
  `/src/jetables/v4.4.23` (SPIP 4.4.23, version minimale, SQLite, serveur `127.0.0.1:18933`),
  `/src/jetables/v4.4.31` (SPIP 4.4.31, SQLite) et `/src/jetables/v5.0-dev` (SPIP 5, SQLite), où
  `plugins/tiptap_spip` est un lien vers ce dépôt. `/src/spip/v4.4.21` (contient SPIP 4.4.23, MySQL)
  n’est pas un site jetable de ce dépôt : on n’y touche pas.
- Binaire PHP : `php8.4`. Toutes les commandes `npx` s’exécutent depuis `prive/javascript/tiptap_spip/`,
  les commandes `vendor/bin/phpunit` depuis la racine du dépôt `/src/tiptap-spip`.

## Fichiers

| Fichier | Rôle |
| --- | --- |
| `paquet.xml` | Compatibilité 4.4.23, `utilise` forum et medias, nouveaux pipelines, `genie` |
| `inc/tiptap_spip_forum_modeles.php` (créé) | Reconnaissance commune : désignation, documents d’un texte, neutralisation, modèle seul |
| `inc/tiptap_spip_forum_rendu.php` (créé) | Filtre au rendu, documents permis, garde à l’inclusion, nettoyage, réécriture des traitements |
| `inc/tiptap_spip_forum.php` (créé) | Disponibilité du dépôt, formats (Q02), contrôle du type réel et des pixels, annonce au JS |
| `inc/tiptap_spip_forum_attente.php` (créé) | Verrou, table d’envois, documents en attente, quotas, création, rattachement, reprise, nettoyage, purge des vignettes |
| `genie/tiptap_spip_forum_nettoyer.php` (créé) | Tâche horaire |
| `inc/tiptap_spip_depot.php` | Annonce du dépôt factorisée (`tiptap_spip_depot_annonce`) |
| `tiptap_spip_pipelines.php` | Pipelines forum, contexte `forum`, passage du contexte de contribution |
| `tiptap_spip_fonctions.php` | Chargement des fonctions de rendu pour les squelettes |
| `formulaires/tiptap_spip.php` | Contexte de contribution du formulaire de services |
| `inclure/tiptap_spip_services.html` | Arguments supplémentaires du formulaire |
| `lang/tiptap_spip_fr.php`, `lang/tiptap_spip_en.php` | Messages de refus |
| `prive/javascript/tiptap_spip/src/editor/deposer.js` | Survol neutre sans dépôt disponible |
| `prive/javascript/tiptap_spip/src/editor/envois.js` | Identifiant d’envoi, paramètres de l’hôte |
| `prive/javascript/tiptap_spip/src/main.js` | Clé native du formulaire hôte |
| `prive/javascript/tiptap_spip.js`, `.min.js` | Bundle reconstruit (`npm run build`) |
| `phpunit-integration.xml`, `tests/integration/*` (créés) | Tests d’intégration sur site jetable |
| `tests/unit/ForumTest.php` (créé) | Fonctions pures (formats, quotas, nom aléatoire) |
| `tests/e2e/site.php`, `prive/javascript/tiptap_spip/tests/e2e/forum.e2e.js` (créé) | Parcours Playwright |
| `composer.json` | Script `tests-integration` |
| `docs/site/…`, `docs/specs/10-coller-images.md`, `CHANGELOG.md` | Documentation |

---

### Task 1: Branche, compatibilité et harnais d’intégration

**Files:**
- Modify: `paquet.xml`
- Modify: `composer.json`
- Create: `phpunit-integration.xml`
- Create: `tests/integration/bootstrap.php`
- Create: `tests/integration/SiteTestCase.php`
- Create: `tests/integration/HarnaisTest.php`

**Interfaces:**
- Produces:
  - classe abstraite `SiteTestCase extends PHPUnit\Framework\TestCase`, avec :
    - `protected function article(string $accepter = 'pos'): int` — rubrique et article publiés,
      forum `accepter_forum = $accepter` ; supprimés au `tearDown`.
    - `protected function membre(): int` — auteur `6forum` ; supprimé au `tearDown`, avec ses
      fichiers d’envois de test.
    - `protected function connecter(int $id_auteur): void` / `protected function deconnecter(): void`.
    - `protected function image(int $largeur = 8, int $hauteur = 8, string $format = 'png'): string`
      — fichier temporaire (PNG, JPEG ou GIF) ; supprimé au `tearDown`.
    - `protected function fichier(string $chemin, string $nom): array` — entrée de `$_FILES`.
    - `protected function message(int $id_article, int $id_auteur, string $texte, string $statut = 'publie', array $champs = []): int`
      — insertion directe dans `spip_forum` ; supprimé au `tearDown`.
    - `protected function suivre(int $id_document): void` — document supprimé au `tearDown`
      (liaisons, fichier, vignettes).
    - `protected function liens(int $id_document): array` — `['forum:12', 'forum:-7', …]` triés.
    - `protected function meta(string $cle, ?string $valeur): void` — méta posée **dans le
      processus seulement** (`$GLOBALS['meta']`), restaurée au `tearDown` ; `null` la retire.
  - `setUp()` pose, dans le processus : `tiptap_spip` avec `public=oui`, `formats_documents_forum =
    'jpg,png,gif,pdf'`, `creer_htaccess` absente, session vide.

- [ ] **Step 1: Créer la branche**

```bash
cd /src/tiptap-spip
git switch -c feat/depot-forum docs/depot-forum-public
```

Expected: `Switched to a new branch 'feat/depot-forum'`.

- [ ] **Step 2: Relever la compatibilité et déclarer les dépendances optionnelles**

Dans `paquet.xml`, remplacer `compatibilite="[4.2.0;5.*]"` par `compatibilite="[4.4.23;5.*]"`, puis
ajouter après `<utilise nom="coloration_code" />` :

```xml
	<!-- dépôt dans les forums publics (spec dépôt en forum) : chargé après forum, qui affecte les
	     traitements des forums dans declarer_tables_interfaces -->
	<utilise nom="forum" />
	<utilise nom="medias" />
```

- [ ] **Step 3: Écrire la configuration et le bootstrap d’intégration**

Créer `phpunit-integration.xml` :

```xml
<?xml version="1.0" encoding="UTF-8"?>
<phpunit
	bootstrap="tests/integration/bootstrap.php"
	cacheDirectory=".phpunit.cache"
	colors="true"
>
	<testsuites>
		<testsuite name="integration">
			<directory suffix="Test.php">tests/integration</directory>
		</testsuite>
	</testsuites>
</phpunit>
```

Créer `tests/integration/bootstrap.php` :

```php
<?php

declare(strict_types=1);

/**
 * Tests d'intégration sur un site SPIP JETABLE (jamais un site réel : les tests créent et suppriment
 * rubriques, articles, auteurs, messages et documents). Le site est donné par TTS_SITE ; tiptap_spip,
 * forum et medias doivent y être actifs, tiptap_spip étant un lien vers ce dépôt.
 *
 *   TTS_SITE=/src/jetables/v4.4.31 php8.4 vendor/bin/phpunit -c phpunit-integration.xml
 */

$depot = dirname(__DIR__, 2);
require_once $depot . '/vendor/autoload.php';
require_once $depot . '/tests/charger_spip.php';
require_once __DIR__ . '/SiteTestCase.php';

$site = rtrim((string) getenv('TTS_SITE'), '/');
if ($site === '' || !is_dir($site . '/ecrire') && !is_file($site . '/vendor/autoload.php')) {
	fwrite(STDERR, "TTS_SITE : racine d'un site SPIP jetable où tiptap_spip, forum et medias sont actifs\n");
	exit(2);
}
// la session SPIP et les URL dépendent de ces valeurs, absentes en ligne de commande
$_SERVER['REMOTE_ADDR'] ??= '127.0.0.1';
$_SERVER['HTTP_HOST'] ??= 'localhost';
$_SERVER['HTTP_USER_AGENT'] ??= 'tts-integration';
tiptap_spip_charger_spip((string) realpath($site));
// SPIP 5 : _request() et set_request() lisent la requête courante, absente en CLI ; les tests des
// formulaires CVT posent leurs paramètres dans une requête POST empilée ici
if (class_exists('Spip') && method_exists('Spip', 'request') && \Spip::request() === null) {
	\Spip::service('request_stack')->push(\Symfony\Component\HttpFoundation\Request::create('/', 'POST'));
}
// SPIP 5 : inc/session vide $GLOBALS['visiteur_session'] à son premier chargement (essai S02) ;
// le charger avant toute session de test
foreach (['inc/session', 'base/abstract_sql', 'inc/charsets', 'inc/filtres', 'inc/autoriser', 'inc/documents', 'inc/config', 'action/editer_liens', 'public/assembler', 'inc/tiptap_spip_config'] as $fichier) {
	include_spip($fichier);
}
foreach (['tiptap_spip', 'forum', 'medias'] as $plugin) {
	if (!test_plugin_actif($plugin)) {
		fwrite(STDERR, "Plugin inactif sur $site : $plugin\n");
		exit(2);
	}
}
// en CLI, le premier modèle calculé dans un processus échoue (initialisation, essai S03) : amorçage,
// même sur un site sans document
propre('<doc' . max(1, (int) sql_getfetsel('id_document', 'spip_documents', '', '', 'id_document', '1')) . '>');
define('TTS_DEPOT', $depot);
```

- [ ] **Step 4: Écrire la classe de base des tests**

Créer `tests/integration/SiteTestCase.php` :

```php
<?php

declare(strict_types=1);

use PHPUnit\Framework\TestCase;

/**
 * Base des tests d'intégration : fixtures créées dans la base du site jetable et supprimées après
 * chaque test, métas et session posées dans le processus seulement (cache des métas réécrit après
 * chaque test, voir tearDown).
 */
abstract class SiteTestCase extends TestCase {
	private array $crees = ['spip_forum' => [], 'spip_articles' => [], 'spip_rubriques' => [], 'spip_auteurs' => []];
	private array $documents = [];
	private array $temporaires = [];
	private array $metas = [];

	protected function setUp(): void {
		$this->meta('tiptap_spip', serialize(['public' => 'oui']));
		$this->meta('formats_documents_forum', 'jpg,png,gif,pdf');
		$this->meta('creer_htaccess', null);
		$this->deconnecter();
	}

	protected function tearDown(): void {
		foreach ($this->documents as $id) {
			$fichier = (string) sql_getfetsel('fichier', 'spip_documents', 'id_document=' . $id);
			sql_delete('spip_documents_liens', 'id_document=' . $id);
			sql_delete('spip_documents', 'id_document=' . $id);
			if ($fichier !== '') {
				@unlink(get_spip_doc($fichier));
				$base = pathinfo($fichier, PATHINFO_FILENAME);
				foreach (array_merge(glob(_DIR_VAR . 'cache-vignettes/' . $base . '-*') ?: [], glob(_DIR_VAR . 'cache-vignettes/*/' . $base . '-*') ?: []) as $vignette) {
					@unlink($vignette);
				}
			}
		}
		foreach ($this->crees['spip_forum'] as $id) {
			sql_delete('spip_documents_liens', ["objet='forum'", 'id_objet=' . $id]);
			sql_delete('spip_forum', 'id_forum=' . $id);
		}
		foreach ($this->crees['spip_articles'] as $id) {
			sql_delete('spip_articles', 'id_article=' . $id);
		}
		foreach ($this->crees['spip_rubriques'] as $id) {
			sql_delete('spip_rubriques', 'id_rubrique=' . $id);
		}
		foreach ($this->crees['spip_auteurs'] as $id) {
			sql_delete('spip_documents_liens', ["objet='forum'", 'id_objet=' . (-$id)]);
			sql_delete('spip_auteurs', 'id_auteur=' . $id);
			// fichiers de test seulement : en production, un verrou n'est jamais supprimé
			@unlink(_DIR_TMP . 'tiptap_spip_forum/envois-' . $id . '.json');
			@unlink(_DIR_TMP . 'tiptap_spip_forum/auteur-' . $id . '.lock');
		}
		foreach ($this->temporaires as $chemin) {
			@unlink($chemin);
		}
		foreach ($this->metas as $cle => $valeur) {
			if ($valeur === null) {
				unset($GLOBALS['meta'][$cle]);
			} else {
				$GLOBALS['meta'][$cle] = $valeur;
			}
		}
		$this->metas = [];
		// SPIP 5 réécrit le cache des métas avec toutes celles du processus à chaque ecrire_meta() :
		// une écriture pendant le test y aurait laissé les valeurs posées ici ; réécrit avec les
		// valeurs restaurées (SPIP 4.4 ne fait que dater le cache)
		include_spip('inc/meta');
		ecrire_meta('tts_integration_temoin', '1');
		effacer_meta('tts_integration_temoin');
		$this->deconnecter();
	}

	protected function meta(string $cle, ?string $valeur): void {
		if (!array_key_exists($cle, $this->metas)) {
			$this->metas[$cle] = $GLOBALS['meta'][$cle] ?? null;
		}
		if ($valeur === null) {
			unset($GLOBALS['meta'][$cle]);
		} else {
			$GLOBALS['meta'][$cle] = $valeur;
		}
	}

	protected function article(string $accepter = 'pos'): int {
		$date = date('Y-m-d H:i:s', time() - 60);
		$rubrique = (int) sql_insertq('spip_rubriques', ['titre' => 'TTS forum', 'statut' => 'publie', 'date' => $date, 'lang' => 'fr']);
		sql_updateq('spip_rubriques', ['id_secteur' => $rubrique], 'id_rubrique=' . $rubrique);
		$this->crees['spip_rubriques'][] = $rubrique;
		$article = (int) sql_insertq('spip_articles', ['titre' => 'TTS forum', 'id_rubrique' => $rubrique, 'id_secteur' => $rubrique, 'statut' => 'publie', 'date' => $date, 'lang' => 'fr', 'accepter_forum' => $accepter]);
		$this->crees['spip_articles'][] = $article;
		return $article;
	}

	protected function membre(): int {
		$id = (int) sql_insertq('spip_auteurs', ['nom' => 'TTS membre', 'statut' => '6forum', 'login' => 'tts-' . bin2hex(random_bytes(4))]);
		$this->crees['spip_auteurs'][] = $id;
		return $id;
	}

	protected function connecter(int $id_auteur): void {
		$GLOBALS['visiteur_session'] = ['id_auteur' => $id_auteur, 'statut' => '6forum', 'nom' => 'TTS membre'];
	}

	protected function deconnecter(): void {
		$GLOBALS['visiteur_session'] = [];
	}

	protected function image(int $largeur = 8, int $hauteur = 8, string $format = 'png'): string {
		$chemin = tempnam(sys_get_temp_dir(), 'tts');
		$this->temporaires[] = $chemin;
		$im = imagecreatetruecolor($largeur, $hauteur);
		imagefilledrectangle($im, 0, 0, $largeur - 1, $hauteur - 1, imagecolorallocate($im, random_int(0, 255), random_int(0, 255), random_int(0, 255)));
		match ($format) {
			'jpg' => imagejpeg($im, $chemin),
			'gif' => imagegif($im, $chemin),
			default => imagepng($im, $chemin),
		};
		return $chemin;
	}

	protected function fichier(string $chemin, string $nom): array {
		return ['name' => $nom, 'tmp_name' => $chemin, 'error' => UPLOAD_ERR_OK, 'size' => filesize($chemin), 'type' => ''];
	}

	protected function message(int $id_article, int $id_auteur, string $texte, string $statut = 'publie', array $champs = []): int {
		$id = (int) sql_insertq('spip_forum', $champs + ['titre' => 'TTS', 'texte' => $texte, 'objet' => 'article', 'id_objet' => $id_article, 'statut' => $statut, 'id_auteur' => $id_auteur, 'date_heure' => date('Y-m-d H:i:s')]);
		$this->crees['spip_forum'][] = $id;
		return $id;
	}

	protected function suivre(int $id_document): void {
		$this->documents[] = $id_document;
	}

	protected function liens(int $id_document): array {
		$liens = array_map(
			static fn (array $l) => $l['objet'] . ':' . $l['id_objet'],
			sql_allfetsel('objet, id_objet', 'spip_documents_liens', 'id_document=' . $id_document)
		);
		sort($liens);
		return $liens;
	}
}
```

- [ ] **Step 5: Écrire le test du harnais**

Créer `tests/integration/HarnaisTest.php` :

```php
<?php

declare(strict_types=1);

final class HarnaisTest extends SiteTestCase {
	public function testSiteChargeEtFixturesNettoyees(): void {
		$article = $this->article();
		$membre = $this->membre();
		$id = $this->message($article, $membre, 'Bonjour');
		$this->assertSame('Bonjour', sql_getfetsel('texte', 'spip_forum', 'id_forum=' . $id));
		$this->assertSame('oui', tiptap_spip_config()['public']);
		$this->assertSame(TTS_DEPOT, realpath(_DIR_PLUGIN_TIPTAP_SPIP));
	}

	public function testMetasDuProcessusAbsentesDuCacheApresLeTest(): void {
		// SPIP 5 réécrit le cache des métas avec toutes celles du processus à chaque ecrire_meta()
		include_spip('inc/meta');
		$this->meta('tts_harnais_fuite', 'processus');
		ecrire_meta('tts_harnais_temoin', '1');
		try {
			$this->tearDown();
			foreach (array_filter([_DIR_TMP . 'cache/config/spip.config.store.meta.php', defined('_FILE_META') ? _FILE_META : '']) as $cache) {
				if (is_file($cache)) {
					$this->assertStringNotContainsString('tts_harnais_fuite', (string) file_get_contents($cache), $cache);
				}
			}
		} finally {
			effacer_meta('tts_harnais_temoin');
			$this->setUp();
		}
	}
}
```

- [ ] **Step 6: Ajouter le script Composer**

Dans `composer.json`, ajouter dans `scripts` :

```json
		"tests-integration": "vendor/bin/phpunit --colors -c phpunit-integration.xml"
```

(la ligne `tests-unit` existante prend une virgule finale).

- [ ] **Step 7: Recalculer les plugins actifs des deux sites et lancer le harnais**

```bash
cd /src/tiptap-spip
for s in /src/jetables/v4.4.23 /src/jetables/v4.4.31 /src/jetables/v5.0-dev; do
	SPIP_ROOT=$s php8.4 tests/e2e/site.php activer tiptap_spip forum medias
	TTS_SITE=$s php8.4 vendor/bin/phpunit -c phpunit-integration.xml
done
```

Expected: trois fois `OK (1 test, 3 assertions)`. Si `_DIR_PLUGIN_TIPTAP_SPIP` ne pointe pas vers
le dépôt, ou si un plugin est inactif, **s’arrêter** : le site n’est pas dans l’état attendu.

- [ ] **Step 8: Vérifier l’ordre des plugins (SPIP 5)**

```bash
cd /src/jetables/v5.0-dev && php8.4 -r 'require "vendor/autoload.php"; $p = include "var/state/plugins.php"; print_r($p["paths"]);'
```

`var/state/plugins.php` rend `signature` et `paths` : l’ordre de chargement est celui de `paths`.
Expected : `plugins-dist/spip/forum/` **avant** `plugins/tiptap_spip/` (constaté le 28 novembre
2026). Sinon noter le constat pour la Task 3, dont
le test « traitements réécrits » le vérifie de toute façon.

- [ ] **Step 9: Lancer les tests unitaires existants**

```bash
cd /src/tiptap-spip && php8.4 vendor/bin/phpunit --testsuite unit
```

Expected: `OK`, même nombre de tests qu’avant.

- [ ] **Step 10: Commit**

```bash
git add paquet.xml composer.json phpunit-integration.xml tests/integration/bootstrap.php tests/integration/SiteTestCase.php tests/integration/HarnaisTest.php
git commit -m "Relever la compatibilité à SPIP 4.4.23 et ajouter les tests d'intégration sur site jetable"
```

---

### Task 2: Reconnaissance commune des modèles de document (Q05)

**Files:**
- Create: `inc/tiptap_spip_forum_modeles.php`
- Test: `tests/integration/ReconnaissanceTest.php`

**Interfaces:**
- Produces (fichier `inc/tiptap_spip_forum_modeles.php`) :
  - `const TIPTAP_SPIP_FORUM_MODELES = ['doc', 'img', 'emb'];`
  - `tiptap_spip_forum_designe(array $occurrence): ?int` — occurrence du collecteur
    (`type`, `id`, `params`) → document désigné, ou `null`.
  - `tiptap_spip_forum_documents(string $texte): int[]` — documents désignés, ordre d’apparition,
    sans doublon.
  - `tiptap_spip_forum_neutraliser(string $texte, array $permis): string` — `<` + U+200B devant
    toute occurrence `doc`/`img`/`emb` qui ne désigne pas un document de `$permis` (entiers).
  - `tiptap_spip_forum_modele_seul(string $modele): ?int` — document désigné si `$modele` est
    exactement une occurrence (`raw` égal au texte entier), `null` sinon.

- [ ] **Step 1: Écrire le test en échec**

Créer `tests/integration/ReconnaissanceTest.php`. Les cas sont ceux de la phase `q05` de
`docs/superpowers/experiments/2026-11-27-forum-s02/essai.php`, avec les résultats « Reconnus » de
`RESULTATS.md` (section Q05) ; `A` = 11 (document permis), `B` = 33 (document étranger), `D5` = 55.

```php
<?php

declare(strict_types=1);

use PHPUnit\Framework\Attributes\DataProvider;

final class ReconnaissanceTest extends SiteTestCase {
	protected function setUp(): void {
		parent::setUp();
		include_spip('inc/tiptap_spip_forum_modeles');
	}

	public static function cas(): array {
		$a = 11;
		$b = 33;
		return [
			'simple' => ["<doc$a> <doc$b>", [$a, $b]],
			'majuscules' => ["<DOC$a> <Img$b>", [$a, $b]],
			'espace' => ["<doc $a> <doc $b>", [$a, $b]],
			'tabulation_retour' => ["<img\t$a> <emb\n$b>", [$a, $b]],
			'nbsp' => ["<doc\u{a0}$b>", []],
			'zwsp' => ["<doc\u{200b}$b> <\u{200b}doc$b>", []],
			'cadre_permis' => ["<cadre><doc$a></cadre>", [$a]],
			'jointure_html' => ["<do<html></html>c$b>", []],
			'jointure_code' => ["<doc<code></code>$b>", []],
			'titre_document' => ['<doc55|legende>', [55]],
			'zero_initial' => ["<doc0$b>", [$b]],
			'parametres' => ["<doc$a|left|lien=https://example.org> <doc$b|center>", [$a, $b]],
			'autofermant' => ["<doc$b />", [$b]],
			'id_en_parametre' => ["<doc$a|id_document=$b>", []],
			'id_en_parametre_seul' => ["<doc|id_document=$b>", []],
			'id_en_parametre_court' => ["<doc$a|id=$b>", []],
			'id_majuscule' => ["<doc$a| ID =$b>", []],
			// « < » dans les paramètres : l'occurrence ne désigne rien
			'modele_dans_parametre' => ["<doc$a|<doc$b>>", []],
			'modele_dans_titre' => ["<doc$a|legende|titre=<article1>>", []],
			'html_dans_parametre' => ["<doc$a|titre=<b>x</b>>", []],
			'lien_autour' => ["[<doc$b>->https://example.org]", [$b]],
			'lien_vers_document' => ["[voir->doc$b]", []],
			'note' => ["Texte[[note <doc$b>]]", [$b]],
			'multi' => ["<multi>[fr]<doc$b>[en]x</multi>", [$b]],
			'quote' => ["<quote><doc$b></quote>", [$b]],
			'gras' => ["{{<doc$b>}}", [$b]],
			'code' => ["<code><doc$b></code>", [$b]],
			'code_attribut' => ["<code class=\"php\"><doc$b></code>", [$b]],
			'code_non_ferme' => ["<code><doc$b>", [$b]],
			'cadre' => ["<cadre><doc$b></cadre>", [$b]],
			'html' => ["<html><doc$b></html>", [$b]],
			'pre' => ["<pre><doc$b></pre>", [$b]],
			'script' => ["<script><doc$b></script>", [$b]],
			'backticks' => ["`<doc$b>`", [$b]],
			'entite' => ["&lt;doc$b>", []],
			'double_chevron' => ["<<doc$b>>", [$b]],
			'autre_modele' => ["<article$b> <docx$b>", []],
			'doublon' => ["<doc$a> <img$a>", [$a]],
			'long' => [str_repeat('x', 8100) . " <doc$b> <doc$a>", [$b, $a]],
		];
	}

	#[DataProvider('cas')]
	public function testDocumentsDesignes(string $texte, array $attendus): void {
		$this->assertSame($attendus, tiptap_spip_forum_documents($texte));
	}

	#[DataProvider('cas')]
	public function testNeutralisationCoherenteAvecLaReconnaissance(string $texte, array $attendus): void {
		// rien de permis : plus aucun document désigné ; tout permis : mêmes documents, et texte
		// inchangé sauf les occurrences qui ne désignent rien (paramètre id, « < » dans les
		// paramètres), toujours neutralisées
		$this->assertSame([], tiptap_spip_forum_documents(tiptap_spip_forum_neutraliser($texte, [])));
		$neutralise = tiptap_spip_forum_neutraliser($texte, $attendus);
		$this->assertSame($attendus, tiptap_spip_forum_documents($neutralise));
		if (in_array($this->dataName(), ['id_en_parametre', 'id_en_parametre_seul', 'id_en_parametre_court', 'id_majuscule', 'modele_dans_parametre', 'modele_dans_titre', 'html_dans_parametre'], true)) {
			$this->assertNotSame($texte, $neutralise);
		} else {
			$this->assertSame($texte, $neutralise);
		}
	}

	public function testNeutralisationDesModelesImbriques(): void {
		// neutraliser l'occurrence extérieure ne doit pas découvrir l'intérieure
		$this->assertSame("<\u{200b}doc11|<\u{200b}doc33>>", tiptap_spip_forum_neutraliser('<doc11|<doc33>>', []));
		$this->assertSame("<\u{200b}doc11|<doc22>>", tiptap_spip_forum_neutraliser('<doc11|<doc22>>', [22]));
		$this->assertSame([], tiptap_spip_forum_documents(tiptap_spip_forum_neutraliser('<doc1|<doc2|<doc3>>>', [])));
	}

	public function testNeutralisationBorneeDesImbricationsProfondes(): void {
		// 2 048 niveaux en 16 Kio : un passage par niveau prenait près d'une minute
		$texte = str_repeat('<doc11|', 2048) . '<doc33>' . str_repeat('>', 2048);
		$debut = microtime(true);
		$neutralise = tiptap_spip_forum_neutraliser($texte, [33]);
		$this->assertLessThan(2.0, microtime(true) - $debut);
		$this->assertSame([], tiptap_spip_forum_documents($neutralise));
		$this->assertSame(2049, substr_count($neutralise, "<\u{200b}"));
		// au-delà des passages, un document permis est neutralisé lui aussi
		$this->assertSame("<\u{200b}doc22> <\u{200b}doc1|<\u{200b}doc2|<\u{200b}doc3|<\u{200b}doc4>>>>", tiptap_spip_forum_neutraliser('<doc22> <doc1|<doc2|<doc3|<doc4>>>>', [22]));
	}

	public function testNeutralisationParMarque(): void {
		$this->assertSame("<doc11> <\u{200b}doc33|center>", tiptap_spip_forum_neutraliser('<doc11> <doc33|center>', [11]));
		$this->assertSame("<\u{200b}doc11|id=11>", tiptap_spip_forum_neutraliser('<doc11|id=11>', [11]));
		$this->assertSame('<article3>', tiptap_spip_forum_neutraliser('<article3>', []));
	}

	public function testModeleSeul(): void {
		$this->assertSame(12, tiptap_spip_forum_modele_seul('<doc12>'));
		$this->assertSame(12, tiptap_spip_forum_modele_seul('<img12|left>'));
		$this->assertNull(tiptap_spip_forum_modele_seul('<doc12> '));
		$this->assertNull(tiptap_spip_forum_modele_seul('<doc12><doc13>'));
		$this->assertNull(tiptap_spip_forum_modele_seul('<doc12|id=13>'));
		$this->assertNull(tiptap_spip_forum_modele_seul('<article12>'));
		$this->assertNull(tiptap_spip_forum_modele_seul('x<doc12>'));
	}
}
```

- [ ] **Step 2: Lancer le test et vérifier l’échec**

```bash
TTS_SITE=/src/jetables/v4.4.31 php8.4 vendor/bin/phpunit -c phpunit-integration.xml --filter ReconnaissanceTest
```

Expected: erreurs `Call to undefined function tiptap_spip_forum_documents()`.

- [ ] **Step 3: Écrire la reconnaissance commune**

Créer `inc/tiptap_spip_forum_modeles.php` (désignation et neutralisation reprises du prototype
`tts_s02_designe()` / `tts_s02_filtrer()` d’`options.php`, validé par Q05) :

```php
<?php

/**
 * Reconnaissance commune des modèles de document d'un texte de forum (spec dépôt en forum, Q05) :
 * l'aperçu, le rattachement et le rendu reconnaissent les mêmes raccourcis, ceux que le collecteur de
 * SPIP trouve dans le texte brut. Rien n'est masqué avant lecture : propre(), typo() et les plugins ne
 * protègent pas les mêmes blocs, et un raccourci cité en code compte comme les autres.
 */

if (!defined('_ECRIRE_INC_VERSION')) {
	return;
}

/** Modèles qui affichent un document. */
const TIPTAP_SPIP_FORUM_MODELES = ['doc', 'img', 'emb'];

/** Passages de neutralisation avant le marquage de tous les modèles de document. */
const TIPTAP_SPIP_FORUM_PASSAGES = 3;

/**
 * Document désigné par une occurrence du collecteur, ou null : autre modèle, identifiant non
 * numérique, paramètre id / id_… (inclure_modele() les fusionne après l'identifiant :
 * <doc1|id=3> affiche le document 3), ou « < » dans les paramètres. Clé lue comme
 * creer_contexte_de_modele(), sans la casse.
 *
 * @param array{type: string, id: mixed, params: mixed} $occurrence
 */
function tiptap_spip_forum_designe(array $occurrence): ?int {
	if (!in_array(strtolower((string) $occurrence['type']), TIPTAP_SPIP_FORUM_MODELES, true) || !ctype_digit((string) $occurrence['id'])) {
		return null;
	}
	if (str_contains((string) ($occurrence['params'] ?? ''), '<')) {
		return null;
	}
	foreach (explode('|', (string) ($occurrence['params'] ?? '')) as $parametre) {
		$cle = strtolower(trim(explode('=', $parametre, 2)[0]));
		if ($cle === 'id' || str_starts_with($cle, 'id_')) {
			return null;
		}
	}
	return (int) $occurrence['id'];
}

/**
 * Documents désignés par un texte, dans l'ordre, sans doublon.
 *
 * @return int[]
 */
function tiptap_spip_forum_documents(string $texte): array {
	// test rapide plus large que le collecteur : il évite le calcul, le collecteur décide
	if ($texte === '' || !preg_match('/<(?:doc|img|emb)/i', $texte)) {
		return [];
	}
	$ids = [];
	foreach ((new \Spip\Texte\Collecteur\Modeles())->collecter($texte) as $occurrence) {
		if (($id = tiptap_spip_forum_designe($occurrence)) !== null) {
			$ids[] = $id;
		}
	}
	return array_values(array_unique($ids));
}

/**
 * Neutralise les occurrences doc, img et emb qui ne désignent pas un document de $permis : « < »
 * suivi de U+200B n'est plus un modèle, y compris dans un bloc de code (technique de
 * neutraliser_modeles_publics(), SPIP 4.4.23) ; tiptap_spip_forum_nettoyer() rend la marque en
 * « &lt; » après le traitement.
 *
 * @param int[] $permis
 */
function tiptap_spip_forum_neutraliser(string $texte, array $permis): string {
	if ($texte === '' || !preg_match('/<(?:doc|img|emb)/i', $texte)) {
		return $texte;
	}
	$collecteur = new \Spip\Texte\Collecteur\Modeles();
	$marquer = static function (string $brut, array $occurrence) use ($permis): ?string {
		if (!in_array(strtolower((string) $occurrence['type']), TIPTAP_SPIP_FORUM_MODELES, true)) {
			return null;
		}
		$id = tiptap_spip_forum_designe($occurrence);
		return $id !== null && in_array($id, $permis, true) ? null : "<\u{200b}" . substr($brut, 1);
	};
	// neutraliser <doc1|<doc2>> découvre <doc2> : on répète, mais chaque passage relit tout le texte
	// et n'en découvre qu'un niveau ; au-delà de quelques niveaux, tout « < » suivi de doc, img ou emb
	// est marqué, en temps linéaire (aucun modèle de document ne subsiste, même permis)
	for ($passage = 0; $passage < TIPTAP_SPIP_FORUM_PASSAGES; $passage++) {
		$avant = $texte;
		$texte = $collecteur->remplacer($texte, $marquer);
		if ($texte === $avant) {
			return $texte;
		}
	}
	return preg_replace('/<(?=doc|img|emb)/i', "<\u{200b}", $texte);
}

/** Document désigné si $modele est exactement une occurrence de modèle de document, sinon null. */
function tiptap_spip_forum_modele_seul(string $modele): ?int {
	$occurrences = (new \Spip\Texte\Collecteur\Modeles())->collecter($modele);
	if (count($occurrences) !== 1) {
		return null;
	}
	$occurrence = reset($occurrences);
	return ($occurrence['raw'] ?? null) === $modele ? tiptap_spip_forum_designe($occurrence) : null;
}
```

- [ ] **Step 4: Lancer le test sur les deux sites**

```bash
for s in /src/jetables/v4.4.23 /src/jetables/v4.4.31 /src/jetables/v5.0-dev; do TTS_SITE=$s php8.4 vendor/bin/phpunit -c phpunit-integration.xml --filter ReconnaissanceTest; done
```

Expected: `OK` trois fois. Un écart sur un cas (par exemple `autofermant` ou `double_chevron`) est
une différence du collecteur entre versions : **ne pas ajuster l’attendu** sans comparer avec
`RESULTATS.md`, qui a été obtenu sur les trois versions ; signaler l’écart.

- [ ] **Step 5: Commit**

```bash
git add inc/tiptap_spip_forum_modeles.php tests/integration/ReconnaissanceTest.php
git commit -m "Reconnaître les modèles de document d'un texte de forum avec le collecteur de SPIP"
```

---

### Task 3: Filtre au rendu et garde à l’inclusion

**Files:**
- Create: `inc/tiptap_spip_forum_rendu.php`
- Modify: `tiptap_spip_pipelines.php`
- Modify: `tiptap_spip_fonctions.php` (chargement)
- Modify: `paquet.xml` (pipelines)
- Test: `tests/integration/RenduTest.php`

**Interfaces:**
- Consumes: `tiptap_spip_forum_neutraliser()`, `TIPTAP_SPIP_FORUM_MODELES` (Task 2).
- Produces (fichier `inc/tiptap_spip_forum_rendu.php`) :
  - `tiptap_spip_forum_lies(string $objet, int $id_objet): int[]` — documents liés.
  - `tiptap_spip_forum_en_attente_ids(int $id_auteur): int[]` — documents dont la **seule** liaison
    est `forum` / `-id_auteur`.
  - `tiptap_spip_forum_traitement(string $traitement): string` — traitement réécrit, idempotent.
  - `tiptap_spip_forum_filtrer($texte, ?array $ligne)`, `tiptap_spip_forum_nettoyer($html)` —
    fonctions appelées par les traitements.
  - `tiptap_spip_forum_permis(): int[]` — documents permis pour le champ en cours.
  - `tiptap_spip_forum_garder(array $flux): array` — corps du pipeline `recuperer_fond`.
- Produces (fichier `tiptap_spip_pipelines.php`) : `tiptap_spip_declarer_tables_interfaces`,
  `tiptap_spip_pre_boucle`, `tiptap_spip_modeles_publics_autorises`, `tiptap_spip_recuperer_fond`.

- [ ] **Step 1: Écrire le test en échec**

Créer `tests/integration/RenduTest.php` :

```php
<?php

declare(strict_types=1);

/**
 * Rendu des messages de forum (spec dépôt en forum, « Rendu public ») : squelette temporaire à la
 * racine du site, comme l'essai S02. A : document lié au message ; B : document de l'article seul ;
 * P : document en attente du membre ; Q : document en attente d'un autre membre.
 */
final class RenduTest extends SiteTestCase {
	private string $fond = '';
	private array $d = [];
	private int $article = 0;
	private int $membre = 0;

	protected function setUp(): void {
		parent::setUp();
		$this->article = $this->article();
		$this->membre = $this->membre();
		$autre = $this->membre();
		foreach (['A' => ['article', $this->article], 'B' => ['article', $this->article], 'P' => ['forum', -$this->membre], 'Q' => ['forum', -$autre]] as $nom => [$objet, $id]) {
			$this->d[$nom] = $this->document($objet, $id, "tts-rendu-$nom");
		}
		$this->fond = 'tts_rendu_' . bin2hex(random_bytes(4));
		file_put_contents(_DIR_RACINE . $this->fond . '.html', '#CACHE{0}<BOUCLE_m(FORUMS){id_forum}{statut==.*}>@@TITRE@@#TITRE@@TEXTE@@#TEXTE@@NOTES@@#NOTES@@NOM_SITE@@#NOM_SITE@@FIN@@</BOUCLE_m>');
	}

	protected function tearDown(): void {
		@unlink(_DIR_RACINE . $this->fond . '.html');
		parent::tearDown();
	}

	/** Image créée par Médias et liée à $objet / $id (sans passer par le service). */
	private function document(string $objet, int $id, string $nom): int {
		$ajouter = charger_fonction('ajouter_documents', 'action');
		autoriser_exception('joindredocument', $objet, $id);
		$r = $ajouter('new', [['tmp_name' => $this->image(), 'name' => "$nom.png", 'titrer' => false]], $objet, $id, 'document');
		autoriser_exception('joindredocument', $objet, $id, false);
		$doc = (int) reset($r);
		$this->assertGreaterThan(0, $doc, 'document créé par Médias');
		$this->suivre($doc);
		return $doc;
	}

	private function fichierDe(string $nom): string {
		return basename((string) sql_getfetsel('fichier', 'spip_documents', 'id_document=' . $this->d[$nom]));
	}

	/** Documents affichés par champ du message rendu. */
	private function rendre(int $id_forum): array {
		$html = recuperer_fond($this->fond, ['id_forum' => $id_forum]);
		preg_match_all('/@@([A-Z_]+)@@(.*?)(?=@@[A-Z_]+@@)/s', $html, $m, PREG_SET_ORDER);
		$r = [];
		foreach ($m as [, $champ, $contenu]) {
			$this->assertStringNotContainsString("\u{200b}", $contenu, "marque résiduelle dans $champ");
			$r[$champ] = array_keys(array_filter(['A' => 0, 'B' => 0, 'P' => 0, 'Q' => 0], fn ($v, $nom) => str_contains($contenu, $this->fichierDe($nom)), ARRAY_FILTER_USE_BOTH));
		}
		return $r;
	}

	private function lierAuMessage(int $id_forum, string $nom): void {
		sql_insertq('spip_documents_liens', ['id_document' => $this->d[$nom], 'objet' => 'forum', 'id_objet' => $id_forum, 'vu' => 'oui']);
	}

	public function testTraitementsDesForumsReecrits(): void {
		include_spip('public/interfaces');
		foreach (['TEXTE', 'TITRE', 'NOTES', 'NOM_SITE'] as $champ) {
			$t = (string) ($GLOBALS['table_des_traitements'][$champ]['forums'] ?? '');
			$this->assertStringStartsWith('tiptap_spip_forum_nettoyer(', $t, $champ);
			$this->assertStringContainsString('tiptap_spip_forum_filtrer(interdit_html(%s)', $t, $champ);
			$this->assertSame($t, tiptap_spip_forum_traitement($t), "$champ : réécriture idempotente");
		}
	}

	public function testMessageAfficheSeulementSesDocuments(): void {
		$texte = "<doc{$this->d['A']}> <doc{$this->d['B']}> <doc{$this->d['P']}> <doc{$this->d['Q']}>";
		$id = $this->message($this->article, $this->membre, $texte, 'publie', ['titre' => $texte, 'nom_site' => $texte]);
		$this->lierAuMessage($id, 'A');
		foreach ([[], ['id_auteur' => $this->membre, 'statut' => '6forum']] as $session) {
			$GLOBALS['visiteur_session'] = $session;
			$r = $this->rendre($id);
			$this->assertSame(['A'], $r['TEXTE']);
			$this->assertSame(['A'], $r['TITRE']);
			$this->assertSame(['A'], $r['NOM_SITE']);
		}
		$this->assertSame($texte, sql_getfetsel('texte', 'spip_forum', 'id_forum=' . $id), 'texte enregistré inchangé');
	}

	public function testRaccourciNonPermisAfficheTelQuel(): void {
		$b = $this->d['B'];
		$id = $this->message($this->article, $this->membre, "x <doc$b|center> y <code><doc$b></code>");
		$html = recuperer_fond($this->fond, ['id_forum' => $id]);
		// raccourci affiché tel qu'écrit, paramètres compris (« > » peut rester tel quel)
		$this->assertMatchesRegularExpression('/&lt;doc' . $b . '\|center(&gt;|>)/', $html);
		$this->assertStringNotContainsString($this->fichierDe('B'), $html);
	}

	public function testNotes(): void {
		$id = $this->message($this->article, $this->membre, "Texte[[note <doc{$this->d['B']}> <doc{$this->d['A']}>]]");
		$this->lierAuMessage($id, 'A');
		$r = $this->rendre($id);
		$this->assertSame(['A'], array_values(array_unique(array_merge($r['TEXTE'], $r['NOTES']))));
	}

	public function testGardeBlocsVidesEtParametreId(): void {
		$b = $this->d['B'];
		$a = $this->d['A'];
		foreach (["<do<html></html>c$b>", "<doc<code></code>$b>", "<doc$a|id=$b>", "<doc$a|id_document=$b>", "<doc|id_document=$b>", "<cadre><doc$b></cadre>"] as $texte) {
			$id = $this->message($this->article, $this->membre, $texte, 'publie', ['titre' => $texte]);
			$this->lierAuMessage($id, 'A');
			$r = $this->rendre($id);
			$this->assertNotContains('B', $r['TEXTE'], $texte);
			$this->assertNotContains('B', $r['TITRE'], $texte);
		}
	}

	public function testGardeSeuleSansFiltre(): void {
		// garde au calcul des modèles : un document non permis n'est jamais calculé, même si le
		// filtre sur le texte le laissait passer
		$GLOBALS['tiptap_spip_forum_gardes'] = [['ligne' => ['id_forum' => 0], 'session' => 0, 'permis' => []]];
		try {
			$flux = tiptap_spip_forum_garder(['args' => ['fond' => 'modeles/doc', 'contexte' => ['id' => (string) $this->d['B']]], 'data' => ['texte' => '<img src="x">']]);
			$this->assertSame('&lt;doc' . $this->d['B'] . '&gt;', $flux['data']['texte']);
			$flux = tiptap_spip_forum_garder(['args' => ['fond' => 'modeles/image', 'contexte' => ['id_document' => (string) $this->d['B']]], 'data' => ['texte' => '<img src="x">']]);
			$this->assertSame('&lt;doc' . $this->d['B'] . '&gt;', $flux['data']['texte']);
			// tout autre modèle, à toute profondeur : seulement s'il est autorisé par SPIP dans un forum
			$flux = tiptap_spip_forum_garder(['args' => ['fond' => 'modeles/article', 'contexte' => ['id' => '1']], 'data' => ['texte' => 'x']]);
			$this->assertSame('&lt;article&gt;', $flux['data']['texte'], 'modèle non autorisé dans les forums');
			$flux = tiptap_spip_forum_garder(['args' => ['fond' => 'modeles/article_mots', 'contexte' => ['id' => '1']], 'data' => ['texte' => 'x']]);
			$this->assertSame('&lt;article_mots&gt;', $flux['data']['texte'], 'sous-type d’un modèle non autorisé');
			$flux = tiptap_spip_forum_garder(['args' => ['fond' => 'inclure/entete', 'contexte' => []], 'data' => ['texte' => 'x']]);
			$this->assertSame('x', $flux['data']['texte'], 'squelette hors modeles/ non concerné');
		} finally {
			$GLOBALS['tiptap_spip_forum_gardes'] = [];
		}
		$flux = tiptap_spip_forum_garder(['args' => ['fond' => 'modeles/doc', 'contexte' => ['id' => (string) $this->d['B']]], 'data' => ['texte' => 'x']]);
		$this->assertSame('x', $flux['data']['texte'], 'hors traitement de forum : rien');
	}

	public function testModeleNonAutoriseJamaisCalcule(): void {
		// aucun modèle non autorisé n'est calculé, à toute profondeur
		$dossier = _DIR_RACINE . 'squelettes-dist/modeles';
		$nom = 'tts_sonde_' . strtr(bin2hex(random_bytes(4)), '0123456789', 'abcdefghij');
		file_put_contents("$dossier/$nom.html", 'MARQUEUR_MODELE_ARBITRAIRE');
		try {
			$this->assertNotFalse(trouve_modele($nom), 'modèle témoin trouvé par SPIP');
			$a = $this->d['A'];
			foreach (["<doc$a|legende|titre=<{$nom}1>>", "<doc$a|titre=<{$nom}1>>", "<{$nom}1>"] as $texte) {
				$id = $this->message($this->article, $this->membre, $texte, 'publie', ['titre' => $texte]);
				$this->lierAuMessage($id, 'A');
				$html = recuperer_fond($this->fond, ['id_forum' => $id]);
				$this->assertStringNotContainsString('MARQUEUR_MODELE_ARBITRAIRE', $html, $texte);
			}
			// garde seule (filtre contourné) : le modèle témoin n'est pas calculé dans un traitement
			$GLOBALS['tiptap_spip_forum_gardes'] = [['ligne' => ['id_forum' => 0], 'session' => 0, 'permis' => []]];
			try {
				$this->assertStringNotContainsString('MARQUEUR_MODELE_ARBITRAIRE', propre("<{$nom}1>"));
			} finally {
				$GLOBALS['tiptap_spip_forum_gardes'] = [];
			}
		} finally {
			@unlink("$dossier/$nom.html");
		}
	}

	public function testDocumentPermisDontLeTitreContientUnRaccourci(): void {
		sql_updateq('spip_documents', ['titre' => '<doc' . $this->d['B'] . '>', 'descriptif' => '<doc' . $this->d['B'] . '>'], 'id_document=' . $this->d['A']);
		$id = $this->message($this->article, $this->membre, '<doc' . $this->d['A'] . '|legende>');
		$this->lierAuMessage($id, 'A');
		$this->assertSame(['A'], $this->rendre($id)['TEXTE']);
	}

	public function testPrevisualisationNative(): void {
		include_spip('formulaires/forum');
		$texte = "<doc{$this->d['P']}> <doc{$this->d['Q']}> <doc{$this->d['B']}>";
		$this->connecter($this->membre);
		$html = inclure_previsu($texte, 'Titre', '', '', [], [], 'article', $this->article, 0);
		$this->assertStringContainsString($this->fichierDe('P'), $html);
		$this->assertStringNotContainsString($this->fichierDe('Q'), $html);
		$this->assertStringNotContainsString($this->fichierDe('B'), $html);
		$this->deconnecter();
		$html = inclure_previsu($texte, 'Titre', '', '', [], [], 'article', $this->article, 0);
		$this->assertStringNotContainsString($this->fichierDe('P'), $html, 'anonyme : rien');
	}
}
```

- [ ] **Step 2: Lancer le test et vérifier l’échec**

```bash
TTS_SITE=/src/jetables/v4.4.31 php8.4 vendor/bin/phpunit -c phpunit-integration.xml --filter RenduTest
```

Expected: échecs (traitements non réécrits, `tiptap_spip_forum_traitement` indéfinie, documents
B, P, Q rendus).

- [ ] **Step 3: Écrire le module de rendu**

Créer `inc/tiptap_spip_forum_rendu.php` (filtre, garde et nettoyage du prototype S02/Q05,
`options.php`) :

```php
<?php

/**
 * Rendu des modèles de document dans les forums (spec dépôt en forum, « Rendu public ») : doc, img
 * et emb sont autorisés dans le contexte forum, mais seuls s'affichent les documents liés au message
 * et, dans la prévisualisation native, ceux en attente du membre en session.
 *
 * Deux protections : un filtre, placé autour de interdit_html() dans chaque traitement de la table
 * forums, neutralise les raccourcis non permis avant propre() ou typo() ; une garde dans
 * recuperer_fond contrôle tout modèle calculé pendant ce traitement, à toute profondeur (bloc vide
 * qui recolle un raccourci, titre de document qui en contient un). C'est la garde qui
 * garantit la règle ; le filtre donne l'affichage exact et évite le calcul.
 */

if (!defined('_ECRIRE_INC_VERSION')) {
	return;
}

include_spip('inc/tiptap_spip_forum_modeles');

/** Squelettes des modèles qui affichent un document, contrôlés par la garde. */
const TIPTAP_SPIP_FORUM_FONDS_DOCUMENT = ',^modeles/(document|doc|img|emb|image|video|audio|file)(_|$),';

/** @return int[] documents liés à un objet */
function tiptap_spip_forum_lies(string $objet, int $id_objet): array {
	include_spip('base/abstract_sql');
	return array_map('intval', array_column(sql_allfetsel('id_document', 'spip_documents_liens', ['objet=' . sql_quote($objet), 'id_objet=' . $id_objet]), 'id_document'));
}

/**
 * Documents en attente d'un membre : liés en forum / -id_auteur et à rien d'autre.
 *
 * @return int[]
 */
function tiptap_spip_forum_en_attente_ids(int $id_auteur): array {
	if ($id_auteur <= 0) {
		return [];
	}
	$ids = tiptap_spip_forum_lies('forum', -$id_auteur);
	if (!$ids) {
		return [];
	}
	$comptes = sql_allfetsel('id_document, COUNT(*) AS n', 'spip_documents_liens', sql_in('id_document', $ids), 'id_document');
	return array_values(array_map('intval', array_column(array_filter($comptes, static fn ($c) => (int) $c['n'] === 1), 'id_document')));
}

/**
 * Traitement de la table forums réécrit : filtre autour de interdit_html(%s), nettoyage autour du
 * tout. $SP n'existe que dans le code compilé d'une boucle : la ligne de la boucle, ou null dans
 * appliquer_traitement_champ() (prévisualisation native).
 */
function tiptap_spip_forum_traitement(string $traitement): string {
	if (!str_contains($traitement, 'interdit_html(%s)') || str_contains($traitement, 'tiptap_spip_forum_filtrer')) {
		return $traitement;
	}
	return 'tiptap_spip_forum_nettoyer(' . str_replace('interdit_html(%s)', 'tiptap_spip_forum_filtrer(interdit_html(%s), isset($SP) ? ($Pile[$SP] ?? []) : null)', $traitement) . ')';
}

/**
 * Filtre au rendu d'un champ de forum. Pose toujours la garde du champ, même sans raccourci visible :
 * un raccourci peut n'apparaître qu'au traitement (<do<html></html>c3>, essai Q05).
 *
 * @param mixed $texte
 * @param ?array $ligne  ligne de la boucle FORUMS ; null hors boucle (prévisualisation native)
 * @return mixed
 */
function tiptap_spip_forum_filtrer($texte, ?array $ligne) {
	$GLOBALS['tiptap_spip_forum_gardes'][] = ['ligne' => $ligne, 'session' => (int) ($GLOBALS['visiteur_session']['id_auteur'] ?? 0), 'permis' => null];
	if (!is_string($texte) || !preg_match('/<(?:doc|img|emb)/i', $texte)) {
		return $texte;
	}
	return tiptap_spip_forum_neutraliser($texte, tiptap_spip_forum_permis());
}

/**
 * Documents permis pour le champ en cours : liés au message, ou en attente du membre en session
 * dans la prévisualisation. Calculés une fois par champ, à la demande.
 *
 * @return int[]
 */
function tiptap_spip_forum_permis(): array {
	$i = array_key_last($GLOBALS['tiptap_spip_forum_gardes'] ?? []);
	if ($i === null) {
		return [];
	}
	$garde = &$GLOBALS['tiptap_spip_forum_gardes'][$i];
	if ($garde['permis'] === null) {
		if ($garde['ligne'] === null) {
			$garde['permis'] = tiptap_spip_forum_en_attente_ids($garde['session']);
		} else {
			$id_forum = (int) ($garde['ligne']['id_forum'] ?? 0);
			$garde['permis'] = $id_forum > 0 ? tiptap_spip_forum_lies('forum', $id_forum) : [];
		}
	}
	return $garde['permis'];
}

/**
 * Modèle autre qu'un document autorisé par SPIP dans un texte de forum (politique des modèles
 * publics) ; $nom est celui du squelette, éventuellement suivi d'un sous-type (<article1|mots> :
 * article_mots), dont le type du raccourci est alors un préfixe. SPIP 4.4.23 n'a pas
 * modele_autorise_dans_texte() : même règle, lue sur ses listes.
 */
function tiptap_spip_forum_modele_autorise(string $nom): bool {
	include_spip('inc/modeles');
	$types = [$nom];
	for ($i = strpos($nom, '_'); $i !== false; $i = strpos($nom, '_', $i + 1)) {
		$types[] = substr($nom, 0, $i);
	}
	foreach ($types as $type) {
		if (function_exists('modele_autorise_dans_texte')) {
			if (modele_autorise_dans_texte($type, ['contexte_public' => 'forum'])) {
				return true;
			}
		} elseif (function_exists('modeles_publics_autorises')) {
			$interdits = function_exists('modeles_publics_interdits') ? modeles_publics_interdits() : ['formulaire'];
			if (!in_array($type, $interdits, true) && in_array($type, modeles_publics_autorises('forum'), true)) {
				return true;
			}
		}
	}
	return false;
}

/**
 * Garde à l'inclusion (pipeline recuperer_fond) : pendant le traitement d'un champ de forum, à toute
 * profondeur, un modèle de document dont id ou id_document n'est pas permis, ou tout autre modèle
 * que SPIP n'autorise pas dans un forum, est remplacé par son raccourci littéral.
 */
function tiptap_spip_forum_garder(array $flux): array {
	$fond = (string) ($flux['args']['fond'] ?? '');
	if (empty($GLOBALS['tiptap_spip_forum_gardes']) || !str_starts_with($fond, 'modeles/')) {
		return $flux;
	}
	if (!preg_match(TIPTAP_SPIP_FORUM_FONDS_DOCUMENT, $fond)) {
		$nom = strtolower(substr($fond, strlen('modeles/')));
		if (!tiptap_spip_forum_modele_autorise($nom)) {
			$flux['data']['texte'] = '&lt;' . spip_htmlspecialchars($nom) . '&gt;';
		}
		return $flux;
	}
	$contexte = $flux['args']['contexte'] ?? [];
	$permis = tiptap_spip_forum_permis();
	foreach (['id', 'id_document'] as $cle) {
		$id = $contexte[$cle] ?? null;
		if ($id === null || $id === '') {
			continue;
		}
		if (!ctype_digit((string) $id) || !in_array((int) $id, $permis, true)) {
			$flux['data']['texte'] = '&lt;doc' . spip_htmlspecialchars((string) $id) . '&gt;';
			break;
		}
	}
	return $flux;
}

/**
 * Après le traitement : retire la garde du champ et rend la marque du filtre (« &lt;U+200B » dans le
 * code, « <U+200B » ailleurs) en « &lt; ».
 *
 * @param mixed $html
 * @return mixed
 */
function tiptap_spip_forum_nettoyer($html) {
	array_pop($GLOBALS['tiptap_spip_forum_gardes']);
	return is_string($html) && str_contains($html, "\u{200b}")
		? str_replace(["&lt;\u{200b}", "&amp;lt;\u{200b}", "<\u{200b}"], ['&lt;', '&amp;lt;', '&lt;'], $html)
		: $html;
}
```

- [ ] **Step 4: Brancher les pipelines**

Dans `tiptap_spip_pipelines.php`, ajouter après `include_spip('inc/tiptap_spip_config');` :

```php
include_spip('inc/tiptap_spip_forum_rendu');
```

puis, à la fin du fichier :

```php
/**
 * Traitements des champs de forums (TEXTE, NOTES, TITRE, NOM_SITE) : filtre et nettoyage autour de
 * interdit_html(%s), forme commune à SPIP 4.4.23, 4.4.31 et 5 (spec dépôt en forum). forum affecte
 * ces traitements dans ce même pipeline : paquet.xml déclare utilise forum pour passer après lui.
 */
function tiptap_spip_declarer_tables_interfaces($interfaces) {
	foreach ($interfaces['table_des_traitements'] as &$par_table) {
		if (is_array($par_table) && is_string($par_table['forums'] ?? null)) {
			$par_table['forums'] = tiptap_spip_forum_traitement($par_table['forums']);
		}
	}
	unset($par_table);
	return $interfaces;
}

/** Une boucle FORUMS ne sélectionne que les champs utilisés : le filtre a besoin de id_forum. */
function tiptap_spip_pre_boucle($boucle) {
	if ($boucle->type_requete === 'forums') {
		$champ = $boucle->id_table . '.id_forum';
		if (!in_array($champ, $boucle->select, true)) {
			$boucle->select[] = $champ;
		}
	}
	return $boucle;
}

/** doc, img et emb autorisés dans le contexte forum ; filtre et garde décident du document. */
function tiptap_spip_modeles_publics_autorises($flux) {
	if (($flux['args']['contexte'] ?? $flux['contexte'] ?? '') !== 'forum') {
		return $flux;
	}
	// forme du flux selon la version : data/modeles, ou modeles à la racine
	if (isset($flux['data']['modeles'])) {
		$flux['data']['modeles'] = array_values(array_unique(array_merge($flux['data']['modeles'], TIPTAP_SPIP_FORUM_MODELES)));
	} else {
		$flux['modeles'] = array_values(array_unique(array_merge($flux['modeles'] ?? [], TIPTAP_SPIP_FORUM_MODELES)));
	}
	return $flux;
}

/** Garde à l'inclusion des modèles de document (spec dépôt en forum). */
function tiptap_spip_recuperer_fond($flux) {
	return tiptap_spip_forum_garder($flux);
}
```

Dans `paquet.xml`, ajouter après `<pipeline nom="autoriser" … />` :

```xml
	<pipeline nom="declarer_tables_interfaces" inclure="tiptap_spip_pipelines.php" />
	<pipeline nom="pre_boucle" inclure="tiptap_spip_pipelines.php" />
	<pipeline nom="modeles_publics_autorises" inclure="tiptap_spip_pipelines.php" />
	<pipeline nom="recuperer_fond" inclure="tiptap_spip_pipelines.php" />
```

Dans `tiptap_spip_fonctions.php`, après les `include_spip` existants en tête de fichier (ou après
le garde `_ECRIRE_INC_VERSION` s’il n’y en a pas), ajouter :

```php
// fonctions des traitements des forums, appelées par les squelettes compilés (spec dépôt en forum)
include_spip('inc/tiptap_spip_forum_rendu');
```

- [ ] **Step 5: Recalculer les plugins, vider le cache des squelettes et lancer le test**

```bash
for s in /src/jetables/v4.4.23 /src/jetables/v4.4.31 /src/jetables/v5.0-dev; do
	# SPIP 5 : le conteneur compilé (pipelines) n'est pas reconstruit par « activer »
	rm -f "$s"/tmp/cache/boot/container.prod.php*
	SPIP_ROOT=$s php8.4 tests/e2e/site.php activer tiptap_spip
	rm -rf "$s"/tmp/cache/skel "$s"/var/cache/skel 2>/dev/null
	TTS_SITE=$s php8.4 vendor/bin/phpunit -c phpunit-integration.xml --filter RenduTest
done
```

Expected: `OK` trois fois. Si `testTraitementsDesForumsReecrits` échoue sur SPIP 5 seulement,
vérifier d’abord que `tmp/cache/boot/container.prod.php` contient
`tiptap_spip_declarer_tables_interfaces` (constat du 28 novembre 2026 : conteneur antérieur aux
nouveaux pipelines, non reconstruit par `activer`). S’il le contient, le plugin est chargé avant
forum (Task 1, Step 8) : **s’arrêter et le signaler** ; ne pas contourner par un ordre de chargement
forcé sans décision.

- [ ] **Step 6: Lancer toute la suite unitaire**

```bash
php8.4 vendor/bin/phpunit --testsuite unit
```

Expected: `OK`, même nombre de tests qu’avant (le bootstrap unitaire simule `include_spip` sans
rien charger : les nouvelles inclusions sont sans effet sur ces tests).

- [ ] **Step 7: Commit**

```bash
git add inc/tiptap_spip_forum_rendu.php tiptap_spip_pipelines.php tiptap_spip_fonctions.php paquet.xml tests/integration/RenduTest.php
git commit -m "Autoriser doc, img et emb dans les forums pour les seuls documents du message"
```

---
### Task 4: Disponibilité, formats (Q02) et type réel des images

**Files:**
- Create: `inc/tiptap_spip_forum.php`
- Modify: `inc/tiptap_spip_depot.php` (annonce factorisée)
- Modify: `lang/tiptap_spip_fr.php`, `lang/tiptap_spip_en.php`
- Test: `tests/unit/ForumTest.php`, `tests/integration/DisponibiliteTest.php`

**Interfaces:**
- Consumes: `tiptap_spip_documents_extensions()`, `tiptap_spip_images_types()`,
  `tiptap_spip_taille_max()`, `tiptap_spip_config()` (existants).
- Produces:
  - dans `inc/tiptap_spip_depot.php` : `tiptap_spip_depot_annonce(array $documents, array $images_types): array`
    — même forme que le retour actuel de `tiptap_spip_depot()` (`images`, `extensions`,
    `taille_image`, `documents`, `documents_limite_image`, `taille_document`).
  - dans `inc/tiptap_spip_forum.php` :
    - `const TIPTAP_SPIP_FORUM_EXTENSIONS_ACTIVES` (liste des Global Constraints) ;
    - `const TIPTAP_SPIP_FORUM_PIXELS_MAX = 40_000_000;`
    - `tiptap_spip_forum_filtrer_extensions(array $forum, array $envoyables, callable $corriger): string[]`
      (pure) ;
    - `tiptap_spip_forum_extensions(): string[]` ;
    - `tiptap_spip_forum_disponible(string $objet, int $id_objet, int $id_forum): bool` ;
    - `tiptap_spip_forum_depot(string $objet, int $id_objet, int $id_forum): ?array` — annonce au
      JS, `null` si indisponible ;
    - `tiptap_spip_forum_controler_image(string $chemin, string $extension): ?string` — message
      d’erreur ou `null`.
  - clé de langue `erreur_depot_pixels`.

- [ ] **Step 1: Écrire le test unitaire en échec**

Créer `tests/unit/ForumTest.php` (il sera complété à la Task 5) :

```php
<?php

declare(strict_types=1);

use PHPUnit\Framework\TestCase;

require_once dirname(__DIR__, 2) . '/inc/tiptap_spip_forum.php';

final class ForumTest extends TestCase
{
	/** corriger_extension() de SPIP, réduite aux cas utiles ici. */
	public static function corriger(string $e): string {
		return ['jpeg' => 'jpg', 'htm' => 'html', 'tiff' => 'tif'][$e] ?? $e;
	}

	public function testListeDuForumLimiteeAuxTypesEnvoyablesSansFormatActif(): void {
		$envoyables = ['jpg', 'png', 'gif', 'pdf', 'svg', 'html', 'xml', 'js', 'tif'];
		$this->assertSame(['jpg', 'png', 'pdf'], tiptap_spip_forum_filtrer_extensions(['JPEG', 'png', 'pdf', 'exe'], $envoyables, [self::class, 'corriger']));
		$this->assertSame(['tif'], tiptap_spip_forum_filtrer_extensions(['tiff', 'svg', 'htm', 'xml', 'js'], $envoyables, [self::class, 'corriger']));
	}

	public function testEtoileTypesEnvoyablesMoinsFormatsActifs(): void {
		$envoyables = ['jpg', 'png', 'svg', 'svgz', 'html', 'xhtml', 'xht', 'shtml', 'xml', 'xsl', 'xslt', 'rss', 'atom', 'js', 'mjs', 'pdf'];
		$this->assertSame(['jpg', 'png', 'pdf'], tiptap_spip_forum_filtrer_extensions(['*'], $envoyables, [self::class, 'corriger']));
	}

	public function testListeVide(): void {
		$this->assertSame([], tiptap_spip_forum_filtrer_extensions([], ['jpg'], [self::class, 'corriger']));
	}
}
```

- [ ] **Step 2: Lancer le test et vérifier l’échec**

```bash
php8.4 vendor/bin/phpunit --testsuite unit --filter ForumTest
```

Expected: `Failed opening required '…/inc/tiptap_spip_forum.php'`.

- [ ] **Step 3: Factoriser l’annonce du dépôt**

Dans `inc/tiptap_spip_depot.php`, remplacer dans `tiptap_spip_depot()` tout ce qui suit
`if (!$documents) { return null; }` jusqu’à la fin de la fonction par :

```php
	return tiptap_spip_depot_annonce($documents, tiptap_spip_images_types());
}

/**
 * Annonce du dépôt au JS (spec 10 §6) pour des extensions déposables et des images collables
 * (extension → type MIME) : forme décrite dans tiptap_spip_depot().
 *
 * @param string[] $documents
 * @param array<string, string> $images_types
 * @return array{images: string[], extensions: array<string, string>, taille_image: int, documents: string[], documents_limite_image: string[], taille_document: int}
 */
function tiptap_spip_depot_annonce(array $documents, array $images_types): array {
	// type MIME → première extension acceptée
	$extensions = [];
	foreach ($images_types as $extension => $type) {
		$extensions[$type] ??= $extension;
	}
	$upload = (string) ini_get('upload_max_filesize');
	$post = (string) ini_get('post_max_size');
	return [
		'images' => array_keys($extensions),
		'extensions' => $extensions,
		'taille_image' => tiptap_spip_taille_max($upload, $post, defined('_IMG_MAX_SIZE') ? (int) _IMG_MAX_SIZE : null),
		'documents' => $documents,
		'documents_limite_image' => array_values(array_intersect($documents, TIPTAP_SPIP_EXTENSIONS_LIMITE_IMAGE)),
		'taille_document' => tiptap_spip_taille_max($upload, $post, defined('_DOC_MAX_SIZE') ? (int) _DOC_MAX_SIZE : null),
	];
}
```

Run: `php8.4 vendor/bin/phpunit --testsuite unit --filter DepotTest`
Expected: `OK` (comportement de `tiptap_spip_depot()` inchangé).

- [ ] **Step 4: Écrire le module de disponibilité et de formats**

Créer `inc/tiptap_spip_forum.php` :

```php
<?php

/**
 * Dépôt de fichiers dans les forums publics (spec dépôt en forum) : disponibilité pour un membre,
 * formats acceptés (Q02), contrôle du type réel des images et annonce au JS.
 */

if (!defined('_ECRIRE_INC_VERSION')) {
	return;
}

include_spip('inc/tiptap_spip_config');
include_spip('inc/tiptap_spip_depot');

/**
 * Formats actifs, jamais acceptés d'un membre même si le forum les autorise (décision Q02) : SVG,
 * HTML, XML et JavaScript, sous leurs extensions courantes.
 */
const TIPTAP_SPIP_FORUM_EXTENSIONS_ACTIVES = ['svg', 'svgz', 'html', 'htm', 'xhtml', 'xht', 'shtml', 'xml', 'xsl', 'xslt', 'rss', 'atom', 'js', 'mjs'];

/** Image refusée au-delà de 40 mégapixels (largeur × hauteur lues sur le fichier reçu, Q02). */
const TIPTAP_SPIP_FORUM_PIXELS_MAX = 40_000_000;

/**
 * Extensions déposables dans un forum : celles du forum (ou, pour « * », tous les types
 * envoyables), corrigées comme par Médias, limitées aux types envoyables, moins les formats actifs.
 *
 * @param string[] $forum  forum_documents_acceptes(), ou ['*']
 * @param string[] $envoyables  tiptap_spip_documents_extensions()
 * @param callable(string): string $corriger  corriger_extension()
 * @return string[]
 */
function tiptap_spip_forum_filtrer_extensions(array $forum, array $envoyables, callable $corriger): array {
	$liste = in_array('*', $forum, true)
		? $envoyables
		: array_map(static fn ($e) => $corriger(strtolower((string) $e)), $forum);
	return array_values(array_unique(array_diff(array_intersect($liste, $envoyables), TIPTAP_SPIP_FORUM_EXTENSIONS_ACTIVES)));
}

/** @return string[] extensions déposables dans les forums du site */
function tiptap_spip_forum_extensions(): array {
	include_spip('inc/documents');
	include_spip('formulaires/forum');
	$etoile = trim((string) ($GLOBALS['meta']['formats_documents_forum'] ?? '')) === '*';
	return tiptap_spip_forum_filtrer_extensions($etoile ? ['*'] : forum_documents_acceptes(), tiptap_spip_documents_extensions(), 'corriger_extension');
}

/**
 * Le dépôt est-il disponible pour le membre en session, sur ce support et ce parent (spec dépôt en
 * forum, « Disponibilité ») : membre connecté, Tiptap public actif, Médias et forum actifs, méta
 * creer_htaccess différente de oui, forum ouvert sur un objet publié, au moins un format.
 */
function tiptap_spip_forum_disponible(string $objet, int $id_objet, int $id_forum): bool {
	if ((int) ($GLOBALS['visiteur_session']['id_auteur'] ?? 0) <= 0 || $objet === '' || $id_objet <= 0 || $id_forum < 0) {
		return false;
	}
	if (tiptap_spip_config()['public'] !== 'oui' || !test_plugin_actif('medias') || !test_plugin_actif('forum')) {
		return false;
	}
	// exclusion provisoire de la 2.0.0 (S03) : l'aperçu du membre fabriquerait une adresse signée valable pour tous
	if (($GLOBALS['meta']['creer_htaccess'] ?? '') === 'oui') {
		return false;
	}
	include_spip('inc/forum');
	$titre = function_exists('forum_recuperer_titre') ? 'forum_recuperer_titre' : 'forum_recuperer_titre_dist';
	if (!$titre($objet, $id_objet, $id_forum) || controler_forum($objet, $id_objet) === 'non') {
		return false;
	}
	return (bool) tiptap_spip_forum_extensions();
}

/**
 * Annonce du dépôt au JS pour ce forum, null s'il est indisponible : images collables et documents
 * limités aux formats du forum.
 */
function tiptap_spip_forum_depot(string $objet, int $id_objet, int $id_forum): ?array {
	if (!tiptap_spip_forum_disponible($objet, $id_objet, $id_forum)) {
		return null;
	}
	$documents = tiptap_spip_forum_extensions();
	return tiptap_spip_depot_annonce($documents, array_intersect_key(tiptap_spip_images_types(), array_flip($documents)));
}

/**
 * Type réel et taille d'une image reçue, lus par la fonction même que Médias appelle avant de
 * renommer un fichier (renseigner_taille_dimension_image() : métadonnées de l'extension ou de son
 * média, donc spip_getimagesize(), qui reconnaît aussi le SVG, puis pipeline renseigner_document).
 * Un type détecté doit être celui de l'extension corrigée, sinon Médias renommerait le fichier et
 * contournerait les formats du forum (SVG nommé .bmp) ; et 40 mégapixels au plus. Sans type
 * détecté, Médias garde l'extension : rien à contrôler ici.
 *
 * @return ?string  message d'erreur, null si accepté
 */
function tiptap_spip_forum_controler_image(string $chemin, string $extension): ?string {
	include_spip('inc/renseigner_document');
	$infos = renseigner_taille_dimension_image($chemin, $extension);
	if (!is_array($infos)) {
		return _T('tiptap_spip:erreur_depot_fichier');
	}
	$reel = (string) ($infos['type_image'] ?? '');
	if ($reel !== '' && $reel !== $extension) {
		return _T('tiptap_spip:erreur_depot_type');
	}
	if ((int) ($infos['largeur'] ?? 0) * (int) ($infos['hauteur'] ?? 0) > TIPTAP_SPIP_FORUM_PIXELS_MAX) {
		return _T('tiptap_spip:erreur_depot_pixels');
	}
	return null;
}
```

Ajouter dans `lang/tiptap_spip_fr.php`, à sa place alphabétique (après `erreur_depot_indisponible`) :

```php
	'erreur_depot_pixels' => 'Image trop grande (plus de 40 mégapixels).',
```

et dans `lang/tiptap_spip_en.php`, à la même place :

```php
	'erreur_depot_pixels' => 'Image too large (more than 40 megapixels).',
```

- [ ] **Step 5: Lancer le test unitaire**

```bash
php8.4 vendor/bin/phpunit --testsuite unit
```

Expected: `OK`.

- [ ] **Step 6: Écrire le test d’intégration**

Créer `tests/integration/DisponibiliteTest.php` :

```php
<?php

declare(strict_types=1);

final class DisponibiliteTest extends SiteTestCase {
	protected function setUp(): void {
		parent::setUp();
		include_spip('inc/tiptap_spip_forum');
	}

	public function testMembreSurForumOuvert(): void {
		$article = $this->article('pos');
		$this->assertFalse(tiptap_spip_forum_disponible('article', $article, 0), 'anonyme');
		$this->connecter($this->membre());
		$this->assertTrue(tiptap_spip_forum_disponible('article', $article, 0));
		$depot = tiptap_spip_forum_depot('article', $article, 0);
		$this->assertSame(['gif', 'jpg', 'pdf', 'png'], (function (array $d) { sort($d); return $d; })($depot['documents']));
		$this->assertEqualsCanonicalizing(['image/png', 'image/jpeg', 'image/gif'], $depot['images']);
	}

	public function testConditionsDeRefus(): void {
		$this->connecter($this->membre());
		$this->assertFalse(tiptap_spip_forum_disponible('article', $this->article('non'), 0), 'forum fermé');
		$this->assertTrue(tiptap_spip_forum_disponible('article', $this->article('abo'), 0), 'abonnement : membre connecté');
		$this->assertTrue(tiptap_spip_forum_disponible('article', $this->article('pri'), 0), 'modération a priori');
		$article = $this->article('pos');
		$this->assertFalse(tiptap_spip_forum_disponible('article', $article, 999999999), 'parent inexistant');
		$this->assertFalse(tiptap_spip_forum_disponible('article', 999999999, 0), 'support inexistant');
		$this->meta('creer_htaccess', 'oui');
		$this->assertFalse(tiptap_spip_forum_disponible('article', $article, 0), 'creer_htaccess=oui');
		$this->meta('creer_htaccess', 'non');
		$this->assertTrue(tiptap_spip_forum_disponible('article', $article, 0));
		$this->meta('formats_documents_forum', '');
		$this->assertFalse(tiptap_spip_forum_disponible('article', $article, 0), 'aucun format');
		$this->meta('formats_documents_forum', 'svg,html,js');
		$this->assertFalse(tiptap_spip_forum_disponible('article', $article, 0), 'formats actifs seulement');
		$this->meta('formats_documents_forum', 'jpg');
		$this->meta('tiptap_spip', serialize(['public' => 'non']));
		$this->assertFalse(tiptap_spip_forum_disponible('article', $article, 0), 'Tiptap public inactif');
	}

	public function testEtoileSansFormatActif(): void {
		$this->meta('formats_documents_forum', '*');
		$extensions = tiptap_spip_forum_extensions();
		$this->assertContains('jpg', $extensions);
		foreach (TIPTAP_SPIP_FORUM_EXTENSIONS_ACTIVES as $active) {
			$this->assertNotContains($active, $extensions);
		}
		$this->assertSame([], array_diff($extensions, tiptap_spip_documents_extensions()), '* limité aux types envoyables');
	}

	public function testTypeReelEtPixels(): void {
		$png = $this->image(8, 8, 'png');
		$this->assertNull(tiptap_spip_forum_controler_image($png, 'png'));
		$this->assertNotNull(tiptap_spip_forum_controler_image($png, 'jpg'), 'PNG nommé .jpg');
		$this->assertNotNull(tiptap_spip_forum_controler_image($png, 'bmp'), 'PNG nommé .bmp');
		// TIFF réel nommé .bmp (écart P2 de la relecture de Codex) : en-tête TIFF minimal
		$tif = tempnam(sys_get_temp_dir(), 'tts');
		file_put_contents($tif, base64_decode('SUkqAAgAAAAKAAABAwABAAAAAQAAAAEBAwABAAAAAQAAAAIBAwABAAAACAAAAAMBAwABAAAAAQAAAAYBAwABAAAAAQAAABEBBAABAAAAhgAAABUBAwABAAAAAQAAABYBAwABAAAAAQAAABcBBAABAAAAAQAAABwBAwABAAAAAQAAAAAAAAD/'));
		try {
			$this->assertSame(IMAGETYPE_TIFF_II, getimagesize($tif)[2] ?? null, 'fixture TIFF reconnue');
			$this->assertNotNull(tiptap_spip_forum_controler_image($tif, 'bmp'));
			$this->assertNull(tiptap_spip_forum_controler_image($tif, 'tif'));
		} finally {
			@unlink($tif);
		}
		// 40 mégapixels : la limite se lit dans l'en-tête, sans décoder l'image
		$grand = tempnam(sys_get_temp_dir(), 'tts');
		$en_tete = "\x89PNG\r\n\x1a\n" . pack('N', 13) . 'IHDR' . pack('NN', 8000, 5001) . "\x08\x02\x00\x00\x00";
		file_put_contents($grand, $en_tete . pack('N', crc32(substr($en_tete, 12))) . str_repeat("\0", 16));
		try {
			$this->assertSame([8000, 5001], array_slice(getimagesize($grand) ?: [], 0, 2), 'fixture PNG reconnue');
			$this->assertNotNull(tiptap_spip_forum_controler_image($grand, 'png'));
		} finally {
			@unlink($grand);
		}
		$this->assertNull(tiptap_spip_forum_controler_image(__FILE__, 'pdf'), 'pas une image : rien à contrôler');
	}

	public function testSvgSousUneAutreExtension(): void {
		// getimagesize() ne reconnaît pas le SVG, spip_getimagesize() si : Médias le renommerait en .svg
		$svg = tempnam(sys_get_temp_dir(), 'tts');
		file_put_contents($svg, '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><rect width="10" height="10"/></svg>');
		try {
			$this->assertFalse(@getimagesize($svg), 'fixture SVG ignorée de getimagesize()');
			foreach (['bmp', 'png', 'jpg', 'gif', 'tif', 'webp'] as $extension) {
				$this->assertNotNull(tiptap_spip_forum_controler_image($svg, $extension), "SVG nommé .$extension");
			}
		} finally {
			@unlink($svg);
		}
	}
}
```

- [ ] **Step 7: Lancer le test d’intégration**

```bash
for s in /src/jetables/v4.4.23 /src/jetables/v4.4.31 /src/jetables/v5.0-dev; do TTS_SITE=$s php8.4 vendor/bin/phpunit -c phpunit-integration.xml --filter DisponibiliteTest; done
```

Expected: `OK` trois fois. Si l’assertion « fixture TIFF reconnue » échoue, la fixture est fautive,
pas le code : produire un TIFF 1×1 avec `convert -size 1x1 xc:white /tmp/t.tif` (ImageMagick) et
remplacer la chaîne base64 par `base64 -w0 /tmp/t.tif`.

- [ ] **Step 8: Commit**

```bash
git add inc/tiptap_spip_forum.php inc/tiptap_spip_depot.php lang/tiptap_spip_fr.php lang/tiptap_spip_en.php tests/unit/ForumTest.php tests/integration/DisponibiliteTest.php
git commit -m "Calculer la disponibilité du dépôt et les formats acceptés dans les forums publics"
```

---

### Task 5: Documents en attente : verrou, quotas, idempotence et création

**Files:**
- Create: `inc/tiptap_spip_forum_attente.php`
- Create: `tests/integration/bin/deposer.php`
- Modify: `lang/tiptap_spip_fr.php`, `lang/tiptap_spip_en.php`
- Modify: `tests/unit/ForumTest.php`
- Test: `tests/integration/AttenteTest.php`

**Interfaces:**
- Consumes: `tiptap_spip_forum_en_attente_ids()` (Task 3).
- Produces (fichier `inc/tiptap_spip_forum_attente.php`) :
  - constantes `TIPTAP_SPIP_FORUM_ATTENTE_MAX = 10`, `TIPTAP_SPIP_FORUM_ATTENTE_OCTETS = 20 * 1024 * 1024`,
    `TIPTAP_SPIP_FORUM_JOUR_MAX = 50`, `TIPTAP_SPIP_FORUM_JOUR_OCTETS = 100 * 1024 * 1024`,
    `TIPTAP_SPIP_FORUM_MINUTE_MAX = 10`, `TIPTAP_SPIP_FORUM_VERROU_ENVOI = 10.0`,
    `TIPTAP_SPIP_FORUM_VERROU_RATTACHEMENT = 2.0` (secondes) ;
  - `tiptap_spip_forum_verrou(int $id_auteur, float $attente)` — ressource, ou `null` à l’échéance ;
  - `tiptap_spip_forum_liberer($verrou): void` ;
  - `tiptap_spip_forum_envois(int $id_auteur, ?array $ecrire = null): array` — table
    `identifiant d’envoi → id_document` ; avec `$ecrire`, la remplace (sous le verrou) ;
  - `tiptap_spip_forum_en_attente(int $id_auteur): array` — `id_document → ['taille' => int, 'date' => string, 'maj' => string]`,
    documents dont la seule liaison est `forum` / `-id_auteur` ;
  - `tiptap_spip_forum_consommation(int $id_auteur, int $maintenant): array{attente: int[], jour: int[], minute: int}` ;
  - `tiptap_spip_forum_quota_depasse(array $consommation, int $taille): ?string` (pure) — clé de
    langue ou `null` ;
  - `tiptap_spip_forum_nom_aleatoire(string $nom, ?string $alea = null): string` (pure) ;
  - `tiptap_spip_forum_creer(array $fichier, int $id_auteur, string $envoi, float $attente = TIPTAP_SPIP_FORUM_VERROU_ENVOI): array|string`
    — `['id_document' => int, 'raccourci' => 'docN']` ou message d’erreur.
  - clés de langue `erreur_depot_envoi`, `erreur_depot_occupe`, `erreur_depot_quota_attente`,
    `erreur_depot_quota_jour`, `erreur_depot_quota_minute`.

- [ ] **Step 1: Écrire les tests unitaires en échec**

Dans `tests/unit/ForumTest.php`, ajouter après le `require_once` existant :

```php
require_once dirname(__DIR__, 2) . '/inc/tiptap_spip_forum_attente.php';
```

et dans la classe :

```php
	public function testQuotas(): void {
		$vide = ['attente' => [], 'jour' => [], 'minute' => 0];
		$this->assertNull(tiptap_spip_forum_quota_depasse($vide, 1000));
		$this->assertSame('erreur_depot_quota_minute', tiptap_spip_forum_quota_depasse(['minute' => 10] + $vide, 1));
		$this->assertSame('erreur_depot_quota_attente', tiptap_spip_forum_quota_depasse(['attente' => array_fill(0, 10, 1)] + $vide, 1));
		$this->assertSame('erreur_depot_quota_attente', tiptap_spip_forum_quota_depasse(['attente' => [20 * 1024 * 1024 - 10]] + $vide, 11));
		$this->assertNull(tiptap_spip_forum_quota_depasse(['attente' => [20 * 1024 * 1024 - 10], 'jour' => [20 * 1024 * 1024 - 10]] + $vide, 10));
		$this->assertSame('erreur_depot_quota_jour', tiptap_spip_forum_quota_depasse(['jour' => array_fill(0, 50, 1)] + $vide, 1));
		$this->assertSame('erreur_depot_quota_jour', tiptap_spip_forum_quota_depasse(['jour' => [100 * 1024 * 1024]] + $vide, 1));
	}

	public function testNomAleatoire(): void {
		$this->assertSame('photo-0123456789abcdef.png', tiptap_spip_forum_nom_aleatoire('photo.png', '0123456789abcdef'));
		$this->assertSame('document-0123456789abcdef.pdf', tiptap_spip_forum_nom_aleatoire('.pdf', '0123456789abcdef'));
		$this->assertSame('lisezmoi-0123456789abcdef', tiptap_spip_forum_nom_aleatoire('lisezmoi', '0123456789abcdef'));
		$this->assertSame(str_repeat('é', 50) . '-0123456789abcdef.jpg', tiptap_spip_forum_nom_aleatoire(str_repeat('é', 80) . '.jpg', '0123456789abcdef'));
		$this->assertMatchesRegularExpression('/^photo-[0-9a-f]{16}\.png$/', tiptap_spip_forum_nom_aleatoire('photo.png'));
		$this->assertNotSame(tiptap_spip_forum_nom_aleatoire('photo.png'), tiptap_spip_forum_nom_aleatoire('photo.png'));
	}
```

Run: `php8.4 vendor/bin/phpunit --testsuite unit --filter ForumTest`
Expected: `Failed opening required '…/inc/tiptap_spip_forum_attente.php'`.

- [ ] **Step 2: Écrire le module des documents en attente (verrou, quotas, création)**

Créer `inc/tiptap_spip_forum_attente.php` (verrou et table d’envois de l’essai S04, `essai.php`) :

```php
<?php

/**
 * Documents en attente d'un membre dans les forums (spec dépôt en forum, « Documents en attente »,
 * « Quotas », « Cycle de vie ») : créés par Médias en forum / -id_auteur, sous un verrou flock par
 * membre qui rend les quotas exacts et l'envoi idempotent (essai S04).
 *
 * Invariant : toute transition d'un document en attente du membre X (création, rattachement,
 * reprise, nettoyage) a lieu sous le verrou de X. Un fichier de verrou n'est jamais supprimé : un
 * processus qui attend sur l'ancien fichier ne verrait plus le verrou des autres.
 */

if (!defined('_ECRIRE_INC_VERSION')) {
	return;
}

include_spip('inc/tiptap_spip_forum_rendu');

const TIPTAP_SPIP_FORUM_ATTENTE_MAX = 10;
const TIPTAP_SPIP_FORUM_ATTENTE_OCTETS = 20 * 1024 * 1024;
const TIPTAP_SPIP_FORUM_JOUR_MAX = 50;
const TIPTAP_SPIP_FORUM_JOUR_OCTETS = 100 * 1024 * 1024;
const TIPTAP_SPIP_FORUM_MINUTE_MAX = 10;
/** Attente maximale du verrou, en secondes : envoi, puis rattachement (qui ne doit pas retarder le message). */
const TIPTAP_SPIP_FORUM_VERROU_ENVOI = 10.0;
const TIPTAP_SPIP_FORUM_VERROU_RATTACHEMENT = 2.0;

/** Répertoire des verrous et des tables d'envois (tmp/ : local au serveur web). */
function tiptap_spip_forum_dossier(): string {
	include_spip('inc/flock');
	return sous_repertoire(_DIR_TMP, 'tiptap_spip_forum');
}

/**
 * Verrou exclusif du membre, attente bornée : flock non bloquant répété toutes les 20 ms. Libéré par
 * le système si le processus meurt.
 *
 * @return resource|null
 */
function tiptap_spip_forum_verrou(int $id_auteur, float $attente) {
	$f = @fopen(tiptap_spip_forum_dossier() . 'auteur-' . $id_auteur . '.lock', 'c');
	if (!$f) {
		return null;
	}
	$fin = microtime(true) + $attente;
	do {
		if (flock($f, LOCK_EX | LOCK_NB)) {
			return $f;
		}
		usleep(20000);
	} while (microtime(true) < $fin);
	fclose($f);
	return null;
}

/** @param resource|null $verrou */
function tiptap_spip_forum_liberer($verrou): void {
	if (is_resource($verrou)) {
		flock($verrou, LOCK_UN);
		fclose($verrou);
	}
}

/**
 * Table d'envois du membre (identifiant d'envoi → id_document), lue, ou remplacée par $ecrire.
 * À n'appeler que sous le verrou du membre ; l'écriture passe par un fichier temporaire renommé.
 *
 * @return array<string, int>
 */
function tiptap_spip_forum_envois(int $id_auteur, ?array $ecrire = null): array {
	$fichier = tiptap_spip_forum_dossier() . 'envois-' . $id_auteur . '.json';
	if ($ecrire !== null) {
		$tmp = $fichier . '.' . bin2hex(random_bytes(4)) . '.tmp';
		file_put_contents($tmp, json_encode($ecrire));
		rename($tmp, $fichier);
		return $ecrire;
	}
	$lu = is_file($fichier) ? json_decode((string) file_get_contents($fichier), true) : [];
	return is_array($lu) ? array_map('intval', $lu) : [];
}

/**
 * Documents en attente du membre, avec taille et dates.
 *
 * @return array<int, array{taille: int, date: string, maj: string}>
 */
function tiptap_spip_forum_en_attente(int $id_auteur): array {
	$ids = tiptap_spip_forum_en_attente_ids($id_auteur);
	if (!$ids) {
		return [];
	}
	$r = [];
	foreach (sql_allfetsel('id_document, taille, date, maj', 'spip_documents', sql_in('id_document', $ids)) as $d) {
		$r[(int) $d['id_document']] = ['taille' => (int) $d['taille'], 'date' => (string) $d['date'], 'maj' => (string) $d['maj']];
	}
	return $r;
}

/**
 * Consommation du membre, calculée par requête (sans table) : tailles des documents en attente ;
 * tailles des documents créés sur 24 heures, en attente ou rattachés à ses messages ; nombre de
 * ceux créés depuis une minute.
 *
 * @return array{attente: int[], jour: int[], minute: int}
 */
function tiptap_spip_forum_consommation(int $id_auteur, int $maintenant): array {
	$attente = tiptap_spip_forum_en_attente($id_auteur);
	$depuis = date('Y-m-d H:i:s', $maintenant - 86400);
	$jour = array_filter($attente, static fn ($d) => $d['date'] > $depuis);
	$rattaches = sql_allfetsel(
		'd.id_document, d.taille, d.date',
		'spip_documents AS d, spip_documents_liens AS l, spip_forum AS f',
		['l.id_document=d.id_document', "l.objet='forum'", 'l.id_objet=f.id_forum', 'f.id_auteur=' . $id_auteur, 'd.date>' . sql_quote($depuis)]
	);
	foreach ($rattaches as $d) {
		$jour[(int) $d['id_document']] = ['taille' => (int) $d['taille'], 'date' => (string) $d['date']];
	}
	$minute = date('Y-m-d H:i:s', $maintenant - 60);
	return [
		'attente' => array_column($attente, 'taille'),
		'jour' => array_column($jour, 'taille'),
		'minute' => count(array_filter($jour, static fn ($d) => $d['date'] > $minute)),
	];
}

/**
 * Quota dépassé par un envoi de $taille octets : clé de langue du refus, null sinon.
 *
 * @param array{attente: int[], jour: int[], minute: int} $c
 */
function tiptap_spip_forum_quota_depasse(array $c, int $taille): ?string {
	if ($c['minute'] >= TIPTAP_SPIP_FORUM_MINUTE_MAX) {
		return 'erreur_depot_quota_minute';
	}
	if (count($c['attente']) >= TIPTAP_SPIP_FORUM_ATTENTE_MAX || array_sum($c['attente']) + $taille > TIPTAP_SPIP_FORUM_ATTENTE_OCTETS) {
		return 'erreur_depot_quota_attente';
	}
	if (count($c['jour']) >= TIPTAP_SPIP_FORUM_JOUR_MAX || array_sum($c['jour']) + $taille > TIPTAP_SPIP_FORUM_JOUR_OCTETS) {
		return 'erreur_depot_quota_jour';
	}
	return null;
}

/**
 * Nom passé à Médias : celui du fichier suffixé d'un aléa de 64 bits, pour une adresse non
 * devinable (S03, Q01). Le suffixe sert aussi à reconnaître les vignettes à purger.
 */
function tiptap_spip_forum_nom_aleatoire(string $nom, ?string $alea = null): string {
	$alea ??= bin2hex(random_bytes(8));
	$extension = pathinfo($nom, PATHINFO_EXTENSION);
	$base = mb_substr(pathinfo($nom, PATHINFO_FILENAME), 0, 50);
	return ($base === '' ? 'document' : $base) . '-' . $alea . ($extension !== '' ? '.' . $extension : '');
}

/**
 * Crée le document en attente du membre, ou rend celui d'un envoi déjà traité. Contrôles du service
 * déjà faits (contexte, session, disponibilité, clé, fichier) ; ici, sous le verrou : table d'envois,
 * quotas, création par Médias sous la seule exception joindredocument (Médias ≥ 4.4.15 la refuse à
 * tous pour un forum, essai S04).
 *
 * @param array $fichier  $_FILES['fichier']
 * @return array{id_document: int, raccourci: string}|string
 */
function tiptap_spip_forum_creer(array $fichier, int $id_auteur, string $envoi, float $attente = TIPTAP_SPIP_FORUM_VERROU_ENVOI) {
	$verrou = tiptap_spip_forum_verrou($id_auteur, $attente);
	if (!$verrou) {
		return _T('tiptap_spip:erreur_depot_occupe');
	}
	try {
		$envois = tiptap_spip_forum_envois($id_auteur);
		if (isset($envois[$envoi]) && sql_countsel('spip_documents', 'id_document=' . $envois[$envoi])) {
			return ['id_document' => $envois[$envoi], 'raccourci' => 'doc' . $envois[$envoi]];
		}
		$taille = (int) @filesize((string) $fichier['tmp_name']);
		if ($refus = tiptap_spip_forum_quota_depasse(tiptap_spip_forum_consommation($id_auteur, time()), $taille)) {
			return _T('tiptap_spip:' . $refus);
		}
		include_spip('inc/autoriser');
		$ajouter = charger_fonction('ajouter_documents', 'action');
		autoriser_exception('joindredocument', 'forum', -$id_auteur);
		try {
			// titrer : le titre ne doit pas porter l'aléa ; il est posé plus bas depuis le nom envoyé
			$ajoutes = $ajouter('new', [['tmp_name' => $fichier['tmp_name'], 'name' => tiptap_spip_forum_nom_aleatoire((string) $fichier['name']), 'titrer' => false]], 'forum', -$id_auteur, 'document');
		} finally {
			autoriser_exception('joindredocument', 'forum', -$id_auteur, false);
		}
		$id = reset($ajoutes);
		if (!is_numeric($id) || (int) $id <= 0) {
			return is_string($id) && $id !== '' ? $id : _T('tiptap_spip:erreur_depot_ajout');
		}
		$id = (int) $id;
		if (defined('_TITRER_DOCUMENTS') && _TITRER_DOCUMENTS && ($titrer = charger_fonction('titrer_document', 'inc', true))) {
			sql_updateq('spip_documents', ['titre' => $titrer((string) $fichier['name'])], 'id_document=' . $id);
		}
		$envois[$envoi] = $id;
		tiptap_spip_forum_envois($id_auteur, $envois);
		return ['id_document' => $id, 'raccourci' => 'doc' . $id];
	} finally {
		tiptap_spip_forum_liberer($verrou);
	}
}
```

Ajouter dans `lang/tiptap_spip_fr.php`, à leur place alphabétique :

```php
	'erreur_depot_envoi' => 'Envoi non reconnu : rechargez la page et réessayez.',
	'erreur_depot_occupe' => 'Un autre envoi est en cours : réessayez dans un instant.',
	'erreur_depot_quota_attente' => 'Trop de fichiers déposés en attente de publication : publiez votre message, ou attendez leur nettoyage (48 heures).',
	'erreur_depot_quota_jour' => 'Limite de fichiers déposés sur 24 heures atteinte : réessayez plus tard.',
	'erreur_depot_quota_minute' => 'Trop d’envois en peu de temps : attendez une minute.',
```

et dans `lang/tiptap_spip_en.php` :

```php
	'erreur_depot_envoi' => 'Upload not recognised: reload the page and try again.',
	'erreur_depot_occupe' => 'Another upload is in progress: try again in a moment.',
	'erreur_depot_quota_attente' => 'Too many uploaded files awaiting publication: publish your message, or wait for them to be cleaned up (48 hours).',
	'erreur_depot_quota_jour' => 'Upload limit for the last 24 hours reached: try again later.',
	'erreur_depot_quota_minute' => 'Too many uploads in a short time: wait a minute.',
```

Run: `php8.4 vendor/bin/phpunit --testsuite unit`
Expected: `OK`.

- [ ] **Step 3: Écrire le script de dépôt concurrent**

Créer `tests/integration/bin/deposer.php` :

```php
<?php

/**
 * Un dépôt dans son propre processus, pour les essais de concurrence (AttenteTest), sur le site
 * jetable TTS_SITE : php deposer.php <id_auteur> <envoi> <image source> [attente du verrou, s]
 * Écrit {"id_document": …} ou {"erreur": …}.
 */

[, $id_auteur, $envoi, $source] = $argv;
$attente = (float) ($argv[4] ?? 10);
$_SERVER['REMOTE_ADDR'] = '127.0.0.1';
$_SERVER['HTTP_HOST'] = 'localhost';
$_SERVER['HTTP_USER_AGENT'] = 'tts-integration';
require dirname(__DIR__, 2) . '/charger_spip.php';
tiptap_spip_charger_spip((string) realpath((string) getenv('TTS_SITE')));
foreach (['inc/session', 'base/abstract_sql', 'inc/charsets', 'inc/filtres', 'inc/autoriser', 'inc/documents', 'inc/tiptap_spip_forum_attente'] as $f) {
	include_spip($f);
}
$GLOBALS['visiteur_session'] = ['id_auteur' => (int) $id_auteur, 'statut' => '6forum'];
$tmp = tempnam(sys_get_temp_dir(), 'tts');
copy($source, $tmp);
$r = tiptap_spip_forum_creer(['name' => 'photo.png', 'tmp_name' => $tmp, 'error' => UPLOAD_ERR_OK, 'size' => filesize($tmp)], (int) $id_auteur, $envoi, $attente);
@unlink($tmp);
echo json_encode(is_array($r) ? $r : ['erreur' => $r]), "\n";
```

- [ ] **Step 4: Écrire le test d’intégration en échec**

Créer `tests/integration/AttenteTest.php` :

```php
<?php

declare(strict_types=1);

final class AttenteTest extends SiteTestCase {
	private int $membre = 0;

	protected function setUp(): void {
		parent::setUp();
		include_spip('inc/tiptap_spip_forum_attente');
		$this->membre = $this->membre();
		$this->connecter($this->membre);
	}

	private static function envoi(): string {
		return bin2hex(random_bytes(16));
	}

	/** @return array{id_document: int, raccourci: string}|string */
	private function deposer(string $nom = 'photo.png', ?string $envoi = null, float $attente = 2.0) {
		$r = tiptap_spip_forum_creer($this->fichier($this->image(), $nom), $this->membre, $envoi ?? self::envoi(), $attente);
		if (is_array($r)) {
			$this->suivre($r['id_document']);
		}
		return $r;
	}

	public function testCreationEnAttenteNomNonDevinableExceptionRetiree(): void {
		$r = $this->deposer('Photo de Vacances.png');
		$this->assertIsArray($r, is_string($r) ? $r : '');
		$this->assertSame('doc' . $r['id_document'], $r['raccourci']);
		$this->assertSame(['forum:' . (-$this->membre)], $this->liens($r['id_document']));
		$doc = sql_fetsel('fichier, titre, mode, statut', 'spip_documents', 'id_document=' . $r['id_document']);
		$this->assertMatchesRegularExpression('/-[0-9a-f]{16}\.png$/', $doc['fichier']);
		$this->assertDoesNotMatchRegularExpression('/[0-9a-f]{16}/', (string) $doc['titre'], 'aléa absent du titre');
		$this->assertSame('document', $doc['mode']);
		$this->assertSame('prop', $doc['statut']);
		$this->assertFalse(autoriser('joindredocument', 'forum', -$this->membre), 'exception retirée');
	}

	public function testExceptionRetireeApresErreurDeMedias(): void {
		// fichier source absent : Médias rend une erreur (une extension inconnue ne suffit pas, Médias
		// zippe le fichier si le format zip est envoyable) ; erreur rendue, exception retirée
		$absent = sys_get_temp_dir() . '/tts-absent-' . bin2hex(random_bytes(4));
		$r = tiptap_spip_forum_creer(['name' => 'x.png', 'tmp_name' => $absent, 'error' => UPLOAD_ERR_OK, 'size' => 0, 'type' => ''], $this->membre, self::envoi(), 2.0);
		if (is_array($r)) {
			$this->suivre($r['id_document']);
		}
		$this->assertIsString($r);
		$this->assertFalse(autoriser('joindredocument', 'forum', -$this->membre));
		$this->assertSame([], tiptap_spip_forum_en_attente_ids($this->membre));
	}

	public function testMemeEnvoiMemeDocument(): void {
		$envoi = self::envoi();
		$a = $this->deposer('a.png', $envoi);
		$b = $this->deposer('b.png', $envoi);
		$this->assertSame($a, $b);
		$this->assertCount(1, tiptap_spip_forum_en_attente_ids($this->membre));
	}

	public function testVerrouOccupeRefusSansDocument(): void {
		$verrou = tiptap_spip_forum_verrou($this->membre, 0.0);
		$this->assertNotNull($verrou);
		try {
			$debut = microtime(true);
			$r = $this->deposer('a.png', null, 0.3);
			$this->assertSame(_T('tiptap_spip:erreur_depot_occupe'), $r);
			$this->assertGreaterThanOrEqual(0.3, microtime(true) - $debut);
		} finally {
			tiptap_spip_forum_liberer($verrou);
		}
		$this->assertSame([], tiptap_spip_forum_en_attente_ids($this->membre));
		$this->assertIsArray($this->deposer('b.png'), 'verrou libéré');
	}

	public function testQuotaEnAttente(): void {
		for ($i = 0; $i < 10; $i++) {
			$r = $this->deposer("p$i.png");
			$this->assertIsArray($r);
			// hors de la minute glissante : seul le quota en attente doit jouer
			sql_updateq('spip_documents', ['date' => date('Y-m-d H:i:s', time() - 120)], 'id_document=' . $r['id_document']);
		}
		$this->assertSame(_T('tiptap_spip:erreur_depot_quota_attente'), $this->deposer('p10.png'));
		$this->assertCount(10, tiptap_spip_forum_en_attente_ids($this->membre));
	}

	public function testQuotaMinute(): void {
		for ($i = 0; $i < 10; $i++) {
			$this->assertIsArray($this->deposer("p$i.png"));
		}
		$this->assertSame(_T('tiptap_spip:erreur_depot_quota_minute'), $this->deposer('p10.png'));
	}

	public function testQuotaJourCompteLesDocumentsRattaches(): void {
		$article = $this->article();
		$message = $this->message($article, $this->membre, 'x');
		$r = $this->deposer();
		// rattaché à un message du membre, de 100 Mio déclarés : le budget de 24 h est épuisé
		sql_delete('spip_documents_liens', ['id_document=' . $r['id_document']]);
		sql_insertq('spip_documents_liens', ['id_document' => $r['id_document'], 'objet' => 'forum', 'id_objet' => $message, 'vu' => 'oui']);
		sql_updateq('spip_documents', ['taille' => 100 * 1024 * 1024, 'date' => date('Y-m-d H:i:s', time() - 3600)], 'id_document=' . $r['id_document']);
		$c = tiptap_spip_forum_consommation($this->membre, time());
		$this->assertSame([], $c['attente']);
		$this->assertSame([100 * 1024 * 1024], $c['jour']);
		$this->assertSame(_T('tiptap_spip:erreur_depot_quota_jour'), $this->deposer());
		// hors de la fenêtre de 24 h : plus compté
		sql_updateq('spip_documents', ['date' => date('Y-m-d H:i:s', time() - 90000)], 'id_document=' . $r['id_document']);
		$this->assertIsArray($this->deposer());
	}

	public function testTrenteDepotsSimultanesDixCrees(): void {
		$source = $this->image();
		$script = TTS_DEPOT . '/tests/integration/bin/deposer.php';
		$env = ['TTS_SITE' => (string) getenv('TTS_SITE')] + getenv();
		$processus = [];
		for ($i = 0; $i < 30; $i++) {
			$p = proc_open([PHP_BINARY, $script, (string) $this->membre, self::envoi(), $source, '30'], [1 => ['pipe', 'w'], 2 => ['pipe', 'w']], $tubes, null, $env);
			$processus[] = [$p, $tubes];
		}
		$crees = $refus = [];
		foreach ($processus as [$p, $tubes]) {
			$sortie = stream_get_contents($tubes[1]);
			$erreurs = stream_get_contents($tubes[2]);
			proc_close($p);
			$r = json_decode(trim((string) $sortie), true);
			$this->assertIsArray($r, "sortie illisible : $sortie $erreurs");
			if (isset($r['id_document'])) {
				$crees[] = (int) $r['id_document'];
				$this->suivre((int) $r['id_document']);
			} else {
				$refus[] = $r['erreur'];
			}
		}
		$this->assertCount(10, $crees);
		$this->assertCount(20, $refus);
		// verrou attendu 30 s : les refus sont des quotas, jamais un verrou occupé
		$this->assertNotContains(_T('tiptap_spip:erreur_depot_occupe'), $refus);
		$this->assertCount(10, tiptap_spip_forum_en_attente_ids($this->membre));
	}
}
```

- [ ] **Step 5: Lancer le test**

```bash
for s in /src/jetables/v4.4.23 /src/jetables/v4.4.31 /src/jetables/v5.0-dev; do TTS_SITE=$s php8.4 vendor/bin/phpunit -c phpunit-integration.xml --filter AttenteTest; done
```

Expected: `OK` trois fois. `testTrenteDepotsSimultanesDixCrees` prend quelques secondes (30
processus sérialisés par le verrou). Sur 4.4.31, les 20 refus sont des quotas (minute ou attente) ;
aucun ne doit être `erreur_depot_occupe` avec une attente de 30 s : si c’est le cas, relever
l’attente du script, pas le quota.

- [ ] **Step 6: Commit**

```bash
git add inc/tiptap_spip_forum_attente.php tests/integration/bin/deposer.php tests/integration/AttenteTest.php tests/unit/ForumTest.php lang/tiptap_spip_fr.php lang/tiptap_spip_en.php
git commit -m "Créer les documents en attente d'un membre sous verrou, avec quotas et envoi idempotent"
```

---

### Task 6: Rattachement au nouveau message

**Files:**
- Modify: `inc/tiptap_spip_forum_attente.php`
- Modify: `tiptap_spip_pipelines.php`
- Modify: `paquet.xml`
- Test: `tests/integration/RattachementTest.php`

**Interfaces:**
- Consumes: `tiptap_spip_forum_documents()` (Task 2), `tiptap_spip_forum_verrou()`,
  `tiptap_spip_forum_liberer()`, `tiptap_spip_forum_en_attente()` (Task 5).
- Produces:
  - `tiptap_spip_forum_lier(int $id_document, int $id_forum, int $id_auteur): bool` — liaison
    `vu=oui` au message, retrait de `-id_auteur` seulement si la liaison est lue en base, statut du
    document recalculé par Médias ; `false` si la liaison n'est pas confirmée ;
  - `tiptap_spip_forum_rattacher(int $id_forum, int $id_auteur, string $texte, float $attente): ?array`
    — documents dont le rattachement est confirmé, `null` si le verrou n’est pas obtenu ;
  - pipelines `tiptap_spip_post_insertion`, `tiptap_spip_post_edition` (ce dernier complété à la
    Task 7 pour la purge des vignettes).

- [ ] **Step 1: Écrire le test en échec**

Créer `tests/integration/RattachementTest.php` :

```php
<?php

declare(strict_types=1);

/** Rattachement par forum_insert_base(), le chemin du formulaire de forum (essai S02). */
final class RattachementTest extends SiteTestCase {
	private int $article = 0;
	private int $membre = 0;

	protected function setUp(): void {
		parent::setUp();
		include_spip('inc/tiptap_spip_forum_attente');
		include_spip('inc/forum_insert');
		$this->article = $this->article('pos');
		$this->membre = $this->membre();
		$this->connecter($this->membre);
	}

	private function deposer(int $id_auteur): int {
		$r = tiptap_spip_forum_creer($this->fichier($this->image(), 'photo.png'), $id_auteur, bin2hex(random_bytes(16)), 2.0);
		$this->assertIsArray($r);
		$this->suivre($r['id_document']);
		return $r['id_document'];
	}

	private function poster(string $texte, string $statut = 'publie'): int {
		$id = (int) forum_insert_base(['titre' => 'TTS', 'texte' => $texte, 'auteur' => 'TTS membre', 'email_auteur' => '', 'nom_site' => '', 'url_site' => ''], 0, 'article', $this->article, $statut);
		$this->assertGreaterThan(0, $id);
		// forum_inserer() prend l'auteur dans la session (session_get('id_auteur'))
		$this->assertSame($this->membre, (int) sql_getfetsel('id_auteur', 'spip_forum', 'id_forum=' . $id));
		// suivi pour le nettoyage (message créé hors de SiteTestCase::message)
		$this->suivreMessage($id);
		return $id;
	}

	private array $messages = [];

	private function suivreMessage(int $id): void {
		$this->messages[] = $id;
	}

	protected function tearDown(): void {
		foreach ($this->messages as $id) {
			sql_delete('spip_documents_liens', ["objet='forum'", 'id_objet=' . $id]);
			sql_delete('spip_forum', 'id_forum=' . $id);
		}
		parent::tearDown();
	}

	public function testSeulsLesDocumentsDesignesEnAttenteSontRattaches(): void {
		$p = $this->deposer($this->membre);
		$p2 = $this->deposer($this->membre);
		$p3 = $this->deposer($this->membre);
		$hors_texte = $this->deposer($this->membre);
		$param = $this->deposer($this->membre);
		$autre = $this->membre();
		$etranger = $this->deposer($autre);
		$id = $this->poster("<doc$p> <img$p2|left> <code><doc$p3></code> <doc$etranger> <doc$hors_texte|id=$param>");
		foreach ([$p, $p2, $p3] as $doc) {
			$this->assertSame(['forum:' . $id], $this->liens($doc), "document $doc rattaché");
			$this->assertSame('oui', sql_getfetsel('vu', 'spip_documents_liens', ['id_document=' . $doc, 'id_objet=' . $id]));
		}
		$this->assertSame(['forum:' . (-$this->membre)], $this->liens($hors_texte), 'paramètre id : non rattaché');
		$this->assertSame(['forum:' . (-$this->membre)], $this->liens($param));
		$this->assertSame(['forum:' . (-$autre)], $this->liens($etranger), 'document d’un autre membre');
		$this->assertSame([], array_values(array_filter(array_map(fn ($d) => $this->liens($d), [$p, $p2, $p3]), fn ($l) => in_array('article:' . $this->article, $l, true))), 'jamais lié à l’article');
	}

	public function testStatutDesDocumentsSuitLeMessage(): void {
		$publie = $this->deposer($this->membre);
		$this->poster("<doc$publie>", 'publie');
		$this->assertSame('publie', sql_getfetsel('statut', 'spip_documents', 'id_document=' . $publie));
		$modere = $this->deposer($this->membre);
		$id = $this->poster("<doc$modere>", 'prop');
		$this->assertSame('prop', sql_getfetsel('statut', 'spip_documents', 'id_document=' . $modere));
		// validation par un modérateur (droit simulé par exception) : statut synchronisé par Médias
		// (medias_post_edition)
		include_spip('action/editer_objet');
		autoriser_exception('instituer', 'forum', $id);
		try {
			objet_instituer('forum', $id, ['statut' => 'publie']);
		} finally {
			autoriser_exception('instituer', 'forum', $id, false);
		}
		$this->assertSame('publie', sql_getfetsel('statut', 'spip_forum', 'id_forum=' . $id));
		$this->assertSame('publie', sql_getfetsel('statut', 'spip_documents', 'id_document=' . $modere));
	}

	public function testModificationUlterieureNeRattacheRien(): void {
		$id = $this->poster('Sans document');
		$p = $this->deposer($this->membre);
		include_spip('action/editer_objet');
		objet_modifier_champs('forum', $id, [], ['texte' => "<doc$p>"]);
		$this->assertSame(['forum:' . (-$this->membre)], $this->liens($p));
	}

	public function testConfirmationRepeteeSansEffet(): void {
		$p = $this->deposer($this->membre);
		$id = $this->poster("<doc$p>");
		$this->assertSame([], tiptap_spip_forum_rattacher($id, $this->membre, "<doc$p>", 0.5));
		$this->assertSame(['forum:' . $id], $this->liens($p));
	}

	/**
	 * Refus de toute liaison d'un document à un message (forum, id positif), le temps de $faire :
	 * déclencheur SQLite temporaire, propre à la connexion du test.
	 */
	private function sansLiaisonAuMessage(callable $faire) {
		$pdo = $GLOBALS['connexions'][0]['link'] ?? null;
		if (!$pdo instanceof PDO || $pdo->getAttribute(PDO::ATTR_DRIVER_NAME) !== 'sqlite') {
			$this->markTestSkipped('site jetable SQLite requis');
		}
		$pdo->exec("CREATE TEMP TRIGGER tts_refus_liaison BEFORE INSERT ON spip_documents_liens WHEN NEW.objet = 'forum' AND NEW.id_objet > 0 BEGIN SELECT RAISE(ABORT, 'tts'); END");
		try {
			return $faire();
		} finally {
			$pdo->exec('DROP TRIGGER IF EXISTS tts_refus_liaison');
		}
	}

	public function testEchecDeLiaisonDocumentGardeEnAttente(): void {
		$p = $this->deposer($this->membre);
		$id = $this->message($this->article, $this->membre, "<doc$p>");
		$this->assertSame([], $this->sansLiaisonAuMessage(fn () => tiptap_spip_forum_rattacher($id, $this->membre, "<doc$p>", 0.5)), 'aucun rattachement annoncé');
		$this->assertSame(['forum:' . (-$this->membre)], $this->liens($p), 'liaison d’attente conservée');
		$this->assertSame([$p], tiptap_spip_forum_rattacher($id, $this->membre, "<doc$p>", 0.5), 'rattaché une fois la liaison possible');
		$this->assertSame(['forum:' . $id], $this->liens($p));
	}

	public function testVerrouOccupeMessageCreeDocumentsEnAttente(): void {
		$p = $this->deposer($this->membre);
		$verrou = tiptap_spip_forum_verrou($this->membre, 0.0);
		try {
			$id = $this->poster("<doc$p>");
		} finally {
			tiptap_spip_forum_liberer($verrou);
		}
		$this->assertGreaterThan(0, $id, 'le message est créé');
		$this->assertSame(['forum:' . (-$this->membre)], $this->liens($p), 'reprise par la tâche (Task 7)');
	}
}
```

- [ ] **Step 2: Lancer le test et vérifier l’échec**

```bash
TTS_SITE=/src/jetables/v4.4.31 php8.4 vendor/bin/phpunit -c phpunit-integration.xml --filter RattachementTest
```

Expected: échecs de `testSeulsLesDocumentsDesignesEnAttenteSontRattaches` (documents restés en
`-id_auteur`) et `testStatutDesDocumentsSuitLeMessage`.

- [ ] **Step 3: Écrire le rattachement**

Ajouter à la fin de `inc/tiptap_spip_forum_attente.php` :

```php
/**
 * Rattache un document en attente à un message : liaison vu=oui, retrait de -id_auteur, statut
 * recalculé par Médias (objet_associer() ne le fait pas). Sous le verrou du membre. La liaison
 * d'attente n'est retirée qu'une fois la liaison au message lue en base : sinon le document, lié à
 * rien, échapperait à la reprise et au nettoyage. objet_associer() rend 0 aussi pour un lien déjà
 * présent : la base seule décide.
 *
 * @return bool  liaison au message confirmée
 */
function tiptap_spip_forum_lier(int $id_document, int $id_forum, int $id_auteur): bool {
	include_spip('action/editer_liens');
	include_spip('action/editer_document');
	objet_associer(['document' => $id_document], ['forum' => $id_forum], ['vu' => 'oui']);
	if (!sql_countsel('spip_documents_liens', ['id_document=' . $id_document, "objet='forum'", 'id_objet=' . $id_forum])) {
		return false;
	}
	sql_delete('spip_documents_liens', ['id_document=' . $id_document, "objet='forum'", 'id_objet=' . (-$id_auteur)]);
	document_instituer($id_document);
	return true;
}

/**
 * Rattache au message les documents en attente du membre que son texte désigne (reconnaissance
 * commune). Un document lié ailleurs n'est pas déplacé.
 *
 * @return ?int[]  documents rattachés ; null si le verrou n'est pas obtenu (la reprise s'en chargera)
 */
function tiptap_spip_forum_rattacher(int $id_forum, int $id_auteur, string $texte, float $attente): ?array {
	$designes = tiptap_spip_forum_documents($texte);
	if (!$designes) {
		return [];
	}
	$verrou = tiptap_spip_forum_verrou($id_auteur, $attente);
	if (!$verrou) {
		return null;
	}
	try {
		$rattaches = [];
		foreach (array_intersect($designes, tiptap_spip_forum_en_attente_ids($id_auteur)) as $id_document) {
			if (tiptap_spip_forum_lier($id_document, $id_forum, $id_auteur)) {
				$rattaches[] = $id_document;
			}
		}
		return $rattaches;
	} finally {
		tiptap_spip_forum_liberer($verrou);
	}
}
```

- [ ] **Step 4: Brancher `post_insertion` et `post_edition`**

Ajouter à la fin de `tiptap_spip_pipelines.php` :

```php
/**
 * Nouveau message de forum : noté pour son post_edition. forum_insert_base() crée le message
 * (post_insertion, texte encore vide), puis enregistre son contenu (post_edition), puis notifie
 * (essai S02, SPIP 4.4.21 à 5).
 */
function tiptap_spip_post_insertion($flux) {
	if (($flux['args']['table'] ?? '') === 'spip_forum') {
		$GLOBALS['tiptap_spip_forum_nouveaux'][(int) $flux['args']['id_objet']] = true;
	}
	return $flux;
}

/**
 * Rattachement des documents en attente au message créé dans la même requête, si le membre en
 * session en est l'auteur. Une modification ultérieure (modération…) ne rattache rien. Le message
 * n'échoue jamais : sans verrou dans le délai, la tâche périodique reprendra ses documents.
 */
function tiptap_spip_post_edition($flux) {
	if (($flux['args']['table'] ?? '') === 'spip_forum') {
		$id_forum = (int) ($flux['args']['id_objet'] ?? 0);
		if (!empty($GLOBALS['tiptap_spip_forum_nouveaux'][$id_forum])) {
			unset($GLOBALS['tiptap_spip_forum_nouveaux'][$id_forum]);
			$session = (int) ($GLOBALS['visiteur_session']['id_auteur'] ?? 0);
			$ligne = sql_fetsel('texte, id_auteur', 'spip_forum', 'id_forum=' . $id_forum);
			if ($session > 0 && $ligne && (int) $ligne['id_auteur'] === $session) {
				include_spip('inc/tiptap_spip_forum_attente');
				tiptap_spip_forum_rattacher($id_forum, $session, (string) $ligne['texte'], TIPTAP_SPIP_FORUM_VERROU_RATTACHEMENT);
			}
		}
	}
	return $flux;
}
```

Dans `paquet.xml`, ajouter avec les autres pipelines :

```xml
	<pipeline nom="post_insertion" inclure="tiptap_spip_pipelines.php" />
	<pipeline nom="post_edition" inclure="tiptap_spip_pipelines.php" />
```

- [ ] **Step 5: Recalculer les plugins et lancer le test**

```bash
for s in /src/jetables/v4.4.23 /src/jetables/v4.4.31 /src/jetables/v5.0-dev; do
	# SPIP 5 : le conteneur compilé (pipelines) n'est pas reconstruit par « activer »
	rm -f "$s"/tmp/cache/boot/container.prod.php*
	SPIP_ROOT=$s php8.4 tests/e2e/site.php activer tiptap_spip
	TTS_SITE=$s php8.4 vendor/bin/phpunit -c phpunit-integration.xml --filter RattachementTest
done
```

Expected: `OK` trois fois. Si `testStatutDesDocumentsSuitLeMessage` échoue à la première assertion, Médias ne déduit
pas le statut d’un document lié à un forum : **s’arrêter et le signaler** (la spec demande la
synchronisation ; le mécanisme serait à décider).

- [ ] **Step 6: Commit**

```bash
git add inc/tiptap_spip_forum_attente.php tiptap_spip_pipelines.php paquet.xml tests/integration/RattachementTest.php
git commit -m "Rattacher au nouveau message les documents en attente que son texte désigne"
```

---

### Task 7: Reprise, nettoyage à 48 heures et purge des vignettes

**Files:**
- Modify: `inc/tiptap_spip_forum_attente.php`
- Create: `genie/tiptap_spip_forum_nettoyer.php`
- Modify: `tiptap_spip_pipelines.php`
- Modify: `paquet.xml`
- Test: `tests/integration/NettoyageTest.php`

**Interfaces:**
- Consumes: Tasks 5 et 6.
- Produces:
  - `tiptap_spip_forum_supprimer(int $id_document): bool` — suppression par Médias sous exception
    limitée au document ;
  - `tiptap_spip_forum_purger_vignettes(string $fichier): int` — réductions, original et variantes
    tournées supprimés ;
  - `tiptap_spip_forum_auteurs_a_entretenir(): int[]` ;
  - `tiptap_spip_forum_entretenir(int $id_auteur, int $maintenant): ?array` —
    `['repris' => int[], 'supprimes' => int[]]`, `null` si le verrou n’est pas obtenu ;
  - `genie_tiptap_spip_forum_nettoyer_dist($t): int` ;
  - pipeline `tiptap_spip_taches_generales_cron`.

- [ ] **Step 1: Écrire le test en échec**

Créer `tests/integration/NettoyageTest.php` :

```php
<?php

declare(strict_types=1);

final class NettoyageTest extends SiteTestCase {
	private int $article = 0;
	private int $membre = 0;

	protected function setUp(): void {
		parent::setUp();
		include_spip('inc/tiptap_spip_forum_attente');
		$this->article = $this->article();
		$this->membre = $this->membre();
		$this->connecter($this->membre);
	}

	private function deposer(): int {
		$r = tiptap_spip_forum_creer($this->fichier($this->image(600, 400), 'photo.png'), $this->membre, bin2hex(random_bytes(16)), 2.0);
		$this->assertIsArray($r);
		$this->suivre($r['id_document']);
		return $r['id_document'];
	}

	private function vieillir(int $id_document, int $secondes): void {
		$date = date('Y-m-d H:i:s', time() - $secondes);
		sql_updateq('spip_documents', ['date' => $date, 'maj' => $date], 'id_document=' . $id_document);
	}

	private function existe(int $id_document): bool {
		return (bool) sql_countsel('spip_documents', 'id_document=' . $id_document);
	}

	public function testRepriseAuPlusAncienMessageQuiLeDesigne(): void {
		$p = $this->deposer();
		$this->vieillir($p, 3600);
		$ancien = $this->message($this->article, $this->membre, 'avant le document', 'publie', ['date_heure' => date('Y-m-d H:i:s', time() - 7200)]);
		$premier = $this->message($this->article, $this->membre, "<doc$p>", 'publie', ['date_heure' => date('Y-m-d H:i:s', time() - 1800)]);
		$second = $this->message($this->article, $this->membre, "<doc$p>", 'publie', ['date_heure' => date('Y-m-d H:i:s', time() - 600)]);
		$autre = $this->message($this->article, $this->membre(), "<doc$p>");
		$r = tiptap_spip_forum_entretenir($this->membre, time());
		$this->assertSame([$p], $r['repris']);
		$this->assertSame(['forum:' . $premier], $this->liens($p));
		$this->assertSame('publie', sql_getfetsel('statut', 'spip_documents', 'id_document=' . $p));
	}

	public function testSuppressionApres48HeuresSeulementDesDocumentsEnAttente(): void {
		$vieux = $this->deposer();
		$recent = $this->deposer();
		$rattache = $this->deposer();
		$message = $this->message($this->article, $this->membre, 'x');
		tiptap_spip_forum_lier($rattache, $message, $this->membre);
		foreach ([$vieux, $rattache] as $d) {
			$this->vieillir($d, 49 * 3600);
		}
		$this->vieillir($recent, 47 * 3600);
		$ailleurs = $this->deposer();
		sql_insertq('spip_documents_liens', ['id_document' => $ailleurs, 'objet' => 'article', 'id_objet' => $this->article, 'vu' => 'non']);
		$this->vieillir($ailleurs, 49 * 3600);
		$fichier = get_spip_doc((string) sql_getfetsel('fichier', 'spip_documents', 'id_document=' . $vieux));
		$r = tiptap_spip_forum_entretenir($this->membre, time());
		$this->assertSame([$vieux], $r['supprimes']);
		$this->assertFalse($this->existe($vieux));
		$this->assertFileDoesNotExist($fichier);
		$this->assertTrue($this->existe($recent));
		$this->assertTrue($this->existe($rattache), 'rattaché : jamais supprimé');
		$this->assertTrue($this->existe($ailleurs), 'lié ailleurs : jamais supprimé');
		$this->assertFalse(autoriser('supprimer', 'document', $recent), 'exception retirée');
	}

	public function testRattachementEntreSelectionEtSuppressionPreserveLeDocument(): void {
		// le rattachement prend le verrou : le nettoyage, qui le prend aussi, ne peut pas
		// supprimer un document rattaché entre sa sélection et sa suppression (essai S04, G)
		$p = $this->deposer();
		$this->vieillir($p, 49 * 3600);
		$message = $this->message($this->article, $this->membre, "<doc$p>", 'publie', ['date_heure' => date('Y-m-d H:i:s', time() - 60)]);
		$verrou = tiptap_spip_forum_verrou($this->membre, 0.0);
		try {
			$this->assertNull(tiptap_spip_forum_entretenir($this->membre, time()), 'verrou occupé : rien fait');
			tiptap_spip_forum_lier($p, $message, $this->membre);
		} finally {
			tiptap_spip_forum_liberer($verrou);
		}
		tiptap_spip_forum_entretenir($this->membre, time());
		$this->assertTrue($this->existe($p));
		$this->assertSame(['forum:' . $message], $this->liens($p));
	}

	/**
	 * Refus de toute liaison d'un document à un message (forum, id positif), le temps de $faire :
	 * déclencheur SQLite temporaire, propre à la connexion du test.
	 */
	private function sansLiaisonAuMessage(callable $faire) {
		$pdo = $GLOBALS['connexions'][0]['link'] ?? null;
		if (!$pdo instanceof PDO || $pdo->getAttribute(PDO::ATTR_DRIVER_NAME) !== 'sqlite') {
			$this->markTestSkipped('site jetable SQLite requis');
		}
		$pdo->exec("CREATE TEMP TRIGGER tts_refus_liaison BEFORE INSERT ON spip_documents_liens WHEN NEW.objet = 'forum' AND NEW.id_objet > 0 BEGIN SELECT RAISE(ABORT, 'tts'); END");
		try {
			return $faire();
		} finally {
			$pdo->exec('DROP TRIGGER IF EXISTS tts_refus_liaison');
		}
	}

	public function testEchecDeLiaisonALaRepriseDocumentGardeEnAttente(): void {
		$p = $this->deposer();
		$this->vieillir($p, 3600);
		$message = $this->message($this->article, $this->membre, "<doc$p>", 'publie', ['date_heure' => date('Y-m-d H:i:s', time() - 60)]);
		$r = $this->sansLiaisonAuMessage(fn () => tiptap_spip_forum_entretenir($this->membre, time()));
		$this->assertSame([], $r['repris']);
		$this->assertSame(['forum:' . (-$this->membre)], $this->liens($p));
		$this->assertSame([$p], tiptap_spip_forum_entretenir($this->membre, time())['repris']);
		$this->assertSame(['forum:' . $message], $this->liens($p));
	}

	public function testTableDEnvoisEpuree(): void {
		$p = $this->deposer();
		$this->vieillir($p, 49 * 3600);
		$this->assertCount(1, tiptap_spip_forum_envois($this->membre));
		tiptap_spip_forum_entretenir($this->membre, time());
		$this->assertSame([], tiptap_spip_forum_envois($this->membre));
		$this->assertContains($this->membre, tiptap_spip_forum_auteurs_a_entretenir(), 'table d’envois encore présente : membre à entretenir');
	}

	public function testVignettesPurgeesALaSuppression(): void {
		$p = $this->deposer();
		$fichier = (string) sql_getfetsel('fichier', 'spip_documents', 'id_document=' . $p);
		include_spip('inc/filtres_images_mini');
		// réglage habituel d'un site configuré, absent d'un site jetable (essai S03)
		$this->meta('image_process', $GLOBALS['meta']['image_process'] ?? 'gd2');
		$img = image_reduire(get_spip_doc($fichier), 300);
		$vignette = preg_replace(',^(\.\./)+,', '', explode('?', (string) extraire_attribut($img, 'src'))[0]);
		$this->assertFileExists(_DIR_RACINE . $vignette, 'vignette calculée');
		$this->assertStringContainsString('cache-vignettes', $vignette);
		$this->assertTrue(tiptap_spip_forum_supprimer($p));
		$this->assertFileDoesNotExist(_DIR_RACINE . $vignette);
	}

	public function testRotationPuisSuppressionNeLaisseAucunFichier(): void {
		// rotation native de Médias : le document passe à X-<aléa>-r90.png, l'original X-<aléa>.png
		// reste dans IMG/ pour les rotations suivantes, chaque version a ses réductions
		$p = $this->deposer();
		include_spip('inc/filtres_images_mini');
		include_spip('action/tourner');
		$this->meta('image_process', $GLOBALS['meta']['image_process'] ?? 'gd2');
		$reduire = static function (int $id): string {
			$img = image_reduire(get_spip_doc((string) sql_getfetsel('fichier', 'spip_documents', 'id_document=' . $id)), 300);
			return _DIR_RACINE . preg_replace(',^(\.\./)+,', '', explode('?', (string) extraire_attribut($img, 'src'))[0]);
		};
		$original = get_spip_doc((string) sql_getfetsel('fichier', 'spip_documents', 'id_document=' . $p));
		$fichiers = [$original, $reduire($p)];
		try {
			action_tourner_post($p, 90);
			$this->assertMatchesRegularExpression('/-[0-9a-f]{16}-r90\.png$/', (string) sql_getfetsel('fichier', 'spip_documents', 'id_document=' . $p));
			$fichiers[] = $reduire($p);
			action_tourner_post($p, 90);
			$tourne = get_spip_doc((string) sql_getfetsel('fichier', 'spip_documents', 'id_document=' . $p));
			$this->assertMatchesRegularExpression('/-[0-9a-f]{16}-r180\.png$/', $tourne);
			$fichiers[] = $tourne;
			$fichiers[] = $reduire($p);
			foreach ($fichiers as $f) {
				$this->assertFileExists($f);
			}
			$this->assertTrue(tiptap_spip_forum_supprimer($p));
			foreach ($fichiers as $f) {
				$this->assertFileDoesNotExist($f);
			}
		} finally {
			foreach ($fichiers as $f) {
				@unlink($f);
			}
		}
	}

	public function testVignettesDUnDocumentOrdinaireNonTouchees(): void {
		$this->assertSame(0, tiptap_spip_forum_purger_vignettes('png/photo.png'));
	}

	public function testTacheDeclaree(): void {
		$this->assertArrayHasKey('tiptap_spip_forum_nettoyer', pipeline('taches_generales_cron', []));
		include_spip('genie/tiptap_spip_forum_nettoyer');
		$this->assertSame(1, genie_tiptap_spip_forum_nettoyer_dist(time()));
	}
}
```

- [ ] **Step 2: Lancer le test et vérifier l’échec**

```bash
TTS_SITE=/src/jetables/v4.4.31 php8.4 vendor/bin/phpunit -c phpunit-integration.xml --filter NettoyageTest
```

Expected: `Call to undefined function tiptap_spip_forum_entretenir()`.

- [ ] **Step 3: Écrire la reprise, le nettoyage et la purge**

Ajouter à la fin de `inc/tiptap_spip_forum_attente.php` :

```php
/** Document en attente supprimé après 48 heures sans modification (maj). */
const TIPTAP_SPIP_FORUM_ATTENTE_DUREE = 48 * 3600;

/**
 * Suppression par Médias, sous une exception limitée au document : la tâche n'a pas de session, et
 * action_supprimer_document_dist() exige autoriser('supprimer', 'document') (essai S03).
 */
function tiptap_spip_forum_supprimer(int $id_document): bool {
	include_spip('inc/autoriser');
	$supprimer = charger_fonction('supprimer_document', 'action');
	autoriser_exception('supprimer', 'document', $id_document);
	try {
		return (bool) $supprimer($id_document);
	} finally {
		autoriser_exception('supprimer', 'document', $id_document, false);
	}
}

/**
 * Fichiers dérivés d'un document de forum supprimé, que Médias laisse en place (essai S03, relecture
 * de Codex) : réductions de local/cache-vignettes/ (même nom de base suivi d'un hachage), et, après
 * une rotation native (X-<aléa>-r90.png), l'original X-<aléa>.png gardé pour les rotations suivantes
 * et ses autres variantes tournées. Seuls les fichiers nommés par le service sont concernés : leur
 * aléa rend la racine unique. Comparaison par préfixe, sans motif glob (le nom vient du membre).
 *
 * @return int  fichiers supprimés
 */
function tiptap_spip_forum_purger_vignettes(string $fichier): int {
	if (!preg_match('/^(.*-[0-9a-f]{16})(?:-r(?:90|180|270))?$/', pathinfo($fichier, PATHINFO_FILENAME), $m)) {
		return 0;
	}
	$racine = $m[1];
	$n = 0;
	$cache = _DIR_VAR . 'cache-vignettes/';
	$dossiers = [$cache];
	foreach (@scandir($cache) ?: [] as $sous) {
		if ($sous[0] !== '.' && is_dir($cache . $sous)) {
			$dossiers[] = $cache . $sous . '/';
		}
	}
	foreach ($dossiers as $dossier) {
		foreach (@scandir($dossier) ?: [] as $nom) {
			if (str_starts_with($nom, $racine . '-') && is_file($dossier . $nom) && @unlink($dossier . $nom)) {
				$n++;
			}
		}
	}
	// original et variantes tournées, dans le dossier du document, s'ils ne servent à aucun document
	$extension = pathinfo($fichier, PATHINFO_EXTENSION);
	$dossier = pathinfo($fichier, PATHINFO_DIRNAME);
	$prefixe = ($dossier === '.' || $dossier === '' ? '' : $dossier . '/') . $racine;
	foreach (['', '-r90', '-r180', '-r270'] as $variante) {
		$relatif = $prefixe . $variante . ($extension !== '' ? '.' . $extension : '');
		$chemin = get_spip_doc($relatif);
		if (is_file($chemin) && !sql_countsel('spip_documents', 'fichier=' . sql_quote($relatif)) && @unlink($chemin)) {
			$n++;
		}
	}
	return $n;
}

/** @return int[] membres qui ont des documents en attente ou une table d'envois */
function tiptap_spip_forum_auteurs_a_entretenir(): array {
	$ids = array_map(static fn ($l) => -(int) $l['id_objet'], sql_allfetsel('DISTINCT id_objet', 'spip_documents_liens', ["objet='forum'", 'id_objet<0']));
	foreach (glob(tiptap_spip_forum_dossier() . 'envois-*.json') ?: [] as $fichier) {
		if (preg_match('/envois-(\d+)\.json$/', $fichier, $m)) {
			$ids[] = (int) $m[1];
		}
	}
	return array_values(array_unique(array_filter($ids, static fn ($id) => $id > 0)));
}

/**
 * Entretien d'un membre, sous son verrou : reprise des documents qu'un de ses messages désigne
 * (rattachés au plus ancien message créé après eux), suppression de ceux restés plus de 48 heures
 * sans modification, puis épuration de la table d'envois.
 *
 * @return ?array{repris: int[], supprimes: int[]}  null si le verrou n'est pas obtenu
 */
function tiptap_spip_forum_entretenir(int $id_auteur, int $maintenant): ?array {
	$verrou = tiptap_spip_forum_verrou($id_auteur, TIPTAP_SPIP_FORUM_VERROU_RATTACHEMENT);
	if (!$verrou) {
		return null;
	}
	try {
		$repris = [];
		$supprimes = [];
		$attente = tiptap_spip_forum_en_attente($id_auteur);
		if ($attente) {
			$premier = min(array_column($attente, 'date'));
			$messages = sql_allfetsel('id_forum, texte, date_heure', 'spip_forum', ['id_auteur=' . $id_auteur, 'date_heure>=' . sql_quote($premier)], '', 'date_heure, id_forum');
			foreach ($attente as $id_document => $d) {
				foreach ($messages as $m) {
					if ($m['date_heure'] >= $d['date'] && in_array($id_document, tiptap_spip_forum_documents((string) $m['texte']), true)) {
						// échec : le document reste en attente, repris à la prochaine passe
						if (tiptap_spip_forum_lier($id_document, (int) $m['id_forum'], $id_auteur)) {
							$repris[] = $id_document;
						}
						continue 2;
					}
				}
			}
			// liaisons relues sous le verrou : un document rattaché depuis la sélection n'est plus là
			$limite = date('Y-m-d H:i:s', $maintenant - TIPTAP_SPIP_FORUM_ATTENTE_DUREE);
			foreach (tiptap_spip_forum_en_attente($id_auteur) as $id_document => $d) {
				if ($d['maj'] < $limite && tiptap_spip_forum_supprimer($id_document)) {
					$supprimes[] = $id_document;
				}
			}
		}
		$envois = tiptap_spip_forum_envois($id_auteur);
		if ($envois) {
			$existants = array_map('intval', array_column(sql_allfetsel('id_document', 'spip_documents', sql_in('id_document', array_values($envois))), 'id_document'));
			$gardes = array_filter($envois, static fn ($id) => in_array($id, $existants, true));
			if (count($gardes) !== count($envois)) {
				tiptap_spip_forum_envois($id_auteur, $gardes);
			}
		}
		return ['repris' => $repris, 'supprimes' => $supprimes];
	} finally {
		tiptap_spip_forum_liberer($verrou);
	}
}
```

Créer `genie/tiptap_spip_forum_nettoyer.php` :

```php
<?php

/**
 * Tâche horaire du dépôt en forum (spec dépôt en forum, « Nettoyage ») : reprise des documents en
 * attente qu'un message désigne, suppression après 48 heures, épuration des tables d'envois.
 */

if (!defined('_ECRIRE_INC_VERSION')) {
	return;
}

function genie_tiptap_spip_forum_nettoyer_dist($t) {
	include_spip('inc/tiptap_spip_forum_attente');
	foreach (tiptap_spip_forum_auteurs_a_entretenir() as $id_auteur) {
		tiptap_spip_forum_entretenir($id_auteur, time());
	}
	return 1;
}
```

Dans `tiptap_spip_pipelines.php`, compléter `tiptap_spip_post_edition()` : remplacer la dernière
ligne `return $flux;` de la fonction par

```php
	// document supprimé (par la tâche ou par un administrateur) : ses réductions aussi
	if (($flux['args']['action'] ?? '') === 'supprimer_document' && is_array($flux['args']['document'] ?? null)) {
		include_spip('inc/tiptap_spip_forum_attente');
		tiptap_spip_forum_purger_vignettes((string) ($flux['args']['document']['fichier'] ?? ''));
	}
	return $flux;
```

et ajouter à la fin du fichier :

```php
/** Tâche horaire du dépôt en forum. */
function tiptap_spip_taches_generales_cron($taches) {
	$taches['tiptap_spip_forum_nettoyer'] = 3600;
	return $taches;
}
```

Dans `paquet.xml`, ajouter :

```xml
	<pipeline nom="taches_generales_cron" inclure="tiptap_spip_pipelines.php" />
```

- [ ] **Step 4: Recalculer les plugins et lancer les tests**

```bash
for s in /src/jetables/v4.4.23 /src/jetables/v4.4.31 /src/jetables/v5.0-dev; do
	# SPIP 5 : le conteneur compilé (pipelines) n'est pas reconstruit par « activer »
	rm -f "$s"/tmp/cache/boot/container.prod.php*
	SPIP_ROOT=$s php8.4 tests/e2e/site.php activer tiptap_spip
	TTS_SITE=$s php8.4 vendor/bin/phpunit -c phpunit-integration.xml
done
```

Expected: `OK` trois fois, pour toute la suite d’intégration. Si `testVignettesPurgeesALaSuppression`
échoue à « vignette calculée », le site n’a pas de bibliothèque d’images : vérifier que l’extension
GD de `php8.4` est chargée (`php8.4 -m | grep -i gd`).

- [ ] **Step 5: Commit**

```bash
git add inc/tiptap_spip_forum_attente.php genie/tiptap_spip_forum_nettoyer.php tiptap_spip_pipelines.php paquet.xml tests/integration/NettoyageTest.php
git commit -m "Reprendre et nettoyer les documents en attente, et purger leurs vignettes"
```

---
### Task 8: Contexte de contribution du formulaire de services

**Files:**
- Modify: `formulaires/tiptap_spip.php`
- Modify: `inclure/tiptap_spip_services.html`
- Modify: `tiptap_spip_pipelines.php` (`tiptap_spip_contextes`, `tiptap_spip_contexte_formulaire`,
  `tiptap_spip_formulaire_fond`)
- Test: `tests/unit/FormulaireFondTest.php`, `tests/integration/ContributionTest.php`

**Interfaces:**
- Consumes: `tiptap_spip_forum_disponible()`, `tiptap_spip_forum_depot()`,
  `tiptap_spip_forum_extensions()`, `tiptap_spip_forum_controler_image()` (Task 4) ;
  `tiptap_spip_forum_creer()` (Task 5) ; `tiptap_spip_forum_modele_seul()` (Task 2) ;
  `tiptap_spip_forum_en_attente_ids()` (Task 3).
- Produces:
  - balise `#FORMULAIRE_TIPTAP_SPIP{objet, id_objet, champ, contribution, id_parent, id_auteur}` ;
    les trois derniers arguments valent `''`, `0`, `0` pour le contexte éditorial (inchangé) ;
  - `tiptap_spip_autoriser_contribution(string $contribution, string $objet, int $id_objet, int $id_parent, int $id_auteur): bool` ;
  - `tiptap_spip_verifier_contribution(string $objet, int $id_objet, string $contribution, int $id_parent, int $id_auteur): array` ;
  - `tiptap_spip_forum_previsu_modele(string $modele): string` ;
  - un contexte déclaré par `tiptap_spip_contextes` peut renvoyer, en plus de `objet`,
    `id_objet`, `champs` : `contribution` (chaîne), `id_parent` (entier), `id_auteur` (entier) et
    `barre` (barre d’outils posée sur les textareas, `minimale` par défaut) ;
  - paramètres POST du service de contribution : `operation`, `modele`, `envoi` (32 caractères
    hexadécimaux), `cle_ajouter_document` (clé native du formulaire de forum), fichier `fichier`.

- [ ] **Step 1: Écrire le test unitaire en échec (passage du contexte de contribution)**

Dans `tests/unit/FormulaireFondTest.php`, ajouter à la classe :

```php
	public function testContexteDeContributionTransmisAuxServicesEtBarreDeclaree(): void {
		$recus = [];
		$GLOBALS['_test_fonds']['inclure/tiptap_spip_services'] = static function (array $c) use (&$recus) {
			$recus[] = $c;
			return '<div class="tts-services" hidden data-tts-instance=""><form></form></div>';
		};
		$GLOBALS['_test_pipelines']['tiptap_spip_contextes'] = static fn (array $c) => $c + [
			'contribuer' => static fn (array $args) => ['objet' => 'article', 'id_objet' => 7, 'champs' => ['texte'], 'contribution' => 'forum', 'id_parent' => 3, 'id_auteur' => 12, 'barre' => 'forum'],
		];
		$data = tiptap_spip_formulaire_fond(self::fluxCvt('contribuer', [], '<form action="x"><textarea name="texte"></textarea></form>'))['data'];

		$this->assertSame([['objet' => 'article', 'id_objet' => 7, 'champ' => 'texte', 'contribution' => 'forum', 'id_parent' => 3, 'id_auteur' => 12]], $recus);
		$this->assertStringContainsString('<textarea data-tts-toolbar="forum" name="texte">', $data);
	}

	public function testContexteEditorialSansContribution(): void {
		$recus = [];
		$GLOBALS['_test_fonds']['inclure/tiptap_spip_services'] = static function (array $c) use (&$recus) {
			$recus[] = $c;
			return '<div class="tts-services" hidden data-tts-instance=""><form></form></div>';
		};
		$GLOBALS['_test_config']['tiptap_spip'] = ['champs' => ['article' => ['texte']]];
		tiptap_spip_formulaire_fond(self::flux('editer_article', ['type' => 'article', 'id' => 12]));

		$this->assertSame([['objet' => 'article', 'id_objet' => 12, 'champ' => 'texte', 'contribution' => '', 'id_parent' => 0, 'id_auteur' => 0]], $recus);
	}
```

Run: `php8.4 vendor/bin/phpunit --testsuite unit --filter FormulaireFondTest`
Expected: deux échecs (clés `contribution`, `id_parent`, `id_auteur` absentes ; barre `minimale`).

- [ ] **Step 2: Transmettre le contexte de contribution**

Dans `tiptap_spip_pipelines.php`, fonction `tiptap_spip_contexte_formulaire()` :

1. compléter le `@return` du docblock par `contribution: string, id_parent: int, id_auteur: int,
   barre: string` et ajouter à la description : « contribution : contexte de contribution du
   formulaire de services (spec dépôt en forum), vide pour l’édition d’un objet ; barre : barre
   d’outils posée par marquer » ;
2. dans le `return` de la branche `editer_`, ajouter
   `'contribution' => '', 'id_parent' => 0, 'id_auteur' => 0, 'barre' => 'minimale'` ;
3. remplacer le `return [...]` final par :

```php
	return [
		'objet' => (string) ($c['objet'] ?? ''),
		'id_objet' => max(0, intval($c['id_objet'] ?? 0)),
		'champs' => array_values(array_map('strval', $c['champs'])),
		'marquer' => true,
		'contribution' => (string) ($c['contribution'] ?? ''),
		'id_parent' => max(0, intval($c['id_parent'] ?? 0)),
		'id_auteur' => max(0, intval($c['id_auteur'] ?? 0)),
		'barre' => preg_match('/^\w+$/', (string) ($c['barre'] ?? '')) ? (string) $c['barre'] : 'minimale',
	];
```

Dans `tiptap_spip_formulaire_fond()`, remplacer l’appel à `recuperer_fond` de la boucle par :

```php
		$services .= recuperer_fond('inclure/tiptap_spip_services', [
			'objet' => $c['objet'],
			'id_objet' => $c['id_objet'],
			'champ' => $champ,
			'contribution' => $c['contribution'],
			'id_parent' => $c['id_parent'],
			'id_auteur' => $c['id_auteur'],
		]);
```

et la chaîne de remplacement du marquage `'<textarea data-tts-toolbar="minimale"'` par
`'<textarea data-tts-toolbar="' . $c['barre'] . '"'`.

Dans `inclure/tiptap_spip_services.html`, remplacer la ligne de la balise par :

```html
#FORMULAIRE_TIPTAP_SPIP{#ENV{objet}, #ENV{id_objet}, #ENV{champ}, #ENV{contribution}, #ENV{id_parent}, #ENV{id_auteur}}
```

Run: `php8.4 vendor/bin/phpunit --testsuite unit`
Expected: `OK`.

- [ ] **Step 3: Déclarer le contexte du formulaire de forum**

Dans `tiptap_spip_contextes()`, ajouter au tableau `$contextes`, après `configurer_identite` :

```php
		// forums publics (spec dépôt en forum) : membre connecté, dépôt disponible ; arguments de
		// #FORMULAIRE_FORUM : objet, id_objet, id_forum (parent)
		'forum' => static function (array $args): ?array {
			$id_auteur = (int) ($GLOBALS['visiteur_session']['id_auteur'] ?? 0);
			$objet = (string) ($args[0] ?? '');
			$id_objet = (int) ($args[1] ?? 0);
			$id_forum = (int) ($args[2] ?? 0);
			if ($id_auteur <= 0) {
				return null;
			}
			include_spip('inc/tiptap_spip_forum');
			if (!tiptap_spip_forum_disponible($objet, $id_objet, $id_forum)) {
				return null;
			}
			return ['objet' => $objet, 'id_objet' => $id_objet, 'champs' => ['texte'], 'contribution' => 'forum', 'id_parent' => $id_forum, 'id_auteur' => $id_auteur, 'barre' => 'forum'];
		},
```

- [ ] **Step 4: Écrire le test d’intégration en échec**

Créer `tests/integration/ContributionTest.php` :

```php
<?php

declare(strict_types=1);

/** Formulaire de services en contexte de contribution, fonctions CVT appelées directement. */
final class ContributionTest extends SiteTestCase {
	private int $article = 0;
	private int $membre = 0;

	protected function setUp(): void {
		parent::setUp();
		include_spip('formulaires/tiptap_spip');
		include_spip('inc/tiptap_spip_forum_attente');
		include_spip('inc/securiser_action');
		$this->article = $this->article('pos');
		$this->membre = $this->membre();
		$this->connecter($this->membre);
		foreach (['operation', 'modele', 'envoi', 'cle_ajouter_document'] as $cle) {
			set_request($cle, null);
		}
	}

	private function args(?int $id_auteur = null): array {
		return ['article', $this->article, 'texte', 'forum', 0, $id_auteur ?? $this->membre];
	}

	private function deposer(int $id_auteur): int {
		$r = tiptap_spip_forum_creer($this->fichier($this->image(), 'photo.png'), $id_auteur, bin2hex(random_bytes(16)), 2.0);
		$this->assertIsArray($r);
		$this->suivre($r['id_document']);
		return $r['id_document'];
	}

	public function testChargerAnnonceLeDepotDuForum(): void {
		$v = formulaires_tiptap_spip_charger_dist(...$this->args());
		$this->assertIsArray($v);
		$this->assertContains('png', $v['_depot']['documents']);
		$this->assertNotContains('svg', $v['_depot']['documents']);
	}

	public function testChargerRefuse(): void {
		$this->assertFalse(formulaires_tiptap_spip_charger_dist(...$this->args($this->membre + 1)), 'autre membre que celui du contexte');
		$this->deconnecter();
		$this->assertFalse(formulaires_tiptap_spip_charger_dist(...$this->args()), 'déconnexion après ouverture');
		$this->connecter($this->membre);
		$this->meta('creer_htaccess', 'oui');
		$this->assertFalse(formulaires_tiptap_spip_charger_dist(...$this->args()));
		$this->meta('creer_htaccess', null);
		$this->assertFalse(formulaires_tiptap_spip_charger_dist('article', $this->article, 'texte', 'autre', 0, $this->membre), 'contribution inconnue');
		$this->assertFalse(formulaires_tiptap_spip_charger_dist('article', $this->article(), 'texte', '', 0, 0), 'contexte éditorial : droit de modifier l’article exigé');
	}

	public function testOperationsLimitees(): void {
		foreach (['titre_lien', 'rechercher', 'glossaire', 'idiomes', ''] as $operation) {
			set_request('operation', $operation);
			$this->assertArrayHasKey('operation', formulaires_tiptap_spip_verifier_dist(...$this->args()), $operation);
		}
	}

	public function testApercuDesSeulsDocumentsEnAttenteDuMembre(): void {
		$p = $this->deposer($this->membre);
		$autre = $this->deposer($this->membre());
		$article_doc = $this->deposer($this->membre);
		sql_delete('spip_documents_liens', 'id_document=' . $article_doc);
		sql_insertq('spip_documents_liens', ['id_document' => $article_doc, 'objet' => 'article', 'id_objet' => $this->article, 'vu' => 'non']);
		set_request('operation', 'previsu_modele');
		set_request('modele', "<doc$p>");
		$this->assertSame([], formulaires_tiptap_spip_verifier_dist(...$this->args()));
		$html = json_decode(formulaires_tiptap_spip_traiter_dist(...$this->args())['message_ok'], true)['resultat'];
		$fichier = basename((string) sql_getfetsel('fichier', 'spip_documents', 'id_document=' . $p));
		$this->assertStringContainsString($fichier, $html);
		$refus = [];
		foreach (["<doc$autre>", "<doc$article_doc>", '<doc999999999>', '<article1>', "<doc$p|id=$autre>", "<doc$p> <doc$p>", "<doc$p|legende|titre=<article1>>"] as $modele) {
			set_request('modele', $modele);
			$refus[$modele] = formulaires_tiptap_spip_verifier_dist(...$this->args());
		}
		// même réponse pour tous les refus : rien ne dit si le document existe
		$this->assertCount(1, array_unique(array_map('serialize', $refus)));
		$this->assertArrayHasKey('modele', reset($refus));
	}

	public function testDepotRefuseSansCleNativeOuIdentifiantDEnvoi(): void {
		set_request('operation', 'deposer_document');
		set_request('envoi', bin2hex(random_bytes(16)));
		set_request('cle_ajouter_document', 'fausse');
		$this->assertSame(_T('tiptap_spip:erreur_depot_indisponible'), formulaires_tiptap_spip_verifier_dist(...$this->args())['message_erreur'] ?? null);
		set_request('cle_ajouter_document', calculer_cle_action('ajouter-document-article-' . $this->article));
		set_request('envoi', 'pas-un-identifiant');
		$this->assertSame(_T('tiptap_spip:erreur_depot_envoi'), formulaires_tiptap_spip_verifier_dist(...$this->args())['message_erreur'] ?? null);
		set_request('envoi', bin2hex(random_bytes(16)));
		$_FILES = [];
		$this->assertSame(_T('tiptap_spip:erreur_depot_fichier'), formulaires_tiptap_spip_verifier_dist(...$this->args())['message_erreur'] ?? null, 'clé et envoi acceptés : contrôle du fichier');
	}

	public function testContexteForumDeclarePourUnMembreSeulement(): void {
		$c = tiptap_spip_contexte_formulaire('forum', ['article', $this->article, 0], []);
		$this->assertSame(['texte'], $c['champs']);
		$this->assertSame('forum', $c['contribution']);
		$this->assertSame($this->membre, $c['id_auteur']);
		$this->assertSame('forum', $c['barre']);
		$this->deconnecter();
		$this->assertNull(tiptap_spip_contexte_formulaire('forum', ['article', $this->article, 0], []), 'anonyme : rien d’équipé');
		$this->connecter($this->membre);
		$this->assertNull(tiptap_spip_contexte_formulaire('forum', ['article', $this->article('non'), 0], []), 'forum fermé');
	}
}
```

Run: `TTS_SITE=/src/jetables/v4.4.31 php8.4 vendor/bin/phpunit -c phpunit-integration.xml --filter ContributionTest`
Expected: échecs (`charger` refuse le contexte de contribution : droit de modifier exigé).

- [ ] **Step 5: Écrire le contexte de contribution du formulaire**

Dans `formulaires/tiptap_spip.php` :

1. compléter le docblock d’en-tête par :

```php
 * Contexte de contribution (spec dépôt en forum) : #FORMULAIRE_TIPTAP_SPIP{objet, id_objet, champ,
 * forum, id_parent, id_auteur} pour le formulaire de forum d'un membre. Seuls deposer_document et
 * previsu_modele y sont ouverts ; le support et le parent ne sont jamais une cible de rattachement.
```

2. ajouter après `include_spip('inc/autoriser');` :

```php
include_spip('inc/tiptap_spip_forum');
```

3. ajouter après `tiptap_spip_autoriser_services()` :

```php
/**
 * Contexte de contribution autorisé : forum public, pour le membre en session qui est celui du
 * contexte signé, tant que le dépôt y reste disponible (recalculé à chaque appel).
 */
function tiptap_spip_autoriser_contribution(string $contribution, string $objet, int $id_objet, int $id_parent, int $id_auteur): bool {
	if ($contribution !== 'forum' || $id_auteur <= 0 || $id_auteur !== (int) ($GLOBALS['visiteur_session']['id_auteur'] ?? 0)) {
		return false;
	}
	return tiptap_spip_forum_disponible($objet, $id_objet, $id_parent);
}

/**
 * verifier() du contexte de contribution (spec dépôt en forum, « Contrôles avant création ») :
 * contexte et session, opération permise, puis pour un dépôt la clé native du forum, l'identifiant
 * d'envoi et le fichier ; pour un aperçu, un seul modèle de document en attente du membre, avec la
 * même réponse pour tout refus (Q07).
 */
function tiptap_spip_verifier_contribution(string $objet, int $id_objet, string $contribution, int $id_parent, int $id_auteur): array {
	if (!tiptap_spip_autoriser_contribution($contribution, $objet, $id_objet, $id_parent, $id_auteur)) {
		return ['message_erreur' => _T('tiptap_spip:erreur_autorisation')];
	}
	switch (_request('operation')) {
		case 'previsu_modele':
			include_spip('inc/tiptap_spip_forum_attente');
			$modele = (string) _request('modele');
			$id = mb_strlen($modele) > 2000 ? null : tiptap_spip_forum_modele_seul($modele);
			return $id !== null && in_array($id, tiptap_spip_forum_en_attente_ids($id_auteur), true) ? [] : ['modele' => _T('tiptap_spip:erreur_modele')];
		case 'deposer_document':
			include_spip('inc/securiser_action');
			// clé que le formulaire de forum vérifie pour sa pièce jointe
			if (!hash_equals(calculer_cle_action("ajouter-document-$objet-$id_objet"), (string) _request('cle_ajouter_document'))) {
				return ['message_erreur' => _T('tiptap_spip:erreur_depot_indisponible')];
			}
			if (!preg_match('/^[0-9a-f]{32}$/', (string) _request('envoi'))) {
				return ['message_erreur' => _T('tiptap_spip:erreur_depot_envoi')];
			}
			$extensions = tiptap_spip_forum_extensions();
			$images = array_intersect_key(tiptap_spip_images_types(), array_flip($extensions));
			if ($erreur = tiptap_spip_controler_document($_FILES, $images, $extensions)) {
				return ['message_erreur' => $erreur];
			}
			$fichier = $_FILES['fichier'];
			$extension = corriger_extension(strtolower(pathinfo((string) $fichier['name'], PATHINFO_EXTENSION)));
			if ($erreur = tiptap_spip_forum_controler_image((string) $fichier['tmp_name'], $extension)) {
				return ['message_erreur' => $erreur];
			}
			return [];
		default:
			return ['operation' => _T('tiptap_spip:erreur_operation')];
	}
}

/**
 * HTML d'un modèle de document en attente du membre : traitement TEXTE des forums, hors boucle, donc
 * avec le filtre et la garde en mode prévisualisation (documents en attente du membre en session).
 */
function tiptap_spip_forum_previsu_modele(string $modele): string {
	$GLOBALS['_FORCER_EXECUTER_DIRECTEMENT_BALISE_DYNAMIQUE'] = true;
	$html = tiptap_spip_traitements_previsu($modele, 'TEXTE', 'forum');
	unset($GLOBALS['_FORCER_EXECUTER_DIRECTEMENT_BALISE_DYNAMIQUE']);
	return $html;
}
```

4. remplacer la signature et le début des trois fonctions CVT :

```php
function formulaires_tiptap_spip_charger_dist($objet = '', $id_objet = 0, $champ = 'texte', $contribution = '', $id_parent = 0, $id_auteur = 0) {
	if ((string) $contribution !== '') {
		if (!tiptap_spip_autoriser_contribution((string) $contribution, (string) $objet, intval($id_objet), intval($id_parent), intval($id_auteur))) {
			return false;
		}
		return [
			'operation' => '',
			'modele' => '',
			'envoi' => '',
			'cle_ajouter_document' => '',
			'_depot' => tiptap_spip_forum_depot((string) $objet, intval($id_objet), intval($id_parent)),
			'editable' => true,
		];
	}
```

(la suite de `charger` est inchangée) ;

```php
function formulaires_tiptap_spip_verifier_dist($objet = '', $id_objet = 0, $champ = 'texte', $contribution = '', $id_parent = 0, $id_auteur = 0) {
	if ((string) $contribution !== '') {
		return tiptap_spip_verifier_contribution((string) $objet, intval($id_objet), (string) $contribution, intval($id_parent), intval($id_auteur));
	}
```

(la suite de `verifier` est inchangée) ;

```php
function formulaires_tiptap_spip_traiter_dist($objet = '', $id_objet = 0, $champ = 'texte', $contribution = '', $id_parent = 0, $id_auteur = 0) {
	$operation = _request('operation');
	if ((string) $contribution !== '') {
		if ($operation === 'deposer_document') {
			include_spip('inc/tiptap_spip_forum_attente');
			// _request() ne lit pas $_FILES : le fichier, contrôlé par verifier(), est lu directement
			$resultat = tiptap_spip_forum_creer($_FILES['fichier'], intval($id_auteur), (string) _request('envoi'));
			if (is_string($resultat)) {
				return ['message_erreur' => $resultat, 'editable' => true];
			}
		} else {
			$resultat = tiptap_spip_forum_previsu_modele((string) _request('modele'));
		}
		return [
			'message_ok' => tiptap_spip_json(['operation' => $operation, 'resultat' => $resultat]),
			'editable' => true,
		];
	}
```

(la ligne `$operation = _request('operation');` d’origine, qui suit, est supprimée : elle est
désormais en tête).

- [ ] **Step 6: Lancer les tests**

```bash
php8.4 vendor/bin/phpunit --testsuite unit
for s in /src/jetables/v4.4.23 /src/jetables/v4.4.31 /src/jetables/v5.0-dev; do TTS_SITE=$s php8.4 vendor/bin/phpunit -c phpunit-integration.xml; done
```

Expected: `OK` trois fois.

- [ ] **Step 7: Commit**

```bash
git add formulaires/tiptap_spip.php inclure/tiptap_spip_services.html tiptap_spip_pipelines.php tests/unit/FormulaireFondTest.php tests/integration/ContributionTest.php
git commit -m "Ouvrir aux membres le dépôt et l'aperçu de leurs documents dans le formulaire de forum"
```

---

### Task 9: Client : identifiant d’envoi, clé native et survol neutre

**Files:**
- Modify: `prive/javascript/tiptap_spip/src/editor/envois.js`
- Modify: `prive/javascript/tiptap_spip/src/editor/deposer.js`
- Modify: `prive/javascript/tiptap_spip/src/main.js`
- Modify: `prive/javascript/tiptap_spip.js`, `prive/javascript/tiptap_spip.min.js` (build)
- Test: `prive/javascript/tiptap_spip/tests/editor/envois.test.js`,
  `prive/javascript/tiptap_spip/tests/editor/deposer.test.js`

**Interfaces:**
- Produces:
  - `Envois` accepte l’option `parametres: () => object` (défaut `() => ({})`) ; chaque appel
    `deposer_document` envoie `{ ...parametres(), envoi }`, `envoi` étant 32 caractères
    hexadécimaux propres au fichier ;
  - `DepotFichiers.configuration(): object|null` — annonce du dépôt si les services sont
    disponibles.

- [ ] **Step 1: Écrire les tests en échec**

Dans `tests/editor/envois.test.js`, ajouter dans `describe('Envois (spec 10 §1, §3)', …)` :

```js
	it('identifiant d’envoi propre à chaque fichier et clé native du formulaire hôte (spec dépôt en forum)', async () => {
		const s = services({ id_document: 1, raccourci: 'doc1' }, { id_document: 2, raccourci: 'doc2' });
		const instance = monterInstance('Texte', s);
		instance.textarea.form.insertAdjacentHTML('beforeend', '<input type="hidden" name="cle_ajouter_document" value="cle123">');
		coller(instance.editor.view.dom, presse({ files: [png(), fichier('b.jpg', 'image/jpeg')] }));
		await vi.waitFor(() => expect(instance.envois.enCours()).toBe(0));
		const params = s.call.mock.calls.map(([, p]) => p);
		expect(params.map((p) => p.cle_ajouter_document)).toEqual(['cle123', 'cle123']);
		expect(params.every((p) => /^[0-9a-f]{32}$/.test(p.envoi))).toBe(true);
		expect(params[0].envoi).not.toBe(params[1].envoi);
	});

	it('sans clé native : seul l’identifiant d’envoi est ajouté', async () => {
		const s = services({ id_document: 1, raccourci: 'doc1' });
		const instance = monterInstance('Texte', s);
		coller(instance.editor.view.dom, presse({ files: [png()] }));
		await vi.waitFor(() => expect(instance.envois.enCours()).toBe(0));
		expect(Object.keys(s.call.mock.calls[0][1])).toEqual(['envoi']);
	});
```

Dans `tests/editor/deposer.test.js`, ajouter dans `describe('DepotFichiers (spec 10 §8)', …)` :

```js
	it('dépôt indisponible (services absents, en chargement ou sans annonce) : ni survol positif ni ouverture du fichier', () => {
		const instance = monterInstance('Texte', null);
		const surface = instance.editor.view.dom;
		for (const s of [null, { ...services(), depot: () => null }, { ...services(), available: false }]) {
			instance.services = s;
			const survol = glisser(surface, 'dragover');
			expect(survol.defaultPrevented).toBe(true);
			expect(survol.dataTransfer.dropEffect).toBe('none');
			expect(instance.wrapper.classList.contains('tts-editor--depot')).toBe(false);
		}
	});
```

Run: `npx vitest run tests/editor/envois.test.js tests/editor/deposer.test.js`
Expected: trois échecs (paramètres `{}`, `dropEffect` `copy`, état de survol présent).

- [ ] **Step 2: Identifiant d’envoi et paramètres de l’hôte**

Dans `src/editor/envois.js` :

1. après la ligne `const nouvelId = …`, ajouter :

```js
/**
 * Identifiant d'envoi (spec dépôt en forum) : 128 bits aléatoires en hexadécimal, propre au fichier.
 * Le serveur rend le même document pour un même identifiant ; le service éditorial l'ignore.
 */
const identifiantEnvoi = () => [...crypto.getRandomValues(new Uint8Array(16))].map((o) => o.toString(16).padStart(2, '0')).join('');
```

2. dans le docblock du constructeur, ajouter `parametres?: () => object` au type des options et la
   ligne « parametres : ajoutés à chaque deposer_document (clé native du formulaire hôte…) » ;
   remplacer la signature et l’affectation par :

```js
	constructor({ textarea, editor, services, mode, signaler, effacer, surChangement = () => {}, parametres = () => ({}) }) {
		Object.assign(this, { textarea, editor, services, mode, signaler, effacer, surChangement, parametres });
```

3. dans `lancer()`, remplacer la création des envois par :

```js
		const envois = fichiers.map((fichier) => ({ id: nouvelId(), cle: identifiantEnvoi(), fichier, mode, controleur: new AbortController() }));
```

4. dans `envoyer()`, remplacer `services.call('deposer_document', {}, {` par :

```js
			const resultat = await services.call('deposer_document', { ...this.parametres(), envoi: envoi.cle }, {
```

et compléter le type de la `Map` (`{ id: string, cle: string, fichier: File, … }`).

- [ ] **Step 3: Clé native du formulaire hôte**

Dans `src/main.js`, dans la construction de `new Envois({ … })`, ajouter après `effacer: …,` :

```js
			// formulaire de forum : clé native de dépôt, vérifiée par le service de contribution
			parametres: () => {
				const cle = textarea.form?.querySelector('input[name="cle_ajouter_document"]')?.value;
				return cle ? { cle_ajouter_document: cle } : {};
			},
```

- [ ] **Step 4: Survol neutre sans dépôt disponible**

Dans `src/editor/deposer.js`, classe `DepotFichiers` :

1. remplacer le corps de `this.onSurvol` par :

```js
		this.onSurvol = (event) => {
			if (glisserEnCours.interne || !porteFichiers(event)) return;
			event.preventDefault();
			// les zones de dépôt englobantes (Bigup, boîte Documents : #contenu) ne voient pas un glisser
			// que l'éditeur prend : leur état de survol resterait affiché, le dépôt ne leur parvenant pas
			event.stopPropagation();
			// dépôt indisponible (anonyme, services en chargement ou refusés) : ni invitation, ni
			// ouverture du fichier par le navigateur (spec dépôt en forum, « Parcours »)
			const disponible = Boolean(this.configuration());
			if (event.dataTransfer) event.dataTransfer.dropEffect = disponible ? 'copy' : 'none';
			this.survol(disponible);
		};
```

2. ajouter avant `deposer(event)` :

```js
	/** Annonce du dépôt par des services disponibles, null sinon. */
	configuration() {
		const services = this.services();
		return services?.available ? services.depot() : null;
	}
```

3. dans `deposer(event)`, remplacer les deux premières lignes par :

```js
		const config = this.configuration();
```

- [ ] **Step 5: Lancer les tests**

Run: `npx vitest run`
Expected: tous les tests passent, y compris les trois nouveaux.

- [ ] **Step 6: Reconstruire le bundle**

```bash
cd /src/tiptap-spip/prive/javascript/tiptap_spip && npm run build
```

Expected: `prive/javascript/tiptap_spip.js` et `.min.js` régénérés sans erreur ; `git diff --stat`
ne montre que ces deux fichiers en plus des sources.

- [ ] **Step 7: Commit**

```bash
cd /src/tiptap-spip
git add prive/javascript/tiptap_spip/src/editor/envois.js prive/javascript/tiptap_spip/src/editor/deposer.js prive/javascript/tiptap_spip/src/main.js prive/javascript/tiptap_spip/tests/editor/envois.test.js prive/javascript/tiptap_spip/tests/editor/deposer.test.js prive/javascript/tiptap_spip.js prive/javascript/tiptap_spip.min.js
git commit -m "Envoyer un identifiant par fichier et la clé du forum, sans survol positif hors dépôt"
```

---

### Task 10: Parcours Playwright du forum public

**Files:**
- Modify: `tests/e2e/site.php` (commandes `forum`, `messages`, `en_attente`, `image`)
- Create: `tests/e2e/plugin/tts_test/tts_forum.html`
- Create: `tests/e2e/plugin/tts_test/tts_forum_ajax.html`
- Modify: `prive/javascript/tiptap_spip/tests/e2e/site.js`
- Create: `prive/javascript/tiptap_spip/tests/e2e/forum.e2e.js`
- Modify: `prive/javascript/tiptap_spip/tests/e2e/nettoyage.js` (formats des forums remis en fin de suite)

**Interfaces:**
- Consumes: tout le lot (Tasks 1 à 9).
- Produces (dans `site.js`) : `forum(id, accepter, formats)`, `messages(id)`, `enAttente(id_auteur)`,
  `imageBase64(format)`.

- [ ] **Step 1: Ajouter les commandes du pilote**

Dans `tests/e2e/site.php` :

1. ajouter `'forum', 'forum_restaurer', 'messages', 'en_attente', 'image', 'statut_forum'` à la liste des commandes
   acceptées et au message d’usage, et documenter dans l’en-tête :

```php
 *   SPIP_ROOT=<site> php tests/e2e/site.php forum <id_article> <pos|pri|abo|non> [formats]
 *     règle le forum de l'article et les formats acceptés des forums (jpg,png,gif par défaut) ;
 *     la première fois, garde la valeur d'origine des formats.
 *   SPIP_ROOT=<site> php tests/e2e/site.php forum_restaurer
 *     remet les formats d'origine (fin de suite, nettoyage.js).
 *   SPIP_ROOT=<site> php tests/e2e/site.php messages <id_article>
 *     messages de forum de l'article, en JSON, avec leurs documents liés (id_document, vu) et
 *     le statut de chacun.
 *   SPIP_ROOT=<site> php tests/e2e/site.php en_attente <id_auteur>
 *     documents en attente du membre (liés en forum / -id_auteur), en JSON.
 *   SPIP_ROOT=<site> php tests/e2e/site.php image <png|jpg>
 *     image 8×8 en base64.
 *   SPIP_ROOT=<site> php tests/e2e/site.php statut_forum <id_forum> <statut>
 *     change le statut d'un message (publie, prop, off), comme une modération.
```

2. ajouter avant le traitement de `preparer` :

```php
if ($commande === 'forum') {
	sql_updateq('spip_articles', ['accepter_forum' => (string) ($argv[3] ?? 'pos')], 'id_article=' . (int) ($argv[2] ?? 0));
	include_spip('inc/meta');
	// valeur d'origine lue en base (le cache des métas peut être périmé en CLI) et gardée une seule
	// fois par site, même si Playwright relance son processus : remise par forum_restaurer
	$sauvegarde = _DIR_TMP . 'tts_e2e_formats_forum.json';
	if (!is_file($sauvegarde)) {
		$ligne = sql_fetsel('valeur', 'spip_meta', "nom='formats_documents_forum'");
		file_put_contents($sauvegarde, json_encode($ligne ? (string) $ligne['valeur'] : null));
	}
	ecrire_meta('formats_documents_forum', (string) ($argv[4] ?? 'jpg,png,gif'));
	exit(0);
}

if ($commande === 'forum_restaurer') {
	$sauvegarde = _DIR_TMP . 'tts_e2e_formats_forum.json';
	if (is_file($sauvegarde)) {
		include_spip('inc/meta');
		$valeur = json_decode((string) file_get_contents($sauvegarde), true);
		$valeur === null ? effacer_meta('formats_documents_forum') : ecrire_meta('formats_documents_forum', (string) $valeur);
		unlink($sauvegarde);
	}
	exit(0);
}

if ($commande === 'messages') {
	$r = [];
	foreach (sql_allfetsel('id_forum, id_parent, statut, texte, id_auteur', 'spip_forum', ["objet='article'", 'id_objet=' . (int) ($argv[2] ?? 0)], '', 'id_forum') as $m) {
		$m['documents'] = [];
		foreach (sql_allfetsel('l.id_document, l.vu, d.statut', 'spip_documents_liens AS l, spip_documents AS d', ['l.id_document=d.id_document', "l.objet='forum'", 'l.id_objet=' . (int) $m['id_forum']]) as $d) {
			$m['documents'][] = ['id_document' => (int) $d['id_document'], 'vu' => $d['vu'], 'statut' => $d['statut']];
		}
		$r[] = $m;
	}
	echo json_encode($r);
	exit(0);
}

if ($commande === 'en_attente') {
	echo json_encode(array_map('intval', array_column(sql_allfetsel('id_document', 'spip_documents_liens', ["objet='forum'", 'id_objet=' . (-(int) ($argv[2] ?? 0))]), 'id_document')));
	exit(0);
}

if ($commande === 'statut_forum') {
	// comme un modérateur : objet_instituer() exige le droit d'instituer, simulé par exception
	include_spip('inc/autoriser');
	include_spip('action/editer_objet');
	$id_forum = (int) ($argv[2] ?? 0);
	autoriser_exception('instituer', 'forum', $id_forum);
	objet_instituer('forum', $id_forum, ['statut' => (string) ($argv[3] ?? 'publie')]);
	exit(0);
}

if ($commande === 'image') {
	$im = imagecreatetruecolor(8, 8);
	imagefilledrectangle($im, 0, 0, 7, 7, imagecolorallocate($im, 200, 60, 60));
	ob_start();
	($argv[2] ?? 'png') === 'jpg' ? imagejpeg($im) : imagepng($im);
	echo base64_encode((string) ob_get_clean());
	exit(0);
}
```

- [ ] **Step 2: Ajouter les pages de forum de `tts_test`**

Créer `tests/e2e/plugin/tts_test/tts_forum.html` :

```html
#CACHE{0}
<!DOCTYPE html>
<html lang="fr">
<head>
	<meta charset="#CHARSET">
	<title>Forum tiptap_spip</title>
	#INSERT_HEAD_CSS
	#INSERT_HEAD
</head>
<body>
	<main>
		<BOUCLE_a(ARTICLES){id_article}>
		<BOUCLE_m(FORUMS){id_article}{plat}{par id_forum}>
		<article class="tts-message" data-id="#ID_FORUM"><h2>#TITRE</h2>#TEXTE</article>
		</BOUCLE_m>
		[(#REM) réponse : le formulaire prend son parent dans la boucle FORUMS englobante, comme
		squelettes-dist/forum.html ; nouveau sujet sinon, comme squelettes-dist/article.html ]
		<BOUCLE_reponse(CONDITION){si #ENV{id_forum}}><BOUCLE_parent(FORUMS){id_forum}>#FORMULAIRE_FORUM</BOUCLE_parent></BOUCLE_reponse>#FORMULAIRE_FORUM<//B_reponse>
		</BOUCLE_a>
	</main>
</body>
</html>
```

Créer `tests/e2e/plugin/tts_test/tts_forum_ajax.html` : même contenu, avec la ligne de la boucle
`reponse` enveloppée dans `<div class="ajax">…</div>`.

Vérifier la page une fois, serveur du site lancé (voir `article.e2e.js` pour `TTS_URL`) :
`/spip.php?page=tts_forum&id_article=<un article publié à forum ouvert>&var_mode=calcul` affiche
le formulaire de forum, sur 4.4.31 et sur 5.

- [ ] **Step 3: Exposer les commandes dans `site.js`**

Dans `prive/javascript/tiptap_spip/tests/e2e/site.js`, après `export const documents = …` :

```js
export const forum = (id, accepter = 'pos', formats = 'jpg,png,gif') => php(['forum', String(id), accepter, formats]);
export const messages = (id) => JSON.parse(php(['messages', String(id)]));
export const enAttente = (idAuteur) => JSON.parse(php(['en_attente', String(idAuteur)]));
export const imageBase64 = (format = 'png') => php(['image', format]);
export const statutForum = (id, statut) => php(['statut_forum', String(id), statut]);
export const restaurerForum = () => php(['forum_restaurer']);
```

- [ ] **Step 4: Écrire les parcours**

Créer `prive/javascript/tiptap_spip/tests/e2e/forum.e2e.js` :

```js
// Dépôt dans les forums publics (spec dépôt en forum) sur un site SPIP JETABLE : membre connecté,
// anonyme, autre membre ; prévisualisation et confirmation natives, rattachement au nouveau message.
// Usage et serveur : cf. article.e2e.js ; le plugin tts_test fournit les pages tts_forum(_ajax).
import { expect, test } from '@playwright/test';
import { activer, configure, configurer, creerAuteur, enAttente, forum, imageBase64, messages, module, php, publier, statutForum } from './site.js';

configure(test);

// formats des forums réglés par forum() : remis à leur valeur d'origine en fin de suite (nettoyage.js)
test.beforeAll(() => {
	activer('tts_test');
	configurer('tiptap_spip/public', 'oui');
});

/** Article publié à forum ouvert, et session du membre (ou aucune) dans le navigateur. */
async function ouvrir(page, { membre = true, accepter = 'pos', ajax = false, idAuteur } = {}) {
	const auteur = idAuteur ?? creerAuteur('6forum');
	const { id_article: id, cookie } = JSON.parse(php(['preparer', 'tts-e2e', 'Forum tiptap_spip', String(auteur)], ''));
	publier(id);
	forum(id, accepter);
	if (membre) {
		const url = new URL(process.env.TTS_URL);
		await page.context().addCookies([{ name: 'spip_session', value: cookie, domain: url.hostname, path: '/' }]);
	}
	await page.goto(`/spip.php?page=tts_forum${ajax ? '_ajax' : ''}&id_article=${id}&var_mode=calcul`);
	return { id, auteur };
}

const zone = '.formulaire_forum .tts-editor';
// images de l'éditeur, sans le séparateur que ProseMirror place après un nœud en ligne
const images = `${zone} img:not(.ProseMirror-separator)`;

/** Dépôt d'un fichier sur l'éditeur, comme depot.e2e.js. */
const deposer = (page, fichiers) => page.evaluate(([selecteur, fichiers]) => {
	const cible = document.querySelector(selecteur).querySelector('.ProseMirror');
	const rect = cible.getBoundingClientRect();
	const dt = new DataTransfer();
	for (const { nom, type, base64 } of fichiers) {
		dt.items.add(new File([Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))], nom, { type }));
	}
	const etats = {};
	for (const type of ['dragenter', 'dragover', 'drop']) {
		const event = new Event(type, { bubbles: true, cancelable: true });
		Object.assign(event, { clientX: rect.right - 2, clientY: rect.top + 8 });
		Object.defineProperty(event, 'dataTransfer', { value: dt });
		cible.dispatchEvent(event);
		etats[type] = { annule: event.defaultPrevented, effet: dt.dropEffect };
	}
	return etats;
}, [zone, fichiers]);

const jpg = () => ({ nom: 'photo.jpg', type: 'image/jpeg', base64: imageBase64('jpg') });
const source = (page) => page.locator('.formulaire_forum textarea[name="texte"]').inputValue();

/** Envois terminés : plus de marqueur, ni dans l'éditeur visuel ni, en mode source, dans le texte. */
async function envoisTermines(page) {
	await expect(page.locator('.tts-envoi')).toHaveCount(0, { timeout: 10_000 });
	await expect.poll(() => source(page), { timeout: 10_000 }).not.toContain('<!-- envoi ');
}

/**
 * Raccourci saisi en mode source : tapé dans l'éditeur visuel, « < » reste du texte littéral et
 * n'arriverait jamais au serveur comme modèle. Le forum exige dix caractères au moins
 * (_FORUM_LONGUEUR_MINI) : le raccourci est précédé d'une phrase.
 */
async function saisirEnSource(page, texte) {
	await module(page);
	await page.evaluate(() => [...window.__tts.instances][0].toggleMode());
	const textarea = page.locator('.formulaire_forum textarea[name="texte"]');
	await textarea.click();
	await textarea.pressSequentially(`Voici le document ${texte}`);
}

async function previsualiserPuisConfirmer(page) {
	await page.locator('.formulaire_forum input[name="previsualiser_message"]').click();
	await expect(page.locator('input[name="confirmer_previsu_forum"]')).toBeVisible();
	await page.locator('input[name="confirmer_previsu_forum"]').click();
}

test.describe('membre connecté', () => {
	test('nouveau sujet : dépôt JPG, <docN>, aperçu, prévisualisation puis confirmation, rattachement', async ({ page }) => {
		const { id, auteur } = await ouvrir(page);
		await page.locator('.formulaire_forum input[name="titre"]').fill('Un sujet');
		await page.locator(`${zone} .ProseMirror`).click();
		await page.keyboard.type('Voici la photo');
		const etats = await deposer(page, [jpg()]);
		expect(etats.drop.annule).toBe(true);
		await envoisTermines(page);
		const [doc] = enAttente(auteur);
		expect(doc).toBeGreaterThan(0);
		await expect(page.locator(images)).toHaveCount(1);
		await previsualiserPuisConfirmer(page);
		const [message] = messages(id);
		expect(message.texte).toContain(`<doc${doc}>`);
		expect(message.documents).toEqual([{ id_document: doc, vu: 'oui', statut: 'publie' }]);
		expect(enAttente(auteur)).toEqual([]);
		await page.goto(`/spip.php?page=tts_forum&id_article=${id}&var_mode=calcul`);
		await expect(page.locator(`.tts-message[data-id="${message.id_forum}"] img`)).toHaveCount(1);
	});

	test('mode source et soumission AJAX : même parcours', async ({ page }) => {
		const { id, auteur } = await ouvrir(page, { ajax: true });
		await page.locator('.formulaire_forum input[name="titre"]').fill('En source');
		// bascule en mode source, comme depot.e2e.js
		await module(page);
		await page.evaluate(() => [...window.__tts.instances][0].toggleMode());
		// dix caractères au moins (_FORUM_LONGUEUR_MINI), dépôt à la fin du texte
		await page.locator('.formulaire_forum textarea[name="texte"]').fill('Voici le document ');
		await page.locator('.formulaire_forum textarea[name="texte"]').evaluate((t, base64) => {
			t.setSelectionRange(t.value.length, t.value.length);
			const dt = new DataTransfer();
			dt.items.add(new File([Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))], 'photo.jpg', { type: 'image/jpeg' }));
			for (const type of ['dragenter', 'dragover', 'drop']) {
				const event = new Event(type, { bubbles: true, cancelable: true });
				Object.defineProperty(event, 'dataTransfer', { value: dt });
				t.dispatchEvent(event);
			}
		}, imageBase64('jpg'));
		await envoisTermines(page);
		const docs = enAttente(auteur);
		expect(docs.length).toBeGreaterThan(0);
		expect(await source(page)).toContain(`<doc${docs.at(-1)}>`);
		await previsualiserPuisConfirmer(page);
		await expect.poll(() => messages(id).length).toBe(1);
		expect(messages(id)[0].documents.map((d) => d.id_document)).toEqual(expect.arrayContaining([docs.at(-1)]));
	});

	test('réponse à un message, forum sur abonnement et modération a priori', async ({ page }) => {
		const { id, auteur } = await ouvrir(page, { accepter: 'pri' });
		await page.locator('.formulaire_forum input[name="titre"]').fill('Modéré');
		await page.locator(`${zone} .ProseMirror`).click();
		await deposer(page, [jpg()]);
		await envoisTermines(page);
		await previsualiserPuisConfirmer(page);
		const [message] = messages(id);
		expect(message.statut).toBe('prop');
		expect(message.documents).toEqual([expect.objectContaining({ vu: 'oui', statut: 'prop' })]);
		// validation par un modérateur : documents publiés avec le message (Médias)
		statutForum(message.id_forum, 'publie');
		await expect.poll(() => messages(id)[0].documents[0].statut).toBe('publie');
		// réponse au message, forum passé sur abonnement
		forum(id, 'abo');
		await page.goto(`/spip.php?page=tts_forum&id_article=${id}&id_forum=${message.id_forum}&var_mode=calcul`);
		await page.locator(`${zone} .ProseMirror`).click();
		await deposer(page, [jpg()]);
		await envoisTermines(page);
		await previsualiserPuisConfirmer(page);
		const reponse = messages(id).find((m) => Number(m.id_parent) === Number(message.id_forum));
		expect(reponse.documents).toHaveLength(1);
		expect(enAttente(auteur)).toEqual([]);
	});

	test('nouvelle image après prévisualisation ; l’ancien aperçu confirmé ne rattache que son texte', async ({ page }) => {
		const { id, auteur } = await ouvrir(page);
		await page.locator('.formulaire_forum input[name="titre"]').fill('Deux images');
		await page.locator(`${zone} .ProseMirror`).click();
		await deposer(page, [jpg()]);
		await envoisTermines(page);
		await page.locator('.formulaire_forum input[name="previsualiser_message"]').click();
		await expect(page.locator('input[name="confirmer_previsu_forum"]')).toBeVisible();
		await page.locator(`${zone} .ProseMirror`).click();
		await deposer(page, [jpg()]);
		await envoisTermines(page);
		const [premier, second] = enAttente(auteur);
		await page.locator('input[name="confirmer_previsu_forum"]').click();
		await expect.poll(() => messages(id).length).toBe(1);
		expect(messages(id)[0].documents.map((d) => d.id_document)).toEqual([premier]);
		expect(enAttente(auteur)).toEqual([second]);
	});

	test('plusieurs images et pièce jointe native : images dans le texte (vu=oui), pièce jointe séparée (vu=non)', async ({ page, browserName }) => {
		const { id } = await ouvrir(page);
		await page.locator('.formulaire_forum input[name="titre"]').fill('Avec pièce jointe');
		await page.locator(`${zone} .ProseMirror`).click();
		await deposer(page, [jpg(), { nom: 'b.png', type: 'image/png', base64: imageBase64('png') }]);
		await envoisTermines(page);
		const jointe = page.locator('.formulaire_forum input[name="ajouter_document"]');
		if (await jointe.count()) {
			await jointe.setInputFiles({ name: 'jointe.png', mimeType: 'image/png', buffer: Buffer.from(imageBase64('png'), 'base64') });
		}
		await previsualiserPuisConfirmer(page);
		const [message] = messages(id);
		expect(message.documents.filter((d) => d.vu === 'oui')).toHaveLength(2);
		// SPIP 4.4.31 et 5 abandonnent la pièce jointe native (essai S04, medias#5049) :
		// constater, sans l'imputer au plugin
		test.info().annotations.push({ type: 'pièce jointe native', description: `${browserName} : ${message.documents.filter((d) => d.vu === 'non').length} pièce(s) jointe(s)` });
	});

	test('deux onglets du même membre : un document de l’un sert dans l’autre', async ({ page, context }) => {
		const { id, auteur } = await ouvrir(page);
		await page.locator(`${zone} .ProseMirror`).click();
		await deposer(page, [jpg()]);
		await envoisTermines(page);
		const [doc] = enAttente(auteur);
		const autre = await context.newPage();
		await autre.goto(`/spip.php?page=tts_forum&id_article=${id}&var_mode=calcul`);
		await autre.locator('.formulaire_forum input[name="titre"]').fill('Depuis l’autre onglet');
		await saisirEnSource(autre, `<doc${doc}>`);
		await previsualiserPuisConfirmer(autre);
		await expect.poll(() => messages(id).length).toBe(1);
		expect(messages(id)[0].texte).toContain(`<doc${doc}>`);
		expect(messages(id)[0].documents.map((d) => d.id_document)).toEqual([doc]);
	});
});

test.describe('autres contributeurs', () => {
	test('anonyme sur un forum ouvert : pas de dépôt dans l’éditeur, pièce jointe native inchangée', async ({ page }) => {
		await ouvrir(page, { membre: false });
		await expect(page.locator(zone)).toBeVisible();
		expect(await page.locator('.tts-services').count()).toBe(0);
		const etats = await deposer(page, [jpg()]);
		expect(etats.dragover).toEqual({ annule: true, effet: 'none' });
		expect(etats.drop.annule).toBe(true);
		await expect(page.locator(zone)).not.toHaveClass(/tts-editor--depot/);
		expect(await source(page)).not.toContain('<doc');
	});

	test('autre membre : ni aperçu ni rattachement du document d’un membre', async ({ page, context }) => {
		const { id, auteur } = await ouvrir(page);
		await page.locator(`${zone} .ProseMirror`).click();
		await deposer(page, [jpg()]);
		await envoisTermines(page);
		const [doc] = enAttente(auteur);
		await context.clearCookies();
		const autreAuteur = creerAuteur('6forum');
		const { cookie } = JSON.parse(php(['preparer', 'tts-e2e', 'Autre', String(autreAuteur)], ''));
		const url = new URL(process.env.TTS_URL);
		await context.addCookies([{ name: 'spip_session', value: cookie, domain: url.hostname, path: '/' }]);
		await page.goto(`/spip.php?page=tts_forum&id_article=${id}&var_mode=calcul`);
		await page.locator('.formulaire_forum input[name="titre"]').fill('Emprunt');
		await saisirEnSource(page, `<doc${doc}>`);
		await page.evaluate(() => [...window.__tts.instances][0].toggleMode());
		await expect(page.locator(images)).toHaveCount(0);
		await page.locator('.formulaire_forum input[name="previsualiser_message"]').click();
		await expect(page.locator('.previsu img')).toHaveCount(0);
		await page.locator('input[name="confirmer_previsu_forum"]').click();
		await expect.poll(() => messages(id).length).toBe(1);
		// le raccourci est bien arrivé au serveur : seul le rattachement est refusé
		expect(messages(id)[0].texte).toContain(`<doc${doc}>`);
		expect(messages(id)[0].documents).toEqual([]);
		expect(enAttente(auteur)).toEqual([doc]);
	});
});
```

- [ ] **Step 5: Lancer les parcours**

Serveur du site jetable lancé comme pour les autres tests de bout en bout (`article.e2e.js`
documente `TTS_SITE`, `TTS_URL` et la commande du serveur) :

```bash
cd /src/tiptap-spip/prive/javascript/tiptap_spip
TTS_SITE=/src/jetables/v4.4.31 TTS_URL=<url du serveur> npx playwright test tests/e2e/forum.e2e.js --project=chromium
```

Expected: tous les tests passent. Puis `--project=firefox` et `--project=webkit`. Puis les mêmes
trois projets sur `/src/jetables/v5.0-dev`. Un échec sur un sélecteur natif du forum
(`previsualiser_message`, `confirmer_previsu_forum`, `.previsu`) se corrige en lisant
`plugins-dist/forum/formulaires/forum.html` et `inc-forum_previsu.html` du site concerné, jamais en
affaiblissant une assertion sur les liaisons.

- [ ] **Step 6: Lancer la suite de bout en bout complète (non-régression)**

```bash
TTS_SITE=/src/jetables/v4.4.31 TTS_URL=<url du serveur> npx playwright test --project=chromium
```

Expected: tous les tests existants passent encore (envois éditoriaux, collage, Crayons, glisser).

- [ ] **Step 7: Commit**

```bash
cd /src/tiptap-spip
git add tests/e2e/site.php tests/e2e/plugin/tts_test/tts_forum.html tests/e2e/plugin/tts_test/tts_forum_ajax.html prive/javascript/tiptap_spip/tests/e2e/site.js prive/javascript/tiptap_spip/tests/e2e/forum.e2e.js prive/javascript/tiptap_spip/tests/e2e/nettoyage.js
git commit -m "Ajouter les parcours de bout en bout du dépôt dans les forums publics"
```

---

### Task 11: Documentation et journal des versions

**Files:**
- Modify: `docs/site/utiliser/images-documents.md`
- Modify: `docs/site/configurer.md`
- Modify: `docs/specs/10-coller-images.md`
- Modify: `CHANGELOG.md`
- Modify: `paquet.xml` (version)
- Modify: `docs/diagnostics/2026-11-27-securite-depot-forum-discourse.md` (journal)

- [ ] **Step 1: Lire les trois pages de documentation et le CHANGELOG**

Lire `docs/site/utiliser/images-documents.md`, `docs/site/configurer.md`,
`docs/specs/10-coller-images.md` et les deux dernières entrées de `CHANGELOG.md`, pour reprendre
leur ton, leurs titres et leur format.

- [ ] **Step 2: Mettre à jour la documentation**

Ajouter, dans le style de chaque page :

- `docs/site/utiliser/images-documents.md` : une section « Dans les forums publics » : un membre
  connecté dépose une image ou un document dans le texte de son message ; `<docN>` est inséré à
  l’endroit du dépôt ; le document est rattaché au message à sa publication ; différence avec le
  champ « Ajouter un document », qui reste une pièce jointe séparée ; un visiteur non connecté n’a
  pas le dépôt ; un document déposé mais non publié est supprimé après 48 heures.
- `docs/site/configurer.md` : le dépôt dans les forums est disponible quand Tiptap est activé
  dans les formulaires publics et que le forum accepte des documents (configuration des forums,
  « formats de documents ») ; il ne dépend pas de « Coller des images », qui garde sa portée sur
  l’édition des objets ; SVG, HTML, XML et JavaScript ne sont jamais acceptés d’un membre ; quotas
  (10 fichiers et 20 Mio en attente, 50 et 100 Mio sur 24 heures, 10 par minute) ; **les fichiers
  déposés sont accessibles par leur adresse dès l’envoi, avant la modération du message, comme
  toute pièce jointe de SPIP** ; le dépôt est indisponible sur un site où l’accès aux documents est
  restreint par `.htaccess` (`creer_htaccess`, plugin Accès restreint) ; squelettes qui listent les
  documents d’un message : filtrer `{vu=non}` pour ne pas afficher deux fois les images intégrées
  (exemple d’Escal : boucles `{id_forum}` de `forumSite-sujet.html` et
  `inclusions/inc-forum_article.html`).
- `docs/specs/10-coller-images.md` : un paragraphe « Contexte de contribution (forums publics) »
  qui renvoie à `docs/superpowers/specs/2026-11-27-depot-forum-public-design.md` : documents en
  attente du membre (`forum` / `-id_auteur`), règle d’aperçu, opérations ouvertes.

- [ ] **Step 3: Version et journal**

Dans `paquet.xml`, `version="1.6.0"` devient `version="2.0.0-beta"`. Ajouter en tête de `CHANGELOG.md`
une entrée 2.0.0-beta au format des précédentes : dépôt dans le texte des forums publics pour les
membres ; `doc`, `img` et `emb` affichés dans les forums pour les seuls documents du message ;
compatibilité minimale SPIP 4.4.23 ; tâche horaire de nettoyage.

Dans le suivi `docs/diagnostics/2026-11-27-securite-depot-forum-discourse.md`, ajouter au journal
une ligne datée du jour de la réalisation : lot 2 réalisé (fichiers, commits), résultats des suites
unitaire, d’intégration (4.4.31, 5) et Playwright (navigateurs, versions), écarts constatés.

- [ ] **Step 4: Commit**

```bash
git add docs/site/utiliser/images-documents.md docs/site/configurer.md docs/specs/10-coller-images.md CHANGELOG.md paquet.xml docs/diagnostics/2026-11-27-securite-depot-forum-discourse.md
git commit -m "docs: documenter le dépôt dans les forums publics et préparer la version 1.7.0"
```

---

### Task 12: Recette multi-versions, mesure et signalement

**Files:** aucun fichier du plugin ; résultats consignés dans le suivi.

- [ ] **Step 1: Suites complètes sur les deux sites jetables**

```bash
cd /src/tiptap-spip
php8.4 vendor/bin/phpunit --testsuite unit
for s in /src/jetables/v4.4.23 /src/jetables/v4.4.31 /src/jetables/v5.0-dev; do TTS_SITE=$s php8.4 vendor/bin/phpunit -c phpunit-integration.xml; done
cd prive/javascript/tiptap_spip && npx vitest run
```

Expected: tout `OK`. Les parcours Playwright ont été passés à la Task 10 sur les trois navigateurs
et les deux versions.

- [ ] **Step 2: Ordre des plugins sur SPIP 5 après activation**

Sur `/src/jetables/v5.0-dev`, désactiver puis réactiver `tiptap_spip` depuis l’espace privé
(page des plugins), puis relancer `RenduTest`. Expected: `OK` (forum chargé avant le plugin grâce
à `utilise nom="forum"`).

- [ ] **Step 3: SPIP 4.4.23 (version minimale)**

Le site jetable `/src/jetables/v4.4.23` (installé le 28 novembre 2026 depuis
`/src/spip/spip-v4.4.23.zip`, forum 3.1.17, Médias 4.4.13) remplace `/src/spip/v4.4.21` : les
suites d’intégration et Playwright y tournent à chaque tâche. Consigner ici le résultat final (en
particulier le cas `long` de `ReconnaissanceTest`, où 4.4.23 neutralise tout `<` au-delà de 8 000
caractères).

- [ ] **Step 4: Coût du filtre et de la garde**

Sur `/src/jetables/v4.4.31`, créer un article avec 200 messages publiés dont 20 contiennent
`<docN>` d’un document lié, puis mesurer dix rendus de `tts_forum` avec `var_mode=calcul`, plugin
actif puis pipelines `declarer_tables_interfaces` et `recuperer_fond` neutralisés (fonctions qui
rendent le flux inchangé, temporairement, dans une copie locale non commitée). Consigner médiane et
écart dans le suivi ; si l’écart dépasse 10 %, le signaler sans optimiser dans ce lot.

- [ ] **Step 5: Signalement en amont**

Le vrai POST de la pièce jointe native est fait par la Task 10 (document lié en 4.4.23, perdu en
4.4.31 et 5). Le bug est déjà ouvert : [medias#5049](https://git.spip.net/spip/medias/-/work_items/5049).
Pas de nouveau ticket : un commentaire (cause, piste de correction) est préparé dans
`docs/superpowers/experiments/2026-11-28-forum-s04/signalement-amont.md`, hors du dépôt (exclu par
`.git/info/exclude`, jamais commité). **Ne pas publier** : Gilles le publie.

- [ ] **Step 6: Consigner et commiter**

Ajouter les résultats des Steps 1 à 5 au journal du suivi.

```bash
git add docs/diagnostics/2026-11-27-securite-depot-forum-discourse.md
git commit -m "docs: consigner la recette du dépôt dans les forums publics"
```

---

## Couverture de la spécification

| Exigence de la spec | Task |
| --- | --- |
| Compatibilité 4.4.23 et 5, sans table ni réglage | 1, 12 |
| Reconnaissance commune (Q05), raccourci en code traité comme les autres | 2 |
| Filtre sur TEXTE, NOTES, TITRE, NOM_SITE ; garde à l’inclusion ; `pre_boucle` ; `modeles_publics_autorises` ; prévisualisation native | 3 |
| Disponibilité (conditions 1 à 6), formats Q02, `*` borné, type réel, 40 mégapixels | 4 |
| Médias en `forum` / `-id_auteur`, statut `prop`, exception `joindredocument` limitée, quotas, verrou, idempotence, nom non devinable | 5 |
| Rattachement en `post_edition`, `vu=oui`, statut synchronisé, modification ultérieure sans effet | 6 |
| Reprise, nettoyage à 48 h sous verrou avec revérification, exception de suppression, table d’envois, purge des vignettes, tâche horaire | 7 |
| Contexte de contribution signé, session, clé native, opérations limitées, aperçu Q07 à réponse unique, anonyme sans services | 8 |
| Identifiant d’envoi, clé native, survol neutre sans dépôt | 9 |
| Parcours Playwright de la recette | 10 |
| Documentation (configuration, Q01 accepté, `creer_htaccess`, `{vu=non}`, Escal) | 11 |
| Ordre des plugins sur SPIP 5, coût, régression native (medias#5049) | 12 |
