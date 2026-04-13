-- WorkLog Pro — Database Setup
-- Run against your existing "WorkLog" database:
--   mysql -u root -p WorkLog < database.sql

USE WorkLog;

-- ── Users (login system) ──────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS users (
    id           INT UNSIGNED  NOT NULL AUTO_INCREMENT,
    username     VARCHAR(60)   NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    created_at   TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_username (username)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ── Work log entries ──────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS entries (
    id         INT UNSIGNED  NOT NULL AUTO_INCREMENT,
    user_id    INT UNSIGNED  NOT NULL,
    task       TEXT          NOT NULL,
    action     VARCHAR(100)  DEFAULT NULL,
    target     VARCHAR(100)  DEFAULT NULL,
    note       TEXT          DEFAULT NULL,
    image      VARCHAR(255)  DEFAULT NULL,
    created_at TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY idx_user_created (user_id, created_at),
    FULLTEXT KEY ft_task_note (task, note),
    CONSTRAINT fk_entries_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
