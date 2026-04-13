<?php
require_once __DIR__ . '/../_common.php';
require_role('admin');

if ($_SERVER['REQUEST_METHOD'] !== 'POST') send_error('Method not allowed', 405);

$body = json_decode(file_get_contents('php://input'), true);
if (!is_array($body)) send_error('Invalid JSON body');

try {
    $pdo = get_pdo();
    if (array_key_exists('allow_self_register', $body)) {
        set_app_setting($pdo, 'allow_self_register', !empty($body['allow_self_register']) ? '1' : '0');
    }
    log_activity($pdo, (int)$_SESSION['user_id'], 'settings.updated', 'settings', null, [
        'allow_self_register' => !empty($body['allow_self_register']),
    ]);
    send_json(['status' => 'ok']);
} catch (PDOException $e) {
    error_log('settings/update error: ' . $e->getMessage());
    send_error('Database error', 500);
}
