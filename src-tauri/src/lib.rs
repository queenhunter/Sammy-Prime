mod accounting;
mod auth;
mod commands;
mod db;
mod error;
mod excel_import;
mod host_server;
mod numbering;
mod tally_bridge;

use std::sync::{Arc, Mutex};
use tauri::Manager;

use commands::AppState;
use db::Database;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .setup(|app| {
            let app_data_dir = app
                .path()
                .app_data_dir()
                .expect("failed to resolve app data directory");
            let db_path = app_data_dir.join("sammy_prime.db");
            let backup_dir = app_data_dir.join("backups");

            let database = Database::open(&db_path).expect("failed to initialize SQLite database");

            app.manage(AppState {
                db: Arc::new(Mutex::new(database)),
                backup_dir,
                host_server: Mutex::new(None),
            });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::list_companies,
            commands::create_company,
            commands::list_financial_years,
            commands::get_dashboard_summary,
            commands::create_backup,
            commands::list_backups,
            commands::verify_db_integrity,
            commands::restore_backup,
            commands::get_app_settings,
            commands::update_app_setting,
            commands::list_import_history,
            commands::get_tally_readiness,
            commands::scan_tally_backups,
            commands::test_tally_xml_connection,
            commands::preview_tally_import,
            commands::import_tally_data,
            commands::get_host_status,
            commands::start_host_mode,
            commands::stop_host_mode,
            commands::test_client_connection,
            commands::check_super_admin_exists,
            commands::setup_super_admin,
            commands::login_local,
            commands::list_users,
            commands::create_user,
            commands::toggle_user_active,
            commands::list_roles,
            commands::list_audit_logs,
            commands::create_voucher,
            commands::import_excel_data,
            commands::search_ledgers,
            commands::search_stock_items,
            commands::list_groups,
            commands::create_group,
            commands::create_ledger,
            commands::list_units,
            commands::create_unit,
            commands::list_stock_groups,
            commands::create_stock_group,
            commands::create_stock_item,
            commands::save_full_voucher,
            commands::get_day_book,
            commands::get_trial_balance,
            commands::get_stock_summary,
        ])
        .run(tauri::generate_context!())
        .expect("error while running Sammy Prime");
}
