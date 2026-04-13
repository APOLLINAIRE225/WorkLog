<?php
/**
 * GET /api/users/list.php
 */

require_once __DIR__ . '/../_common.php';
require_auth();

if ($_SERVER['REQUEST_METHOD'] !== 'GET') send_error('Method not allowed', 405);

try {
    $pdo = get_pdo();
    if (is_manager()) {
        $rows = $pdo->query(
            "SELECT id, username, role, COALESCE(display_name, username) AS display_name, email, created_at
             FROM users
             ORDER BY FIELD(role, 'admin', 'manager', 'staff'), username"
        )->fetchAll();
    } else {
        $stmt = $pdo->prepare(
            "SELECT id, username, role, COALESCE(display_name, username) AS display_name, email, created_at
             FROM users
             WHERE id = :id
             LIMIT 1"
        );
        $stmt->execute([':id' => get_session_user()['id']]);
        $rows = $stmt->fetchAll();
    }
    foreach ($rows as &$row) {
        $row['id'] = (int)$row['id'];
    }
    unset($row);
    send_json(['users' => $rows]);
} catch (PDOException $e) {
    error_log('users/list error: ' . $e->getMessage());
    send_error('Database error', 500);
}
