<?php
/**
 * POST /api/auth/change-password.php
 * Body: { current_password, new_password }
 * Response: { status: "ok" }
 */

require_once __DIR__ . '/../../api/_common.php';
$userId = require_auth();

if ($_SERVER['REQUEST_METHOD'] !== 'POST') send_error('Method not allowed', 405);

$body = json_decode(file_get_contents('php://input'), true);
if (!is_array($body)) send_error('Invalid JSON body');

$currentPwd = $body['current_password'] ?? '';
$newPwd     = $body['new_password']     ?? '';

if ($currentPwd === '') send_error('Current password is required');
if (strlen($newPwd) < 8) send_error('New password must be at least 8 characters');
if (strlen($newPwd) > 200) send_error('New password too long');

try {
    $pdo  = get_pdo();
    $stmt = $pdo->prepare('SELECT password_hash FROM users WHERE id = :id LIMIT 1');
    $stmt->execute([':id' => $userId]);
    $user = $stmt->fetch();

    if (!$user || !password_verify($currentPwd, $user['password_hash'])) {
        send_error('Current password is incorrect', 403);
    }

    $newHash = password_hash($newPwd, PASSWORD_BCRYPT, ['cost' => 12]);
    $upd = $pdo->prepare('UPDATE users SET password_hash = :h WHERE id = :id');
    $upd->execute([':h' => $newHash, ':id' => $userId]);

    send_json(['status' => 'ok']);
} catch (PDOException $e) {
    error_log('WorkLog change-password error: ' . $e->getMessage());
    send_error('Database error', 500);
}
