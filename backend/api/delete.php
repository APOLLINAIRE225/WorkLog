<?php
/**
 * POST /api/delete.php
 * Body (JSON): { id: <int> }
 * Response: { status: "ok" }
 */

require_once __DIR__ . '/_common.php';
$userId = require_auth();

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    send_error('Method not allowed', 405);
}

$body = json_decode(file_get_contents('php://input'), true);
if (!is_array($body)) {
    send_error('Invalid JSON body');
}

$id = filter_var($body['id'] ?? null, FILTER_VALIDATE_INT);
if ($id === false || $id === null || $id <= 0) {
    send_error('Valid "id" is required');
}

try {
    $pdo = get_pdo();

    // Fetch image path — also verifies ownership via user_id
    $sel = $pdo->prepare('SELECT image, user_id, linked_task_id FROM entries WHERE id = :id LIMIT 1');
    $sel->execute([':id' => $id]);
    $entry = $sel->fetch();

    if (!$entry || (!is_manager() && (int)$entry['user_id'] !== $userId)) {
        send_error('Entry not found', 404);
    }

    $del = $pdo->prepare('DELETE FROM entries WHERE id = :id');
    $del->execute([':id' => $id]);

    if (!empty($entry['linked_task_id'])) {
        $pdo->prepare('UPDATE tasks SET linked_entry_id = NULL WHERE id = :tid AND linked_entry_id = :eid')
            ->execute([':tid' => (int)$entry['linked_task_id'], ':eid' => $id]);
    }

    ensure_attachments_table($pdo);
    $attStmt = $pdo->prepare("SELECT id, stored_path FROM attachments WHERE entity_type = 'entry' AND entity_id = :id");
    $attStmt->execute([':id' => $id]);
    foreach ($attStmt->fetchAll() as $attachment) {
        $pdo->prepare('DELETE FROM attachments WHERE id = :id')->execute([':id' => (int)$attachment['id']]);
        $filePath = UPLOAD_DIR . basename($attachment['stored_path']);
        if (is_file($filePath)) @unlink($filePath);
    }

    // Delete associated image file (best-effort)
    if (!empty($entry['image'])) {
        $file = UPLOAD_DIR . basename($entry['image']);
        if (is_file($file)) {
            @unlink($file);
        }
    }

    log_activity($pdo, $userId, 'entry.deleted', 'entry', $id);
    send_json(['status' => 'ok']);
} catch (PDOException $e) {
    error_log('WorkLog delete error: ' . $e->getMessage());
    send_error('Database error', 500);
}
