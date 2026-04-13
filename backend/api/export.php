<?php
/**
 * GET /api/export.php
 * Query: type=logs|tasks, format=csv|excel|pdf
 */

require_once __DIR__ . '/_common.php';
require_auth();

if ($_SERVER['REQUEST_METHOD'] !== 'GET') send_error('Method not allowed', 405);

$type       = filter_input(INPUT_GET, 'type', FILTER_DEFAULT) ?: 'logs';
$format     = filter_input(INPUT_GET, 'format', FILTER_DEFAULT) ?: 'csv';
$scopeUser  = filter_input(INPUT_GET, 'user_id', FILTER_VALIDATE_INT) ?: null;
$search     = trim(filter_input(INPUT_GET, 'search', FILTER_DEFAULT) ?? '');
$status     = filter_input(INPUT_GET, 'status', FILTER_DEFAULT) ?? '';
$priority   = filter_input(INPUT_GET, 'priority', FILTER_DEFAULT) ?? '';
$category   = trim(filter_input(INPUT_GET, 'category', FILTER_DEFAULT) ?? '');
$assignedTo = filter_input(INPUT_GET, 'assigned_to', FILTER_VALIDATE_INT) ?: null;
$starred    = filter_input(INPUT_GET, 'starred', FILTER_VALIDATE_INT) ? 1 : null;
$dateFrom   = filter_input(INPUT_GET, 'date_from', FILTER_DEFAULT) ?? '';
$dateTo     = filter_input(INPUT_GET, 'date_to', FILTER_DEFAULT) ?? '';
$overdue    = filter_input(INPUT_GET, 'overdue', FILTER_VALIDATE_BOOLEAN) ?? false;

if (!in_array($type, ['logs', 'tasks'], true)) $type = 'logs';
if (!in_array($format, ['csv', 'excel', 'pdf'], true)) $format = 'csv';
if ($dateFrom && !preg_match('/^\d{4}-\d{2}-\d{2}$/', $dateFrom)) $dateFrom = '';
if ($dateTo && !preg_match('/^\d{4}-\d{2}-\d{2}$/', $dateTo)) $dateTo = '';

function stream_csv(array $headers, array $rows, string $filename): never {
    header('Content-Type: text/csv; charset=utf-8');
    header('Content-Disposition: attachment; filename="' . $filename . '"');
    header('Cache-Control: no-cache, no-store, must-revalidate');
    $out = fopen('php://output', 'w');
    fwrite($out, "\xEF\xBB\xBF");
    fputcsv($out, $headers);
    foreach ($rows as $row) {
        fputcsv($out, $row);
    }
    fclose($out);
    exit;
}

function stream_excel(array $headers, array $rows, string $filename): never {
    header('Content-Type: application/vnd.ms-excel; charset=utf-8');
    header('Content-Disposition: attachment; filename="' . $filename . '"');
    echo "\xEF\xBB\xBF";
    echo "<table border='1'><thead><tr>";
    foreach ($headers as $header) {
        echo '<th>' . h($header) . '</th>';
    }
    echo '</tr></thead><tbody>';
    foreach ($rows as $row) {
        echo '<tr>';
        foreach ($row as $cell) {
            echo '<td>' . h((string)$cell) . '</td>';
        }
        echo '</tr>';
    }
    echo '</tbody></table>';
    exit;
}

function stream_pdf_html(string $title, array $headers, array $rows): never {
    header('Content-Type: text/html; charset=utf-8');
    echo '<!doctype html><html><head><meta charset="utf-8"><title>' . h($title) . '</title>';
    echo '<style>body{font-family:Arial,sans-serif;padding:24px;color:#111}h1{margin:0 0 8px}p{color:#555}table{width:100%;border-collapse:collapse;margin-top:16px}th,td{border:1px solid #ddd;padding:8px;vertical-align:top;font-size:12px}th{background:#f3f3f3;text-align:left}@media print{body{padding:0}}</style>';
    echo '</head><body onload="window.print()"><h1>' . h($title) . '</h1><p>Generated on ' . h(date('Y-m-d H:i')) . '</p><table><thead><tr>';
    foreach ($headers as $header) {
        echo '<th>' . h($header) . '</th>';
    }
    echo '</tr></thead><tbody>';
    foreach ($rows as $row) {
        echo '<tr>';
        foreach ($row as $cell) {
            echo '<td>' . nl2br(h((string)$cell)) . '</td>';
        }
        echo '</tr>';
    }
    echo '</tbody></table></body></html>';
    exit;
}

try {
    $pdo = get_pdo();
    if ($type === 'tasks') {
        $me = get_session_user();
        $where = [];
        $params = [];
        if (is_manager()) {
            if ($scopeUser) {
                $where[] = '(t.created_by = :scope_uid OR t.assigned_to = :scope_uid2)';
                $params[':scope_uid'] = $scopeUser;
                $params[':scope_uid2'] = $scopeUser;
            }
        } else {
            $where[] = '(t.created_by = :myid OR t.assigned_to = :myid2)';
            $params[':myid'] = $me['id'];
            $params[':myid2'] = $me['id'];
        }
        if (in_array($status, ['todo', 'doing', 'done'], true)) {
            $where[] = 't.status = :status';
            $params[':status'] = $status;
        }
        if (in_array($priority, ['low', 'medium', 'high'], true)) {
            $where[] = 't.priority = :priority';
            $params[':priority'] = $priority;
        }
        if ($assignedTo) {
            $where[] = 't.assigned_to = :assigned_to';
            $params[':assigned_to'] = $assignedTo;
        }
        if ($overdue) {
            $where[] = "t.deadline IS NOT NULL AND t.deadline < CURDATE() AND t.status != 'done'";
        }
        if ($dateFrom !== '') {
            $where[] = 't.deadline >= :df';
            $params[':df'] = $dateFrom;
        }
        if ($dateTo !== '') {
            $where[] = 't.deadline <= :dt';
            $params[':dt'] = $dateTo;
        }
        if ($search !== '') {
            $like = '%' . str_replace(['%','_','\\'], ['\\%','\\_','\\\\'], $search) . '%';
            $where[] = '(t.title LIKE :s OR t.description LIKE :s2)';
            $params[':s'] = $like;
            $params[':s2'] = $like;
        }
        $sql = 'SELECT t.id, t.title, t.description, t.status, t.priority, t.deadline, t.completed_at, t.created_at,
                       creator.username AS created_by, assignee.username AS assigned_to, e.task AS linked_log
                FROM tasks t
                JOIN users creator ON creator.id = t.created_by
                LEFT JOIN users assignee ON assignee.id = t.assigned_to
                LEFT JOIN entries e ON e.id = t.linked_entry_id';
        if ($where) {
            $sql .= ' WHERE ' . implode(' AND ', $where);
        }
        $sql .= " ORDER BY FIELD(t.status,'doing','todo','done'), FIELD(t.priority,'high','medium','low'), t.deadline ASC, t.created_at DESC";
        $stmt = $pdo->prepare($sql);
        $stmt->execute($params);
        $data = $stmt->fetchAll();

        $headers = ['ID', 'Title', 'Description', 'Status', 'Priority', 'Deadline', 'Assigned To', 'Created By', 'Linked Log', 'Completed At', 'Created At'];
        $rows = array_map(static fn(array $row) => [
            $row['id'],
            $row['title'],
            $row['description'] ?? '',
            $row['status'],
            $row['priority'],
            $row['deadline'] ?? '',
            $row['assigned_to'] ?? '',
            $row['created_by'],
            $row['linked_log'] ?? '',
            $row['completed_at'] ?? '',
            $row['created_at'],
        ], $data);
        $baseName = 'tasks_export_' . date('Y-m-d');
        if ($format === 'excel') stream_excel($headers, $rows, $baseName . '.xls');
        if ($format === 'pdf') stream_pdf_html('WorkLog Tasks Export', $headers, $rows);
        stream_csv($headers, $rows, $baseName . '.csv');
    }

    $where = [];
    $params = [];
    append_user_scope($where, $params, 'e.user_id', $scopeUser);
    if ($search !== '') {
        $like = '%' . str_replace(['%','_','\\'], ['\\%','\\_','\\\\'], $search) . '%';
        $where[] = '(e.task LIKE :s OR e.note LIKE :s2 OR e.action LIKE :s3 OR e.target LIKE :s4)';
        $params[':s'] = $like;
        $params[':s2'] = $like;
        $params[':s3'] = $like;
        $params[':s4'] = $like;
    }
    if (in_array($status, ['done', 'pending', 'escalated'], true)) {
        $where[] = 'e.status = :status';
        $params[':status'] = $status;
    }
    if ($category !== '') {
        $where[] = 'e.category LIKE :category';
        $params[':category'] = '%' . str_replace(['%','_','\\'], ['\\%','\\_','\\\\'], $category) . '%';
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

    $sql = 'SELECT e.id, e.task, e.action, e.target, e.note, e.status, e.category, e.starred, e.image, e.created_at,
                   u.username, t.title AS linked_task
            FROM entries e
            JOIN users u ON u.id = e.user_id
            LEFT JOIN tasks t ON t.id = e.linked_task_id';
    if ($where) {
        $sql .= ' WHERE ' . implode(' AND ', $where);
    }
    $sql .= ' ORDER BY e.created_at DESC';
    $stmt = $pdo->prepare($sql);
    $stmt->execute($params);
    $data = $stmt->fetchAll();

    $headers = ['ID', 'User', 'Task', 'Action', 'Target', 'Note', 'Status', 'Category', 'Starred', 'Linked Task', 'Image', 'Created At'];
    $rows = array_map(static fn(array $row) => [
        $row['id'],
        $row['username'],
        $row['task'],
        $row['action'] ?? '',
        $row['target'] ?? '',
        $row['note'] ?? '',
        $row['status'],
        $row['category'] ?? '',
        !empty($row['starred']) ? 'Yes' : 'No',
        $row['linked_task'] ?? '',
        $row['image'] ?? '',
        $row['created_at'],
    ], $data);

    $baseName = 'worklog_export_' . date('Y-m-d');
    if ($format === 'excel') stream_excel($headers, $rows, $baseName . '.xls');
    if ($format === 'pdf') stream_pdf_html('WorkLog Activity Export', $headers, $rows);
    stream_csv($headers, $rows, $baseName . '.csv');
} catch (PDOException $e) {
    error_log('WorkLog export error: ' . $e->getMessage());
    send_error('Database error', 500);
}
