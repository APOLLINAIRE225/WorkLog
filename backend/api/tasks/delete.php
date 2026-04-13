<?php
/**
 * POST /api/tasks/delete.php
 * Body: { id }
 */

require_once __DIR__ . '/../_common.php';
$me = get_session_user();
require_auth();

if ($_SERVER['REQUEST_METHOD'] !== 'POST') send_error('Method not allowed', 405);

$body = json_decode(file_get_contents('php://input'), true);
$id = (int)($body['id'] ?? 0);
if ($id <= 0) send_error('Invalid task id');

try {
    $pdo = get_pdo();
    $task = ensure_task_access($pdo, $id, $me);
    $pdo->prepare('DELETE FROM tasks WHERE id = :id')->execute([':id' => $id]);
    log_activity($pdo, $me['id'], 'task.deleted', 'task', $id, ['title' => $task['title']]);
    send_json(['status' => 'ok']);
} catch (PDOException $e) {
    error_log('tasks/delete error: ' . $e->getMessage());
    send_error('Database error', 500);
}
