<?php
require_once __DIR__ . '/../_common.php';
$userId = require_auth();

if ($_SERVER['REQUEST_METHOD'] !== 'POST') send_error('Method not allowed', 405);

$body = json_decode(file_get_contents('php://input'), true);
if (!is_array($body)) send_error('Invalid JSON body');

$id = filter_var($body['id'] ?? null, FILTER_VALIDATE_INT) ?: null;
$title = mb_substr(trim($body['title'] ?? ''), 0, 255);
$originalName = mb_substr(trim($body['original_name'] ?? ''), 0, 255);
$storedPath = mb_substr(trim($body['stored_path'] ?? ''), 0, 255);
$mimeType = mb_substr(trim($body['mime_type'] ?? ''), 0, 120);
$fileExt = mb_substr(trim($body['file_ext'] ?? ''), 0, 20);
$fileSize = max(0, (int)($body['file_size'] ?? 0));

if ($title === '') $title = $originalName;
if ($title === '' || $originalName === '' || $storedPath === '' || $mimeType === '' || $fileExt === '') {
    send_error('Missing document metadata');
}
if (!preg_match('/^uploads\/[a-f0-9]{32}_[\w\-. ]+\.[a-z0-9]+$/i', $storedPath)) {
    send_error('Invalid stored path');
}

try {
    $pdo = get_pdo();
    ensure_documents_table($pdo);

    if ($id) {
        $stmt = $pdo->prepare('SELECT id, user_id, stored_path FROM documents WHERE id = :id LIMIT 1');
        $stmt->execute([':id' => $id]);
        $existing = $stmt->fetch();
        if (!$existing || (!is_manager() && (int)$existing['user_id'] !== $userId)) send_error('Document not found', 404);

        $pdo->prepare(
            'UPDATE documents
             SET title = :title, original_name = :original_name, stored_path = :stored_path, mime_type = :mime_type, file_ext = :file_ext, file_size = :file_size
             WHERE id = :id'
        )->execute([
            ':id' => $id,
            ':title' => $title,
            ':original_name' => $originalName,
            ':stored_path' => $storedPath,
            ':mime_type' => $mimeType,
            ':file_ext' => $fileExt,
            ':file_size' => $fileSize,
        ]);

        if ($existing['stored_path'] !== $storedPath) {
            $oldFile = UPLOAD_DIR . basename((string)$existing['stored_path']);
            if (is_file($oldFile)) @unlink($oldFile);
        }

        send_json(['status' => 'ok', 'id' => $id]);
    }

    $pdo->prepare(
        'INSERT INTO documents (user_id, title, original_name, stored_path, mime_type, file_ext, file_size)
         VALUES (:user_id, :title, :original_name, :stored_path, :mime_type, :file_ext, :file_size)'
    )->execute([
        ':user_id' => $userId,
        ':title' => $title,
        ':original_name' => $originalName,
        ':stored_path' => $storedPath,
        ':mime_type' => $mimeType,
        ':file_ext' => $fileExt,
        ':file_size' => $fileSize,
    ]);

    send_json(['status' => 'ok', 'id' => (int)$pdo->lastInsertId()], 201);
} catch (PDOException $e) {
    error_log('WorkLog documents save error: ' . $e->getMessage());
    send_error('Database error', 500);
}
