<?php

declare(strict_types=1);

use PHPUnit\Framework\TestCase;

require_once dirname(__DIR__, 2) . '/inc/tiptap_spip_forum.php';
require_once dirname(__DIR__, 2) . '/inc/tiptap_spip_forum_attente.php';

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

	public function testQuotas(): void {
		$vide = ['attente' => [], 'jour' => [], 'minute' => 0];
		$this->assertNull(tiptap_spip_forum_quota_depasse($vide, 1000));
		$this->assertSame('erreur_depot_quota_minute', tiptap_spip_forum_quota_depasse(['minute' => 10] + $vide, 1));
		$this->assertSame('erreur_depot_quota_attente', tiptap_spip_forum_quota_depasse(['attente' => array_fill(0, 10, 1)] + $vide, 1));
		$this->assertSame('erreur_depot_quota_attente', tiptap_spip_forum_quota_depasse(['attente' => [20 * 1024 * 1024 - 10]] + $vide, 11));
		$this->assertNull(tiptap_spip_forum_quota_depasse(['attente' => [20 * 1024 * 1024 - 10], 'jour' => [20 * 1024 * 1024 - 10]] + $vide, 10));
		$this->assertSame('erreur_depot_quota_jour', tiptap_spip_forum_quota_depasse(['jour' => array_fill(0, 50, 1)] + $vide, 1));
		$this->assertSame('erreur_depot_quota_jour', tiptap_spip_forum_quota_depasse(['jour' => [100 * 1024 * 1024]] + $vide, 1));
	}

	public function testNomAleatoire(): void {
		$this->assertSame('photo-0123456789abcdef.png', tiptap_spip_forum_nom_aleatoire('photo.png', '0123456789abcdef'));
		$this->assertSame('document-0123456789abcdef.pdf', tiptap_spip_forum_nom_aleatoire('.pdf', '0123456789abcdef'));
		$this->assertSame('lisezmoi-0123456789abcdef', tiptap_spip_forum_nom_aleatoire('lisezmoi', '0123456789abcdef'));
		$this->assertSame(str_repeat('é', 50) . '-0123456789abcdef.jpg', tiptap_spip_forum_nom_aleatoire(str_repeat('é', 80) . '.jpg', '0123456789abcdef'));
		$this->assertMatchesRegularExpression('/^photo-[0-9a-f]{16}\.png$/', tiptap_spip_forum_nom_aleatoire('photo.png'));
		$this->assertNotSame(tiptap_spip_forum_nom_aleatoire('photo.png'), tiptap_spip_forum_nom_aleatoire('photo.png'));
	}
}
