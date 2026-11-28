#!/usr/bin/env bash
# Scénarios S04/Q03 sur un site jetable : lancer.sh <racine du site>. Chaque scénario part d'un état vide.
set -u
site=$1
e="$(dirname "$0")/essai.php"
php=${PHP:-php8.4}
envoi() { openssl rand -hex 16; }
etat() { $php "$e" "$site" etat "${1:-}" | jq -c '{en_attente, octets, statuts, envois, lies_forum_arg}'; }
propre() { $php "$e" "$site" cleanup "${1:-}" >/dev/null; }
parallele() { # parallele <n> <variables d'environnement> : n dépôts lancés ensemble
	local n=$1; shift
	for i in $(seq "$n"); do env "$@" $php "$e" "$site" deposer "$(envoi)" & done; wait
}
resume() { jq -s -c 'group_by(.resultat) | map({(.[0].resultat): length}) | add'; }

propre 999999
echo "## A. 30 dépôts simultanés SANS verrou, pause 200 ms entre comptage et création"
parallele 30 TTS_S04_VERROU=0 TTS_S04_PAUSE_MS=200 | resume; etat; propre

echo "## B. 30 dépôts simultanés AVEC verrou, même pause"
parallele 30 TTS_S04_PAUSE_MS=200 | tee /tmp/tts-s04-b.$$ | resume
jq -s -c '{attente_max_ms: (map(.attente_ms) | max), duree_max_ms: (map(.ms) | max)}' /tmp/tts-s04-b.$$; rm -f /tmp/tts-s04-b.$$
etat; propre

echo "## C. même identifiant d'envoi rejoué 5 fois en parallèle, puis une fois après"
u=$(envoi)
for i in 1 2 3 4 5; do $php "$e" "$site" deposer "$u" & done | jq -c '{resultat, id_document}' | sort | uniq -c; wait
$php "$e" "$site" deposer "$u" | jq -c '{resultat, id_document}'; etat; propre

echo "## D. détenteur du verrou tué (SIGKILL) : le suivant l'obtient aussitôt"
$php "$e" "$site" tenir 60 & p=$!; sleep 1; kill -9 $p; wait $p 2>/dev/null
$php "$e" "$site" deposer "$(envoi)" | jq -c '{resultat, attente_ms}'; propre

echo "## E. détenteur qui ne rend pas la main (5 s) : attente bornée à 2 s, refus « occupé »"
$php "$e" "$site" tenir 5 >/dev/null & p=$!; sleep 1
TTS_S04_ATTENTE=2 $php "$e" "$site" deposer "$(envoi)" | jq -c '{resultat, attente_ms}'; wait $p; propre

echo "## F. nettoyage concurrent d'un rattachement, SANS revérification sous le verrou"
$php "$e" "$site" deposer "$(envoi)" >/dev/null
TTS_S04_REVERIFIER=0 $php "$e" "$site" nettoyer 1500 > /tmp/tts-s04-f.$$ & p=$!; sleep 0.5
$php "$e" "$site" rattacher 999999 | jq -c '{resultat, rattaches}'; wait $p; jq -c '{candidats, supprimes, gardes}' /tmp/tts-s04-f.$$
etat 999999; propre 999999

echo "## G. même course, AVEC revérification sous le verrou"
$php "$e" "$site" deposer "$(envoi)" >/dev/null
$php "$e" "$site" nettoyer 1500 > /tmp/tts-s04-f.$$ & p=$!; sleep 0.5
$php "$e" "$site" rattacher 999999 | jq -c '{resultat, rattaches}'; wait $p; jq -c '{candidats, supprimes, gardes}' /tmp/tts-s04-f.$$; rm -f /tmp/tts-s04-f.$$
etat 999999; propre 999999
echo "## état final"; etat 999999
