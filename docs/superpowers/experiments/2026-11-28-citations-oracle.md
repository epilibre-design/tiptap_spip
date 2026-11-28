# Oracle : rendu de citations_bb sur SPIP 4.4.31

Site jetable `/src/jetables/v4.4.31`, plugin citations_bien_balisees 0.2.0 (`citations_bb`,
clone de `main` le 2026-11-28), rendu par `tests/equivalence/propre.php`.

| # | Source | Rendu obtenu | Écart |
|---|---|---|---|
| 1 | `De Proust on connaît la phrase <quote>Longtemps…</quote> qui est la première.` | `<p>De Proust on connaît la phrase <q>Longtemps…</q> qui est la première.</p>` | aucun |
| 2 | `<quote>Longtemps</quote>` | `<p><q>Longtemps</q></p>` | aucun |
| 3 | `x <quote>a <quote>b</quote> c</quote> y` | `<p>x <q>a <q>b</q> c</q> y</p>` | aucun |
| 4 | `x <quote>1<quote>2<quote>3</quote></quote></quote> y` | `<p>x <q>1<q>2<q>3</q></q></q> y</p>` | aucun |
| 5 | profondeur 4 | `<p>x <q>1<q>2<q>3</p><blockquote class="spip"><p>4</q></q></q></p></blockquote><p>y</p>` | aucun (bloc cassé) |
| 6 | `x <quote>a<br />b</quote> y` | `<p>x <q>a<br />b</q> y</p>` | aucun |
| 7 | `x <quote>a [[note\n\nsuite]]</quote> y` | `<p>x</p><blockquote class="spip"><p>a<span class="spip_note_ref">…</span></p></blockquote><p>y</p>` | aucun |
| 8 | `x <quote>a <code>u\nv</code> b</quote> y` | `<p>x <q>a</p><div class="precode"><pre …><code>u\nv</code></pre></div><p>b</q> y</p>` | **oui** : converti, mais le code multiligne devient un bloc qui coupe le paragraphe |
| 9 | `x <quote>a\nb</quote> y` | `<p>x</p><blockquote class="spip"><p>a<br class='autobr' />\nb</p></blockquote><p>y</p>` | aucun |
| 10 | `x [Il dit <quote>oui</quote>->https://example.org] y` | `<p>x <a href="https://example.org" class="spip_out" rel="external">Il dit <q>oui</q></a> y</p>` | aucun |
| 11 | `x <QUOTE>a</QUOTE> y` | `<p>x <QUOTE>a</QUOTE> y</p>` | aucun (ni `<q>` ni bloc) |

Cas complémentaires (zones protégées multilignes) :

| # | Source | Rendu obtenu |
|---|---|---|
| 12 | `x <quote>a <html>u\nv</html> b</quote> y` | `<p>x <q>a u\nv b</q> y</p>` (correct) |
| 13 | ``x <quote>a `u\nv` b</quote> y`` | `<p>x <q>a <code class='spip_code spip_code_inline' …>u\nv</code> b</q> y</p>` (correct) |
| 14 | `x <quote>a <math>u\nv</math> b</quote> y` | bloc `<blockquote>` : `<math>` n'est pas mis de côté avant `pre_propre` |
| 15 | `x <quote>a <code>uv</code> b</quote> y` | `<p>x <q>a <code …>uv</code> b</q> y</p>` (correct) |

Cas relevés après la relecture de Codex (balises et protections dans un lien ou une note) :

| # | Source | Rendu obtenu |
|---|---|---|
| 16 | `x <quote>a [<quote>b</quote>->art1] c</quote> y` | `<p>x <q>a <a …><q>b</q></a> c</q> y</p>` (correct) |
| 17 | ``x <quote>a [[n `u\nv` m]] b</quote> y`` | `<p>x <q>a<span class="spip_note_ref">…</span> b</q> y</p>`, code multiligne dans la note (correct) |
| 18 | ``x <quote>a [`u\nv`->art1] b</quote> y`` | `<p>x <q>a <a …><code …>u\nv</code></a> b</q> y</p>` (correct) |
| 19 | `x [a <quote>b->art1] c</quote> y` | `<p>x <a …>a <q>b</a> c</q> y</p>` (HTML mal imbriqué) |
| 20 | `x <quote>a [b</quote> c->art1] y` | `<p>x <q>a <a …>b</q> c</a> y</p>` (HTML mal imbriqué) |
| 21 | `x <quote>a [[n <quote>m</quote>]] b</quote> y` | `<q>a<span …>[1]</span> b</q>`, note `n <q>m</q>` (correct) |

Le plugin agit sur la ligne entière, après les liens et avant les notes : les balises du texte d'un
lien ou d'une note comptent dans ses passes.

## Conséquence pour la lecture

Les retours à la ligne mis de côté sans dommage sont seulement ceux de `<html>` et des backticks.
Un `<code>` ou un `<cadre>` multiligne est converti par le plugin mais rendu en bloc, ce qui coupe
le paragraphe au milieu du `<q>` (HTML invalide) ; `<math>` n'est pas protégé à ce stade. La règle
du plan (« les sauts de `<code>`, `<cadre>`, `<math>` ne comptent pas ») est donc à corriger :
ces sauts comptent, la ligne n'est pas lue comme citation courte et l'anomalie actuelle reste.
