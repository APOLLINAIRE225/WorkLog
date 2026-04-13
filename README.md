# WorkLog Pro

A self-hosted **daily work-log tracker** with role-based access control, task management, file attachments, and a PWA-ready frontend — deployable on any PHP + MySQL host (Apache, Nginx, Wasmer Edge, shared hosting, etc.).

---

## Features

| Area | Details |
|---|---|
| **Work entries** | Create, edit, delete, star, and export daily activity logs |
| **Tasks** | Lightweight Kanban-style task tracker with deadlines and assignees |
| **Role system** | `admin` / `manager` / `staff` — admins manage users, managers see all entries |
| **File uploads** | Attach images, PDFs, spreadsheets, and text files to entries or tasks (10 MB limit) |
| **Documents vault** | Per-user document library with inline preview for PDF, XLSX, CSV, images |
| **Notifications** | In-app alerts for overdue tasks and team activity |
| **Statistics** | Dashboard with entry counts, hours logged, and activity breakdown |
| **Export** | Download filtered entries as CSV/XLSX |
| **PWA** | Installable on mobile (Android & iOS) with offline-ready service worker |
| **DB-backed sessions** | Sessions stored in MySQL — works across stateless / multi-instance cloud hosts |

---

## Tech Stack

- **Frontend** — Vanilla JS (no framework), CSS custom properties, Font Awesome, PDF.js, SheetJS
- **Backend** — PHP 8.1+, PDO, REST-style JSON API
- **Database** — MySQL 8+ / MariaDB 10.6+

---

## Project Structure

```
WorkLog/
├── frontend/
│   ├── index.html          # Single-page app shell
│   ├── app.js              # All UI logic (~2 500 lines)
│   ├── style.css           # Dark-themed design system
│   ├── manifest.json       # PWA manifest
│   ├── service-worker.js   # Offline caching
│   └── vendor/             # Bundled: Font Awesome, PDF.js, SheetJS, pdf-lib
│
├── backend/
│   ├── config.php          # App config (reads env vars)
│   ├── db.php              # PDO singleton
│   ├── session_handler.php # MySQL session handler (cloud-safe)
│   └── api/
│       ├── _common.php     # Shared helpers, auth guards, CORS
│       ├── auth/           # login · logout · register · check · change-password
│       ├── tasks/          # CRUD for tasks
│       ├── notifications/  # list · mark-read
│       ├── documents/      # save · list · delete
│       ├── settings/       # get · update (admin)
│       ├── users/          # list (admin/manager)
│       ├── add.php         # Create work entry
│       ├── list.php        # List entries (paginated, filtered)
│       ├── get.php         # Single entry
│       ├── edit.php        # Update entry
│       ├── delete.php      # Delete entry
│       ├── star.php        # Toggle star
│       ├── stats.php       # Dashboard stats
│       ├── export.php      # CSV/XLSX export
│       └── upload.php      # File attachment handler
│
├── worklog.sql             # Full database schema + seed
├── index.php               # Optional root redirect
└── .gitignore
```

---

## Quick Start (Local)

### Prerequisites

- PHP 8.1+ with extensions: `pdo_mysql`, `mbstring`, `fileinfo`
- MySQL 8+ or MariaDB 10.6+
- A web server (Apache with `mod_rewrite`, Nginx, or PHP built-in server)

### 1 — Database

```sql
CREATE DATABASE worklog CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER 'worklog'@'localhost' IDENTIFIED BY 'your_password';
GRANT ALL PRIVILEGES ON worklog.* TO 'worklog'@'localhost';
```

```bash
mysql -u worklog -p worklog < worklog.sql
```

### 2 — Environment variables

The backend reads connection details from environment variables:

| Variable | Description |
|---|---|
| `DB_HOST` | Database host (default: `localhost`) |
| `DB_PORT` | Database port (default: `3306`) |
| `DB_NAME` | Database name (default: `WorkLog`) |
| `DB_USERNAME` | Database user (default: `root`) |
| `DB_PASSWORD` | Database password (default: empty) |

Set them in your shell, `.env` loader, Apache `SetEnv`, or hosting dashboard.

### 3 — Web server

**Apache** — point `DocumentRoot` to the project root. The bundled `.htaccess` files handle security headers and file restrictions.

**PHP built-in (dev only)**:

```bash
php -S localhost:8080 -t /path/to/WorkLog
```

Then open `http://localhost:8080/frontend/`.

### 4 — First login

Register the first user through the UI — the first account automatically receives the `admin` role (configurable in the DB via `app_settings`).

---

## Deployment on Wasmer Edge

1. Import `worklog.sql` into your managed MySQL database.
2. Set the five `DB_*` environment variables in the Wasmer dashboard.
3. Deploy the project — sessions are stored in the `php_sessions` table so they survive across stateless instances.

---

## Configuration

All runtime settings live in `backend/config.php` and are driven by environment variables. You can also tune:

- `UPLOAD_MAX_BYTES` — max file size (default 10 MB)
- `UPLOAD_ALLOWED_EXT` / `UPLOAD_ALLOWED_MIME` — accepted file types
- `API_KEY` — set a non-empty string to require `X-API-Key` on every request
- CORS allowed origins — edit `$_allowedOrigins` array

---

## API Overview

All endpoints return JSON. Include the session cookie (`credentials: 'include'`).

| Method | Path | Description |
|---|---|---|
| `POST` | `/backend/api/auth/login.php` | Authenticate |
| `GET` | `/backend/api/auth/check.php` | Session state |
| `POST` | `/backend/api/auth/logout.php` | Destroy session |
| `GET` | `/backend/api/list.php` | List work entries |
| `POST` | `/backend/api/add.php` | Create entry |
| `POST` | `/backend/api/edit.php` | Update entry |
| `POST` | `/backend/api/delete.php` | Delete entry |
| `GET` | `/backend/api/stats.php` | Dashboard stats |
| `GET` | `/backend/api/export.php` | CSV/XLSX export |
| `GET` | `/backend/api/tasks/list.php` | List tasks |
| `POST` | `/backend/api/tasks/add.php` | Create task |
| `POST` | `/backend/api/upload.php` | Upload attachment |

---

## Security Notes

- Passwords hashed with `password_hash()` (bcrypt, cost 12)
- Timing-safe login (dummy hash for non-existent users)
- `session_regenerate_id(true)` on login
- `HttpOnly` + `SameSite` + `Secure` cookie flags
- File uploads validated by MIME type **and** extension
- Direct access to `config.php`, `db.php`, `_common.php` blocked via `.htaccess`
- SQL injection protection via PDO prepared statements throughout

---

## License

MIT — see [LICENSE](LICENSE) for details.
