<?php
/**
 * WorkLog Pro — Database session handler
 * Replaces PHP file-based sessions so they persist across
 * stateless / multi-instance cloud environments (e.g. Wasmer Edge).
 *
 * Table is created automatically on first use.
 */

class DbSessionHandler implements SessionHandlerInterface
{
    private PDO $pdo;

    public function __construct(PDO $pdo)
    {
        $this->pdo = $pdo;
        $this->ensureTable();
    }

    private function ensureTable(): void
    {
        $this->pdo->exec(
            "CREATE TABLE IF NOT EXISTS `php_sessions` (
                `id`         VARCHAR(128)   NOT NULL,
                `data`       MEDIUMTEXT     NOT NULL,
                `expires_at` INT UNSIGNED   NOT NULL,
                PRIMARY KEY (`id`),
                KEY `idx_expires` (`expires_at`)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci"
        );
    }

    public function open(string $path, string $name): bool { return true; }
    public function close(): bool                          { return true; }

    public function read(string $id): string|false
    {
        $stmt = $this->pdo->prepare(
            'SELECT data FROM php_sessions WHERE id = :id AND expires_at > :now LIMIT 1'
        );
        $stmt->execute([':id' => $id, ':now' => time()]);
        $row = $stmt->fetchColumn();
        return $row !== false ? $row : '';
    }

    public function write(string $id, string $data): bool
    {
        $lifetime   = (int)ini_get('session.gc_maxlifetime') ?: 1440;
        $expiresAt  = time() + $lifetime;
        $stmt = $this->pdo->prepare(
            'INSERT INTO php_sessions (id, data, expires_at)
             VALUES (:id, :data, :exp)
             ON DUPLICATE KEY UPDATE data = VALUES(data), expires_at = VALUES(expires_at)'
        );
        return $stmt->execute([':id' => $id, ':data' => $data, ':exp' => $expiresAt]);
    }

    public function destroy(string $id): bool
    {
        $this->pdo->prepare('DELETE FROM php_sessions WHERE id = :id')
                  ->execute([':id' => $id]);
        return true;
    }

    public function gc(int $maxLifetime): int|false
    {
        $stmt = $this->pdo->prepare('DELETE FROM php_sessions WHERE expires_at < :now');
        $stmt->execute([':now' => time()]);
        return $stmt->rowCount();
    }
}
