<?php

declare(strict_types=1);

use PHPUnit\Framework\TestCase;

/**
 * Base des tests d'intégration : fixtures créées dans la base du site jetable et supprimées après
 * chaque test, métas et session posées dans le processus seulement (cache des métas réécrit après
 * chaque test, voir tearDown).
 */
abstract class SiteTestCase extends TestCase {
	private array $crees = ['spip_forum' => [], 'spip_articles' => [], 'spip_rubriques' => [], 'spip_auteurs' => []];
	private array $documents = [];
	private array $temporaires = [];
	private array $metas = [];

	protected function setUp(): void {
		$this->meta('tiptap_spip', serialize(['public' => 'oui']));
		$this->meta('formats_documents_forum', 'jpg,png,gif,pdf');
		$this->meta('creer_htaccess', null);
		$this->deconnecter();
	}

	protected function tearDown(): void {
		foreach ($this->documents as $id) {
			$fichier = (string) sql_getfetsel('fichier', 'spip_documents', 'id_document=' . $id);
			sql_delete('spip_documents_liens', 'id_document=' . $id);
			sql_delete('spip_documents', 'id_document=' . $id);
			if ($fichier !== '') {
				@unlink(get_spip_doc($fichier));
				$base = pathinfo($fichier, PATHINFO_FILENAME);
				foreach (array_merge(glob(_DIR_VAR . 'cache-vignettes/' . $base . '-*') ?: [], glob(_DIR_VAR . 'cache-vignettes/*/' . $base . '-*') ?: []) as $vignette) {
					@unlink($vignette);
				}
			}
		}
		foreach ($this->crees['spip_forum'] as $id) {
			sql_delete('spip_documents_liens', ["objet='forum'", 'id_objet=' . $id]);
			sql_delete('spip_forum', 'id_forum=' . $id);
		}
		foreach ($this->crees['spip_articles'] as $id) {
			sql_delete('spip_articles', 'id_article=' . $id);
		}
		foreach ($this->crees['spip_rubriques'] as $id) {
			sql_delete('spip_rubriques', 'id_rubrique=' . $id);
		}
		foreach ($this->crees['spip_auteurs'] as $id) {
			sql_delete('spip_documents_liens', ["objet='forum'", 'id_objet=' . (-$id)]);
			sql_delete('spip_auteurs', 'id_auteur=' . $id);
			// fichiers de test seulement : en production, un verrou n'est jamais supprimé
			@unlink(_DIR_TMP . 'tiptap_spip_forum/envois-' . $id . '.json');
			@unlink(_DIR_TMP . 'tiptap_spip_forum/auteur-' . $id . '.lock');
		}
		foreach ($this->temporaires as $chemin) {
			@unlink($chemin);
		}
		foreach ($this->metas as $cle => $valeur) {
			if ($valeur === null) {
				unset($GLOBALS['meta'][$cle]);
			} else {
				$GLOBALS['meta'][$cle] = $valeur;
			}
		}
		$this->metas = [];
		// SPIP 5 réécrit le cache des métas avec toutes celles du processus à chaque ecrire_meta() :
		// une écriture pendant le test y aurait laissé les valeurs posées ici ; réécrit avec les
		// valeurs restaurées (SPIP 4.4 ne fait que dater le cache)
		include_spip('inc/meta');
		ecrire_meta('tts_integration_temoin', '1');
		effacer_meta('tts_integration_temoin');
		$this->deconnecter();
	}

	protected function meta(string $cle, ?string $valeur): void {
		if (!array_key_exists($cle, $this->metas)) {
			$this->metas[$cle] = $GLOBALS['meta'][$cle] ?? null;
		}
		if ($valeur === null) {
			unset($GLOBALS['meta'][$cle]);
		} else {
			$GLOBALS['meta'][$cle] = $valeur;
		}
	}

	protected function article(string $accepter = 'pos'): int {
		$date = date('Y-m-d H:i:s', time() - 60);
		$rubrique = (int) sql_insertq('spip_rubriques', ['titre' => 'TTS forum', 'statut' => 'publie', 'date' => $date, 'lang' => 'fr']);
		sql_updateq('spip_rubriques', ['id_secteur' => $rubrique], 'id_rubrique=' . $rubrique);
		$this->crees['spip_rubriques'][] = $rubrique;
		$article = (int) sql_insertq('spip_articles', ['titre' => 'TTS forum', 'id_rubrique' => $rubrique, 'id_secteur' => $rubrique, 'statut' => 'publie', 'date' => $date, 'lang' => 'fr', 'accepter_forum' => $accepter]);
		$this->crees['spip_articles'][] = $article;
		return $article;
	}

	protected function membre(): int {
		$id = (int) sql_insertq('spip_auteurs', ['nom' => 'TTS membre', 'statut' => '6forum', 'login' => 'tts-' . bin2hex(random_bytes(4))]);
		$this->crees['spip_auteurs'][] = $id;
		return $id;
	}

	protected function connecter(int $id_auteur): void {
		$GLOBALS['visiteur_session'] = ['id_auteur' => $id_auteur, 'statut' => '6forum', 'nom' => 'TTS membre'];
	}

	protected function deconnecter(): void {
		$GLOBALS['visiteur_session'] = [];
	}

	protected function image(int $largeur = 8, int $hauteur = 8, string $format = 'png'): string {
		$chemin = tempnam(sys_get_temp_dir(), 'tts');
		$this->temporaires[] = $chemin;
		$im = imagecreatetruecolor($largeur, $hauteur);
		imagefilledrectangle($im, 0, 0, $largeur - 1, $hauteur - 1, imagecolorallocate($im, random_int(0, 255), random_int(0, 255), random_int(0, 255)));
		match ($format) {
			'jpg' => imagejpeg($im, $chemin),
			'gif' => imagegif($im, $chemin),
			default => imagepng($im, $chemin),
		};
		return $chemin;
	}

	protected function fichier(string $chemin, string $nom): array {
		return ['name' => $nom, 'tmp_name' => $chemin, 'error' => UPLOAD_ERR_OK, 'size' => filesize($chemin), 'type' => ''];
	}

	protected function message(int $id_article, int $id_auteur, string $texte, string $statut = 'publie', array $champs = []): int {
		$id = (int) sql_insertq('spip_forum', $champs + ['titre' => 'TTS', 'texte' => $texte, 'objet' => 'article', 'id_objet' => $id_article, 'statut' => $statut, 'id_auteur' => $id_auteur, 'date_heure' => date('Y-m-d H:i:s')]);
		$this->crees['spip_forum'][] = $id;
		return $id;
	}

	protected function suivre(int $id_document): void {
		$this->documents[] = $id_document;
	}

	protected function liens(int $id_document): array {
		$liens = array_map(
			static fn (array $l) => $l['objet'] . ':' . $l['id_objet'],
			sql_allfetsel('objet, id_objet', 'spip_documents_liens', 'id_document=' . $id_document)
		);
		sort($liens);
		return $liens;
	}
}
