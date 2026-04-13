<?php
/**
 * POST /api/notifications/read.php
 * Body: { id? , all? }
 */

require_once __DIR__ . '/../_common.php';
$userId = require_auth();

if ($_SERVER['REQUEST_METHOD'] !== 'POST') send_error('Method not allowed', 405);

$body = json_decode(file_get_contents('php://input'), true);
if (!is_array($body)) send_error('Invalid JSON body');

$id = filter_var($body['id'] ?? null, FILTER_VALIDATE_INT) ?: null;
$all = !empty($body['all']);

try {
    $pdo = get_pdo();
    if ($all) {
        $stmt = $pdo->prepare('UPDATE notifications SET is_read = 1 WHERE user_id = :uid');
        $stmt->execute([':uid' => $userId]);
        send_json(['status' => 'ok']);
    }
    if (!$id) send_error('Notification id is required');
    $stmt = $pdo->prepare('UPDATE notifications SET is_read = 1 WHERE id = :id AND user_id = :uid');
    $stmt->execute([':id' => $id, ':uid' => $userId]);
    send_json(['status' => 'ok']);
} catch (PDOException $e) {
    error_log('notifications/read error: ' . $e->getMessage());
    send_error('Database error', 500);
}
