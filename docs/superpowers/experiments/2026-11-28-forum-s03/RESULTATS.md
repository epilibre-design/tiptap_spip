# S03 : exposition HTTP des fichiers des documents de forum

Essai jetable exécuté le 28 novembre 2026, pour S03 et Q01 du
[suivi de sécurité](../../../diagnostics/2026-11-27-securite-depot-forum-discourse.md) et la
[proposition de dépôt en forum](../../specs/2026-11-27-depot-forum-public-design.md). Aucun prototype :
[essai.php](essai.php) crée des documents par l’API Médias et observe le comportement natif ;
[lancer.sh](lancer.sh) interroge leurs adresses en HTTP, **sans cookie** (visiteur anonyme), sur un
**Apache 2.4.58 avec mod_php 8.4 et `AllowOverride All`**, qui applique les `.htaccess` de SPIP.

Site : `/src/jetables/v4.4.31` (SPIP 4.4.31, Médias 4.4.18, SQLite). Documents : PNG de 1200 × 900,
créés comme le ferait le service (`ajouter_documents`, exception `joindredocument`, voir
[S04](../2026-11-28-forum-s04/RESULTATS.md)), puis :

- **P** : en attente du membre X (`forum` / `-X`) ;
- **Q**, **R**, **O** : rattachés (`vu=oui`) à un message de X au statut `prop` (modération a
  priori), `publie` et `off` (refusé).

Pour chacun, la vignette réduite que calcule `<docN|largeur=300>` (`image_reduire`, GD) dans
`local/cache-vignettes/`.

## Résultat

| Document | `creer_htaccess` absent ou `non` (défaut) | `creer_htaccess=oui` |
| --- | --- | --- |
| P, en attente | fichier **200**, vignette **200** | fichier 403, vignette **200** ; aucune adresse générée, **même pour X** |
| Q, message proposé | fichier **200**, vignette **200** | fichier 403, vignette **200** ; adresse signée générée **pour tous**, anonyme compris |
| R, message publié | fichier 200, vignette 200 | fichier 403, vignette 200 ; adresse signée pour tous |
| O, message refusé | fichier **200**, vignette **200** | fichier 403, vignette **200** ; adresse signée **pour tous** |
| P et O après suppression par Médias | fichier 404, vignette **200** | fichier 403, vignette **200** |

« Adresse générée » : ce que `generer_url_document()` de Médias rend à un anonyme, au membre X et à
un autre membre Y. L’adresse signée (`spip.php?action=acceder_document&arg=…&cle=…&file=…`) répond
**200 sans cookie** dans tous les cas où le fichier existe : sa clé, `calculer_cle_action(id,fichier)`,
ne dépend ni du visiteur ni du temps.

## Constats

1. **Par défaut, tout fichier déposé est public dès l’envoi**, quel que soit son état : en attente,
   rattaché à un message en modération ou refusé. Son adresse reprend le nom du fichier envoyé, en
   minuscules (`IMG/png/photo-tts-s03-p.png` pour `photo-tts-s03-P.png`) : elle se devine.
2. **Avec `creer_htaccess=oui`**, l’accès direct est refusé par Apache. Mais l’autorisation de voir un
   document lié à un forum ne regarde que **l’existence du message**, pas son statut
   (`autoriser_document_voir_dist` ne filtre le statut que pour les articles, rubriques et brèves) :
   l’adresse signée d’un document de message proposé ou refusé est générée pour tout visiteur. Elle
   n’est connue que là où le document est affiché, mais une fois connue elle vaut pour tous, sans
   expiration.
3. **Les vignettes réduites ne sont jamais protégées** : `local/cache-vignettes/` n’a pas de
   `.htaccess`, dans aucun mode, et la suppression du document par Médias ne les efface pas. Une
   image affichée réduite reste accessible après refus et suppression, jusqu’à la purge du cache.
   Leur nom porte un suffixe de hachage court (`photo-tts-s03-p-c9bf5.png`) : il ne se devine pas
   facilement, mais il est dans le HTML de toute page qui a affiché l’image.
4. **Avec `creer_htaccess=oui`, le membre ne voit pas sa propre image en attente** dans la
   prévisualisation : `generer_url_document()` ne rend rien pour un document lié seulement en
   `-id_auteur`, même à son auteur (`<docN>` : aucune image). Seule une forme réduite
   (`<docN|largeur=300>`) s’affiche, depuis `local/` public. Le dépôt en forum ne fonctionnerait donc
   pas normalement sur un site protégé, sans traitement particulier.
5. **Nettoyage** : `action_supprimer_document_dist()` exige `autoriser('supprimer', 'document')`, faux
   pour la tâche périodique (sans session) ; il faut une exception limitée au document, comme pour la
   création.
6. **Statut** : un document rattaché par `objet_associer()` à un message publié reste au statut
   `prop` ; rien ne le synchronise. Sans effet sur l’accès (qui ne regarde que les liaisons), mais à
   traiter avec l’étape « synchroniser le statut » de la proposition.
7. Le serveur de développement de PHP (`php -S`) et nginx ignorent les `.htaccess` : sur eux,
   `creer_htaccess=oui` ne protège rien.

## Méthode

Apache privé, lancé sans droits root sur `127.0.0.1:18932`, avec `mpm_prefork`, `authz_core`,
`authz_host`, `dir`, `mime`, `rewrite` et `libphp8.4.so` ; `DocumentRoot` sur le site, `AllowOverride
All`, `Require all denied` ailleurs. Arrêté après l’essai.

```bash
x=docs/superpowers/experiments/2026-11-28-forum-s03
php8.4 $x/essai.php /src/jetables/v4.4.31 setup /chemin/jetable/f.json
$x/lancer.sh /src/jetables/v4.4.31 http://127.0.0.1:18932 /chemin/jetable/f.json   # remet la méta absente à la fin
php8.4 $x/essai.php /src/jetables/v4.4.31 htaccess oui /chemin/jetable/f.json && php8.4 $x/essai.php /src/jetables/v4.4.31 modele /chemin/jetable/f.json
php8.4 $x/essai.php /src/jetables/v4.4.31 cleanup /chemin/jetable/f.json
```

`essai.php` pose `image_process=gd2` dans son seul processus (le site jetable n’a pas ce réglage,
présent sur un site configuré). En CLI, le premier modèle calculé dans un processus échoue
(initialisation) : la phase `modele` fait un rendu d’amorçage avant de mesurer. La méta
`creer_htaccess`, absente au départ, a été supprimée à la fin ; aucun `.htaccess` ne reste dans
`IMG/png/`, et `cleanup` a supprimé documents, fichiers, vignettes, messages, article et rubrique.

## Portée de la preuve

Une version (4.4.31), Apache seulement, visiteur sans cookie. Non vérifiés en HTTP : SPIP 4.4.23 et 5
(même logique de `autoriser_document_voir_dist` et `acceder_document`, comparée par `diff` : seules
la syntaxe et des conversions de type changent), nginx, le
plugin Accès restreint (qui pose `creer_htaccess`), les vignettes calculées par un squelette autre que
`image_reduire`, et les caches HTTP intermédiaires.
