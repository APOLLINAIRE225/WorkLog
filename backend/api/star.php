<?php
/**
 * POST /api/star.php
 * Body: { id }
 * Toggles the starred flag on an entry.
 * Response: { status: "ok", starred: <bool> }
 */

require_once __DIR__ . '/_common.php';
$userId = require_auth();

if ($_SERVER['REQUEST_METHOD'] !== 'POST') send_error('Method not allowed', 405);

$body = json_decode(file_get_contents('php://input'), true);
$id   = filter_var($body['id'] ?? null, FILTER_VALIDATE_INT);
if (!$id || $id <= 0) send_error('Valid "id" is required');

try {
    $pdo = get_pdo();

    $sel = $pdo->prepare('SELECT starred, user_id FROM entries WHERE id = :id LIMIT 1');
    $sel->execute([':id' => $id]);
    $row = $sel->fetch();
    if (!$row || (!is_manager() && (int)$row['user_id'] !== $userId)) send_error('Entry not found', 404);

    $newVal = $row['starred'] ? 0 : 1;

    $upd = $pdo->prepare('UPDATE entries SET starred = :v WHERE id = :id');
    $upd->execute([':v' => $newVal, ':id' => $id]);

    send_json(['status' => 'ok', 'starred' => (bool)$newVal]);
} catch (PDOException $e) {
    error_log('WorkLog star error: ' . $e->getMessage());
    send_error('Database error', 500);
}
