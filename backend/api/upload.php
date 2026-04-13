<?php
/**
 * POST /api/upload.php (multipart/form-data, field: "file")
 * Response: { status: "ok", file: {...} }
 */

require_once __DIR__ . '/_common.php';
$userId = require_auth();

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    send_error('Method not allowed', 405);
}

$input = $_FILES['file'] ?? $_FILES['image'] ?? null;
if (!$input) {
    send_error('No file uploaded (field: "file")');
}

$file = $input;
if ($file['error'] !== UPLOAD_ERR_OK) {
    $map = [
        UPLOAD_ERR_INI_SIZE   => 'File exceeds server limit',
        UPLOAD_ERR_FORM_SIZE  => 'File exceeds form limit',
        UPLOAD_ERR_PARTIAL    => 'File only partially uploaded',
        UPLOAD_ERR_NO_FILE    => 'No file was uploaded',
        UPLOAD_ERR_NO_TMP_DIR => 'Missing temp folder',
        UPLOAD_ERR_CANT_WRITE => 'Failed to write file',
        UPLOAD_ERR_EXTENSION  => 'Upload stopped by extension',
    ];
    send_error($map[$file['error']] ?? 'Unknown upload error');
}

if ($file['size'] > UPLOAD_MAX_BYTES) {
    send_error('File too large (max ' . (UPLOAD_MAX_BYTES / 1024 / 1024) . ' MB)');
}

$finfo = new finfo(FILEINFO_MIME_TYPE);
$mimeType = $finfo->file($file['tmp_name']) ?: 'application/octet-stream';
$ext = strtolower(pathinfo($file['name'], PATHINFO_EXTENSION));

if (!in_array($ext, UPLOAD_ALLOWED_EXT, true)) {
    send_error('Invalid file extension');
}

$mimeByExt = [
    'jpg' => ['image/jpeg', 'image/pjpeg'],
    'jpeg' => ['image/jpeg', 'image/pjpeg'],
    'png' => ['image/png'],
    'gif' => ['image/gif'],
    'webp' => ['image/webp'],
    'pdf' => ['application/pdf'],
    'xls' => ['application/vnd.ms-excel', 'application/octet-stream'],
    'xlsx' => [
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'application/zip',
        'application/octet-stream',
    ],
    'csv' => [
        'text/csv',
        'text/plain',
        'application/csv',
        'application/x-csv',
        'text/x-csv',
        'text/comma-separated-values',
        'application/vnd.ms-excel',
        'application/octet-stream',
    ],
    'txt' => ['text/plain', 'application/octet-stream'],
];

$allowedMimeForExt = $mimeByExt[$ext] ?? [];
if (!in_array($mimeType, $allowedMimeForExt, true) && !in_array($mimeType, UPLOAD_ALLOWED_MIME, true)) {
    send_error('Invalid file type. Allowed: images, PDF, XLS, XLSX, CSV, TXT');
}

$baseName = preg_replace('/[^a-z0-9._-]/i', '_', basename($file['name']));
$safeName = md5(uniqid('', true)) . '_' . $baseName;
$dest = UPLOAD_DIR . $safeName;

if (!is_dir(UPLOAD_DIR)) {
    mkdir(UPLOAD_DIR, 0755, true);
}

if (!move_uploaded_file($file['tmp_name'], $dest)) {
    send_error('Failed to save file', 500);
}

$pdo = get_pdo();
ensure_attachments_table($pdo);
log_activity($pdo, $userId, 'upload.created', 'upload', null, ['name' => $file['name'], 'mime' => $mimeType]);

send_json([
    'status' => 'ok',
    'file' => [
        'original_name' => $file['name'],
        'path' => 'uploads/' . $safeName,
        'mime_type' => $mimeType,
        'file_ext' => $ext,
        'file_size' => (int)$file['size'],
        'is_image' => str_starts_with($mimeType, 'image/'),
        'is_pdf' => $mimeType === 'application/pdf',
        'is_spreadsheet' => in_array($ext, ['xls', 'xlsx', 'csv'], true),
        'is_text' => $ext === 'txt' || $mimeType === 'text/plain',
    ],
], 201);
