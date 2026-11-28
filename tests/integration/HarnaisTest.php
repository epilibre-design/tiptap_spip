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

	public function testMetasDuProcessusAbsentesDuCacheApresLeTest(): void {
		// SPIP 5 réécrit le cache des métas avec toutes celles du processus à chaque ecrire_meta()
		include_spip('inc/meta');
		$this->meta('tts_harnais_fuite', 'processus');
		ecrire_meta('tts_harnais_temoin', '1');
		try {
			$this->tearDown();
			foreach (array_filter([_DIR_TMP . 'cache/config/spip.config.store.meta.php', defined('_FILE_META') ? _FILE_META : '']) as $cache) {
				if (is_file($cache)) {
					$this->assertStringNotContainsString('tts_harnais_fuite', (string) file_get_contents($cache), $cache);
				}
			}
		} finally {
			effacer_meta('tts_harnais_temoin');
			$this->setUp();
		}
	}
}
