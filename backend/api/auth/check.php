<?php
/**
 * GET /api/auth/check.php — returns session state
 */
require_once __DIR__ . '/../../api/_common.php';

$loggedIn = !empty($_SESSION['user_id']);

if ($loggedIn) {
    // Refresh role from DB in case it was changed by admin
    try {
        $pdo  = get_pdo();
        $stmt = $pdo->prepare('SELECT role, display_name FROM users WHERE id = :id LIMIT 1');
        $stmt->execute([':id' => $_SESSION['user_id']]);
        $row = $stmt->fetch();
        if ($row) {
            $_SESSION['role']         = $row['role'];
            $_SESSION['display_name'] = $row['display_name'] ?? $_SESSION['username'];
        }
    } catch (Throwable) {}
}

$registerEnabled = true;
try {
    $pdo = get_pdo();
    $registerEnabled = get_app_setting($pdo, 'allow_self_register', '1') === '1';
} catch (Throwable) {}

send_json([
    'loggedIn'     => $loggedIn,
    'userId'       => $loggedIn ? (int)$_SESSION['user_id']  : null,
    'username'     => $loggedIn ? ($_SESSION['username']     ?? null) : null,
    'role'         => $loggedIn ? ($_SESSION['role']         ?? 'staff') : null,
    'display_name' => $loggedIn ? ($_SESSION['display_name'] ?? null) : null,
    'register_enabled' => $registerEnabled,
]);
