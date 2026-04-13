<?php
require_once __DIR__ . '/../_common.php';
require_auth();

if ($_SERVER['REQUEST_METHOD'] !== 'GET') send_error('Method not allowed', 405);

try {
    $pdo = get_pdo();
    $me = get_session_user();
    ensure_documents_table($pdo);
    ensure_attachments_table($pdo);

    $params = [];
    $docWhere = '';
    $attWhere = '';
    $imgWhere = '';

    if (!is_manager()) {
        $docWhere = 'WHERE d.user_id = :uid';
        $attWhere = 'WHERE e.user_id = :uid2';
        $imgWhere = 'WHERE e.user_id = :uid3';
        $params[':uid'] = (int)$me['id'];
        $params[':uid2'] = (int)$me['id'];
        $params[':uid3'] = (int)$me['id'];
    }

    $docsStmt = $pdo->prepare(
        "SELECT
            d.id,
            d.user_id,
            d.title,
            d.original_name,
            d.stored_path,
            d.mime_type,
            d.file_ext,
            d.file_size,
            d.created_at,
            d.updated_at,
            NULL AS entry_id,
            NULL AS attachment_id,
            'library' AS source_type
         FROM documents d
         $docWhere
         ORDER BY d.updated_at DESC, d.id DESC"
    );
    $docsStmt->execute(array_intersect_key($params, [':uid' => true]));
    $libraryDocs = $docsStmt->fetchAll();

    $attStmt = $pdo->prepare(
        "SELECT
            a.id,
            e.user_id,
            a.original_name AS title,
            a.original_name,
            a.stored_path,
            a.mime_type,
            a.file_ext,
            a.file_size,
            a.created_at,
            a.created_at AS updated_at,
            e.id AS entry_id,
            a.id AS attachment_id,
            'entry_attachment' AS source_type
         FROM attachments a
         JOIN entries e ON e.id = a.entity_id AND a.entity_type = 'entry'
         $attWhere
         ORDER BY a.created_at DESC, a.id DESC"
    );
    $attStmt->execute(array_intersect_key($params, [':uid2' => true]));
    $attachmentDocs = $attStmt->fetchAll();

    $imgStmt = $pdo->prepare(
        "SELECT
            e.id,
            e.user_id,
            CONCAT('Entry #', e.id, ' image') AS title,
            SUBSTRING_INDEX(e.image, '/', -1) AS original_name,
            e.image AS stored_path,
            CASE
                WHEN LOWER(e.image) LIKE '%.png' THEN 'image/png'
                WHEN LOWER(e.image) LIKE '%.gif' THEN 'image/gif'
                WHEN LOWER(e.image) LIKE '%.webp' THEN 'image/webp'
                ELSE 'image/jpeg'
            END AS mime_type,
            LOWER(SUBSTRING_INDEX(e.image, '.', -1)) AS file_ext,
            0 AS file_size,
            e.created_at,
            e.created_at AS updated_at,
            e.id AS entry_id,
            NULL AS attachment_id,
            'entry_image' AS source_type
         FROM entries e
         $imgWhere" . ($imgWhere ? ' AND ' : ' WHERE ') . "e.image IS NOT NULL AND e.image != ''
         ORDER BY e.created_at DESC, e.id DESC"
    );
    $imgStmt->execute(array_intersect_key($params, [':uid3' => true]));
    $imageDocs = $imgStmt->fetchAll();

    $documents = array_map('normalize_document_row', array_merge($libraryDocs, $attachmentDocs, $imageDocs));
    usort($documents, static function (array $a, array $b): int {
        return strcmp((string)$b['updated_at'], (string)$a['updated_at']);
    });

    send_json(['documents' => $documents]);
} catch (PDOException $e) {
    error_log('WorkLog documents list error: ' . $e->getMessage());
    send_error('Database error', 500);
}
