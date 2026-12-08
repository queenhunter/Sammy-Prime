use rusqlite::Connection;
use std::path::{Path, PathBuf};

use crate::error::AppError;

pub struct Database {
    pub conn: Connection,
    pub db_path: PathBuf,
}

impl Database {
    pub fn open(db_path: &Path) -> Result<Self, AppError> {
        if let Some(parent) = db_path.parent() {
            std::fs::create_dir_all(parent)?;
        }
        let conn = Connection::open(db_path)?;
        conn.execute_batch(
            "
            PRAGMA foreign_keys = ON;
            PRAGMA journal_mode = WAL;
            PRAGMA synchronous = NORMAL;
            PRAGMA temp_store = MEMORY;
            PRAGMA page_size = 4096;
            ",
        )?;
        let mut db = Self {
            conn,
            db_path: db_path.to_path_buf(),
        };
        db.run_migrations()?;
        Ok(db)
    }

    pub fn open_in_memory() -> Result<Self, AppError> {
        let conn = Connection::open_in_memory()?;
        conn.execute_batch("PRAGMA foreign_keys = ON;")?;
        let mut db = Self {
            conn,
            db_path: PathBuf::from(":memory:"),
        };
        db.run_migrations()?;
        Ok(db)
    }

    pub fn run_migrations(&mut self) -> Result<(), AppError> {
        self.conn.execute_batch(
            "
            CREATE TABLE IF NOT EXISTS schema_migrations (
                version INTEGER PRIMARY KEY,
                name TEXT NOT NULL,
                applied_at TEXT NOT NULL DEFAULT (datetime('now'))
            );
            ",
        )?;

        let current_version: i64 = self.conn.query_row(
            "SELECT COALESCE(MAX(version), 0) FROM schema_migrations",
            [],
            |row| row.get(0),
        )?;

        if current_version < 1 {
            let tx = self.conn.transaction()?;
            tx.execute_batch(MIGRATION_001_INITIAL_SCHEMA)?;
            tx.execute(
                "INSERT INTO schema_migrations (version, name) VALUES (?1, ?2)",
                rusqlite::params![1, "001_initial_schema"],
            )?;
            tx.commit()?;
        }

        if current_version < 2 {
            let tx = self.conn.transaction()?;
            tx.execute_batch(MIGRATION_002_NETWORK_AUTH_NUMBERING)?;
            tx.execute(
                "INSERT INTO schema_migrations (version, name) VALUES (?1, ?2)",
                rusqlite::params![2, "002_network_auth_numbering"],
            )?;
            tx.commit()?;
        }

        Ok(())
    }

    pub fn verify_integrity(&self) -> Result<String, AppError> {
        let result: String = self
            .conn
            .query_row("PRAGMA integrity_check", [], |row| row.get(0))?;
        Ok(result)
    }
}

const MIGRATION_001_INITIAL_SCHEMA: &str = "
-- 1. Companies
CREATE TABLE IF NOT EXISTS companies (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    formal_name TEXT,
    address TEXT,
    country TEXT DEFAULT 'Bangladesh',
    currency_symbol TEXT NOT NULL DEFAULT 'BDT',
    currency_code TEXT NOT NULL DEFAULT 'BDT',
    email TEXT,
    phone TEXT,
    tax_registration_no TEXT,
    books_beginning_from TEXT,
    tally_company_guid TEXT UNIQUE,
    is_active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 2. Financial Years
CREATE TABLE IF NOT EXISTS financial_years (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    label TEXT NOT NULL,
    start_date TEXT NOT NULL,
    end_date TEXT NOT NULL,
    is_current INTEGER NOT NULL DEFAULT 0,
    is_locked INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(company_id, start_date, end_date)
);
CREATE INDEX IF NOT EXISTS idx_fy_company ON financial_years(company_id);

-- 3. Roles & Permissions & Users
CREATE TABLE IF NOT EXISTS roles (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL UNIQUE,
    description TEXT,
    is_system INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS permissions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    code TEXT NOT NULL UNIQUE,
    module TEXT NOT NULL,
    description TEXT
);

CREATE TABLE IF NOT EXISTS role_permissions (
    role_id INTEGER NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
    permission_id INTEGER NOT NULL REFERENCES permissions(id) ON DELETE CASCADE,
    PRIMARY KEY (role_id, permission_id)
);

CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT NOT NULL UNIQUE,
    full_name TEXT NOT NULL,
    email TEXT,
    password_hash TEXT,
    role_id INTEGER REFERENCES roles(id) ON DELETE SET NULL,
    is_active INTEGER NOT NULL DEFAULT 1,
    last_login_at TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 4. Accounting Groups
CREATE TABLE IF NOT EXISTS groups (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    parent_id INTEGER REFERENCES groups(id) ON DELETE RESTRICT,
    nature TEXT NOT NULL CHECK (nature IN ('Assets', 'Liabilities', 'Income', 'Expenses')),
    is_primary INTEGER NOT NULL DEFAULT 0,
    affects_gross_profit INTEGER NOT NULL DEFAULT 0,
    tally_guid TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(company_id, name)
);
CREATE INDEX IF NOT EXISTS idx_groups_company ON groups(company_id);
CREATE INDEX IF NOT EXISTS idx_groups_parent ON groups(parent_id);

-- 5. Ledgers
CREATE TABLE IF NOT EXISTS ledgers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    group_id INTEGER NOT NULL REFERENCES groups(id) ON DELETE RESTRICT,
    name TEXT NOT NULL,
    alias TEXT,
    opening_balance REAL NOT NULL DEFAULT 0.0,
    opening_balance_type TEXT NOT NULL DEFAULT 'Dr' CHECK (opening_balance_type IN ('Dr', 'Cr')),
    credit_limit REAL DEFAULT 0.0,
    credit_days INTEGER DEFAULT 0,
    address TEXT,
    phone TEXT,
    email TEXT,
    tax_no TEXT,
    bank_account_no TEXT,
    bank_name TEXT,
    is_active INTEGER NOT NULL DEFAULT 1,
    tally_guid TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(company_id, name)
);
CREATE INDEX IF NOT EXISTS idx_ledgers_company ON ledgers(company_id);
CREATE INDEX IF NOT EXISTS idx_ledgers_group ON ledgers(group_id);

-- 6. Units & Stock Groups & Stock Items
CREATE TABLE IF NOT EXISTS units (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    symbol TEXT NOT NULL,
    formal_name TEXT,
    decimal_places INTEGER NOT NULL DEFAULT 2,
    tally_guid TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(company_id, symbol)
);

CREATE TABLE IF NOT EXISTS stock_groups (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    parent_id INTEGER REFERENCES stock_groups(id) ON DELETE RESTRICT,
    tally_guid TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(company_id, name)
);

CREATE TABLE IF NOT EXISTS stock_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    stock_group_id INTEGER REFERENCES stock_groups(id) ON DELETE SET NULL,
    unit_id INTEGER REFERENCES units(id) ON DELETE RESTRICT,
    name TEXT NOT NULL,
    alias TEXT,
    sku TEXT,
    opening_qty REAL NOT NULL DEFAULT 0.0,
    opening_rate REAL NOT NULL DEFAULT 0.0,
    opening_value REAL NOT NULL DEFAULT 0.0,
    reorder_level REAL DEFAULT 0.0,
    tally_guid TEXT,
    is_active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(company_id, name)
);
CREATE INDEX IF NOT EXISTS idx_stock_items_company ON stock_items(company_id);

-- 7. Cost Centres
CREATE TABLE IF NOT EXISTS cost_centres (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    parent_id INTEGER REFERENCES cost_centres(id) ON DELETE RESTRICT,
    category TEXT DEFAULT 'Primary Cost Category',
    tally_guid TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(company_id, name)
);

-- 8. Vouchers & Entries
CREATE TABLE IF NOT EXISTS vouchers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    financial_year_id INTEGER NOT NULL REFERENCES financial_years(id) ON DELETE RESTRICT,
    voucher_number TEXT NOT NULL,
    voucher_type TEXT NOT NULL CHECK (voucher_type IN (
        'Sales', 'Purchase', 'Receipt', 'Payment', 'Contra', 'Journal', 'Debit Note', 'Credit Note'
    )),
    voucher_date TEXT NOT NULL,
    reference_no TEXT,
    narration TEXT,
    party_ledger_id INTEGER REFERENCES ledgers(id) ON DELETE SET NULL,
    total_amount REAL NOT NULL DEFAULT 0.0,
    is_cancelled INTEGER NOT NULL DEFAULT 0,
    tally_guid TEXT,
    created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_vouchers_company_fy ON vouchers(company_id, financial_year_id);
CREATE INDEX IF NOT EXISTS idx_vouchers_date ON vouchers(voucher_date);
CREATE INDEX IF NOT EXISTS idx_vouchers_type ON vouchers(voucher_type);

CREATE TABLE IF NOT EXISTS voucher_entries (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    voucher_id INTEGER NOT NULL REFERENCES vouchers(id) ON DELETE CASCADE,
    ledger_id INTEGER NOT NULL REFERENCES ledgers(id) ON DELETE RESTRICT,
    cost_centre_id INTEGER REFERENCES cost_centres(id) ON DELETE SET NULL,
    entry_type TEXT NOT NULL CHECK (entry_type IN ('Dr', 'Cr')),
    amount REAL NOT NULL CHECK (amount >= 0.0),
    narration TEXT
);
CREATE INDEX IF NOT EXISTS idx_ve_voucher ON voucher_entries(voucher_id);
CREATE INDEX IF NOT EXISTS idx_ve_ledger ON voucher_entries(ledger_id);

CREATE TABLE IF NOT EXISTS inventory_entries (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    voucher_id INTEGER NOT NULL REFERENCES vouchers(id) ON DELETE CASCADE,
    stock_item_id INTEGER NOT NULL REFERENCES stock_items(id) ON DELETE RESTRICT,
    quantity REAL NOT NULL,
    rate REAL NOT NULL DEFAULT 0.0,
    amount REAL NOT NULL DEFAULT 0.0,
    movement_type TEXT NOT NULL CHECK (movement_type IN ('In', 'Out'))
);
CREATE INDEX IF NOT EXISTS idx_ie_voucher ON inventory_entries(voucher_id);
CREATE INDEX IF NOT EXISTS idx_ie_item ON inventory_entries(stock_item_id);

-- 9. Import History (Tally XML/ODBC Bridge)
CREATE TABLE IF NOT EXISTS import_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    company_id INTEGER REFERENCES companies(id) ON DELETE SET NULL,
    source_type TEXT NOT NULL CHECK (source_type IN ('TallyXML', 'TallyODBC', 'Manual')),
    source_label TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('Pending', 'Validating', 'Completed', 'Failed')),
    records_processed INTEGER NOT NULL DEFAULT 0,
    records_failed INTEGER NOT NULL DEFAULT 0,
    error_summary TEXT,
    started_at TEXT NOT NULL DEFAULT (datetime('now')),
    completed_at TEXT
);

-- 10. Application Settings
CREATE TABLE IF NOT EXISTS app_settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL,
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 11. Sammy Prime Backup History
CREATE TABLE IF NOT EXISTS backup_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    file_name TEXT NOT NULL,
    file_path TEXT NOT NULL,
    size_bytes INTEGER NOT NULL DEFAULT 0,
    integrity_status TEXT NOT NULL DEFAULT 'ok',
    notes TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Seed default roles & settings
INSERT OR IGNORE INTO roles (id, name, description, is_system) VALUES
    (1, 'Administrator', 'Full system access including backup, restore, and settings', 1),
    (2, 'Accountant', 'Accounting, vouchers, inventory, and financial reports', 1),
    (3, 'Viewer', 'Read-only access to dashboards and reports', 1);

INSERT OR IGNORE INTO app_settings (key, value) VALUES
    ('theme', 'navy-gold'),
    ('tally_xml_host', 'http://localhost'),
    ('tally_xml_port', '9000'),
    ('tally_odbc_dsn', 'TallyODBC64_9000'),
    ('auto_backup_enabled', 'true');
";

const MIGRATION_002_NETWORK_AUTH_NUMBERING: &str = "
-- User Company Access
CREATE TABLE IF NOT EXISTS user_company_access (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    PRIMARY KEY (user_id, company_id)
);

-- User Sessions
CREATE TABLE IF NOT EXISTS user_sessions (
    token TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON user_sessions(user_id);

-- Audit Logs
CREATE TABLE IF NOT EXISTS audit_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    username TEXT NOT NULL,
    action TEXT NOT NULL,
    company_id INTEGER REFERENCES companies(id) ON DELETE SET NULL,
    details TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_logs(created_at DESC);

-- Multi-User Voucher Numbering Sequences
CREATE TABLE IF NOT EXISTS voucher_sequences (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    financial_year_id INTEGER NOT NULL REFERENCES financial_years(id) ON DELETE CASCADE,
    voucher_type TEXT NOT NULL,
    series_name TEXT NOT NULL DEFAULT 'Default',
    prefix TEXT NOT NULL DEFAULT '',
    suffix TEXT NOT NULL DEFAULT '',
    next_number INTEGER NOT NULL DEFAULT 1,
    manual_only INTEGER NOT NULL DEFAULT 0,
    UNIQUE(company_id, financial_year_id, voucher_type, series_name)
);

-- Idempotency Protection for Voucher Saves
CREATE TABLE IF NOT EXISTS vouchers_idempotency (
    idempotency_key TEXT PRIMARY KEY,
    voucher_id INTEGER NOT NULL REFERENCES vouchers(id) ON DELETE CASCADE,
    voucher_number TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Enforce DB-level uniqueness for active vouchers
CREATE UNIQUE INDEX IF NOT EXISTS idx_vouchers_unique_num
    ON vouchers(company_id, financial_year_id, voucher_type, voucher_number)
    WHERE is_cancelled = 0;

-- Seed 7 Default Roles
INSERT OR IGNORE INTO roles (name, description, is_system) VALUES
    ('Super Admin', 'Full system, user, role, network, and company control', 1),
    ('Administrator', 'Full accounting, backup, and settings access', 1),
    ('Accountant', 'Accounting, vouchers, and financial reports', 1),
    ('Sales', 'Sales vouchers and customer ledgers', 1),
    ('Purchase', 'Purchase vouchers and supplier ledgers', 1),
    ('Inventory', 'Stock items, units, and inventory entries', 1),
    ('Viewer', 'Read-only access to dashboards and reports', 1);

-- Seed Permissions
INSERT OR IGNORE INTO permissions (code, module, description) VALUES
    ('view', 'global', 'View records and dashboards'),
    ('create', 'global', 'Create vouchers and masters'),
    ('edit', 'global', 'Edit existing records'),
    ('delete', 'global', 'Delete records'),
    ('cancel_voucher', 'vouchers', 'Cancel vouchers'),
    ('print_export', 'reports', 'Print and export reports'),
    ('manage_users', 'admin', 'Manage users, roles, and permissions'),
    ('manage_network', 'admin', 'Manage Host/Client network settings');

-- Grant all permissions to Super Admin
INSERT OR IGNORE INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM roles r, permissions p WHERE r.name = 'Super Admin';

-- Network settings defaults
INSERT OR IGNORE INTO app_settings (key, value) VALUES
    ('network_mode', 'local'),
    ('host_port', '8765'),
    ('client_host_url', '');
";

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_migrations_and_integrity() {
        let db = Database::open_in_memory().expect("open in-memory db");
        let integrity = db.verify_integrity().expect("integrity check");
        assert_eq!(integrity.to_lowercase(), "ok");

        let count: i64 = db
            .conn
            .query_row("SELECT COUNT(*) FROM roles", [], |r| r.get(0))
            .unwrap();
        assert_eq!(count, 7);
    }
}
