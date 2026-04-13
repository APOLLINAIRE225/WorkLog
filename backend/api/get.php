<?php
/**
 * GET /api/get.php?id=<int>
 * Response: { id, task, action, target, note, image, created_at }
 */

require_once __DIR__ . '/_common.php';
$me = get_session_user();
require_auth();

if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    send_error('Method not allowed', 405);
}

$id = filter_input(INPUT_GET, 'id', FILTER_VALIDATE_INT);
if ($id === false || $id === null || $id <= 0) {
    send_error('Valid "id" parameter is required');
}

try {
    $pdo  = get_pdo();
    $stmt = $pdo->prepare(
        'SELECT e.id, e.user_id, e.task, e.action, e.target, e.note, e.status, e.category, e.starred, e.image,
                e.linked_task_id, e.created_at, u.username, u.display_name,
                t.title AS linked_task_title, t.status AS linked_task_status
         FROM entries e
         JOIN users u ON u.id = e.user_id
         LEFT JOIN tasks t ON t.id = e.linked_task_id
         WHERE e.id = :id LIMIT 1'
    );
    $stmt->execute([':id' => $id]);
    $entry = $stmt->fetch();

    if (!$entry || (!is_manager() && (int)$entry['user_id'] !== (int)$me['id'])) {
        send_error('Entry not found', 404);
    }

    $entry['id']      = (int)$entry['id'];
    $entry['user_id'] = (int)$entry['user_id'];
    $entry['linked_task_id'] = $entry['linked_task_id'] ? (int)$entry['linked_task_id'] : null;
    $entry['starred'] = (bool)$entry['starred'];
    $entry['attachments'] = list_attachments($pdo, 'entry', (int)$entry['id']);
    send_json($entry);
} catch (PDOException $e) {
    error_log('WorkLog get error: ' . $e->getMessage());
    send_error('Database error', 500);
}
