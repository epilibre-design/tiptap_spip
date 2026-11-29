# Modèles flottants — ticket #20

Objectif : rétablir le flottement des exergues inline sans modifier le plugin Exergues.
Architecture : détecter le float des racines de l’aperçu après insertion ; utiliser une enveloppe inline plutôt que inline-block pour les modèles inline flottants. Garder la sélection, les données source et le bouton Modifier.
Contraintes : aucune classe spécifique à Exergues dans le correctif ; préserver les autres modèles et les modifications locales.

- [x] Reproduire en navigateur les exergues gauche/droite, seuls et inline.
- [x] Corriger l’enveloppe et sa réinitialisation lors du changement de modèle.
- [x] Vérifier docN left/right/center, les modèles non flottants, la source, le redimensionnement et Modifier.
- [x] Tests JavaScript, bundles, changelog, relecture.
- [x] Commit, push et MR vers main pour review.

## Validation

- Reproduction avant correction : 3 échecs sur 8 cas Chromium (exergues inline gauche/droite, doc inline droit).
- Suite Vitest : 70 fichiers, 1 821 tests réussis.
- Géométrie : 12 cas sur Chromium, Firefox et WebKit ; deux largeurs (600 et 400 px), bouton Modifier, sélection, changement de modèle et source conservée.
- Les réponses serveur sont simulées : le test charge un vrai éditeur et les styles caractéristiques des plugins, sans site SPIP ni installation d’Exergues. Le document reprend les enveloppes de medias/modeles/image.html et les styles de prive/themes/spip/typo.css.html (SPIP 4.4).
- Bundles reconstruits ; aucun changement requis dans Modèles Exergues.

## Relecture et limites

- Le contrôle Modifier et le contour de sélection sont ancrés dans la racine flottante : un test vérifie que le bouton se trouve entièrement dans l’aperçu.
- Au changement de modèle, le bouton revient dans l’enveloppe avant remplacement de l’aperçu ; un modèle non flottant retrouve son affichage inline-block.
- Les racines remplacées ou sans contenu affichable (image directe, iframe, etc.) gardent leur comportement antérieur : elles ne peuvent pas héberger le bouton. Les modèles standards de documents utilisent un conteneur div et bénéficient du correctif.
- Validation finale des navigateurs : 36 tests réussis (12 par moteur).

MR de review : https://git.spip.net/spip-contrib-extensions/tiptap_spip/-/merge_requests/74
