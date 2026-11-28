<?php

declare(strict_types=1);

use PHPUnit\Framework\TestCase;

require_once dirname(__DIR__, 2) . '/inc/tiptap_spip_forum.php';

final class ForumTest extends TestCase
{
	/** corriger_extension() de SPIP, réduite aux cas utiles ici. */
	public static function corriger(string $e): string {
		return ['jpeg' => 'jpg', 'htm' => 'html', 'tiff' => 'tif'][$e] ?? $e;
	}

	public function testListeDuForumLimiteeAuxTypesEnvoyablesSansFormatActif(): void {
		$envoyables = ['jpg', 'png', 'gif', 'pdf', 'svg', 'html', 'xml', 'js', 'tif'];
		$this->assertSame(['jpg', 'png', 'pdf'], tiptap_spip_forum_filtrer_extensions(['JPEG', 'png', 'pdf', 'exe'], $envoyables, [self::class, 'corriger']));
		$this->assertSame(['tif'], tiptap_spip_forum_filtrer_extensions(['tiff', 'svg', 'htm', 'xml', 'js'], $envoyables, [self::class, 'corriger']));
	}

	public function testEtoileTypesEnvoyablesMoinsFormatsActifs(): void {
		$envoyables = ['jpg', 'png', 'svg', 'svgz', 'html', 'xhtml', 'xht', 'shtml', 'xml', 'xsl', 'xslt', 'rss', 'atom', 'js', 'mjs', 'pdf'];
		$this->assertSame(['jpg', 'png', 'pdf'], tiptap_spip_forum_filtrer_extensions(['*'], $envoyables, [self::class, 'corriger']));
	}

	public function testListeVide(): void {
		$this->assertSame([], tiptap_spip_forum_filtrer_extensions([], ['jpg'], [self::class, 'corriger']));
	}
}
