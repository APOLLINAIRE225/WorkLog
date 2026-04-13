<?php
/**
 * WorkLog Pro — Shared API helpers
 * Include at the top of every API endpoint.
 */

require_once __DIR__ . '/../config.php';
require_once __DIR__ . '/../db.php';
require_once __DIR__ . '/../session_handler.php';

// Session must start before any output
if (session_status() === PHP_SESSION_NONE) {
    $isHttps = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off')
            || (($_SERVER['HTTP_X_FORWARDED_PROTO']  ?? '') === 'https')
            || (($_SERVER['HTTP_X_FORWARDED_SSL']    ?? '') === 'on')
            || str_contains($_SERVER['HTTP_CF_VISITOR'] ?? '', '"https"');

    // Use DB-backed sessions so they survive across stateless cloud instances.
    $handler = new DbSessionHandler(get_pdo());
    session_set_save_handler($handler, true);

    session_set_cookie_params([
        'lifetime' => 0,
        'path'     => '/',
        'httponly' => true,
        'secure'   => $isHttps,
        'samesite' => $isHttps ? 'None' : 'Lax',
    ]);
    session_start();
}

// ── CORS ──────────────────────────────────────────────────────────────────────
$origin = ALLOWED_ORIGIN;
header("Access-Control-Allow-Origin: $origin");
header('Access-Control-Allow-Credentials: true');
header('Access-Control-Allow-Methods: GET, POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, X-API-Key');
header('Content-Type: application/json; charset=utf-8');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(204);
    exit;
}

// ── Response helpers ──────────────────────────────────────────────────────────
function send_json(mixed $data, int $code = 200): never {
    http_response_code($code);
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function send_error(string $message, int $code = 400): never {
    send_json(['status' => 'error', 'message' => $message], $code);
}

// ── Auth ──────────────────────────────────────────────────────────────────────
/**
 * Abort with 401 if not logged in. Returns user_id.
 */
function require_auth(): int {
    if (empty($_SESSION['user_id'])) {
        http_response_code(401);
        echo json_encode(['status' => 'error', 'message' => 'Not authenticated', 'code' => 'UNAUTHENTICATED']);
        exit;
    }
    return (int)$_SESSION['user_id'];
}

/**
 * Abort if not logged in OR does not have one of the given roles.
 * Returns the current user array.
 */
function require_role(string ...$roles): array {
    require_auth();
    $role = $_SESSION['role'] ?? 'staff';
    if (!in_array($role, $roles, true)) {
        send_error('Forbidden: insufficient role', 403);
    }
    return get_session_user();
}

/**
 * Returns current user info from session.
 */
function get_session_user(): array {
    return [
        'id'           => (int)($_SESSION['user_id']     ?? 0),
        'username'     => $_SESSION['username']     ?? '',
        'role'         => $_SESSION['role']         ?? 'staff',
        'display_name' => $_SESSION['display_name'] ?? '',
    ];
}

function is_admin(): bool   { return ($_SESSION['role'] ?? '') === 'admin'; }
function is_manager(): bool { return in_array($_SESSION['role'] ?? '', ['admin', 'manager'], true); }

function can_manage_user_id(int $userId): bool {
    $me = get_session_user();
    return is_manager() || $me['id'] === $userId;
}

function get_effective_user_filter(?int $requestedUserId = null): array {
    $me = get_session_user();
    if (is_manager()) {
        return [
            'scope_sql' => '',
            'params'    => [],
            'user_id'   => $requestedUserId ?: null,
        ];
    }
    return [
        'scope_sql' => 'user_id = :uid',
        'params'    => [':uid' => $me['id']],
        'user_id'   => $me['id'],
    ];
}

function append_user_scope(array &$where, array &$params, string $column, ?int $requestedUserId = null): void {
    $me = get_session_user();
    if (is_manager()) {
        if ($requestedUserId) {
            $where[] = $column . ' = :scope_uid';
            $params[':scope_uid'] = $requestedUserId;
        }
        return;
    }
    $where[] = $column . ' = :scope_uid';
    $params[':scope_uid'] = $me['id'];
}

function task_is_visible_to_user(array $task, array $user): bool {
    return in_array($user['role'] ?? 'staff', ['admin', 'manager'], true)
        || (int)$task['created_by'] === (int)$user['id']
        || (int)($task['assigned_to'] ?? 0) === (int)$user['id'];
}

function ensure_task_access(PDO $pdo, int $taskId, array $user): array {
    $stmt = $pdo->prepare('SELECT * FROM tasks WHERE id = :id LIMIT 1');
    $stmt->execute([':id' => $taskId]);
    $task = $stmt->fetch();
    if (!$task) {
        send_error('Task not found', 404);
    }
    if (!task_is_visible_to_user($task, $user)) {
        send_error('Forbidden', 403);
    }
    return $task;
}

function sync_overdue_task_notifications(PDO $pdo, ?int $userId = null): void {
    try {
        $sql = "SELECT id, title, assigned_to
                FROM tasks
                WHERE assigned_to IS NOT NULL
                  AND status != 'done'
                  AND deadline IS NOT NULL
                  AND deadline < CURDATE()";
        $params = [];
        if ($userId) {
            $sql .= ' AND assigned_to = :uid';
            $params[':uid'] = $userId;
        }

        $stmt = $pdo->prepare($sql);
        $stmt->execute($params);
        $rows = $stmt->fetchAll();
        $exists = $pdo->prepare(
            "SELECT id
             FROM notifications
             WHERE user_id = :uid AND type = 'task_overdue' AND link = :link
             ORDER BY id DESC
             LIMIT 1"
        );
        foreach ($rows as $row) {
            $link = '#tasks/' . (int)$row['id'];
            $exists->execute([':uid' => (int)$row['assigned_to'], ':link' => $link]);
            if ($exists->fetch()) {
                continue;
            }
            notify_user(
                $pdo,
                (int)$row['assigned_to'],
                'task_overdue',
                'Task overdue: ' . $row['title'],
                'The deadline has passed. Review this task.',
                $link
            );
        }
    } catch (Throwable) {}
}

function ensure_app_settings_table(PDO $pdo): void {
    static $ensured = false;
    if ($ensured) return;
    $pdo->exec(
        "CREATE TABLE IF NOT EXISTS app_settings (
            setting_key VARCHAR(100) NOT NULL PRIMARY KEY,
            setting_value TEXT DEFAULT NULL,
            updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci"
    );
    $pdo->prepare(
        "INSERT IGNORE INTO app_settings (setting_key, setting_value)
         VALUES ('allow_self_register', '1')"
    )->execute();
    $ensured = true;
}

function get_app_setting(PDO $pdo, string $key, ?string $default = null): ?string {
    ensure_app_settings_table($pdo);
    $stmt = $pdo->prepare('SELECT setting_value FROM app_settings WHERE setting_key = :key LIMIT 1');
    $stmt->execute([':key' => $key]);
    $value = $stmt->fetchColumn();
    return $value !== false ? (string)$value : $default;
}

function set_app_setting(PDO $pdo, string $key, string $value): void {
    ensure_app_settings_table($pdo);
    $stmt = $pdo->prepare(
        'INSERT INTO app_settings (setting_key, setting_value)
         VALUES (:key, :value)
         ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)'
    );
    $stmt->execute([':key' => $key, ':value' => $value]);
}

function ensure_attachments_table(PDO $pdo): void {
    static $ensured = false;
    if ($ensured) return;
    $pdo->exec(
        "CREATE TABLE IF NOT EXISTS attachments (
            id INT UNSIGNED NOT NULL AUTO_INCREMENT,
            entity_type ENUM('entry','task') NOT NULL,
            entity_id INT UNSIGNED NOT NULL,
            original_name VARCHAR(255) NOT NULL,
            stored_path VARCHAR(255) NOT NULL,
            mime_type VARCHAR(120) NOT NULL,
            file_ext VARCHAR(20) NOT NULL,
            file_size INT UNSIGNED NOT NULL DEFAULT 0,
            uploaded_by INT UNSIGNED NOT NULL,
            created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            PRIMARY KEY (id),
            KEY idx_entity (entity_type, entity_id),
            KEY idx_uploaded_by (uploaded_by),
            CONSTRAINT fk_attachments_user FOREIGN KEY (uploaded_by) REFERENCES users(id) ON DELETE CASCADE
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci"
    );
    $ensured = true;
}

function ensure_documents_table(PDO $pdo): void {
    static $ensured = false;
    if ($ensured) return;
    $pdo->exec(
        "CREATE TABLE IF NOT EXISTS documents (
            id INT UNSIGNED NOT NULL AUTO_INCREMENT,
            user_id INT UNSIGNED NOT NULL,
            title VARCHAR(255) NOT NULL,
            original_name VARCHAR(255) NOT NULL,
            stored_path VARCHAR(255) NOT NULL,
            mime_type VARCHAR(120) NOT NULL,
            file_ext VARCHAR(20) NOT NULL,
            file_size INT UNSIGNED NOT NULL DEFAULT 0,
            created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            PRIMARY KEY (id),
            KEY idx_documents_user (user_id),
            CONSTRAINT fk_documents_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci"
    );
    $ensured = true;
}

function normalize_document_row(array $row): array {
    $row['id'] = (int)($row['id'] ?? 0);
    $row['user_id'] = (int)($row['user_id'] ?? 0);
    $row['file_size'] = (int)($row['file_size'] ?? 0);
    $row['entry_id'] = !empty($row['entry_id']) ? (int)$row['entry_id'] : null;
    $row['attachment_id'] = !empty($row['attachment_id']) ? (int)$row['attachment_id'] : null;
    $row['is_image'] = str_starts_with((string)($row['mime_type'] ?? ''), 'image/');
    $row['is_pdf'] = ($row['mime_type'] ?? '') === 'application/pdf';
    $row['is_spreadsheet'] = in_array(strtolower((string)($row['file_ext'] ?? '')), ['xls', 'xlsx', 'csv'], true);
    $row['is_text'] = strtolower((string)($row['file_ext'] ?? '')) === 'txt' || ($row['mime_type'] ?? '') === 'text/plain';
    return $row;
}

function list_attachments(PDO $pdo, string $entityType, int $entityId): array {
    ensure_attachments_table($pdo);
    $stmt = $pdo->prepare(
        'SELECT id, entity_type, entity_id, original_name, stored_path, mime_type, file_ext, file_size, uploaded_by, created_at
         FROM attachments
         WHERE entity_type = :type AND entity_id = :id
         ORDER BY created_at DESC, id DESC'
    );
    $stmt->execute([':type' => $entityType, ':id' => $entityId]);
    $rows = $stmt->fetchAll();
    foreach ($rows as &$row) {
        $row['id'] = (int)$row['id'];
        $row['entity_id'] = (int)$row['entity_id'];
        $row['file_size'] = (int)$row['file_size'];
        $row['uploaded_by'] = (int)$row['uploaded_by'];
        $row['is_image'] = str_starts_with($row['mime_type'], 'image/');
        $row['is_pdf'] = $row['mime_type'] === 'application/pdf';
        $row['is_spreadsheet'] = in_array($row['file_ext'], ['xls', 'xlsx', 'csv'], true);
        $row['is_text'] = $row['file_ext'] === 'txt' || $row['mime_type'] === 'text/plain';
    }
    unset($row);
    return $rows;
}

// ── Activity log ──────────────────────────────────────────────────────────────
function log_activity(
    PDO $pdo,
    int $userId,
    string $action,
    ?string $subjectType = null,
    ?int $subjectId = null,
    ?array $details = null
): void {
    try {
        $pdo->prepare(
            'INSERT INTO activity_logs (user_id, action, subject_type, subject_id, details)
             VALUES (:uid, :act, :st, :sid, :det)'
        )->execute([
            ':uid' => $userId,
            ':act' => $action,
            ':st'  => $subjectType,
            ':sid' => $subjectId,
            ':det' => $details ? json_encode($details) : null,
        ]);
    } catch (Throwable) { /* never crash on logging */ }
}

// ── Notifications ─────────────────────────────────────────────────────────────
function notify_user(
    PDO $pdo,
    int $userId,
    string $type,
    string $title,
    string $body = '',
    string $link = ''
): void {
    try {
        $pdo->prepare(
            'INSERT INTO notifications (user_id, type, title, body, link)
             VALUES (:uid, :type, :title, :body, :link)'
        )->execute([
            ':uid'   => $userId,
            ':type'  => $type,
            ':title' => $title,
            ':body'  => $body ?: null,
            ':link'  => $link ?: null,
        ]);
    } catch (Throwable) {}
}

// ── Safe string output ────────────────────────────────────────────────────────
function h(mixed $value): string {
    return htmlspecialchars((string)$value, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
}
