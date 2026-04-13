<?php
/**
 * GET /api/list.php[?search=&status=&category=&starred=1&date_from=&date_to=&sort=desc&page=1&limit=20]
 * Response: { total, page, limit, entries: [...] }
 */

require_once __DIR__ . '/_common.php';
require_auth();

if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    send_error('Method not allowed', 405);
}

$userId   = filter_input(INPUT_GET, 'user_id', FILTER_VALIDATE_INT) ?: null;
$search   = trim(filter_input(INPUT_GET, 'search',    FILTER_DEFAULT) ?? '');
$status   = filter_input(INPUT_GET, 'status',    FILTER_DEFAULT) ?? '';
$category = trim(filter_input(INPUT_GET, 'category',  FILTER_DEFAULT) ?? '');
$starred  = filter_input(INPUT_GET, 'starred',   FILTER_VALIDATE_INT) ? 1 : null;
$dateFrom = filter_input(INPUT_GET, 'date_from', FILTER_DEFAULT) ?? '';
$dateTo   = filter_input(INPUT_GET, 'date_to',   FILTER_DEFAULT) ?? '';
$sort     = (filter_input(INPUT_GET, 'sort', FILTER_DEFAULT) === 'asc') ? 'ASC' : 'DESC';
$page     = max(1, (int)(filter_input(INPUT_GET, 'page',  FILTER_VALIDATE_INT) ?: 1));
$limit    = min(100, max(1, (int)(filter_input(INPUT_GET, 'limit', FILTER_VALIDATE_INT) ?: 20)));
$offset   = ($page - 1) * $limit;

$validStatuses = ['done', 'pending', 'escalated'];
if (!in_array($status, $validStatuses, true)) $status = '';
if ($dateFrom && !preg_match('/^\d{4}-\d{2}-\d{2}$/', $dateFrom)) $dateFrom = '';
if ($dateTo   && !preg_match('/^\d{4}-\d{2}-\d{2}$/', $dateTo))   $dateTo   = '';

// ── Build WHERE dynamically ───────────────────────────────────────────────────
$where  = [];
$params = [];
append_user_scope($where, $params, 'e.user_id', $userId);

if ($search !== '') {
    $like = '%' . str_replace(['%', '_', '\\'], ['\\%', '\\_', '\\\\'], $search) . '%';
    $where[] = '(e.task LIKE :s OR e.note LIKE :s2 OR e.action LIKE :s3 OR e.target LIKE :s4)';
    $params[':s'] = $params[':s2'] = $params[':s3'] = $params[':s4'] = $like;
}
if ($status !== '') {
    $where[] = 'e.status = :status';
    $params[':status'] = $status;
}
if ($category !== '') {
    $catLike = '%' . str_replace(['%', '_', '\\'], ['\\%', '\\_', '\\\\'], $category) . '%';
    $where[] = 'e.category LIKE :cat';
    $params[':cat'] = $catLike;
}
if ($starred !== null) {
    $where[] = 'e.starred = 1';
}
if ($dateFrom !== '') {
    $where[] = 'DATE(e.created_at) >= :df';
    $params[':df'] = $dateFrom;
}
if ($dateTo !== '') {
    $where[] = 'DATE(e.created_at) <= :dt';
    $params[':dt'] = $dateTo;
}

$whereClause = $where ? 'WHERE ' . implode(' AND ', $where) : '';
$cols = 'e.id, e.user_id, e.task, e.action, e.target, e.note, e.status, e.category, e.starred, e.image,
         e.linked_task_id, e.created_at, u.username, u.display_name,
         t.title AS linked_task_title, t.status AS linked_task_status';

try {
    $pdo = get_pdo();

    // Count
    $cStmt = $pdo->prepare("SELECT COUNT(*) FROM entries e $whereClause");
    $cStmt->execute($params);
    $total = (int)$cStmt->fetchColumn();

    // Data — starred entries always bubble to top, then by date
    $stmt = $pdo->prepare(
        "SELECT $cols FROM entries e
         LEFT JOIN users u ON u.id = e.user_id
         LEFT JOIN tasks t ON t.id = e.linked_task_id
         $whereClause
         ORDER BY e.starred DESC, e.created_at $sort
         LIMIT :lim OFFSET :off"
    );
    foreach ($params as $k => $v) {
        $stmt->bindValue($k, $v);
    }
    $stmt->bindValue(':lim', $limit,  PDO::PARAM_INT);
    $stmt->bindValue(':off', $offset, PDO::PARAM_INT);
    $stmt->execute();

    $entries = $stmt->fetchAll();
    foreach ($entries as &$e) {
        $e['id']      = (int)$e['id'];
        $e['user_id'] = (int)$e['user_id'];
        $e['linked_task_id'] = $e['linked_task_id'] ? (int)$e['linked_task_id'] : null;
        $e['starred'] = (bool)$e['starred'];
        $e['attachments'] = list_attachments($pdo, 'entry', (int)$e['id']);
    }
    unset($e);

    send_json(['total' => $total, 'page' => $page, 'limit' => $limit, 'entries' => $entries]);
} catch (PDOException $e) {
    error_log('WorkLog list error: ' . $e->getMessage());
    send_error('Database error', 500);
}
