# Configurer l’éditeur

Après activation du plugin, ouvrez **Configuration → Éditeur visuel** dans l’espace privé.
Les réglages ci-dessous concernent le site ; chaque rédacteur peut ensuite choisir le mode visuel
ou source dans son navigateur.

## Choisir où l’éditeur apparaît

La rubrique **Champs équipés** liste les champs compatibles de vos objets éditoriaux, par exemple
le texte, le chapeau ou le post-scriptum d’un article. Décochez un champ pour y conserver l’éditeur
habituel de SPIP. Certains champs courts, tels que le titre, ne figurent pas dans cette liste.

L’éditeur fonctionne dans l’espace privé dès qu’un champ est coché. Les cases **Dans le site public**
et **Dans les crayons** sont indépendantes et désactivées par défaut. Activez-les seulement si vous
souhaitez aussi l’éditeur dans ces contextes. Le plugin **Crayons** doit aussi être actif pour
que la seconde option ait un effet.

## Activer ou désactiver l’envoi de fichiers

Dans la rubrique **Documents**, la case **Hors forum, choisir ou coller des images et déposer des documents** est cochée
par défaut. Laissez-la cochée pour afficher **Ajouter une image**, permettre le collage d’images et le dépôt de fichiers
dans les champs équipés de l’éditeur. Décochez-la pour désactiver ces fonctions, puis
enregistrez la configuration. Ce réglage s’applique aussi à l’éditeur utilisé dans les crayons ;
il ne désactive pas la fonction de dépôt propre à Crayons.

Les fichiers envoyés sont ajoutés aux documents de l’objet édité et insérés dans le texte sous
forme de raccourcis `<docN>`. Le droit de joindre des documents à l’objet reste nécessaire. Voir
[Coller des images et déposer des fichiers](utiliser/images-documents.md).

## Déposer des documents dans les forums

Dans les forums publics, le dépôt dans le texte d’un message est disponible quand :

- la case **Dans le site public** est cochée ;
- le visiteur est connecté (membre du site, quel que soit son statut) ;
- le forum de l’objet est ouvert, et la configuration des forums accepte au moins un format de
  document (**Configuration → Forums**, champ **Documents joints**).

Il ne dépend pas de la case **Hors forum, choisir ou coller des images et déposer des documents**, qui ne règle que
l’édition des objets. Les formats acceptés sont ceux du forum, à l’exception des formats qui
peuvent contenir du code : SVG, HTML, XML et JavaScript ne sont jamais acceptés d’un membre. Une
image de plus de 40 mégapixels est refusée.

Le plugin autorise lui-même les modèles `doc`, `img` et `emb` dans les forums, pour les seuls
documents du message : aucun réglage des modèles n’est nécessaire.

Chaque membre est limité, sans réglage :

| Portée | Limite |
| --- | --- |
| Documents en attente de publication | 10 fichiers et 20 Mio |
| Documents déposés sur 24 heures | 50 fichiers et 100 Mio |
| Dépôts sur une minute | 10 |

!!! warning "Fichiers accessibles avant la modération"
    Comme toute pièce jointe de SPIP, un fichier déposé est accessible par son adresse dès
    l’envoi, avant la publication et la modération du message.

Le dépôt est indisponible sur un site qui protège l’accès aux documents par `.htaccess` (réglage
`creer_htaccess`, utilisé notamment par le plugin **Accès restreint**). Le champ **Ajouter un
document** du forum reste alors disponible.

### Squelettes qui listent les documents d’un message

Les images insérées dans le texte sont liées au message avec `vu=oui`. Un squelette qui affiche
les documents d’un message sous le texte les montrerait deux fois. Filtrez la boucle avec `{vu=non}`
pour n’afficher que les pièces jointes :

```html
<BOUCLE_documents(DOCUMENTS){id_forum}{vu=non}>
	…
</BOUCLE_documents>
```

Le squelette **Escal** liste les documents d’un message sans ce critère, dans
`forumSite-sujet.html` et `inclusions/inc-forum_article.html`. Ajoutez `{vu=non}` à leurs boucles
`{id_forum}` par une surcharge dans le dossier `squelettes/`.

## Régler l’édition

- **Mode à l’ouverture** : choisissez **Visuel** ou **Source**. Si une personne a déjà changé de
  mode dans son navigateur, son choix mémorisé prévaut à l’ouverture suivante.
- **Niveaux de titres proposés** : sélectionnez les niveaux qui apparaîtront dans le menu **Titre**.
  Le niveau **Intertitre** utilise le raccourci SPIP classique ; les niveaux suivants utilisent
  des balises HTML de titre.
  Avec le plugin **Enluminures typographiques** ou **Intertitres hiérarchiques**, l’éditeur suit
  leurs raccourcis : `{{{…}}}` pour l’intertitre, `{{{**…}}}`, `{{{***…}}}`… pour les niveaux
  suivants, chacun affiché au niveau que le site lui donne. Tant que vous n’avez pas choisi de
  niveaux, le menu propose tous ceux de ces raccourcis.
- **Glossaires proposés** : choisissez les glossaires nommés à afficher dans la fenêtre du
  glossaire. Les raccourcis déjà présents dans vos textes restent lisibles.
- **Modèles proposés** : si le plugin **Insérer modèles** est installé, son catalogue se règle
  dans sa propre configuration. Sinon, la saisie directe du raccourci reste disponible.

Enregistrez le formulaire, puis rouvrez une page d’édition pour vérifier les champs concernés.

## Choisir les boutons de la barre d’outils

La section **Barre d’outils** liste les boutons de l’éditeur, y compris ceux ajoutés par d’autres
plugins. Pour chaque bouton, trois cases indiquent s’il est affiché :

- **Espace privé** : édition des contenus dans l’espace privé, forums internes compris ;
- **Site public** : formulaires publics hors forums et crayons des pages publiques ;
- **Forums** : formulaires de forum du site public.

Par exemple, un site peut retirer les emojis de l’espace privé et les garder dans les forums,
retirer le bouton **Modèle** partout, ou retirer **Code**, **Bloc de code** et **Caractères
spéciaux** sur un site littéraire.

Retirer un bouton retire aussi son raccourci clavier (Ctrl+E pour le code, Ctrl+K pour un lien…) et
sa saisie automatique (`[[` pour une note, `:` pour les emojis, `` ` `` pour le code…). Les éditeurs
des notes et des multis suivent le même réglage.

**Gras** et **Italique** sont toujours affichés. **Source** l’est aussi dans l’espace privé : le
mode source permet de modifier tout contenu que l’éditeur visuel ne sait pas représenter. Sur le
site public et dans les forums, il peut être retiré ; l’éditeur s’ouvre alors toujours en mode
visuel.

!!! note "Une préférence d’interface, pas une interdiction"
    Retirer un bouton n’interdit pas le contenu correspondant. Un texte qui contient déjà du code,
    un modèle ou un emoji s’affiche et s’enregistre comme avant, et le mode source permet toujours
    de l’écrire. Pour interdire des modèles dans les forums, utilisez les réglages de SPIP.

Le réglage d’un bouton apporté par un plugin est conservé quand ce plugin est désactivé, puis
réactivé.

## Quand un champ manque

L’éditeur équipe les champs éditables dont SPIP traite le contenu avec les raccourcis typographiques,
comme le champ **Texte**. Un champ personnalisé peut nécessiter une intégration par le plugin qui
l’ajoute. Voir [Résoudre un problème](problemes.md) et, pour les développeurs,
[Créer une extension FAQ](developper/faq.md).
