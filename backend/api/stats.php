<?php
/**
 * GET /api/stats.php
 * Combined dashboard metrics for logs, tasks, notifications and activity.
 */

require_once __DIR__ . '/_common.php';
require_auth();

if ($_SERVER['REQUEST_METHOD'] !== 'GET') send_error('Method not allowed', 405);

$scopeUserId = filter_input(INPUT_GET, 'user_id', FILTER_VALIDATE_INT) ?: null;

try {
    $pdo = get_pdo();
    $me  = get_session_user();
    sync_overdue_task_notifications($pdo, is_manager() ? $scopeUserId : $me['id']);

    $whereEntries = [];
    $entryParams  = [];
    append_user_scope($whereEntries, $entryParams, 'e.user_id', $scopeUserId);
    $entryWhere = $whereEntries ? 'WHERE ' . implode(' AND ', $whereEntries) : '';

    $whereTasks = [];
    $taskParams = [];
    if (is_manager()) {
        if ($scopeUserId) {
            $whereTasks[] = '(t.created_by = :scope_uid OR t.assigned_to = :scope_uid2)';
            $taskParams[':scope_uid'] = $scopeUserId;
            $taskParams[':scope_uid2'] = $scopeUserId;
        }
    } else {
        $whereTasks[] = '(t.created_by = :myid OR t.assigned_to = :myid2)';
        $taskParams[':myid']  = $me['id'];
        $taskParams[':myid2'] = $me['id'];
    }
    $taskWhere = $whereTasks ? 'WHERE ' . implode(' AND ', $whereTasks) : '';

    $weekly = [];
    for ($i = 6; $i >= 0; $i--) {
        $date = date('Y-m-d', strtotime("-{$i} days"));
        $weekly[] = ['date' => $date, 'day' => date('D', strtotime($date)), 'count' => 0];
    }
    $weeklyStmt = $pdo->prepare(
        "SELECT DATE(e.created_at) AS d, COUNT(*) AS n
         FROM entries e
         " . ($entryWhere ? $entryWhere . ' AND ' : 'WHERE ') . "e.created_at >= CURDATE() - INTERVAL 6 DAY
         GROUP BY DATE(e.created_at)"
    );
    $weeklyStmt->execute($entryParams);
    $byDate = [];
    foreach ($weeklyStmt->fetchAll() as $row) {
        $byDate[$row['d']] = (int)$row['n'];
    }
    foreach ($weekly as &$day) {
        $day['count'] = $byDate[$day['date']] ?? 0;
    }
    unset($day);

    $statusStmt = $pdo->prepare("SELECT e.status, COUNT(*) AS n FROM entries e $entryWhere GROUP BY e.status");
    $statusStmt->execute($entryParams);
    $byStatus = ['done' => 0, 'pending' => 0, 'escalated' => 0];
    foreach ($statusStmt->fetchAll() as $row) {
        $byStatus[$row['status']] = (int)$row['n'];
    }

    $catStmt = $pdo->prepare(
        "SELECT e.category, COUNT(*) AS n
         FROM entries e
         " . ($entryWhere ? $entryWhere . ' AND ' : 'WHERE ') . "e.category IS NOT NULL AND e.category != ''
         GROUP BY e.category
         ORDER BY n DESC
         LIMIT 6"
    );
    $catStmt->execute($entryParams);
    $topCats = $catStmt->fetchAll();
    foreach ($topCats as &$cat) {
        $cat['n'] = (int)$cat['n'];
    }
    unset($cat);

    $starStmt = $pdo->prepare("SELECT COUNT(*) FROM entries e " . ($entryWhere ? $entryWhere . ' AND ' : 'WHERE ') . "e.starred = 1");
    $starStmt->execute($entryParams);
    $starredCount = (int)$starStmt->fetchColumn();

    $taskSummaryStmt = $pdo->prepare(
        "SELECT
            COUNT(*) AS total,
            SUM(t.status = 'done') AS done_count,
            SUM(t.status = 'doing') AS doing_count,
            SUM(t.status = 'todo') AS todo_count,
            SUM(t.deadline IS NOT NULL AND t.deadline < CURDATE() AND t.status != 'done') AS overdue_count
         FROM tasks t
         $taskWhere"
    );
    $taskSummaryStmt->execute($taskParams);
    $taskSummary = $taskSummaryStmt->fetch() ?: [];

    $doneCount  = (int)($taskSummary['done_count'] ?? 0);
    $totalTasks = (int)($taskSummary['total'] ?? 0);

    $avgStmt = $pdo->prepare(
        "SELECT AVG(TIMESTAMPDIFF(HOUR, t.created_at, t.completed_at)) AS avg_hours
         FROM tasks t
         $taskWhere" . ($taskWhere ? ' AND ' : ' WHERE ') . "t.completed_at IS NOT NULL"
    );
    $avgStmt->execute($taskParams);
    $avgHours = (float)($avgStmt->fetchColumn() ?: 0);

    $periodStmt = $pdo->prepare(
        "SELECT
            SUM(t.created_at >= CURDATE() - INTERVAL 30 DAY) AS current_period,
            SUM(t.created_at < CURDATE() - INTERVAL 30 DAY AND t.created_at >= CURDATE() - INTERVAL 60 DAY) AS previous_period
         FROM tasks t
         $taskWhere"
    );
    $periodStmt->execute($taskParams);
    $period = $periodStmt->fetch() ?: ['current_period' => 0, 'previous_period' => 0];

    $priorityStmt = $pdo->prepare(
        "SELECT t.priority, COUNT(*) AS n
         FROM tasks t
         $taskWhere
         GROUP BY t.priority"
    );
    $priorityStmt->execute($taskParams);
    $byPriority = ['high' => 0, 'medium' => 0, 'low' => 0];
    foreach ($priorityStmt->fetchAll() as $row) {
        $byPriority[$row['priority']] = (int)$row['n'];
    }

    $perfSql = "SELECT u.id, u.username, u.display_name,
                       COUNT(*) AS total_tasks,
                       SUM(t.status = 'done') AS done_tasks
                FROM tasks t
                JOIN users u ON u.id = COALESCE(t.assigned_to, t.created_by)
                $taskWhere
                GROUP BY u.id, u.username, u.display_name
                ORDER BY done_tasks DESC, total_tasks DESC
                LIMIT 5";
    $perfStmt = $pdo->prepare($perfSql);
    $perfStmt->execute($taskParams);
    $performance = [];
    foreach ($perfStmt->fetchAll() as $row) {
        $total = (int)$row['total_tasks'];
        $done  = (int)$row['done_tasks'];
        $performance[] = [
            'id' => (int)$row['id'],
            'username' => $row['username'],
            'display_name' => $row['display_name'] ?: $row['username'],
            'total_tasks' => $total,
            'done_tasks' => $done,
            'rate' => $total > 0 ? round(($done / $total) * 100, 1) : 0,
        ];
    }

    $calendarStmt = $pdo->prepare(
        "SELECT t.id, t.title, t.status, t.priority, t.deadline, t.assigned_to
         FROM tasks t
         $taskWhere" . ($taskWhere ? ' AND ' : ' WHERE ') . "t.deadline IS NOT NULL
         ORDER BY t.deadline ASC
         LIMIT 50"
    );
    $calendarStmt->execute($taskParams);
    $calendar = $calendarStmt->fetchAll();
    foreach ($calendar as &$item) {
        $item['id'] = (int)$item['id'];
        $item['assigned_to'] = $item['assigned_to'] ? (int)$item['assigned_to'] : null;
    }
    unset($item);

    $activityWhere = [];
    $activityParams = [];
    if (!is_manager()) {
        $activityWhere[] = 'al.user_id = :al_uid';
        $activityParams[':al_uid'] = $me['id'];
    } elseif ($scopeUserId) {
        $activityWhere[] = 'al.user_id = :al_uid';
        $activityParams[':al_uid'] = $scopeUserId;
    }
    $activitySql = 'SELECT al.id, al.action, al.subject_type, al.subject_id, al.details, al.created_at,
                           u.username, u.display_name
                    FROM activity_logs al
                    JOIN users u ON u.id = al.user_id';
    if ($activityWhere) {
        $activitySql .= ' WHERE ' . implode(' AND ', $activityWhere);
    }
    $activitySql .= ' ORDER BY al.created_at DESC LIMIT 10';
    $activityStmt = $pdo->prepare($activitySql);
    $activityStmt->execute($activityParams);
    $recentActivity = $activityStmt->fetchAll();
    foreach ($recentActivity as &$row) {
        $row['id'] = (int)$row['id'];
        $row['subject_id'] = $row['subject_id'] ? (int)$row['subject_id'] : null;
        $row['details'] = $row['details'] ? json_decode($row['details'], true) : null;
    }
    unset($row);

    $notifStmt = $pdo->prepare('SELECT COUNT(*) FROM notifications WHERE user_id = :uid AND is_read = 0');
    $notifStmt->execute([':uid' => $me['id']]);
    $unreadNotifications = (int)$notifStmt->fetchColumn();

    send_json([
        'weekly' => $weekly,
        'by_status' => $byStatus,
        'top_categories' => $topCats,
        'starred_count' => $starredCount,
        'tasks' => [
            'total' => $totalTasks,
            'done' => $doneCount,
            'doing' => (int)($taskSummary['doing_count'] ?? 0),
            'todo' => (int)($taskSummary['todo_count'] ?? 0),
            'overdue' => (int)($taskSummary['overdue_count'] ?? 0),
            'completion_rate' => $totalTasks > 0 ? round(($doneCount / $totalTasks) * 100, 1) : 0,
            'avg_completion_hours' => round($avgHours, 1),
            'period_comparison' => [
                'current' => (int)($period['current_period'] ?? 0),
                'previous' => (int)($period['previous_period'] ?? 0),
            ],
            'by_priority' => $byPriority,
            'performance' => $performance,
            'calendar' => $calendar,
        ],
        'recent_activity' => $recentActivity,
        'notifications_unread' => $unreadNotifications,
    ]);
} catch (PDOException $e) {
    error_log('WorkLog stats error: ' . $e->getMessage());
    send_error('Database error', 500);
}
