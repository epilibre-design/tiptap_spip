# Rendu de doc dans les contributions publiques

Essai jetable exécuté le 27 novembre 2026 sur les trois installations locales de test.
Il précède le plan de réalisation du dépôt dans les forums et ne constitue pas son implémentation.

## Résultat

Le rendu de `<docN>` est possible dans la prévisualisation native et dans le contenu public
sur les trois versions testées. **SPIP 4.4.31 et 5 nécessitent l’autorisation de `doc` pour le
contexte `forum` ; SPIP 4.2.16 testé l’affiche sans cette adaptation.**

| Site | PHP | Politique de modèles | Prévisualisation native | Contenu public |
| --- | --- | --- | --- | --- |
| SPIP 4.2.16 | 8.3.37 | Défaut du site | Image | Image |
| SPIP 4.2.16 | 8.3.37 | `doc` déclaré pour `forum` | Image, constante sans effet sur cette version | Image |
| SPIP 4.4.31 | 8.4.28 | Défaut du site | `<docN>` littéral | `<docN>` littéral |
| SPIP 4.4.31 | 8.4.28 | `doc` autorisé pour `forum` | Image | Image |
| SPIP 5.0.0-beta | 8.4.28 | Défaut du site | `<docN>` littéral | `<docN>` littéral |
| SPIP 5.0.0-beta | 8.4.28 | `doc` autorisé pour `forum` | Image | Image |

Deux vérifications complémentaires ont réussi sur chaque version :

- Le même document passé en attente (`prepa`) et sans liaison à un message reste rendu par
  la prévisualisation et le squelette, avec la politique permettant `doc`. Le rendu ne dépend
  donc pas de l’existence de la liaison définitive. Le service futur devra contrôler lui-même
  l’appartenance au brouillon ; l’absence de liaison n’est pas une protection d’accès.
- L’ajout de `<script>window.__tts_spike_attack=1</script>` au contenu ne produit aucun script
  exécutable portant ce marqueur dans le rendu public ni la prévisualisation. Les traitements
  `safehtml` n’ont pas été désactivés. Ce contrôle simple ne remplace pas un audit de sécurité.

## Méthode

Le [script d’essai](essai.php) charge le vrai SPIP avec le chargeur existant du projet, puis crée
une rubrique, un article publié, un message publié et un vrai fichier PNG associé par
`spip_documents_liens` avec `objet=forum` et `vu=oui`. Le contenu est `Avant <docN> après.`.
Les créations SQL servent uniquement à préparer les fixtures ; elles ne simulent pas le futur
service d’envoi, sa validation ou son rattachement.

Le rendu public est calculé par un squelette temporaire contenant une boucle `FORUMS` et
`#TEXTE`, via `recuperer_fond()`. La prévisualisation est produite par le vrai
`inclure_previsu()` de `formulaires/forum.php`. La session du rendu est anonyme.
L’image est reconnue par la présence de son nom de fichier unique dans une sortie contenant
une balise `img` ; le raccourci littéral est vérifié séparément.

La variante autorisée définit uniquement pour le processus d’essai :

```php
define('_MODELES_PUBLICS_AUTORISES', ['forum' => ['doc']]);
```

Aucun fichier d’options ni réglage persistant des sites n’est modifié. En 4.4/5,
`modeles_publics_autorises()` réunit cette politique et le pipeline du même nom : la réalisation
pourra y ajouter `doc` depuis le plugin, sans demander cette constante à l’utilisateur.
Le pipeline n’a pas été installé par cet essai ; seule la faisabilité du rendu avec cette
autorisation est démontrée. L’API n’existe pas sur la 4.2.16 testée et n’y est pas nécessaire.

## Rejouer sur un site jetable

Ne pas utiliser un site de production. Exemple pour SPIP 4.4.31, depuis la racine du dépôt :

```bash
tts_probe=docs/superpowers/experiments/2026-11-27-forum-doc/essai.php
tts_fixture=/tmp/tts-forum-spike-44.json
php8.4 "$tts_probe" /src/jetables/v4.4.31 setup "$tts_fixture"
php8.4 "$tts_probe" /src/jetables/v4.4.31 render "$tts_fixture" default
php8.4 "$tts_probe" /src/jetables/v4.4.31 render "$tts_fixture" doc
php8.4 "$tts_probe" /src/jetables/v4.4.31 pending "$tts_fixture" doc
php8.4 "$tts_probe" /src/jetables/v4.4.31 safehtml "$tts_fixture" doc
php8.4 "$tts_probe" /src/jetables/v4.4.31 cleanup "$tts_fixture"
```

Même séquence exécutée avec PHP 8.3 sur `/src/jetables/v4.2.16`, et PHP 8.4 sur
`/src/jetables/v5.0-dev`, avec des fichiers de fixture distincts. Les sorties de rendu sont
conservées à côté du fichier JSON dans `/tmp` pour inspection. Les critères sont `image=true`
et `literal_doc=false` dans les deux rendus pour les variantes autorisées, et
`attack_executable=false` pour le contrôle de `safehtml`.

Après les essais, `cleanup` a supprimé les lignes SQL créées, le PNG et le squelette temporaire
sur chacun des trois sites. Chaque sortie de nettoyage indique `remaining_document=0` et
`remaining_forum=0`. En cas d’interruption, exécuter cette commande avec le même fichier JSON.

## Portée de la preuve

L’essai valide les chemins natifs de **rendu** en PHP CLI sur de vraies bases SPIP. Il ne teste
pas un navigateur, le POST du formulaire, les quotas, NoSPAM, la signature des services,
les documents d’une autre session, le rattachement avant notifications ou le rendu d’Escal.
Ces points restent des critères de réalisation. Il ne justifie pas de désactiver les
protections du forum ou d’ouvrir les services éditoriaux aux anonymes.
