<?php
/**
 * GET /api/tasks/list.php
 * Filters: status, priority, assigned_to, search, date_from, date_to, overdue, sort, page, limit
 */
require_once __DIR__ . '/../_common.php';
$me = get_session_user();
require_auth();

if ($_SERVER['REQUEST_METHOD'] !== 'GET') send_error('Method not allowed', 405);

$pdo = get_pdo();
sync_overdue_task_notifications($pdo, is_manager() ? null : $me['id']);

$status     = filter_input(INPUT_GET, 'status',      FILTER_DEFAULT) ?? '';
$priority   = filter_input(INPUT_GET, 'priority',    FILTER_DEFAULT) ?? '';
$assignedTo = filter_input(INPUT_GET, 'assigned_to', FILTER_VALIDATE_INT) ?: null;
$search     = trim(filter_input(INPUT_GET, 'search', FILTER_DEFAULT) ?? '');
$overdue    = filter_input(INPUT_GET, 'overdue',     FILTER_VALIDATE_BOOLEAN) ?? false;
$dateFrom   = filter_input(INPUT_GET, 'date_from',   FILTER_DEFAULT) ?? '';
$dateTo     = filter_input(INPUT_GET, 'date_to',     FILTER_DEFAULT) ?? '';
$sort       = (filter_input(INPUT_GET, 'sort', FILTER_DEFAULT) === 'asc') ? 'ASC' : 'DESC';
$page       = max(1, (int)(filter_input(INPUT_GET, 'page',  FILTER_VALIDATE_INT) ?: 1));
$limit      = min(100, max(1, (int)(filter_input(INPUT_GET, 'limit', FILTER_VALIDATE_INT) ?: 50)));
$offset     = ($page - 1) * $limit;

if (!in_array($status,   ['todo','doing','done',''], true)) $status = '';
if (!in_array($priority, ['low','medium','high',''], true)) $priority = '';
if ($dateFrom && !preg_match('/^\d{4}-\d{2}-\d{2}$/', $dateFrom)) $dateFrom = '';
if ($dateTo   && !preg_match('/^\d{4}-\d{2}-\d{2}$/', $dateTo))   $dateTo   = '';

// Visibility: admin/manager see all; staff see own+assigned
$where  = [];
$params = [];

if (!is_manager()) {
    $where[]                = '(t.created_by = :myid OR t.assigned_to = :myid2)';
    $params[':myid']  = $me['id'];
    $params[':myid2'] = $me['id'];
}

if ($status !== '')     { $where[] = 't.status = :status';   $params[':status']   = $status; }
if ($priority !== '')   { $where[] = 't.priority = :pri';    $params[':pri']      = $priority; }
if ($assignedTo !== null){ $where[] = 't.assigned_to = :at'; $params[':at']       = $assignedTo; }
if ($overdue)           { $where[] = "(t.deadline IS NOT NULL AND t.deadline < CURDATE() AND t.status != 'done')"; }
if ($dateFrom !== '')   { $where[] = 't.deadline >= :df';    $params[':df']       = $dateFrom; }
if ($dateTo   !== '')   { $where[] = 't.deadline <= :dt';    $params[':dt']       = $dateTo; }

if ($search !== '') {
    $like = '%' . str_replace(['%','_','\\'], ['\\%','\\_','\\\\'], $search) . '%';
    $where[] = '(t.title LIKE :s OR t.description LIKE :s2)';
    $params[':s'] = $params[':s2'] = $like;
}

$whereClause = $where ? 'WHERE ' . implode(' AND ', $where) : '';

$cols = 't.id, t.title, t.description, t.priority, t.status, t.deadline, t.created_by,
         t.assigned_to, t.linked_entry_id, t.completed_at, t.created_at, t.updated_at,
         cb.username AS created_by_username, cb.display_name AS created_by_name,
         ab.username AS assigned_username,   ab.display_name AS assigned_name,
         e.task AS linked_entry_task, e.created_at AS linked_entry_created_at';

try {
    $cStmt = $pdo->prepare("SELECT COUNT(*) FROM tasks t $whereClause");
    $cStmt->execute($params);
    $total = (int)$cStmt->fetchColumn();

    $orderBy = $status === '' ? "FIELD(t.status,'doing','todo','done'), FIELD(t.priority,'high','medium','low'), t.deadline $sort" : "FIELD(t.priority,'high','medium','low'), t.deadline $sort, t.created_at $sort";

    $stmt = $pdo->prepare(
        "SELECT $cols
         FROM tasks t
         LEFT JOIN users cb ON cb.id = t.created_by
         LEFT JOIN users ab ON ab.id = t.assigned_to
         LEFT JOIN entries e ON e.id = t.linked_entry_id
         $whereClause
         ORDER BY $orderBy
         LIMIT :lim OFFSET :off"
    );
    foreach ($params as $k => $v) $stmt->bindValue($k, $v);
    $stmt->bindValue(':lim', $limit,  PDO::PARAM_INT);
    $stmt->bindValue(':off', $offset, PDO::PARAM_INT);
    $stmt->execute();

    $tasks = $stmt->fetchAll();
    $today = date('Y-m-d');
    foreach ($tasks as &$t) {
        $t['id']        = (int)$t['id'];
        $t['created_by'] = (int)$t['created_by'];
        $t['assigned_to'] = $t['assigned_to'] ? (int)$t['assigned_to'] : null;
        $t['linked_entry_id'] = $t['linked_entry_id'] ? (int)$t['linked_entry_id'] : null;
        $t['is_overdue'] = $t['deadline'] && $t['deadline'] < $today && $t['status'] !== 'done';
        // fetch tags
        $tg = $pdo->prepare('SELECT tg.id, tg.name, tg.color FROM task_tags tt JOIN tags tg ON tg.id = tt.tag_id WHERE tt.task_id = :tid');
        $tg->execute([':tid' => $t['id']]);
        $t['tags'] = $tg->fetchAll();
    }
    unset($t);

    send_json(['total' => $total, 'page' => $page, 'limit' => $limit, 'tasks' => $tasks]);
} catch (PDOException $e) {
    error_log('tasks/list error: ' . $e->getMessage());
    send_error('Database error', 500);
}
