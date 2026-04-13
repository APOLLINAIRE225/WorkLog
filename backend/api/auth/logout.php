<?php
/**
 * POST /api/auth/logout.php
 * Destroys the session.
 * Response: { status: "ok" }
 */

require_once __DIR__ . '/../../api/_common.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    send_error('Method not allowed', 405);
}

$_SESSION = [];
session_destroy();

send_json(['status' => 'ok']);
