<?php
/**
 * POST /api/tasks/add.php
 * Body: { title, description?, priority?, status?, deadline?, assigned_to?, tag_ids?: [] }
 */
require_once __DIR__ . '/../_common.php';
$me = get_session_user();
require_auth();

if ($_SERVER['REQUEST_METHOD'] !== 'POST') send_error('Method not allowed', 405);

$body = json_decode(file_get_contents('php://input'), true);
if (!is_array($body)) send_error('Invalid JSON body');

$title      = trim($body['title']       ?? '');
$desc       = trim($body['description'] ?? '');
$priority   = $body['priority']         ?? 'medium';
$status     = $body['status']           ?? 'todo';
$deadline   = $body['deadline']         ?? null;
$assignedTo = isset($body['assigned_to']) ? (int)$body['assigned_to'] : null;
$tagIds     = is_array($body['tag_ids'] ?? null) ? array_map('intval', $body['tag_ids']) : [];
$linkedEntryId = isset($body['linked_entry_id']) ? (int)$body['linked_entry_id'] : null;

if ($title === '') send_error('Title is required');
if (strlen($title) > 255) send_error('Title too long');
if (!in_array($priority, ['low','medium','high'], true)) $priority = 'medium';
if (!in_array($status,   ['todo','doing','done'], true)) $status   = 'todo';
if ($deadline && !preg_match('/^\d{4}-\d{2}-\d{2}$/', $deadline)) $deadline = null;

// Staff can only assign to themselves
if (!is_manager() && $assignedTo && $assignedTo !== $me['id']) {
    $assignedTo = $me['id'];
}

try {
    $pdo = get_pdo();

    // Validate assigned_to exists
    if ($assignedTo) {
        $check = $pdo->prepare('SELECT id FROM users WHERE id = :id LIMIT 1');
        $check->execute([':id' => $assignedTo]);
        if (!$check->fetch()) $assignedTo = null;
    }

    if ($linkedEntryId) {
        $check = $pdo->prepare('SELECT id, user_id FROM entries WHERE id = :id LIMIT 1');
        $check->execute([':id' => $linkedEntryId]);
        $entry = $check->fetch();
        if (!$entry || (!is_manager() && (int)$entry['user_id'] !== $me['id'])) {
            $linkedEntryId = null;
        }
    }

    $stmt = $pdo->prepare(
        'INSERT INTO tasks (title, description, priority, status, deadline, created_by, assigned_to, linked_entry_id)
         VALUES (:title, :desc, :pri, :status, :dl, :cb, :at, :linked_entry_id)'
    );
    $stmt->execute([
        ':title'  => $title,
        ':desc'   => $desc ?: null,
        ':pri'    => $priority,
        ':status' => $status,
        ':dl'     => $deadline,
        ':cb'     => $me['id'],
        ':at'     => $assignedTo,
        ':linked_entry_id' => $linkedEntryId,
    ]);
    $taskId = (int)$pdo->lastInsertId();

    // Tags
    if ($tagIds) {
        $ins = $pdo->prepare('INSERT IGNORE INTO task_tags (task_id, tag_id) VALUES (:tid, :gid)');
        foreach ($tagIds as $gid) $ins->execute([':tid' => $taskId, ':gid' => $gid]);
    }

    log_activity($pdo, $me['id'], 'task.created', 'task', $taskId, ['title' => $title]);

    // Notify assigned user
    if ($assignedTo && $assignedTo !== $me['id']) {
        notify_user($pdo, $assignedTo, 'task_assigned',
            'New task assigned: ' . $title,
            'Assigned by ' . ($me['display_name'] ?: $me['username']),
            '#tasks/' . $taskId
        );
    }

    send_json(['status' => 'ok', 'id' => $taskId], 201);
} catch (PDOException $e) {
    error_log('tasks/add error: ' . $e->getMessage());
    send_error('Database error', 500);
}
