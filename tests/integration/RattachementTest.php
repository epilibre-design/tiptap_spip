<?php

declare(strict_types=1);

/** Rattachement par forum_insert_base(), le chemin du formulaire de forum (essai S02). */
final class RattachementTest extends SiteTestCase {
	private int $article = 0;
	private int $membre = 0;

	protected function setUp(): void {
		parent::setUp();
		include_spip('inc/tiptap_spip_forum_attente');
		include_spip('inc/forum_insert');
		$this->article = $this->article('pos');
		$this->membre = $this->membre();
		$this->connecter($this->membre);
	}

	private function deposer(int $id_auteur): int {
		$r = tiptap_spip_forum_creer($this->fichier($this->image(), 'photo.png'), $id_auteur, bin2hex(random_bytes(16)), 2.0);
		$this->assertIsArray($r);
		$this->suivre($r['id_document']);
		return $r['id_document'];
	}

	private function poster(string $texte, string $statut = 'publie'): int {
		$id = (int) forum_insert_base(['titre' => 'TTS', 'texte' => $texte, 'auteur' => 'TTS membre', 'email_auteur' => '', 'nom_site' => '', 'url_site' => ''], 0, 'article', $this->article, $statut);
		$this->assertGreaterThan(0, $id);
		// forum_inserer() prend l'auteur dans la session (session_get('id_auteur'))
		$this->assertSame($this->membre, (int) sql_getfetsel('id_auteur', 'spip_forum', 'id_forum=' . $id));
		// suivi pour le nettoyage (message créé hors de SiteTestCase::message)
		$this->suivreMessage($id);
		return $id;
	}

	private array $messages = [];

	private function suivreMessage(int $id): void {
		$this->messages[] = $id;
	}

	protected function tearDown(): void {
		foreach ($this->messages as $id) {
			sql_delete('spip_documents_liens', ["objet='forum'", 'id_objet=' . $id]);
			sql_delete('spip_forum', 'id_forum=' . $id);
		}
		parent::tearDown();
	}

	public function testSeulsLesDocumentsDesignesEnAttenteSontRattaches(): void {
		$p = $this->deposer($this->membre);
		$p2 = $this->deposer($this->membre);
		$p3 = $this->deposer($this->membre);
		$hors_texte = $this->deposer($this->membre);
		$param = $this->deposer($this->membre);
		$autre = $this->membre();
		$etranger = $this->deposer($autre);
		$id = $this->poster("<doc$p> <img$p2|left> <code><doc$p3></code> <doc$etranger> <doc$hors_texte|id=$param>");
		foreach ([$p, $p2, $p3] as $doc) {
			$this->assertSame(['forum:' . $id], $this->liens($doc), "document $doc rattaché");
			$this->assertSame('oui', sql_getfetsel('vu', 'spip_documents_liens', ['id_document=' . $doc, 'id_objet=' . $id]));
		}
		$this->assertSame(['forum:' . (-$this->membre)], $this->liens($hors_texte), 'paramètre id : non rattaché');
		$this->assertSame(['forum:' . (-$this->membre)], $this->liens($param));
		$this->assertSame(['forum:' . (-$autre)], $this->liens($etranger), 'document d’un autre membre');
		$this->assertSame([], array_values(array_filter(array_map(fn ($d) => $this->liens($d), [$p, $p2, $p3]), fn ($l) => in_array('article:' . $this->article, $l, true))), 'jamais lié à l’article');
	}

	public function testStatutDesDocumentsSuitLeMessage(): void {
		$publie = $this->deposer($this->membre);
		$this->poster("<doc$publie>", 'publie');
		$this->assertSame('publie', sql_getfetsel('statut', 'spip_documents', 'id_document=' . $publie));
		$modere = $this->deposer($this->membre);
		$id = $this->poster("<doc$modere>", 'prop');
		$this->assertSame('prop', sql_getfetsel('statut', 'spip_documents', 'id_document=' . $modere));
		// validation par un modérateur (droit simulé par exception) : statut synchronisé par Médias
		// (medias_post_edition)
		include_spip('action/editer_objet');
		autoriser_exception('instituer', 'forum', $id);
		try {
			objet_instituer('forum', $id, ['statut' => 'publie']);
		} finally {
			autoriser_exception('instituer', 'forum', $id, false);
		}
		$this->assertSame('publie', sql_getfetsel('statut', 'spip_forum', 'id_forum=' . $id));
		$this->assertSame('publie', sql_getfetsel('statut', 'spip_documents', 'id_document=' . $modere));
	}

	public function testModificationUlterieureNeRattacheRien(): void {
		$id = $this->poster('Sans document');
		$p = $this->deposer($this->membre);
		include_spip('action/editer_objet');
		objet_modifier_champs('forum', $id, [], ['texte' => "<doc$p>"]);
		$this->assertSame(['forum:' . (-$this->membre)], $this->liens($p));
	}

	public function testConfirmationRepeteeSansEffet(): void {
		$p = $this->deposer($this->membre);
		$id = $this->poster("<doc$p>");
		$this->assertSame([], tiptap_spip_forum_rattacher($id, $this->membre, "<doc$p>", 0.5));
		$this->assertSame(['forum:' . $id], $this->liens($p));
	}

	/**
	 * Refus de toute liaison d'un document à un message (forum, id positif), le temps de $faire :
	 * déclencheur SQLite temporaire, propre à la connexion du test.
	 */
	private function sansLiaisonAuMessage(callable $faire) {
		$pdo = $GLOBALS['connexions'][0]['link'] ?? null;
		if (!$pdo instanceof PDO || $pdo->getAttribute(PDO::ATTR_DRIVER_NAME) !== 'sqlite') {
			$this->markTestSkipped('site jetable SQLite requis');
		}
		$pdo->exec("CREATE TEMP TRIGGER tts_refus_liaison BEFORE INSERT ON spip_documents_liens WHEN NEW.objet = 'forum' AND NEW.id_objet > 0 BEGIN SELECT RAISE(ABORT, 'tts'); END");
		try {
			return $faire();
		} finally {
			$pdo->exec('DROP TRIGGER IF EXISTS tts_refus_liaison');
		}
	}

	public function testEchecDeLiaisonDocumentGardeEnAttente(): void {
		$p = $this->deposer($this->membre);
		$id = $this->message($this->article, $this->membre, "<doc$p>");
		$this->assertSame([], $this->sansLiaisonAuMessage(fn () => tiptap_spip_forum_rattacher($id, $this->membre, "<doc$p>", 0.5)), 'aucun rattachement annoncé');
		$this->assertSame(['forum:' . (-$this->membre)], $this->liens($p), 'liaison d’attente conservée');
		$this->assertSame([$p], tiptap_spip_forum_rattacher($id, $this->membre, "<doc$p>", 0.5), 'rattaché une fois la liaison possible');
		$this->assertSame(['forum:' . $id], $this->liens($p));
	}

	public function testVerrouOccupeMessageCreeDocumentsEnAttente(): void {
		$p = $this->deposer($this->membre);
		$verrou = tiptap_spip_forum_verrou($this->membre, 0.0);
		try {
			$id = $this->poster("<doc$p>");
		} finally {
			tiptap_spip_forum_liberer($verrou);
		}
		$this->assertGreaterThan(0, $id, 'le message est créé');
		$this->assertSame(['forum:' . (-$this->membre)], $this->liens($p), 'reprise par la tâche (Task 7)');
	}
}
