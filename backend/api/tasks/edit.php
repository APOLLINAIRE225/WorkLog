<?php
/**
 * POST /api/tasks/edit.php
 * Body: { id, title?, description?, priority?, status?, deadline?, assigned_to?, tag_ids? }
 */
require_once __DIR__ . '/../_common.php';
$me = get_session_user();
require_auth();

if ($_SERVER['REQUEST_METHOD'] !== 'POST') send_error('Method not allowed', 405);

$body = json_decode(file_get_contents('php://input'), true);
if (!is_array($body)) send_error('Invalid JSON body');

$id = (int)($body['id'] ?? 0);
if ($id <= 0) send_error('Invalid task id');

try {
    $pdo = get_pdo();
    $task = $pdo->prepare('SELECT * FROM tasks WHERE id = :id LIMIT 1');
    $task->execute([':id' => $id]);
    $row = $task->fetch();
    if (!$row) send_error('Task not found', 404);

    // Permission: owner, assigned, or manager/admin
    if (!is_manager() && (int)$row['created_by'] !== $me['id'] && (int)$row['assigned_to'] !== $me['id']) {
        send_error('Forbidden', 403);
    }

    $title      = isset($body['title'])       ? trim($body['title'])          : $row['title'];
    $desc       = isset($body['description']) ? trim($body['description'])    : $row['description'];
    $priority   = $body['priority']           ?? $row['priority'];
    $status     = $body['status']             ?? $row['status'];
    $deadline   = array_key_exists('deadline', $body) ? $body['deadline']     : $row['deadline'];
    $assignedTo = array_key_exists('assigned_to', $body) ? ($body['assigned_to'] ? (int)$body['assigned_to'] : null) : ($row['assigned_to'] ? (int)$row['assigned_to'] : null);
    $linkedEntryId = array_key_exists('linked_entry_id', $body) ? ($body['linked_entry_id'] ? (int)$body['linked_entry_id'] : null) : ($row['linked_entry_id'] ? (int)$row['linked_entry_id'] : null);

    if ($title === '') send_error('Title is required');
    if (!in_array($priority, ['low','medium','high'], true)) $priority = 'medium';
    if (!in_array($status,   ['todo','doing','done'], true)) $status   = 'todo';
    if ($deadline && !preg_match('/^\d{4}-\d{2}-\d{2}$/', $deadline)) $deadline = null;

    if (!is_manager() && $assignedTo && $assignedTo !== $me['id']) {
        $assignedTo = $me['id'];
    }

    if ($assignedTo) {
        $userStmt = $pdo->prepare('SELECT id FROM users WHERE id = :id LIMIT 1');
        $userStmt->execute([':id' => $assignedTo]);
        if (!$userStmt->fetch()) {
            $assignedTo = null;
        }
    }

    if ($linkedEntryId) {
        $entryStmt = $pdo->prepare('SELECT id, user_id FROM entries WHERE id = :id LIMIT 1');
        $entryStmt->execute([':id' => $linkedEntryId]);
        $entry = $entryStmt->fetch();
        if (!$entry || (!is_manager() && (int)$entry['user_id'] !== $me['id'])) {
            $linkedEntryId = null;
        }
    }

    // Mark completion time
    $completedAt = $row['completed_at'];
    if ($status === 'done' && $row['status'] !== 'done') {
        $completedAt = date('Y-m-d H:i:s');
    } elseif ($status !== 'done') {
        $completedAt = null;
    }

    $pdo->prepare(
        'UPDATE tasks SET title=:title, description=:desc, priority=:pri, status=:status,
         deadline=:dl, assigned_to=:at, linked_entry_id=:linked_entry_id, completed_at=:ca WHERE id=:id'
    )->execute([
        ':title'  => $title,
        ':desc'   => $desc ?: null,
        ':pri'    => $priority,
        ':status' => $status,
        ':dl'     => $deadline,
        ':at'     => $assignedTo,
        ':linked_entry_id' => $linkedEntryId,
        ':ca'     => $completedAt,
        ':id'     => $id,
    ]);

    // Update tags if provided
    if (array_key_exists('tag_ids', $body) && is_array($body['tag_ids'])) {
        $pdo->prepare('DELETE FROM task_tags WHERE task_id = :tid')->execute([':tid' => $id]);
        $ins = $pdo->prepare('INSERT IGNORE INTO task_tags (task_id, tag_id) VALUES (:tid, :gid)');
        foreach (array_map('intval', $body['tag_ids']) as $gid) {
            $ins->execute([':tid' => $id, ':gid' => $gid]);
        }
    }

    log_activity($pdo, $me['id'], 'task.updated', 'task', $id, ['title' => $title, 'status' => $status]);

    if ($assignedTo && $assignedTo !== (int)$row['assigned_to'] && $assignedTo !== $me['id']) {
        notify_user(
            $pdo,
            $assignedTo,
            'task_assigned',
            'Task assigned: ' . $title,
            'Assigned by ' . ($me['display_name'] ?: $me['username']),
            '#tasks/' . $id
        );
    }

    // If completed + linked_entry_id not set, auto-create a worklog entry
    if ($status === 'done' && $row['status'] !== 'done') {
        $eStmt = $pdo->prepare(
            "INSERT INTO entries (user_id, task, action, note, status, linked_task_id)
             VALUES (:uid, :task, 'completed', :note, 'done', :tid)"
        );
        $eStmt->execute([
            ':uid'  => $me['id'],
            ':task' => $title,
            ':note' => $desc ?: 'Task completed',
            ':tid'  => $id,
        ]);
        $newEntryId = (int)$pdo->lastInsertId();
        $pdo->prepare('UPDATE tasks SET linked_entry_id = :eid WHERE id = :id')
            ->execute([':eid' => $newEntryId, ':id' => $id]);

        // Notify creator if it was assigned to someone else
        if ((int)$row['created_by'] !== $me['id']) {
            notify_user($pdo, (int)$row['created_by'], 'task_completed',
                'Task completed: ' . $title,
                ($me['display_name'] ?: $me['username']) . ' marked this task as done',
                '#tasks/' . $id
            );
        }
    }

    send_json(['status' => 'ok']);
} catch (PDOException $e) {
    error_log('tasks/edit error: ' . $e->getMessage());
    send_error('Database error', 500);
}
