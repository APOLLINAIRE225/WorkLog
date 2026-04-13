<?php
/**
 * POST /api/auth/register.php
 * - Public: first-time setup (no users exist)
 * - Admin: create any user (admin must be logged in)
 *
 * Body: { username, password, role?, display_name?, email? }
 */
require_once __DIR__ . '/../../api/_common.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') send_error('Method not allowed', 405);

$pdo   = get_pdo();
$count = (int)$pdo->query('SELECT COUNT(*) FROM users')->fetchColumn();
$allowSelfRegister = get_app_setting($pdo, 'allow_self_register', '1') === '1';

$adminMode = false;
if ($count > 0) {
    if (empty($_SESSION['user_id']) && !$allowSelfRegister) {
        send_error('Registration is disabled. Log in as admin to add users.', 403);
    }
    if (!empty($_SESSION['user_id']) && ($_SESSION['role'] ?? '') !== 'admin') {
        send_error('Only admins can create new users.', 403);
    }
    $adminMode = !empty($_SESSION['user_id']) && ($_SESSION['role'] ?? '') === 'admin';
}

$body = json_decode(file_get_contents('php://input'), true);
if (!is_array($body)) send_error('Invalid JSON body');

$username    = trim($body['username']     ?? '');
$password    = $body['password']          ?? '';
$role        = $body['role']              ?? 'staff';
$displayName = trim($body['display_name'] ?? '');
$email       = trim($body['email']        ?? '');

if ($username === '')  send_error('Username is required');
if (!preg_match('/^[a-zA-Z0-9_.\-]{3,40}$/', $username)) {
    send_error('Username must be 3–40 characters (letters, digits, _ . -)');
}
if (strlen($password) < 8)  send_error('Password must be at least 8 characters');
if (strlen($password) > 200) send_error('Password too long');
if (!in_array($role, ['admin', 'manager', 'staff'], true)) $role = 'staff';
if ($email !== '' && !filter_var($email, FILTER_VALIDATE_EMAIL)) send_error('Invalid email address');

$hash = password_hash($password, PASSWORD_BCRYPT, ['cost' => 12]);

try {
    $stmt = $pdo->prepare(
        'INSERT INTO users (username, role, display_name, email, password_hash)
         VALUES (:u, :r, :dn, :em, :h)'
    );
    $stmt->execute([
        ':u'  => $username,
        ':r'  => $role,
        ':dn' => $displayName ?: $username,
        ':em' => $email ?: null,
        ':h'  => $hash,
    ]);
    $userId = (int)$pdo->lastInsertId();

    if (!$adminMode) {
        // First user — auto-login
        session_regenerate_id(true);
        $_SESSION['user_id']      = $userId;
        $_SESSION['username']     = $username;
        $_SESSION['role']         = $role;
        $_SESSION['display_name'] = $displayName ?: $username;
    } else {
        log_activity($pdo, (int)$_SESSION['user_id'], 'user.created', 'user', $userId, ['username' => $username, 'role' => $role]);
    }

    send_json(['status' => 'ok', 'username' => $username, 'role' => $role], 201);
} catch (PDOException $e) {
    if ($e->getCode() === '23000') send_error('Username already taken');
    error_log('Register error: ' . $e->getMessage());
    send_error('Database error', 500);
}
