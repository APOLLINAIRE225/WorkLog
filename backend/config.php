<?php
/**
 * WorkLog Pro — Configuration
 * Edit these values to match your environment.
 */

define('DB_HOST', getenv('DB_HOST') ?: 'localhost');
define('DB_PORT', getenv('DB_PORT') ?: '3306');
define('DB_NAME', getenv('DB_NAME') ?: 'WorkLog');
define('DB_USER', getenv('DB_USERNAME') ?: 'root');
define('DB_PASS', getenv('DB_PASSWORD') ?: '');
define('DB_CHARSET', 'utf8mb4');

// Upload settings
define('UPLOAD_DIR',      __DIR__ . '/uploads/');
define('UPLOAD_MAX_BYTES', 10 * 1024 * 1024);  // 10 MB
define('UPLOAD_ALLOWED_MIME', [
    'image/jpeg',
    'image/png',
    'image/gif',
    'image/webp',
    'application/pdf',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'text/csv',
    'text/plain',
    'application/csv',
    'application/x-csv',
    'text/x-csv',
    'text/comma-separated-values',
    'application/octet-stream',
    'application/zip',
]);
define('UPLOAD_ALLOWED_EXT',  ['jpg', 'jpeg', 'png', 'gif', 'webp', 'pdf', 'xls', 'xlsx', 'csv', 'txt']);

// Optional API key — set a non-empty string to enable key enforcement
// Leave empty ('') to disable auth (fine for local/private use)
define('API_KEY', '');

// CORS — allows both local dev and the production tunnel domain
$_allowedOrigins = [
    'https://worklog.coredesafrica.cloud',
    'https://worklog.esperanceh20.com',
    'http://localhost',
    'http://localhost:80',
    'http://127.0.0.1',
];
$_reqOrigin = $_SERVER['HTTP_ORIGIN'] ?? '';
define('ALLOWED_ORIGIN', in_array($_reqOrigin, $_allowedOrigins, true) ? $_reqOrigin : 'https://worklog.esperanceh20.com');
