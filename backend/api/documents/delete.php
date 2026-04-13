<?php
require_once __DIR__ . '/../_common.php';
$userId = require_auth();

if ($_SERVER['REQUEST_METHOD'] !== 'POST') send_error('Method not allowed', 405);

$body = json_decode(file_get_contents('php://input'), true);
if (!is_array($body)) send_error('Invalid JSON body');

$id = filter_var($body['id'] ?? null, FILTER_VALIDATE_INT);
if (!$id) send_error('Valid "id" is required');

try {
    $pdo = get_pdo();
    ensure_documents_table($pdo);
    $stmt = $pdo->prepare('SELECT id, user_id, stored_path FROM documents WHERE id = :id LIMIT 1');
    $stmt->execute([':id' => $id]);
    $doc = $stmt->fetch();
    if (!$doc || (!is_manager() && (int)$doc['user_id'] !== $userId)) send_error('Document not found', 404);

    $pdo->prepare('DELETE FROM documents WHERE id = :id')->execute([':id' => $id]);
    $file = UPLOAD_DIR . basename((string)$doc['stored_path']);
    if (is_file($file)) @unlink($file);

    send_json(['status' => 'ok']);
} catch (PDOException $e) {
    error_log('WorkLog documents delete error: ' . $e->getMessage());
    send_error('Database error', 500);
}
