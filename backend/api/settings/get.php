<?php
require_once __DIR__ . '/../_common.php';
require_auth();

if ($_SERVER['REQUEST_METHOD'] !== 'GET') send_error('Method not allowed', 405);

try {
    $pdo = get_pdo();
    send_json([
        'allow_self_register' => get_app_setting($pdo, 'allow_self_register', '1') === '1',
    ]);
} catch (PDOException $e) {
    error_log('settings/get error: ' . $e->getMessage());
    send_error('Database error', 500);
}
