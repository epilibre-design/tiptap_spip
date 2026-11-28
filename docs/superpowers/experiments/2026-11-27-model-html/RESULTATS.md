# Lecture de modèles depuis du HTML collé

Essai de Codex du 27 novembre 2026, sur Tiptap SPIP `d3b4d390fc9d04b9f62306b6f3016c2be71cd856`
avec les dépendances déjà installées du projet : Tiptap 3.31.4 et jsdom 30.1.2.

Le [script](essai.mjs) crée un véritable éditeur Tiptap sous jsdom, déclenche un événement
`paste` simulé contenant du HTML et du texte, puis sérialise son document en SPIP.
Le MIME absent du faux presse-papiers retourne une chaîne vide.

```sh
node docs/superpowers/experiments/2026-11-27-model-html/essai.mjs
```

Commande exécutée depuis la racine du dépôt. Les trois constats sont reproduits :

| Valeur de `data-tts-model` | Résultat après collage et sérialisation |
| --- | --- |
| Modèle cohérent `doc`, ID `999999`, source `<doc999999>` | `Avant <doc999999>` |
| Modèle `doc`, ID `999999`, source incohérente `<doc1>` | `Avant <doc999999>` |
| Valeur JSON `null` | Erreur `Cannot read properties of null (reading 'source')` |

Le script vérifie aussi que `parseModel('<doc999999>')` accepte cette syntaxe. Repasser par
ce parseur peut corriger les incohérences et les valeurs malformées ; cela ne vérifie pas
l’existence du document ni son appartenance à un brouillon. Ces contrôles restent au serveur.

Il s’agit d’une reproduction de O2/S11, pas d’un test de correction. Les assertions
attendent les défauts actuels et devront évoluer si le code change.

Aucune base de données ni aucun serveur n’est utilisé. Aucun document réel n’a été lu
ou créé ; `999999` est un identifiant de démonstration. Les éditeurs et le DOM sont détruits
en fin d’essai. Aucun test de navigateur réel ni contournement de droits serveur n’est
démontré par cette reproduction.

## Demandes de prévisualisation

L’[essai complémentaire](apercus.mjs) utilise le véritable `modelView`, `ModelPreviews`
et `TextareaBridge`. Il remplace uniquement le service par un espion qui renvoie du HTML
statique. Exécution depuis la racine :

```sh
node docs/superpowers/experiments/2026-11-27-model-html/apercus.mjs
```

Trois demandes sont constatées, chacune avec l’opération `previsu_modele` :

| Parcours | Paramètre `modele` demandé |
| --- | --- |
| Collage HTML d’un modèle cohérent | `<doc999999>` |
| Saisie en mode source, puis retour au visuel | `<doc123>` |
| Chargement initial d’un texte contenant un modèle | `<doc456>` |

Pour le deuxième parcours, le script vérifie qu’aucune demande pour le nouveau modèle
n’a lieu avant le retour au visuel. Chaque scénario utilise un cache distinct.

Cette preuve porte sur l’appel du service côté client. Elle n’exécute ni le transport
HTTP ni `verifier()`/`traiter()` ni les modèles SPIP, et ne démontre donc pas qu’un
document interdit serait rendu par le serveur. Les contrôles de session, de contexte,
de visibilité du document et d’appartenance au brouillon restent à essayer sur un vrai SPIP.

## Après le durcissement de l’éditeur

Essai relancé le 27 novembre 2026 sur la branche `fix/durcissement-editeur` (commit `0cca7b9`),
avec les mêmes commandes. `essai.mjs` vérifie désormais les résultats corrigés :

| Valeur de `data-tts-model` | Résultat après collage et sérialisation |
| --- | --- |
| Modèle cohérent `doc`, ID `999999`, source `<doc999999>` | `Avant <doc999999>`, inchangé |
| Modèle `doc`, ID `999999`, source incohérente `<doc1>` | `Avant <doc1>` : la source fait foi |
| Valeur JSON `null` | Texte collé, sans erreur de sérialisation |

`apercus.mjs` est inchangé : un modèle cohérent déclenche toujours `previsu_modele`. Le contrôle
de visibilité de ce service reste à faire côté serveur (S02, Q07).
