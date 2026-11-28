#!/usr/bin/env bash
# S03 : interroge en HTTP, sans cookie (visiteur anonyme), les adresses des documents de essai.php.
#   lancer.sh <racine du site> <url de base> <fixture.json>
# Le site doit être servi par un serveur qui applique les .htaccess (Apache, AllowOverride All).
set -u
site=$1; base=$2; fx=$3
e="$(dirname "$0")/essai.php"
php=${PHP:-php8.4}
code() { curl -s -o /dev/null -w '%{http_code}' "$base/$1"; }
tableau() { # tableau <titre>
	echo "### $1"
	$php "$e" "$site" urls "$fx" | jq -r '.documents|to_entries[]|[.key,.value.fichier,.value.vignette,.value.signee,(.value.generee|to_entries|map("\(.key)=\(.value|if .=="" then "aucune" else . end)")|join(" "))]|@tsv' |
	while IFS=$'\t' read -r nom fichier vignette signee generee; do
		printf '%s\tfichier %s\tvignette %s\tsignée %s\t%s\n' "$nom" "$(code "$fichier")" "$(code "$vignette")" "$(code "$signee")" "$generee"
	done
}
$php "$e" "$site" htaccess non "$fx" >/dev/null
tableau "creer_htaccess=non (défaut)"
$php "$e" "$site" htaccess oui "$fx" | jq -c '{htaccess_png, htaccess_vignettes}'
tableau "creer_htaccess=oui"
echo "### suppression de P (en attente) par l'API Médias, puis de O (message refusé)"
$php "$e" "$site" supprimer P "$fx" | jq -c '{document, autorise_sans_exception, en_base, fichier_present, vignette_presente}'
$php "$e" "$site" supprimer O "$fx" | jq -c '{document, autorise_sans_exception, en_base, fichier_present, vignette_presente}'
for nom in P O; do
	v=$(jq -r ".vignettes.$nom" "$fx"); f=$(jq -r ".fichiers.$nom" "$fx")
	echo "$nom après suppression : fichier $(code "IMG/$f") vignette $(code "$v") (htaccess oui)"
done
$php "$e" "$site" htaccess non "$fx" >/dev/null
for nom in P O; do
	v=$(jq -r ".vignettes.$nom" "$fx"); f=$(jq -r ".fichiers.$nom" "$fx")
	echo "$nom après suppression : fichier $(code "IMG/$f") vignette $(code "$v") (htaccess non)"
done
$php "$e" "$site" htaccess absent "$fx" >/dev/null
