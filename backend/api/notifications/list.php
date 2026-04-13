<?php
/**
 * GET /api/notifications/list.php
 */

require_once __DIR__ . '/../_common.php';
$userId = require_auth();

if ($_SERVER['REQUEST_METHOD'] !== 'GET') send_error('Method not allowed', 405);

$limit = min(100, max(1, (int)(filter_input(INPUT_GET, 'limit', FILTER_VALIDATE_INT) ?: 20)));

try {
    $pdo = get_pdo();
    sync_overdue_task_notifications($pdo, $userId);
    $stmt = $pdo->prepare(
        'SELECT id, type, title, body, link, is_read, created_at
         FROM notifications
         WHERE user_id = :uid
         ORDER BY created_at DESC
         LIMIT :lim'
    );
    $stmt->bindValue(':uid', $userId, PDO::PARAM_INT);
    $stmt->bindValue(':lim', $limit, PDO::PARAM_INT);
    $stmt->execute();
    $rows = $stmt->fetchAll();
    foreach ($rows as &$row) {
        $row['id'] = (int)$row['id'];
        $row['is_read'] = (bool)$row['is_read'];
    }
    unset($row);
    send_json(['notifications' => $rows]);
} catch (PDOException $e) {
    error_log('notifications/list error: ' . $e->getMessage());
    send_error('Database error', 500);
}
