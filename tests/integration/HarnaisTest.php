<?php

declare(strict_types=1);

final class HarnaisTest extends SiteTestCase {
	public function testSiteChargeEtFixturesNettoyees(): void {
		$article = $this->article();
		$membre = $this->membre();
		$id = $this->message($article, $membre, 'Bonjour');
		$this->assertSame('Bonjour', sql_getfetsel('texte', 'spip_forum', 'id_forum=' . $id));
		$this->assertSame('oui', tiptap_spip_config()['public']);
		$this->assertSame(TTS_DEPOT, realpath(_DIR_PLUGIN_TIPTAP_SPIP));
	}
}
