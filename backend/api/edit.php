<?php
/**
 * POST /api/edit.php
 * Body: { id, task, action?, target?, note?, status?, category?, image? }
 * Response: { status: "ok" }
 */

require_once __DIR__ . '/_common.php';
$userId = require_auth();
$me = get_session_user();

if ($_SERVER['REQUEST_METHOD'] !== 'POST') send_error('Method not allowed', 405);

$body = json_decode(file_get_contents('php://input'), true);
if (!is_array($body)) send_error('Invalid JSON body');

$id = filter_var($body['id'] ?? null, FILTER_VALIDATE_INT);
if (!$id || $id <= 0) send_error('Valid "id" is required');

$task = trim($body['task'] ?? '');
if ($task === '') send_error('Field "task" is required');
if (mb_strlen($task) > 5000) send_error('Field "task" exceeds maximum length');

$action   = mb_substr(trim($body['action']   ?? ''), 0, 100);
$target   = mb_substr(trim($body['target']   ?? ''), 0, 100);
$note     = mb_substr(trim($body['note']     ?? ''), 0, 10000);
$category = mb_substr(trim($body['category'] ?? ''), 0, 80);
$linkedTaskId = array_key_exists('linked_task_id', $body)
    ? (filter_var($body['linked_task_id'], FILTER_VALIDATE_INT) ?: null)
    : null;
$attachments = array_key_exists('attachments', $body) && is_array($body['attachments']) ? $body['attachments'] : null;

$allowed_statuses = ['done', 'pending', 'escalated'];
$status = in_array($body['status'] ?? '', $allowed_statuses, true) ? $body['status'] : 'done';

// Image: null = keep as-is, '' = remove, 'uploads/...' = new path
$imageAction = array_key_exists('image', $body) ? 'update' : 'keep';
$image       = '';
if ($imageAction === 'update') {
    $raw = mb_substr(trim($body['image'] ?? ''), 0, 255);
    if ($raw !== '' && !preg_match('/^uploads\/[a-f0-9]{32}_[\w\-. ]*\.(jpg|jpeg|png|gif|webp)$/i', $raw)) {
        $image = '';
    } else {
        $image = $raw;
    }
}

try {
    $pdo = get_pdo();

    // Verify ownership
    $chk = $pdo->prepare('SELECT id, user_id, image, linked_task_id FROM entries WHERE id = :id LIMIT 1');
    $chk->execute([':id' => $id]);
    $existing = $chk->fetch();
    if (!$existing || (!is_manager() && (int)$existing['user_id'] !== $userId)) send_error('Entry not found', 404);

    if (array_key_exists('linked_task_id', $body) && $linkedTaskId) {
        ensure_task_access($pdo, $linkedTaskId, $me);
    } elseif (!array_key_exists('linked_task_id', $body)) {
        $linkedTaskId = $existing['linked_task_id'] ? (int)$existing['linked_task_id'] : null;
    }

    // If image is being removed, delete the file
    if ($imageAction === 'update' && $image === '' && $existing['image']) {
        $file = UPLOAD_DIR . basename($existing['image']);
        if (is_file($file)) @unlink($file);
    }

    if ($imageAction === 'keep') {
        $stmt = $pdo->prepare(
            'UPDATE entries
             SET task=:task, action=:action, target=:target, note=:note,
                 status=:status, category=:category, linked_task_id=:linked_task_id
             WHERE id=:id'
        );
        $stmt->execute([
            ':task'     => $task,
            ':action'   => $action   !== '' ? $action   : null,
            ':target'   => $target   !== '' ? $target   : null,
            ':note'     => $note     !== '' ? $note     : null,
            ':status'   => $status,
            ':category' => $category !== '' ? $category : null,
            ':linked_task_id' => $linkedTaskId,
            ':id'       => $id,
        ]);
    } else {
        $stmt = $pdo->prepare(
            'UPDATE entries
             SET task=:task, action=:action, target=:target, note=:note,
                 status=:status, category=:category, image=:image, linked_task_id=:linked_task_id
             WHERE id=:id'
        );
        $stmt->execute([
            ':task'     => $task,
            ':action'   => $action   !== '' ? $action   : null,
            ':target'   => $target   !== '' ? $target   : null,
            ':note'     => $note     !== '' ? $note     : null,
            ':status'   => $status,
            ':category' => $category !== '' ? $category : null,
            ':image'    => $image    !== '' ? $image    : null,
            ':linked_task_id' => $linkedTaskId,
            ':id'       => $id,
        ]);
    }

    if (!empty($existing['linked_task_id']) && (int)$existing['linked_task_id'] !== (int)$linkedTaskId) {
        $pdo->prepare('UPDATE tasks SET linked_entry_id = NULL WHERE id = :tid AND linked_entry_id = :eid')
            ->execute([':tid' => (int)$existing['linked_task_id'], ':eid' => $id]);
    }
    if ($linkedTaskId) {
        $pdo->prepare('UPDATE tasks SET linked_entry_id = :eid WHERE id = :tid')
            ->execute([':eid' => $id, ':tid' => $linkedTaskId]);
    }

    ensure_attachments_table($pdo);
    if (is_array($attachments)) {
        $currentStmt = $pdo->prepare("SELECT id, stored_path FROM attachments WHERE entity_type = 'entry' AND entity_id = :id");
        $currentStmt->execute([':id' => $id]);
        $current = $currentStmt->fetchAll();
        $keepPaths = [];
        foreach ($attachments as $attachment) {
            $path = mb_substr(trim($attachment['path'] ?? ''), 0, 255);
            $name = mb_substr(trim($attachment['original_name'] ?? ''), 0, 255);
            $mime = mb_substr(trim($attachment['mime_type'] ?? ''), 0, 120);
            $ext  = mb_substr(trim($attachment['file_ext'] ?? ''), 0, 20);
            $size = (int)($attachment['file_size'] ?? 0);
            if ($path === '' || $name === '' || $mime === '' || $ext === '') continue;
            $keepPaths[] = $path;
            $upsert = $pdo->prepare(
                "INSERT INTO attachments (entity_type, entity_id, original_name, stored_path, mime_type, file_ext, file_size, uploaded_by)
                 VALUES ('entry', :entity_id, :original_name, :stored_path, :mime_type, :file_ext, :file_size, :uploaded_by)
                 ON DUPLICATE KEY UPDATE original_name = VALUES(original_name), mime_type = VALUES(mime_type), file_ext = VALUES(file_ext), file_size = VALUES(file_size)"
            );
            try {
                $upsert->execute([
                    ':entity_id' => $id,
                    ':original_name' => $name,
                    ':stored_path' => $path,
                    ':mime_type' => $mime,
                    ':file_ext' => $ext,
                    ':file_size' => max(0, $size),
                    ':uploaded_by' => $userId,
                ]);
            } catch (Throwable) {
                $pdo->prepare(
                    "UPDATE attachments SET original_name = :original_name, mime_type = :mime_type, file_ext = :file_ext, file_size = :file_size
                     WHERE entity_type = 'entry' AND entity_id = :entity_id AND stored_path = :stored_path"
                )->execute([
                    ':entity_id' => $id,
                    ':original_name' => $name,
                    ':stored_path' => $path,
                    ':mime_type' => $mime,
                    ':file_ext' => $ext,
                    ':file_size' => max(0, $size),
                ]);
            }
        }

        foreach ($current as $existingAttachment) {
            if (!in_array($existingAttachment['stored_path'], $keepPaths, true)) {
                $pdo->prepare("DELETE FROM attachments WHERE id = :id")->execute([':id' => (int)$existingAttachment['id']]);
                $filePath = UPLOAD_DIR . basename($existingAttachment['stored_path']);
                if (is_file($filePath)) @unlink($filePath);
            }
        }
    }

    log_activity($pdo, $userId, 'entry.updated', 'entry', $id, ['task' => $task, 'status' => $status]);

    send_json(['status' => 'ok']);
} catch (PDOException $e) {
    error_log('WorkLog edit error: ' . $e->getMessage());
    send_error('Database error', 500);
}
