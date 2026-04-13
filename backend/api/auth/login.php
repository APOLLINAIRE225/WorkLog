<?php
/**
 * POST /api/auth/login.php
 * Body: { username, password }
 */
require_once __DIR__ . '/../../api/_common.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') send_error('Method not allowed', 405);

$body = json_decode(file_get_contents('php://input'), true);
if (!is_array($body)) send_error('Invalid JSON body');

$username = trim($body['username'] ?? '');
$password = $body['password']  ?? '';
if ($username === '' || $password === '') send_error('Username and password are required');

try {
    $pdo  = get_pdo();
    $stmt = $pdo->prepare(
        'SELECT id, username, password_hash, role, display_name FROM users WHERE username = :u LIMIT 1'
    );
    $stmt->execute([':u' => $username]);
    $user = $stmt->fetch();

    $dummyHash = '$2y$12$invaliddummyhashtopreventtimingattacks00000000000000000';
    $hash      = $user ? $user['password_hash'] : $dummyHash;

    if (!$user || !password_verify($password, $hash)) {
        send_error('Invalid username or password', 401);
    }

    session_regenerate_id(true);
    $_SESSION['user_id']      = (int)$user['id'];
    $_SESSION['username']     = $user['username'];
    $_SESSION['role']         = $user['role'];
    $_SESSION['display_name'] = $user['display_name'] ?? $user['username'];

    log_activity($pdo, (int)$user['id'], 'auth.login');

    send_json([
        'status'       => 'ok',
        'username'     => $user['username'],
        'role'         => $user['role'],
        'display_name' => $user['display_name'] ?? $user['username'],
    ]);
} catch (PDOException $e) {
    error_log('Login error: ' . $e->getMessage());
    send_error('Database error', 500);
}
