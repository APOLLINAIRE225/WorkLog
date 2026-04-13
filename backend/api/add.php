<?php
/**
 * POST /api/add.php
 * Body (JSON): { task, action?, target?, note?, image? }
 * Response: { status: "ok", id: <int> }
 */

require_once __DIR__ . '/_common.php';
$userId = require_auth();
$me = get_session_user();

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    send_error('Method not allowed', 405);
}

$body = json_decode(file_get_contents('php://input'), true);
if (!is_array($body)) {
    send_error('Invalid JSON body');
}

// Validate required field
$task = trim($body['task'] ?? '');
if ($task === '') {
    send_error('Field "task" is required');
}
if (mb_strlen($task) > 5000) {
    send_error('Field "task" exceeds maximum length');
}

// Optional fields — sanitise but don't require
$action   = mb_substr(trim($body['action']   ?? ''), 0, 100);
$target   = mb_substr(trim($body['target']   ?? ''), 0, 100);
$note     = mb_substr(trim($body['note']     ?? ''), 0, 10000);
$image    = mb_substr(trim($body['image']    ?? ''), 0, 255);
$category = mb_substr(trim($body['category'] ?? ''), 0, 80);
$starred  = empty($body['starred']) ? 0 : 1;
$linkedTaskId = filter_var($body['linked_task_id'] ?? null, FILTER_VALIDATE_INT) ?: null;
$attachments = is_array($body['attachments'] ?? null) ? $body['attachments'] : [];

$validStatuses = ['done', 'pending', 'escalated'];
$status = in_array($body['status'] ?? '', $validStatuses, true) ? $body['status'] : 'done';

// If an image path is provided, make sure it looks like a path we created
// upload.php returns  "uploads/<hash>_<filename>.<ext>"
if ($image !== '' && !preg_match('/^uploads\/[a-f0-9]{32}_[\w\-. ]*\.(jpg|jpeg|png|gif|webp)$/i', $image)) {
    $image = '';   // reject suspicious paths silently
}

try {
    $pdo  = get_pdo();

    if ($linkedTaskId) {
        ensure_task_access($pdo, $linkedTaskId, $me);
    }

    $stmt = $pdo->prepare(
        'INSERT INTO entries (user_id, task, action, target, note, status, category, starred, image, linked_task_id)
         VALUES (:uid, :task, :action, :target, :note, :status, :category, :starred, :image, :linked_task_id)'
    );
    $stmt->execute([
        ':uid'      => $userId,
        ':task'     => $task,
        ':action'   => $action   !== '' ? $action   : null,
        ':target'   => $target   !== '' ? $target   : null,
        ':note'     => $note     !== '' ? $note     : null,
        ':status'   => $status,
        ':category' => $category !== '' ? $category : null,
        ':starred'  => $starred,
        ':image'    => $image    !== '' ? $image    : null,
        ':linked_task_id' => $linkedTaskId,
    ]);
    $entryId = (int)$pdo->lastInsertId();

    if ($linkedTaskId) {
        $pdo->prepare('UPDATE tasks SET linked_entry_id = :eid WHERE id = :tid')
            ->execute([':eid' => $entryId, ':tid' => $linkedTaskId]);
    }

    ensure_attachments_table($pdo);
    if ($attachments) {
        $ins = $pdo->prepare(
            'INSERT INTO attachments (entity_type, entity_id, original_name, stored_path, mime_type, file_ext, file_size, uploaded_by)
             VALUES (\'entry\', :entity_id, :original_name, :stored_path, :mime_type, :file_ext, :file_size, :uploaded_by)'
        );
        foreach ($attachments as $attachment) {
            $path = mb_substr(trim($attachment['path'] ?? ''), 0, 255);
            $name = mb_substr(trim($attachment['original_name'] ?? ''), 0, 255);
            $mime = mb_substr(trim($attachment['mime_type'] ?? ''), 0, 120);
            $ext  = mb_substr(trim($attachment['file_ext'] ?? ''), 0, 20);
            $size = (int)($attachment['file_size'] ?? 0);
            if ($path === '' || $name === '' || $mime === '' || $ext === '') continue;
            $ins->execute([
                ':entity_id' => $entryId,
                ':original_name' => $name,
                ':stored_path' => $path,
                ':mime_type' => $mime,
                ':file_ext' => $ext,
                ':file_size' => max(0, $size),
                ':uploaded_by' => $userId,
            ]);
        }
    }

    log_activity($pdo, $userId, 'entry.created', 'entry', $entryId, ['task' => $task, 'status' => $status]);
    send_json(['status' => 'ok', 'id' => $entryId], 201);
} catch (PDOException $e) {
    error_log('WorkLog add error: ' . $e->getMessage());
    send_error('Database error', 500);
}
