<?php

declare(strict_types=1);

final class DisponibiliteTest extends SiteTestCase {
	protected function setUp(): void {
		parent::setUp();
		include_spip('inc/tiptap_spip_forum');
	}

	public function testMembreSurForumOuvert(): void {
		$article = $this->article('pos');
		$this->assertFalse(tiptap_spip_forum_disponible('article', $article, 0), 'anonyme');
		$this->connecter($this->membre());
		$this->assertTrue(tiptap_spip_forum_disponible('article', $article, 0));
		$depot = tiptap_spip_forum_depot('article', $article, 0);
		$this->assertSame(['gif', 'jpg', 'pdf', 'png'], (function (array $d) { sort($d); return $d; })($depot['documents']));
		$this->assertEqualsCanonicalizing(['image/png', 'image/jpeg', 'image/gif'], $depot['images']);
	}

	public function testConditionsDeRefus(): void {
		$this->connecter($this->membre());
		$this->assertFalse(tiptap_spip_forum_disponible('article', $this->article('non'), 0), 'forum fermé');
		$this->assertTrue(tiptap_spip_forum_disponible('article', $this->article('abo'), 0), 'abonnement : membre connecté');
		$this->assertTrue(tiptap_spip_forum_disponible('article', $this->article('pri'), 0), 'modération a priori');
		$article = $this->article('pos');
		$this->assertFalse(tiptap_spip_forum_disponible('article', $article, 999999999), 'parent inexistant');
		$this->assertFalse(tiptap_spip_forum_disponible('article', 999999999, 0), 'support inexistant');
		$this->meta('creer_htaccess', 'oui');
		$this->assertFalse(tiptap_spip_forum_disponible('article', $article, 0), 'creer_htaccess=oui');
		$this->meta('creer_htaccess', 'non');
		$this->assertTrue(tiptap_spip_forum_disponible('article', $article, 0));
		$this->meta('formats_documents_forum', '');
		$this->assertFalse(tiptap_spip_forum_disponible('article', $article, 0), 'aucun format');
		$this->meta('formats_documents_forum', 'svg,html,js');
		$this->assertFalse(tiptap_spip_forum_disponible('article', $article, 0), 'formats actifs seulement');
		$this->meta('formats_documents_forum', 'jpg');
		$this->meta('tiptap_spip', serialize(['public' => 'non']));
		$this->assertFalse(tiptap_spip_forum_disponible('article', $article, 0), 'Tiptap public inactif');
	}

	public function testEtoileSansFormatActif(): void {
		$this->meta('formats_documents_forum', '*');
		$extensions = tiptap_spip_forum_extensions();
		$this->assertContains('jpg', $extensions);
		foreach (TIPTAP_SPIP_FORUM_EXTENSIONS_ACTIVES as $active) {
			$this->assertNotContains($active, $extensions);
		}
		$this->assertSame([], array_diff($extensions, tiptap_spip_documents_extensions()), '* limité aux types envoyables');
	}

	public function testTypeReelEtPixels(): void {
		$png = $this->image(8, 8, 'png');
		$this->assertNull(tiptap_spip_forum_controler_image($png, 'png'));
		$this->assertNotNull(tiptap_spip_forum_controler_image($png, 'jpg'), 'PNG nommé .jpg');
		$this->assertNotNull(tiptap_spip_forum_controler_image($png, 'bmp'), 'PNG nommé .bmp');
		// TIFF réel nommé .bmp (écart P2 de la relecture de Codex) : en-tête TIFF minimal
		$tif = tempnam(sys_get_temp_dir(), 'tts');
		file_put_contents($tif, base64_decode('SUkqAAgAAAAKAAABAwABAAAAAQAAAAEBAwABAAAAAQAAAAIBAwABAAAACAAAAAMBAwABAAAAAQAAAAYBAwABAAAAAQAAABEBBAABAAAAhgAAABUBAwABAAAAAQAAABYBAwABAAAAAQAAABcBBAABAAAAAQAAABwBAwABAAAAAQAAAAAAAAD/'));
		try {
			$this->assertSame(IMAGETYPE_TIFF_II, getimagesize($tif)[2] ?? null, 'fixture TIFF reconnue');
			$this->assertNotNull(tiptap_spip_forum_controler_image($tif, 'bmp'));
			$this->assertNull(tiptap_spip_forum_controler_image($tif, 'tif'));
		} finally {
			@unlink($tif);
		}
		// 40 mégapixels : la limite se lit dans l'en-tête, sans décoder l'image
		$grand = tempnam(sys_get_temp_dir(), 'tts');
		$en_tete = "\x89PNG\r\n\x1a\n" . pack('N', 13) . 'IHDR' . pack('NN', 8000, 5001) . "\x08\x02\x00\x00\x00";
		file_put_contents($grand, $en_tete . pack('N', crc32(substr($en_tete, 12))) . str_repeat("\0", 16));
		try {
			$this->assertSame([8000, 5001], array_slice(getimagesize($grand) ?: [], 0, 2), 'fixture PNG reconnue');
			$this->assertNotNull(tiptap_spip_forum_controler_image($grand, 'png'));
		} finally {
			@unlink($grand);
		}
		$this->assertNull(tiptap_spip_forum_controler_image(__FILE__, 'pdf'), 'pas une image : rien à contrôler');
	}

	public function testSvgSousUneAutreExtension(): void {
		// getimagesize() ne reconnaît pas le SVG, spip_getimagesize() si : Médias le renommerait en .svg
		$svg = tempnam(sys_get_temp_dir(), 'tts');
		file_put_contents($svg, '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><rect width="10" height="10"/></svg>');
		try {
			$this->assertFalse(@getimagesize($svg), 'fixture SVG ignorée de getimagesize()');
			foreach (['bmp', 'png', 'jpg', 'gif', 'tif', 'webp'] as $extension) {
				$this->assertNotNull(tiptap_spip_forum_controler_image($svg, $extension), "SVG nommé .$extension");
			}
		} finally {
			@unlink($svg);
		}
	}
}
