# Ajouter des images depuis la barre de l’éditeur

## Parcours

Une personne qui rédige au clavier ou à la souris peut ajouter une ou plusieurs images sans quitter sa position dans le texte. Le bouton « Ajouter une image », avec l’icône `ri-image-add-line`, suit immédiatement le bouton d’insertion de modèle dans l’ordre de la barre. Son activation ouvre le sélecteur de fichiers natif en sélection multiple.

| Contexte | Comportement attendu |
| --- | --- |
| Dépôt disponible hors forum | Afficher le bouton avec le filtre `image/*`. |
| Forum autorisant des images | Afficher le bouton avec la liste explicite des extensions d’image autorisées par le forum. Inclure les variantes reconnues par SPIP, notamment `.jpeg` et `.jpg` pour JPEG. |
| Forum autorisant les PNG et les PDF | Proposer uniquement les PNG. Les PDF peuvent être joints au message par le formulaire standard de SPIP. |
| Forum sans extension d’image autorisée, par exemple PDF seul | Masquer le bouton. |
| Dépôt indisponible pour la personne ou l’éditeur | Masquer le bouton, y compris pendant le chargement de la configuration. Actualiser sa visibilité lorsque la disponibilité est connue. |

En mode visuel comme en mode source, insérer les images au curseur ou juste après la sélection présente à l’ouverture du sélecteur. Conserver le texte sélectionné et respecter l’ordre des fichiers fourni par le sélecteur. Annuler le sélecteur laisse le contenu et les envois intacts.

## Approche retenue

Partager le traitement des fichiers avec le glisser-déposer. Aujourd’hui, dans `src/editor/deposer.js` du projet JavaScript, `trierDepot` lit les fichiers de l’événement, applique les règles de type et de taille et prépare les fichiers à envoyer. Le gestionnaire signale les refus et confie les fichiers acceptés à `Envois.lancer`, qui gère déjà l’insertion dans les deux modes. Le dépôt calcule son point d’insertion à partir du pointeur. Le bouton fournit celui de la sélection dans l’éditeur actif.

Un appel direct au service d’envoi depuis la barre obligerait à reprendre le tri et la gestion des refus. Le parcours partagé conserve les règles et les retours du dépôt pour les images, y compris lorsqu’un lot contient une image trop grande et une image acceptée. Le bouton apporte sa restriction aux images même si le sélecteur renvoie un autre type de fichier. Le glisser-déposer conserve sa prise en charge des autres documents autorisés.

Pour le forum, utiliser les formats de dépôt annoncés par SPIP pour ce contexte. La liste des extensions soumises à une limite de taille d’image ne constitue pas un catalogue de formats image. Le plan précisera comment identifier les extensions image autorisées et leurs alias à partir des données disponibles. Les contrôles serveur existants continuent de s’appliquer.

## Critères de recette

Vérifier la place et le nom accessible du bouton, son activation au clavier, les cinq situations du tableau et l’annulation. Vérifier l’insertion de plusieurs images après une sélection en modes visuel et source, puis le traitement d’un lot partiellement refusé. Vérifier également qu’un document autorisé reste déposable par glisser-déposer et que le formulaire standard de pièce jointe du forum reste utilisable.
