use chrono::Local;
use rusqlite::{backup::Backup, Connection, OptionalExtension};
use serde::{Deserialize, Serialize};
use std::path::PathBuf;
use std::sync::{Arc, Mutex};
use tauri::State;

use crate::auth::{
    has_super_admin, hash_password, log_audit, login_user, AuditLogRecord, CreateUserInput,
    LoginResponse, RoleRecord, UserRecord,
};
use crate::db::Database;
use crate::error::AppError;
use crate::excel_import::{execute_excel_import, ExcelImportRequest, ExcelImportResult};
use crate::host_server::{detect_lan_ip, start_host_server, HostServerHandle, HostStatus};
use crate::numbering::{save_voucher_atomic, SaveVoucherRequest, SavedVoucherResult};
use crate::tally_bridge::{
    get_readiness_status, import_company_from_xml, preview_company, scan_tally_sources,
    test_connection, DetectedTallySource, TallyConnectionTest, TallyImportResult, TallyPreview,
    TallyReadinessStatus,
};

pub struct AppState {
    pub db: Arc<Mutex<Database>>,
    pub backup_dir: PathBuf,
    pub host_server: Mutex<Option<HostServerHandle>>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Company {
    pub id: i64,
    pub name: String,
    pub formal_name: Option<String>,
    pub currency_symbol: String,
    pub currency_code: String,
    pub country: Option<String>,
    pub books_beginning_from: Option<String>,
    pub is_active: bool,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreateCompanyInput {
    pub name: String,
    pub formal_name: Option<String>,
    pub currency_symbol: Option<String>,
    pub currency_code: Option<String>,
    pub country: Option<String>,
    pub fy_label: String,
    pub fy_start_date: String,
    pub fy_end_date: String,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FinancialYear {
    pub id: i64,
    pub company_id: i64,
    pub label: String,
    pub start_date: String,
    pub end_date: String,
    pub is_current: bool,
    pub is_locked: bool,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RecentVoucher {
    pub id: i64,
    pub voucher_number: String,
    pub voucher_type: String,
    pub voucher_date: String,
    pub party_name: Option<String>,
    pub total_amount: f64,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DashboardSummary {
    pub has_data: bool,
    pub total_sales: f64,
    pub total_purchases: f64,
    pub receivables: f64,
    pub payables: f64,
    pub cash_and_bank: f64,
    pub voucher_count: i64,
    pub ledger_count: i64,
    pub recent_vouchers: Vec<RecentVoucher>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BackupRecord {
    pub id: i64,
    pub file_name: String,
    pub file_path: String,
    pub size_bytes: i64,
    pub integrity_status: String,
    pub notes: Option<String>,
    pub created_at: String,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AppSetting {
    pub key: String,
    pub value: String,
    pub updated_at: String,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ImportHistoryRecord {
    pub id: i64,
    pub source_type: String,
    pub source_label: String,
    pub status: String,
    pub records_processed: i64,
    pub records_failed: i64,
    pub started_at: String,
    pub completed_at: Option<String>,
}

#[tauri::command]
pub fn list_companies(state: State<'_, AppState>) -> Result<Vec<Company>, AppError> {
    let guard = state.db.lock().map_err(|e| AppError::Lock(e.to_string()))?;
    let mut stmt = guard.conn.prepare(
        "SELECT id, name, formal_name, currency_symbol, currency_code, country, books_beginning_from, is_active
         FROM companies ORDER BY name ASC",
    )?;
    let rows = stmt.query_map([], |row| {
        Ok(Company {
            id: row.get(0)?,
            name: row.get(1)?,
            formal_name: row.get(2)?,
            currency_symbol: row.get(3)?,
            currency_code: row.get(4)?,
            country: row.get(5)?,
            books_beginning_from: row.get(6)?,
            is_active: row.get::<_, i64>(7)? == 1,
        })
    })?;
    Ok(rows.collect::<Result<Vec<_>, _>>()?)
}

#[tauri::command]
pub fn create_company(
    state: State<'_, AppState>,
    input: CreateCompanyInput,
) -> Result<Company, AppError> {
    let name = input.name.trim().to_string();
    if name.is_empty() {
        return Err(AppError::Validation("Company name cannot be empty".into()));
    }
    let mut guard = state.db.lock().map_err(|e| AppError::Lock(e.to_string()))?;
    let tx = guard.conn.transaction()?;
    let currency_symbol = input.currency_symbol.unwrap_or_else(|| "BDT".into());
    let currency_code = input.currency_code.unwrap_or_else(|| "BDT".into());

    tx.execute(
        "INSERT INTO companies (name, formal_name, currency_symbol, currency_code, country, books_beginning_from)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
        rusqlite::params![
            name,
            input.formal_name,
            currency_symbol,
            currency_code,
            input.country,
            input.fy_start_date
        ],
    )?;
    let company_id = tx.last_insert_rowid();

    tx.execute(
        "INSERT INTO financial_years (company_id, label, start_date, end_date, is_current)
         VALUES (?1, ?2, ?3, ?4, 1)",
        rusqlite::params![company_id, input.fy_label, input.fy_start_date, input.fy_end_date],
    )?;
    tx.commit()?;

    Ok(Company {
        id: company_id,
        name,
        formal_name: input.formal_name,
        currency_symbol,
        currency_code,
        country: input.country,
        books_beginning_from: Some(input.fy_start_date),
        is_active: true,
    })
}

#[tauri::command]
pub fn list_financial_years(
    state: State<'_, AppState>,
    company_id: i64,
) -> Result<Vec<FinancialYear>, AppError> {
    let guard = state.db.lock().map_err(|e| AppError::Lock(e.to_string()))?;
    let mut stmt = guard.conn.prepare(
        "SELECT id, company_id, label, start_date, end_date, is_current, is_locked
         FROM financial_years WHERE company_id = ?1 ORDER BY start_date DESC",
    )?;
    let rows = stmt.query_map([company_id], |row| {
        Ok(FinancialYear {
            id: row.get(0)?,
            company_id: row.get(1)?,
            label: row.get(2)?,
            start_date: row.get(3)?,
            end_date: row.get(4)?,
            is_current: row.get::<_, i64>(5)? == 1,
            is_locked: row.get::<_, i64>(6)? == 1,
        })
    })?;
    Ok(rows.collect::<Result<Vec<_>, _>>()?)
}

#[tauri::command]
pub fn get_dashboard_summary(
    state: State<'_, AppState>,
    company_id: Option<i64>,
    financial_year_id: Option<i64>,
) -> Result<DashboardSummary, AppError> {
    let (Some(cid), Some(fyid)) = (company_id, financial_year_id) else {
        return Ok(DashboardSummary {
            has_data: false,
            total_sales: 0.0,
            total_purchases: 0.0,
            receivables: 0.0,
            payables: 0.0,
            cash_and_bank: 0.0,
            voucher_count: 0,
            ledger_count: 0,
            recent_vouchers: vec![],
        });
    };

    let guard = state.db.lock().map_err(|e| AppError::Lock(e.to_string()))?;

    let total_sales: f64 = guard.conn.query_row(
        "SELECT COALESCE(SUM(total_amount), 0.0) FROM vouchers
         WHERE company_id = ?1 AND financial_year_id = ?2 AND voucher_type = 'Sales' AND is_cancelled = 0",
        rusqlite::params![cid, fyid],
        |r| r.get(0),
    )?;

    let total_purchases: f64 = guard.conn.query_row(
        "SELECT COALESCE(SUM(total_amount), 0.0) FROM vouchers
         WHERE company_id = ?1 AND financial_year_id = ?2 AND voucher_type = 'Purchase' AND is_cancelled = 0",
        rusqlite::params![cid, fyid],
        |r| r.get(0),
    )?;

    let voucher_count: i64 = guard.conn.query_row(
        "SELECT COUNT(*) FROM vouchers WHERE company_id = ?1 AND financial_year_id = ?2 AND is_cancelled = 0",
        rusqlite::params![cid, fyid],
        |r| r.get(0),
    )?;

    let ledger_count: i64 = guard.conn.query_row(
        "SELECT COUNT(*) FROM ledgers WHERE company_id = ?1 AND is_active = 1",
        [cid],
        |r| r.get(0),
    )?;

    let mut stmt = guard.conn.prepare(
        "SELECT v.id, v.voucher_number, v.voucher_type, v.voucher_date, l.name, v.total_amount
         FROM vouchers v
         LEFT JOIN ledgers l ON l.id = v.party_ledger_id
         WHERE v.company_id = ?1 AND v.financial_year_id = ?2 AND v.is_cancelled = 0
         ORDER BY v.voucher_date DESC, v.id DESC LIMIT 10",
    )?;
    let recent_vouchers = stmt
        .query_map(rusqlite::params![cid, fyid], |row| {
            Ok(RecentVoucher {
                id: row.get(0)?,
                voucher_number: row.get(1)?,
                voucher_type: row.get(2)?,
                voucher_date: row.get(3)?,
                party_name: row.get(4)?,
                total_amount: row.get(5)?,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;

    Ok(DashboardSummary {
        has_data: voucher_count > 0 || ledger_count > 0,
        total_sales,
        total_purchases,
        receivables: 0.0,
        payables: 0.0,
        cash_and_bank: 0.0,
        voucher_count,
        ledger_count,
        recent_vouchers,
    })
}

#[tauri::command]
pub fn create_backup(
    state: State<'_, AppState>,
    notes: Option<String>,
) -> Result<BackupRecord, AppError> {
    std::fs::create_dir_all(&state.backup_dir)?;
    let timestamp = Local::now().format("%Y%m%d_%H%M%S").to_string();
    let file_name = format!("sammy_prime_backup_{}.db", timestamp);
    let dest_path = state.backup_dir.join(&file_name);

    let guard = state.db.lock().map_err(|e| AppError::Lock(e.to_string()))?;
    {
        let mut dest_conn = Connection::open(&dest_path)?;
        let backup = Backup::new(&guard.conn, &mut dest_conn)?;
        backup.run_to_completion(100, std::time::Duration::from_millis(10), None)?;
    }

    let verify_conn = Connection::open(&dest_path)?;
    let integrity: String = verify_conn.query_row("PRAGMA integrity_check", [], |r| r.get(0))?;
    let size_bytes = std::fs::metadata(&dest_path)?.len() as i64;
    let dest_str = dest_path.to_string_lossy().to_string();

    guard.conn.execute(
        "INSERT INTO backup_history (file_name, file_path, size_bytes, integrity_status, notes)
         VALUES (?1, ?2, ?3, ?4, ?5)",
        rusqlite::params![file_name, dest_str, size_bytes, integrity, notes],
    )?;
    let id = guard.conn.last_insert_rowid();
    let created_at: String = guard.conn.query_row(
        "SELECT created_at FROM backup_history WHERE id = ?1",
        [id],
        |r| r.get(0),
    )?;

    Ok(BackupRecord {
        id,
        file_name,
        file_path: dest_str,
        size_bytes,
        integrity_status: integrity,
        notes,
        created_at,
    })
}

#[tauri::command]
pub fn list_backups(state: State<'_, AppState>) -> Result<Vec<BackupRecord>, AppError> {
    let guard = state.db.lock().map_err(|e| AppError::Lock(e.to_string()))?;
    let mut stmt = guard.conn.prepare(
        "SELECT id, file_name, file_path, size_bytes, integrity_status, notes, created_at
         FROM backup_history ORDER BY id DESC",
    )?;
    let rows = stmt.query_map([], |row| {
        Ok(BackupRecord {
            id: row.get(0)?,
            file_name: row.get(1)?,
            file_path: row.get(2)?,
            size_bytes: row.get(3)?,
            integrity_status: row.get(4)?,
            notes: row.get(5)?,
            created_at: row.get(6)?,
        })
    })?;
    Ok(rows.collect::<Result<Vec<_>, _>>()?)
}

#[tauri::command]
pub fn verify_db_integrity(state: State<'_, AppState>) -> Result<String, AppError> {
    let guard = state.db.lock().map_err(|e| AppError::Lock(e.to_string()))?;
    guard.verify_integrity()
}

#[tauri::command]
pub fn restore_backup(state: State<'_, AppState>, backup_id: i64) -> Result<String, AppError> {
    let mut guard = state.db.lock().map_err(|e| AppError::Lock(e.to_string()))?;
    let backup_path: Option<String> = guard
        .conn
        .query_row(
            "SELECT file_path FROM backup_history WHERE id = ?1",
            [backup_id],
            |r| r.get(0),
        )
        .optional()?;

    let path_str = backup_path.ok_or_else(|| AppError::NotFound("Backup record not found".into()))?;
    let src_path = PathBuf::from(&path_str);
    if !src_path.exists() {
        return Err(AppError::NotFound("Backup file no longer exists on disk".into()));
    }

    let src_conn = Connection::open(&src_path)?;
    let integrity: String = src_conn.query_row("PRAGMA integrity_check", [], |r| r.get(0))?;
    if integrity.to_lowercase() != "ok" {
        return Err(AppError::Validation(format!(
            "Backup failed integrity check: {}",
            integrity
        )));
    }

    let backup = Backup::new(&src_conn, &mut guard.conn)?;
    backup.run_to_completion(100, std::time::Duration::from_millis(10), None)?;

    Ok("Database restored successfully".into())
}

#[tauri::command]
pub fn get_app_settings(state: State<'_, AppState>) -> Result<Vec<AppSetting>, AppError> {
    let guard = state.db.lock().map_err(|e| AppError::Lock(e.to_string()))?;
    let mut stmt = guard
        .conn
        .prepare("SELECT key, value, updated_at FROM app_settings ORDER BY key ASC")?;
    let rows = stmt.query_map([], |row| {
        Ok(AppSetting {
            key: row.get(0)?,
            value: row.get(1)?,
            updated_at: row.get(2)?,
        })
    })?;
    Ok(rows.collect::<Result<Vec<_>, _>>()?)
}

#[tauri::command]
pub fn update_app_setting(
    state: State<'_, AppState>,
    key: String,
    value: String,
) -> Result<(), AppError> {
    let guard = state.db.lock().map_err(|e| AppError::Lock(e.to_string()))?;
    guard.conn.execute(
        "INSERT INTO app_settings (key, value, updated_at) VALUES (?1, ?2, datetime('now'))
         ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')",
        rusqlite::params![key, value],
    )?;
    Ok(())
}

#[tauri::command]
pub fn list_import_history(state: State<'_, AppState>) -> Result<Vec<ImportHistoryRecord>, AppError> {
    let guard = state.db.lock().map_err(|e| AppError::Lock(e.to_string()))?;
    let mut stmt = guard.conn.prepare(
        "SELECT id, source_type, source_label, status, records_processed, records_failed, started_at, completed_at
         FROM import_history ORDER BY id DESC LIMIT 50",
    )?;
    let rows = stmt.query_map([], |row| {
        Ok(ImportHistoryRecord {
            id: row.get(0)?,
            source_type: row.get(1)?,
            source_label: row.get(2)?,
            status: row.get(3)?,
            records_processed: row.get(4)?,
            records_failed: row.get(5)?,
            started_at: row.get(6)?,
            completed_at: row.get(7)?,
        })
    })?;
    Ok(rows.collect::<Result<Vec<_>, _>>()?)
}

#[tauri::command]
pub fn get_tally_readiness(state: State<'_, AppState>) -> Result<TallyReadinessStatus, AppError> {
    let guard = state.db.lock().map_err(|e| AppError::Lock(e.to_string()))?;
    let host: String = guard
        .conn
        .query_row(
            "SELECT value FROM app_settings WHERE key = 'tally_xml_host'",
            [],
            |r| r.get(0),
        )
        .unwrap_or_else(|_| "http://localhost".into());
    let port_str: String = guard
        .conn
        .query_row(
            "SELECT value FROM app_settings WHERE key = 'tally_xml_port'",
            [],
            |r| r.get(0),
        )
        .unwrap_or_else(|_| "9000".into());
    let dsn: String = guard
        .conn
        .query_row(
            "SELECT value FROM app_settings WHERE key = 'tally_odbc_dsn'",
            [],
            |r| r.get(0),
        )
        .unwrap_or_else(|_| "TallyODBC64_9000".into());
    let port = port_str.parse::<u16>().unwrap_or(9000);
    Ok(get_readiness_status(&host, port, &dsn))
}

#[tauri::command]
pub fn scan_tally_backups(
    custom_dir: Option<String>,
) -> Result<Vec<DetectedTallySource>, AppError> {
    let dir = match custom_dir {
        Some(d) if !d.trim().is_empty() => PathBuf::from(d),
        _ => {
            let backup_dir = PathBuf::from("J:/Github/SAMMY Prime/Data back up");
            if backup_dir.exists() {
                backup_dir
            } else {
                PathBuf::from("J:/Github/SAMMY Prime/Data")
            }
        }
    };
    scan_tally_sources(&dir)
}

#[tauri::command]
pub fn test_tally_xml_connection(state: State<'_, AppState>) -> Result<TallyConnectionTest, AppError> {
    let guard = state.db.lock().map_err(|e| AppError::Lock(e.to_string()))?;
    let host: String = guard
        .conn
        .query_row(
            "SELECT value FROM app_settings WHERE key = 'tally_xml_host'",
            [],
            |r| r.get(0),
        )
        .unwrap_or_else(|_| "http://localhost".into());
    let port_str: String = guard
        .conn
        .query_row(
            "SELECT value FROM app_settings WHERE key = 'tally_xml_port'",
            [],
            |r| r.get(0),
        )
        .unwrap_or_else(|_| "9000".into());
    let port = port_str.parse::<u16>().unwrap_or(9000);
    Ok(test_connection(&host, port))
}

#[tauri::command]
pub fn preview_tally_import(
    state: State<'_, AppState>,
    company_name: String,
) -> Result<TallyPreview, AppError> {
    let guard = state.db.lock().map_err(|e| AppError::Lock(e.to_string()))?;
    let host: String = guard
        .conn
        .query_row(
            "SELECT value FROM app_settings WHERE key = 'tally_xml_host'",
            [],
            |r| r.get(0),
        )
        .unwrap_or_else(|_| "http://localhost".into());
    let port_str: String = guard
        .conn
        .query_row(
            "SELECT value FROM app_settings WHERE key = 'tally_xml_port'",
            [],
            |r| r.get(0),
        )
        .unwrap_or_else(|_| "9000".into());
    let port = port_str.parse::<u16>().unwrap_or(9000);
    preview_company(&host, port, &company_name)
}

#[tauri::command]
pub fn import_tally_data(
    state: State<'_, AppState>,
    company_name: String,
    fy_label: String,
    fy_start: String,
    fy_end: String,
) -> Result<TallyImportResult, AppError> {
    let mut guard = state.db.lock().map_err(|e| AppError::Lock(e.to_string()))?;
    let host: String = guard
        .conn
        .query_row(
            "SELECT value FROM app_settings WHERE key = 'tally_xml_host'",
            [],
            |r| r.get(0),
        )
        .unwrap_or_else(|_| "http://localhost".into());
    let port_str: String = guard
        .conn
        .query_row(
            "SELECT value FROM app_settings WHERE key = 'tally_xml_port'",
            [],
            |r| r.get(0),
        )
        .unwrap_or_else(|_| "9000".into());
    let port = port_str.parse::<u16>().unwrap_or(9000);
    import_company_from_xml(&mut guard, &host, port, &company_name, &fy_label, &fy_start, &fy_end)
}

#[tauri::command]
pub fn get_host_status(state: State<'_, AppState>) -> Result<HostStatus, AppError> {
    let guard = state.host_server.lock().map_err(|e| AppError::Lock(e.to_string()))?;
    let lan_ip = detect_lan_ip();
    if let Some(ref handle) = *guard {
        let clients = handle
            .clients
            .lock()
            .map(|c| c.values().cloned().collect())
            .unwrap_or_default();
        Ok(HostStatus {
            running: true,
            port: handle.port,
            api_url: format!("http://{}:{}", lan_ip, handle.port),
            lan_ip,
            connected_clients: clients,
        })
    } else {
        Ok(HostStatus {
            running: false,
            port: 8765,
            api_url: format!("http://{}:8765", lan_ip),
            lan_ip,
            connected_clients: vec![],
        })
    }
}

#[tauri::command]
pub fn start_host_mode(state: State<'_, AppState>, port: u16) -> Result<HostStatus, AppError> {
    let mut guard = state.host_server.lock().map_err(|e| AppError::Lock(e.to_string()))?;
    if let Some(mut old) = guard.take() {
        if let Some(tx) = old.shutdown_tx.take() {
            let _ = tx.send(());
        }
    }
    let handle = start_host_server(state.db.clone(), port).map_err(AppError::Validation)?;
    let lan_ip = detect_lan_ip();
    *guard = Some(handle);
    Ok(HostStatus {
        running: true,
        port,
        api_url: format!("http://{}:{}", lan_ip, port),
        lan_ip,
        connected_clients: vec![],
    })
}

#[tauri::command]
pub fn stop_host_mode(state: State<'_, AppState>) -> Result<HostStatus, AppError> {
    let mut guard = state.host_server.lock().map_err(|e| AppError::Lock(e.to_string()))?;
    if let Some(mut old) = guard.take() {
        if let Some(tx) = old.shutdown_tx.take() {
            let _ = tx.send(());
        }
    }
    let lan_ip = detect_lan_ip();
    Ok(HostStatus {
        running: false,
        port: 8765,
        api_url: format!("http://{}:8765", lan_ip),
        lan_ip,
        connected_clients: vec![],
    })
}

#[tauri::command]
pub async fn test_client_connection(host_url: String) -> Result<String, AppError> {
    let url = format!("{}/api/health", host_url.trim_end_matches('/'));
    let resp = reqwest::Client::new()
        .get(&url)
        .timeout(std::time::Duration::from_secs(3))
        .send()
        .await
        .map_err(|e| AppError::Validation(format!("Host unreachable: {}", e)))?;
    if resp.status().is_success() {
        Ok("Connected to Sammy Prime Host API".into())
    } else {
        Err(AppError::Validation(format!("Host returned HTTP {}", resp.status())))
    }
}

#[tauri::command]
pub fn check_super_admin_exists(state: State<'_, AppState>) -> Result<bool, AppError> {
    let guard = state.db.lock().map_err(|e| AppError::Lock(e.to_string()))?;
    has_super_admin(&guard.conn)
}

#[tauri::command]
pub fn setup_super_admin(
    state: State<'_, AppState>,
    username: String,
    full_name: String,
    password: String,
) -> Result<LoginResponse, AppError> {
    let guard = state.db.lock().map_err(|e| AppError::Lock(e.to_string()))?;
    if has_super_admin(&guard.conn)? {
        return Err(AppError::Validation("Super Admin already exists".into()));
    }
    if username.trim().is_empty() || password.len() < 6 {
        return Err(AppError::Validation(
            "Username required and password must be at least 6 characters".into(),
        ));
    }
    let role_id: i64 = guard
        .conn
        .query_row("SELECT id FROM roles WHERE name = 'Super Admin'", [], |r| r.get(0))?;
    let hash = hash_password(&password);
    guard.conn.execute(
        "INSERT INTO users (username, full_name, password_hash, role_id, is_active)
         VALUES (?1, ?2, ?3, ?4, 1)",
        rusqlite::params![username.trim(), full_name.trim(), hash, role_id],
    )?;
    log_audit(
        &guard.conn,
        None,
        username.trim(),
        "SUPER_ADMIN_CREATED",
        None,
        Some("Initial Super Admin account created"),
    )?;
    login_user(&guard.conn, &username, &password)
}

#[tauri::command]
pub fn login_local(
    state: State<'_, AppState>,
    username: String,
    password: String,
) -> Result<LoginResponse, AppError> {
    let guard = state.db.lock().map_err(|e| AppError::Lock(e.to_string()))?;
    login_user(&guard.conn, &username, &password)
}

#[tauri::command]
pub fn list_users(state: State<'_, AppState>) -> Result<Vec<UserRecord>, AppError> {
    let guard = state.db.lock().map_err(|e| AppError::Lock(e.to_string()))?;
    let mut stmt = guard.conn.prepare(
        "SELECT u.id, u.username, u.full_name, u.email, u.role_id, COALESCE(r.name, 'Viewer'), u.is_active, u.last_login_at
         FROM users u LEFT JOIN roles r ON r.id = u.role_id ORDER BY u.id ASC",
    )?;
    let rows = stmt.query_map([], |row| {
        Ok(UserRecord {
            id: row.get(0)?,
            username: row.get(1)?,
            full_name: row.get(2)?,
            email: row.get(3)?,
            role_id: row.get(4)?,
            role_name: row.get(5)?,
            is_active: row.get::<_, i64>(6)? == 1,
            company_ids: vec![],
            last_login_at: row.get(7)?,
        })
    })?;
    Ok(rows.collect::<Result<Vec<_>, _>>()?)
}

#[tauri::command]
pub fn create_user(state: State<'_, AppState>, input: CreateUserInput) -> Result<i64, AppError> {
    if input.username.trim().is_empty() || input.password.len() < 6 {
        return Err(AppError::Validation(
            "Username required and password must be at least 6 characters".into(),
        ));
    }
    let mut guard = state.db.lock().map_err(|e| AppError::Lock(e.to_string()))?;
    let tx = guard.conn.transaction()?;
    let hash = hash_password(&input.password);
    tx.execute(
        "INSERT INTO users (username, full_name, email, password_hash, role_id, is_active)
         VALUES (?1, ?2, ?3, ?4, ?5, 1)",
        rusqlite::params![
            input.username.trim(),
            input.full_name.trim(),
            input.email,
            hash,
            input.role_id
        ],
    )?;
    let uid = tx.last_insert_rowid();
    for cid in &input.company_ids {
        tx.execute(
            "INSERT OR IGNORE INTO user_company_access (user_id, company_id) VALUES (?1, ?2)",
            rusqlite::params![uid, cid],
        )?;
    }
    log_audit(
        &tx,
        Some(uid),
        input.username.trim(),
        "USER_CREATED",
        None,
        Some("Employee account created"),
    )?;
    tx.commit()?;
    Ok(uid)
}

#[tauri::command]
pub fn toggle_user_active(
    state: State<'_, AppState>,
    user_id: i64,
    active: bool,
) -> Result<(), AppError> {
    let guard = state.db.lock().map_err(|e| AppError::Lock(e.to_string()))?;
    if !active {
        let is_super: bool = guard
            .conn
            .query_row(
                "SELECT r.name = 'Super Admin' FROM users u JOIN roles r ON r.id = u.role_id WHERE u.id = ?1",
                [user_id],
                |r| r.get(0),
            )
            .unwrap_or(false);
        if is_super {
            let active_supers: i64 = guard.conn.query_row(
                "SELECT COUNT(*) FROM users u JOIN roles r ON r.id = u.role_id WHERE r.name = 'Super Admin' AND u.is_active = 1",
                [],
                |r| r.get(0),
            )?;
            if active_supers <= 1 {
                return Err(AppError::Validation(
                    "Cannot deactivate the last active Super Admin".into(),
                ));
            }
        }
    }
    guard.conn.execute(
        "UPDATE users SET is_active = ?1, updated_at = datetime('now') WHERE id = ?2",
        rusqlite::params![if active { 1 } else { 0 }, user_id],
    )?;
    Ok(())
}

#[tauri::command]
pub fn list_roles(state: State<'_, AppState>) -> Result<Vec<RoleRecord>, AppError> {
    let guard = state.db.lock().map_err(|e| AppError::Lock(e.to_string()))?;
    let mut stmt = guard
        .conn
        .prepare("SELECT id, name, description, is_system FROM roles ORDER BY id ASC")?;
    let roles = stmt
        .query_map([], |row| {
            Ok(RoleRecord {
                id: row.get(0)?,
                name: row.get(1)?,
                description: row.get(2)?,
                is_system: row.get::<_, i64>(3)? == 1,
                permissions: vec![],
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;
    Ok(roles)
}

#[tauri::command]
pub fn list_audit_logs(state: State<'_, AppState>) -> Result<Vec<AuditLogRecord>, AppError> {
    let guard = state.db.lock().map_err(|e| AppError::Lock(e.to_string()))?;
    let mut stmt = guard.conn.prepare(
        "SELECT id, username, action, company_id, details, created_at
         FROM audit_logs ORDER BY id DESC LIMIT 100",
    )?;
    let rows = stmt
        .query_map([], |row| {
            Ok(AuditLogRecord {
                id: row.get(0)?,
                username: row.get(1)?,
                action: row.get(2)?,
                company_id: row.get(3)?,
                details: row.get(4)?,
                created_at: row.get(5)?,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;
    Ok(rows)
}

#[tauri::command]
pub fn create_voucher(
    state: State<'_, AppState>,
    req: SaveVoucherRequest,
) -> Result<SavedVoucherResult, AppError> {
    let mut guard = state.db.lock().map_err(|e| AppError::Lock(e.to_string()))?;
    let res = save_voucher_atomic(&mut guard.conn, None, &req)?;
    let _ = log_audit(
        &guard.conn,
        None,
        "local",
        "VOUCHER_CREATED",
        Some(req.company_id),
        Some(&format!("{} #{}", req.voucher_type, res.voucher_number)),
    );
    Ok(res)
}

#[tauri::command]
pub fn import_excel_data(
    state: State<'_, AppState>,
    req: ExcelImportRequest,
) -> Result<ExcelImportResult, AppError> {
    let mut guard = state.db.lock().map_err(|e| AppError::Lock(e.to_string()))?;
    let res = execute_excel_import(&mut guard.conn, &req)?;
    let _ = log_audit(
        &guard.conn,
        None,
        "local",
        "EXCEL_IMPORT",
        Some(req.company_id),
        Some(&format!(
            "{}: {} imported, {} skipped, {} failed",
            req.category, res.imported_count, res.skipped_count, res.failed_count
        )),
    );
    Ok(res)
}

#[tauri::command]
pub fn search_ledgers(
    state: State<'_, AppState>,
    company_id: i64,
    query: String,
) -> Result<Vec<crate::accounting::LedgerRecord>, AppError> {
    let guard = state.db.lock().map_err(|e| AppError::Lock(e.to_string()))?;
    crate::accounting::search_ledgers(&guard.conn, company_id, &query)
}

#[tauri::command]
pub fn search_stock_items(
    state: State<'_, AppState>,
    company_id: i64,
    query: String,
) -> Result<Vec<crate::accounting::StockItemRecord>, AppError> {
    let guard = state.db.lock().map_err(|e| AppError::Lock(e.to_string()))?;
    crate::accounting::search_stock_items(&guard.conn, company_id, &query)
}

#[tauri::command]
pub fn list_groups(
    state: State<'_, AppState>,
    company_id: i64,
) -> Result<Vec<crate::accounting::GroupRecord>, AppError> {
    let guard = state.db.lock().map_err(|e| AppError::Lock(e.to_string()))?;
    let mut stmt = guard.conn.prepare(
        "SELECT id, name, nature, is_primary FROM groups WHERE company_id = ?1 ORDER BY name ASC",
    )?;
    let rows = stmt.query_map(rusqlite::params![company_id], |r| {
        Ok(crate::accounting::GroupRecord {
            id: r.get(0)?,
            name: r.get(1)?,
            nature: r.get(2)?,
            is_primary: r.get::<_, i64>(3)? != 0,
        })
    })?;
    Ok(rows.collect::<Result<Vec<_>, _>>()?)
}

#[tauri::command]
pub fn create_group(
    state: State<'_, AppState>,
    company_id: i64,
    name: String,
    nature: String,
) -> Result<i64, AppError> {
    let guard = state.db.lock().map_err(|e| AppError::Lock(e.to_string()))?;
    guard.conn.execute(
        "INSERT INTO groups (company_id, name, nature, is_primary) VALUES (?1, ?2, ?3, 1)",
        rusqlite::params![company_id, name.trim(), nature],
    )?;
    Ok(guard.conn.last_insert_rowid())
}

#[tauri::command]
pub fn create_ledger(
    state: State<'_, AppState>,
    company_id: i64,
    group_id: i64,
    name: String,
    alias: Option<String>,
    opening_balance: f64,
    opening_balance_type: String,
) -> Result<i64, AppError> {
    let guard = state.db.lock().map_err(|e| AppError::Lock(e.to_string()))?;
    guard.conn.execute(
        "INSERT INTO ledgers (company_id, group_id, name, alias, opening_balance, opening_balance_type)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
        rusqlite::params![company_id, group_id, name.trim(), alias, opening_balance, opening_balance_type],
    )?;
    Ok(guard.conn.last_insert_rowid())
}

#[tauri::command]
pub fn list_units(
    state: State<'_, AppState>,
    company_id: i64,
) -> Result<Vec<crate::accounting::UnitRecord>, AppError> {
    let guard = state.db.lock().map_err(|e| AppError::Lock(e.to_string()))?;
    let mut stmt = guard.conn.prepare(
        "SELECT id, symbol, formal_name FROM units WHERE company_id = ?1 ORDER BY symbol ASC",
    )?;
    let rows = stmt.query_map(rusqlite::params![company_id], |r| {
        Ok(crate::accounting::UnitRecord {
            id: r.get(0)?,
            symbol: r.get(1)?,
            formal_name: r.get(2)?,
        })
    })?;
    Ok(rows.collect::<Result<Vec<_>, _>>()?)
}

#[tauri::command]
pub fn create_unit(
    state: State<'_, AppState>,
    company_id: i64,
    symbol: String,
    formal_name: Option<String>,
) -> Result<i64, AppError> {
    let guard = state.db.lock().map_err(|e| AppError::Lock(e.to_string()))?;
    guard.conn.execute(
        "INSERT INTO units (company_id, symbol, formal_name) VALUES (?1, ?2, ?3)",
        rusqlite::params![company_id, symbol.trim(), formal_name],
    )?;
    Ok(guard.conn.last_insert_rowid())
}

#[tauri::command]
pub fn list_stock_groups(
    state: State<'_, AppState>,
    company_id: i64,
) -> Result<Vec<crate::accounting::StockGroupRecord>, AppError> {
    let guard = state.db.lock().map_err(|e| AppError::Lock(e.to_string()))?;
    let mut stmt = guard.conn.prepare(
        "SELECT id, name FROM stock_groups WHERE company_id = ?1 ORDER BY name ASC",
    )?;
    let rows = stmt.query_map(rusqlite::params![company_id], |r| {
        Ok(crate::accounting::StockGroupRecord {
            id: r.get(0)?,
            name: r.get(1)?,
        })
    })?;
    Ok(rows.collect::<Result<Vec<_>, _>>()?)
}

#[tauri::command]
pub fn create_stock_group(
    state: State<'_, AppState>,
    company_id: i64,
    name: String,
) -> Result<i64, AppError> {
    let guard = state.db.lock().map_err(|e| AppError::Lock(e.to_string()))?;
    guard.conn.execute(
        "INSERT INTO stock_groups (company_id, name) VALUES (?1, ?2)",
        rusqlite::params![company_id, name.trim()],
    )?;
    Ok(guard.conn.last_insert_rowid())
}

#[tauri::command]
pub fn create_stock_item(
    state: State<'_, AppState>,
    company_id: i64,
    stock_group_id: Option<i64>,
    unit_id: Option<i64>,
    name: String,
    alias: Option<String>,
    sku: Option<String>,
    opening_qty: f64,
    opening_rate: f64,
) -> Result<i64, AppError> {
    let guard = state.db.lock().map_err(|e| AppError::Lock(e.to_string()))?;
    let val = opening_qty * opening_rate;
    guard.conn.execute(
        "INSERT INTO stock_items (company_id, stock_group_id, unit_id, name, alias, sku, opening_qty, opening_rate, opening_value)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)",
        rusqlite::params![company_id, stock_group_id, unit_id, name.trim(), alias, sku, opening_qty, opening_rate, val],
    )?;
    Ok(guard.conn.last_insert_rowid())
}

#[tauri::command]
pub fn save_full_voucher(
    state: State<'_, AppState>,
    req: crate::accounting::FullVoucherInput,
) -> Result<SavedVoucherResult, AppError> {
    let mut guard = state.db.lock().map_err(|e| AppError::Lock(e.to_string()))?;
    crate::accounting::save_full_voucher(&mut guard.conn, None, &req)
}

#[tauri::command]
pub fn get_day_book(
    state: State<'_, AppState>,
    company_id: i64,
    fy_id: i64,
) -> Result<Vec<crate::accounting::DayBookRow>, AppError> {
    let guard = state.db.lock().map_err(|e| AppError::Lock(e.to_string()))?;
    crate::accounting::get_day_book(&guard.conn, company_id, fy_id)
}

#[tauri::command]
pub fn get_trial_balance(
    state: State<'_, AppState>,
    company_id: i64,
    fy_id: i64,
) -> Result<Vec<crate::accounting::TrialBalanceRow>, AppError> {
    let guard = state.db.lock().map_err(|e| AppError::Lock(e.to_string()))?;
    crate::accounting::get_trial_balance(&guard.conn, company_id, fy_id)
}

#[tauri::command]
pub fn get_stock_summary(
    state: State<'_, AppState>,
    company_id: i64,
    fy_id: i64,
) -> Result<Vec<crate::accounting::StockSummaryRow>, AppError> {
    let guard = state.db.lock().map_err(|e| AppError::Lock(e.to_string()))?;
    crate::accounting::get_stock_summary(&guard.conn, company_id, fy_id)
}
