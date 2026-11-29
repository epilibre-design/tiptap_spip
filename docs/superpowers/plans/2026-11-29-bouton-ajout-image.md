# Plan d’implémentation du bouton « Ajouter une image »

> Pour l’exécution après validation, utiliser `superpowers:executing-plans` en session ou `superpowers:subagent-driven-development` si la délégation est choisie. Cocher les étapes au fur et à mesure.

**Objectif.** Ajouter une sélection multiple d’images dans l’éditeur principal en réutilisant les envois du dépôt.

**Architecture.** Le serveur fournit déjà les types collables autorisés pour l’instance. Le bouton construit son filtre à partir de cette annonce. Il transmet les fichiers au même tri et aux mêmes envois que le dépôt, avec une restriction aux images pour cette entrée.

**Technologies.** SPIP, JavaScript, Tiptap/ProseMirror, Vitest, PHPUnit et Playwright. Les chemins JavaScript et les commandes npm ci-dessous partent de `prive/javascript/tiptap_spip/`. Les chemins PHP partent de la racine du dépôt.

**Référence.** [Spécification validée](../specs/2026-11-29-bouton-ajout-image-design.md).

## Branche de travail

Travailler sur `feat/bouton-image`, empilée sur `feat/boutons-configurables` (MR !69, #18). Réserver une MR distincte au bouton image. Après fusion de !69, rebaser les seuls commits du bouton image sur `main`.

## Contraintes communes

Respecter les droits et limites annoncés par instance. En forum, prendre l’annonce déjà filtrée par le serveur, y compris lorsque le réglage hors forum `coller_images` est désactivé. Conserver le contrôle du type réel côté serveur, la clé du formulaire de forum, la progression et les messages d’erreur existants. Utiliser un commit ciblé par tâche, sans trailer dans les commits ni les descriptifs de PR.

## Points de revue

- Un fichier `PHOTO.JPEG` sans MIME doit suivre le circuit image avec la limite de taille image.
- Un MIME renseigné et exclu reste refusé même si le nom finit par `.jpg`.
- Une annonce tardive doit mettre à jour la bonne barre, y compris sur une page contenant plusieurs éditeurs.
- Un envoi terminé pendant le choix de fichiers peut déplacer la sélection, en visuel comme en source.
- Une annulation puis une nouvelle sélection du même fichier doivent fonctionner au clavier.

## 1. Filtre et tri partagé

- [ ] Dans `tests/editor/deposer.test.js`, ajouter des cas pour une annonce JPEG seule. Vérifier les jetons distincts `image/jpeg,.jpg,.jpeg`, l’absence de PNG et le résultat vide sans image. Tester un lot mixte avec JPEG sans MIME, PDF, image trop grande et MIME explicite hors liste nommé `photo.jpg`. Vérifier l’ordre, les motifs de refus, le nom canonique, les octets et le type du fichier envoyé. Garder le cas PDF accepté par dépôt et ajouter un cas de repli impossible pour une extension absente de l’annonce.
- [ ] Exécuter `npm test -- tests/editor/deposer.test.js` et constater l’échec des nouveaux cas.
- [ ] Dans `src/editor/deposer.js`, ajouter `acceptImages(config): string`. Pour chaque MIME annoncé dans `images`, ajouter son extension canonique dans `extensions` et les clés de la table existante `CORRECTIONS` dont la valeur correspond à cette extension. Dédupliquer les jetons avant de les joindre par une virgule. La même table fournit ainsi `.jpeg` pour `.jpg`.
- [ ] Extraire `trierFichiers(fichiers, config, { imagesSeules = false } = {})`. Garder `trierDepot(donnees, config)` comme adaptateur pour ses appelants existants. En sélection image, utiliser le MIME annoncé si présent et admis. **Uniquement si `File.type === ''`**, normaliser la dernière extension avec `extensionDe` et retrouver son MIME parmi les entrées annoncées. Si trouvé, fournir à `nommer` un File de mêmes octets, nom et lastModified, avec le MIME résolu. Appliquer `taille_image`. Sinon signaler le refus de type. Le dépôt ordinaire garde son arbitrage image/document. Le serveur vérifie la correspondance entre extension canonique et contenu avec `finfo`.
- [ ] Relancer les tests du dépôt et de `tests/editor/collerImage.test.js`. Après réussite, committer le tri et ses tests.

## 2. Sélecteur et insertion dans l’instance

- [ ] Dans `tests/editor/deposer.test.js` et `tests/editor/main.test.js`, couvrir une sélection multiple, un lot partiellement refusé, un changement de sélection avant `change`, le bloc de code visuel, l’annulation et deux ouvertures successives. Vérifier les arguments de `Envois.lancer`, la destination du focus et l’absence d’envoi après destruction.
- [ ] Exécuter `npm test -- tests/editor/deposer.test.js tests/editor/main.test.js` et vérifier l’échec des nouveaux parcours.
- [ ] Ajouter `DepotFichiers.choisirImages()` dans `src/editor/deposer.js`. Ouvrir le champ fichier natif dans le geste d’activation, avec `multiple` et le résultat de `acceptImages`. Gérer le champ dans le cycle de vie de l’instance, remettre sa valeur à zéro à chaque ouverture et nettoyer ses écouteurs à la destruction. À `change`, relire la configuration, traiter le lot en mode images seules et mutualiser le signalement des refus et le lancement des envois avec `deposer(event)`.
- [ ] Résoudre la position au retour du sélecteur. Mutualiser avec `DepotFichiers.position` la sortie du bloc de code qui contient la fin de sélection visuelle. En source, laisser `Envois.lancer` lire `textarea.selectionEnd`. Rendre le focus à la vue principale ou au textarea de l’instance après `change` et `cancel`, y compris en cas de refus total. Sur les navigateurs sans événement natif `cancel`, accepter que le focus après annulation dépende du navigateur. Une nouvelle ouverture doit rester possible. Raccorder le focus dans `src/main.js` sans déplacer la sélection.
- [ ] Relancer les deux suites ainsi que `tests/editor/envois.test.js`. Après réussite, committer le parcours de sélection.

## 3. Barre, configuration et recette SPIP

- [ ] Étendre `tests/ui/toolbar.test.js`, `tests/editor/main.test.js` et `tests/unit/ConfigurerTest.php`. Vérifier l’ordre après `modele` en édition et `lien` en forum, l’exclusion des barres minimale et modèle et des sous-éditeurs, la visibilité à réception des services, le mode source, la désactivation par espace et les deux traductions. Injecter aussi `ajouterImage` dans une barre tierce d’un sous-éditeur via le pipeline et vérifier que le composant est masqué, hors navigation clavier, et ne déclenche aucun envoi vers le parent. Vérifier l’isolation de deux instances dont une seule autorise les images. Exécuter les suites ciblées et constater l’échec sur la fonctionnalité manquante.
- [ ] Déclarer le composant `ajouterImage` dans `src/ui/barres.json` et `src/ui/composants.js`, avec `source: true`, accessible via la navigation ordinaire de la barre. Au clic, appeler `instance.depot.choisirImages()`. Dans sa méthode `maj`, vérifier que `ctx.editor === ctx.instance?.editor` et masquer le composant dans tout autre contexte. Appliquer également cette garde à l’activation. Masquer le composant tant que le dépôt ou sa liste d’images sont indisponibles. La barre se construit avant `instance.depot` dans `src/main.js` ; tolérer cette première mise à jour et rappeler `toolbar.maj()` à résolution de `servicesPrets` pour une instance encore montée.
- [ ] Associer `ajouterImage` à `image-add-line` dans `scripts/icones.mjs` et lancer `npm run icones`. Ajouter le libellé dans `src/ui/labels.js`, `TIPTAP_SPIP_LIBELLES_BOUTONS` et `lang/tiptap_spip_{fr,en}.php` en suivant les conventions de clés existantes. Vérifier que `tiptap_spip_boutons_configurables()` l’expose pour les espaces concernés. Préciser la portée hors forum dans les traductions de `cfg_coller_images`. Ajouter l’entrée au `CHANGELOG.md`.
- [ ] Étendre `tests/e2e/depot.e2e.js` et `tests/e2e/forum.e2e.js`. Ouvrir le sélecteur au clavier, vérifier son filtre, l’ordre des deux documents et la conservation du texte sélectionné dans les deux modes. Faire terminer un envoi pendant l’ouverture, puis vérifier l’emplacement du suivant. Couvrir le forum PNG + PDF (PNG au bouton, PDF par le formulaire SPIP), le forum PDF seul, le dépôt indisponible et le site sans image collable. Contrôler le focus après validation et après annulation, et le dépôt ordinaire d’un document autorisé.
- [ ] Mettre à jour `docs/site/utiliser/images-documents.md` et `docs/site/utiliser/images-documents.en.md` avec le parcours de sélection multiple et un exemple de filtre du forum. Refaire les captures annotées `docs/site/medias/barre-de-l-editeur.png` et `docs/site/medias/barre-de-l-editeur.en.png` dans leur langue respective, bouton visible après Modèle. Vérifier la correspondance des repères et des légendes dans les deux pages « Premiers pas ».
- [ ] Avant la recette, vérifier `uptime` et les processus les plus consommateurs avec `ps -eo pid,ppid,pcpu,etime,args --sort=-pcpu | head -20`, notamment les workers Vitest orphelins. Confirmer que le serveur sur le port 18931 dessert le site jetable 4.4.31.
- [ ] Depuis la racine exécuter `vendor/bin/phpunit -c phpunit.xml`. Depuis le projet JavaScript exécuter `npm run build`, `npm test`, puis `TTS_SITE=/src/jetables/v4.4.31 TTS_URL=http://127.0.0.1:18931 npm run e2e -- depot.e2e.js forum.e2e.js boutons.e2e.js barre.e2e.js`. Vérifier dans le bilan Playwright que les parcours prévus ont été exécutés. Vérifier les suites et les artefacts générés versionnés avant de committer la barre, la configuration et la recette.
