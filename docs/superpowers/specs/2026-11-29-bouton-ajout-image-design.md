# Ajouter des images depuis la barre de l’éditeur

## Parcours

Une personne qui rédige au clavier ou à la souris peut ajouter une ou plusieurs images sans quitter sa position dans le texte. Le bouton « Ajouter une image », avec l’icône `ri-image-add-line`, suit immédiatement `modele` dans la barre `edition` et `lien` dans la barre `forum`. Il appartient à l’éditeur principal de l’instance. Les barres `minimale` et `modele` et les sous-éditeurs de note et de multi en sont exclus. Son activation ouvre le sélecteur de fichiers natif en sélection multiple. La navigation clavier ordinaire de la barre suffit, sans raccourci dédié.

| Contexte | Comportement attendu |
| --- | --- |
| Dépôt disponible hors forum | Afficher le bouton avec le filtre `image/*`. |
| Forum autorisant des images | Afficher le bouton avec la liste explicite des extensions d’image autorisées par le forum. Inclure les variantes reconnues par SPIP, notamment `.jpeg` et `.jpg` pour JPEG. |
| Forum autorisant les PNG et les PDF | Proposer uniquement les PNG. Les PDF peuvent être joints au message par le formulaire standard de SPIP. |
| Forum sans extension d’image autorisée, par exemple PDF seul | Masquer le bouton. |
| Dépôt indisponible pour la personne ou l’éditeur | Masquer le bouton, y compris pendant le chargement de la configuration. Actualiser sa visibilité lorsque la disponibilité est connue. |

En mode visuel comme en mode source, insérer les images au curseur ou juste après la sélection courante de l’instance au retour du sélecteur (événement `change`), y compris si un envoi s’est terminé entre-temps. En visuel, si la fin de sélection est dans un bloc de code, insérer après ce bloc. Conserver le texte sélectionné et respecter l’ordre des fichiers fourni par le sélecteur. Annuler le sélecteur laisse le contenu et les envois intacts. Après validation ou annulation, rendre le focus à l’éditeur principal ou au textarea en mode source.

## Approche retenue

Partager le traitement des fichiers avec le glisser-déposer. Aujourd’hui, dans `src/editor/deposer.js` du projet JavaScript, `trierDepot` lit les fichiers de l’événement, applique les règles de type et de taille et prépare les fichiers à envoyer. Le gestionnaire signale les refus et confie les fichiers acceptés à `Envois.lancer`, qui gère déjà l’insertion dans les deux modes. Le dépôt calcule son point d’insertion à partir du pointeur. Le bouton fournit celui de la sélection dans l’éditeur principal de son instance.

Un appel direct au service d’envoi depuis la barre obligerait à reprendre le tri et la gestion des refus. Le parcours partagé conserve les règles et les retours du dépôt pour les images, y compris lorsqu’un lot contient une image trop grande et une image acceptée. Le bouton apporte sa restriction aux images même si le sélecteur renvoie un autre type de fichier. Le glisser-déposer conserve sa prise en charge des autres documents autorisés.

Pour le forum, utiliser les formats de dépôt annoncés par SPIP pour ce contexte. La liste des extensions soumises à une limite de taille d’image ne constitue pas un catalogue de formats image. Le serveur fournit déjà les types MIME des images collables dans `images` et leur extension canonique dans `extensions`, après intersection avec les formats autorisés sur le forum. Les contrôles serveur existants continuent de s’appliquer.

## Configuration et livraison

Intégrer le bouton à `tiptap_spip_boutons_configurables()` et à `TIPTAP_SPIP_LIBELLES_BOUTONS`, avec libellés français et anglais et désactivation par espace (#18). Hors forum, désactiver `coller_images` supprime l’annonce de dépôt et masque le bouton. Préciser ce périmètre dans le libellé de configuration. En forum, conserver les règles propres au dépôt public. Prévoir une entrée de CHANGELOG.

## Arbitrage ouvert pour la revue

Hors forum, la règle validée initialement est `image/*`. Médias autorise les documents selon leur extension normalisée et le champ `upload` de `spip_types_documents`. Deux périmètres sont possibles pour ce bouton. Le premier propose toutes les extensions déclarées comme images par SPIP et envoyables sur le site, même lorsqu’elles empruntent la voie document du dépôt. Le second se limite aux images collables annoncées par le plugin (JPEG, PNG, GIF et WebP selon le site). Dans les deux cas, masquer le bouton si la liste applicable est vide. Le choix déterminera le filtre hors forum et le cas de recette d’un site autorisant le BMP comme seule image.

## Critères de recette

Vérifier la place et le nom accessible du bouton, son activation au clavier, les situations du tableau, les barres exclues, la désactivation par espace et le retour du focus et l’annulation. Vérifier l’insertion de plusieurs images après une sélection en modes visuel et source, y compris après un envoi concurrent et en fin de sélection dans un bloc de code visuel, puis le traitement d’un lot partiellement refusé. Vérifier également qu’un document autorisé reste déposable par glisser-déposer et que le formulaire standard de pièce jointe du forum reste utilisable.
