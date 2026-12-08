use rusqlite::Connection;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;

use crate::error::AppError;

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ExcelImportRequest {
    pub company_id: i64,
    pub financial_year_id: Option<i64>,
    pub category: String,
    pub file_name: String,
    pub rows: Vec<HashMap<String, String>>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ExcelImportResult {
    pub category: String,
    pub file_name: String,
    pub total_rows: usize,
    pub imported_count: usize,
    pub skipped_count: usize,
    pub failed_count: usize,
    pub errors: Vec<String>,
}

pub fn execute_excel_import(
    conn: &mut Connection,
    req: &ExcelImportRequest,
) -> Result<ExcelImportResult, AppError> {
    let total_rows = req.rows.len();
    let mut imported_count = 0usize;
    let mut skipped_count = 0usize;
    let mut failed_count = 0usize;
    let mut errors = Vec::new();

    let tx = conn.transaction()?;

    for (idx, row) in req.rows.iter().enumerate() {
        let row_num = idx + 2; // 1-based + header
        let res: Result<bool, String> = match req.category.as_str() {
            "Groups" => {
                let name = row.get("name").map(|s| s.trim()).unwrap_or("");
                let nature = row.get("nature").map(|s| s.trim()).unwrap_or("Assets");
                if name.is_empty() {
                    Err(format!("Row {}: Group name is required", row_num))
                } else {
                    let valid_nature = match nature {
                        "Assets" | "Liabilities" | "Income" | "Expenses" => nature,
                        _ => "Assets",
                    };
                    let changed = tx
                        .execute(
                            "INSERT OR IGNORE INTO groups (company_id, name, nature) VALUES (?1, ?2, ?3)",
                            rusqlite::params![req.company_id, name, valid_nature],
                        )
                        .map_err(|e| format!("Row {}: {}", row_num, e))?;
                    Ok(changed > 0)
                }
            }
            "Ledgers" | "Customers & Suppliers" | "Opening Balances" => {
                let name = row.get("name").map(|s| s.trim()).unwrap_or("");
                let group_name = row.get("group").map(|s| s.trim()).unwrap_or("Primary");
                let opening: f64 = row
                    .get("opening_balance")
                    .and_then(|s| s.trim().parse().ok())
                    .unwrap_or(0.0);
                let ob_type = row
                    .get("balance_type")
                    .map(|s| if s.trim().eq_ignore_ascii_case("Cr") { "Cr" } else { "Dr" })
                    .unwrap_or("Dr");
                if name.is_empty() {
                    Err(format!("Row {}: Ledger name is required", row_num))
                } else {
                    tx.execute(
                        "INSERT OR IGNORE INTO groups (company_id, name, nature, is_primary) VALUES (?1, ?2, 'Assets', 1)",
                        rusqlite::params![req.company_id, group_name],
                    )
                    .map_err(|e| format!("Row {}: {}", row_num, e))?;
                    let gid: i64 = tx
                        .query_row(
                            "SELECT id FROM groups WHERE company_id = ?1 AND name = ?2",
                            rusqlite::params![req.company_id, group_name],
                            |r| r.get(0),
                        )
                        .map_err(|e| format!("Row {}: {}", row_num, e))?;
                    let changed = tx
                        .execute(
                            "INSERT OR IGNORE INTO ledgers (company_id, group_id, name, opening_balance, opening_balance_type)
                             VALUES (?1, ?2, ?3, ?4, ?5)",
                            rusqlite::params![req.company_id, gid, name, opening, ob_type],
                        )
                        .map_err(|e| format!("Row {}: {}", row_num, e))?;
                    Ok(changed > 0)
                }
            }
            "Units" => {
                let symbol = row.get("symbol").map(|s| s.trim()).unwrap_or("");
                let formal = row.get("formal_name").map(|s| s.trim()).unwrap_or("");
                if symbol.is_empty() {
                    Err(format!("Row {}: Unit symbol is required", row_num))
                } else {
                    let changed = tx
                        .execute(
                            "INSERT OR IGNORE INTO units (company_id, symbol, formal_name) VALUES (?1, ?2, ?3)",
                            rusqlite::params![req.company_id, symbol, formal],
                        )
                        .map_err(|e| format!("Row {}: {}", row_num, e))?;
                    Ok(changed > 0)
                }
            }
            "Stock Groups" => {
                let name = row.get("name").map(|s| s.trim()).unwrap_or("");
                if name.is_empty() {
                    Err(format!("Row {}: Stock group name is required", row_num))
                } else {
                    let changed = tx
                        .execute(
                            "INSERT OR IGNORE INTO stock_groups (company_id, name) VALUES (?1, ?2)",
                            rusqlite::params![req.company_id, name],
                        )
                        .map_err(|e| format!("Row {}: {}", row_num, e))?;
                    Ok(changed > 0)
                }
            }
            "Stock Items" => {
                let name = row.get("name").map(|s| s.trim()).unwrap_or("");
                let opening_qty: f64 = row
                    .get("opening_qty")
                    .and_then(|s| s.trim().parse().ok())
                    .unwrap_or(0.0);
                let opening_rate: f64 = row
                    .get("opening_rate")
                    .and_then(|s| s.trim().parse().ok())
                    .unwrap_or(0.0);
                if name.is_empty() {
                    Err(format!("Row {}: Stock item name is required", row_num))
                } else {
                    let changed = tx
                        .execute(
                            "INSERT OR IGNORE INTO stock_items (company_id, name, opening_qty, opening_rate, opening_value)
                             VALUES (?1, ?2, ?3, ?4, ?5)",
                            rusqlite::params![req.company_id, name, opening_qty, opening_rate, opening_qty * opening_rate],
                        )
                        .map_err(|e| format!("Row {}: {}", row_num, e))?;
                    Ok(changed > 0)
                }
            }
            "Sales Vouchers" | "Purchase Vouchers" | "Payment Vouchers" | "Receipt Vouchers"
            | "Contra Vouchers" | "Journal Vouchers" => {
                let fy_id = req
                    .financial_year_id
                    .ok_or_else(|| "Financial year is required for voucher import".to_string())
                    .map_err(|e| format!("Row {}: {}", row_num, e))?;
                let vnum = row.get("voucher_number").map(|s| s.trim()).unwrap_or("");
                let vdate = row.get("voucher_date").map(|s| s.trim()).unwrap_or("");
                let amount: f64 = row
                    .get("amount")
                    .and_then(|s| s.trim().parse().ok())
                    .unwrap_or(-1.0);
                let vtype = req.category.trim_end_matches(" Vouchers");
                if vnum.is_empty() || vdate.is_empty() || amount < 0.0 {
                    Err(format!(
                        "Row {}: voucher_number, voucher_date, and non-negative amount are required",
                        row_num
                    ))
                } else {
                    let changed = tx
                        .execute(
                            "INSERT OR IGNORE INTO vouchers (company_id, financial_year_id, voucher_number, voucher_type, voucher_date, total_amount, narration)
                             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
                            rusqlite::params![
                                req.company_id,
                                fy_id,
                                vnum,
                                vtype,
                                vdate,
                                amount,
                                row.get("narration").map(|s| s.as_str()).unwrap_or("")
                            ],
                        )
                        .map_err(|e| format!("Row {}: {}", row_num, e))?;
                    Ok(changed > 0)
                }
            }
            _ => Err(format!("Unsupported import category: {}", req.category)),
        };

        match res {
            Ok(true) => imported_count += 1,
            Ok(false) => skipped_count += 1,
            Err(e) => {
                failed_count += 1;
                if errors.len() < 25 {
                    errors.push(e);
                }
            }
        }
    }

    tx.execute(
        "INSERT INTO import_history (company_id, source_type, source_label, status, records_processed, records_failed, completed_at)
         VALUES (?1, 'Manual', ?2, 'Completed', ?3, ?4, datetime('now'))",
        rusqlite::params![
            req.company_id,
            format!("Excel ({}) - {}", req.category, req.file_name),
            imported_count as i64,
            failed_count as i64
        ],
    )?;

    tx.commit()?;

    Ok(ExcelImportResult {
        category: req.category.clone(),
        file_name: req.file_name.clone(),
        total_rows,
        imported_count,
        skipped_count,
        failed_count,
        errors,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::Database;

    #[test]
    fn test_excel_import_ledgers_and_duplicates() {
        let mut db = Database::open_in_memory().unwrap();
        db.conn
            .execute("INSERT INTO companies (id, name) VALUES (1, 'Sample Co')", [])
            .unwrap();

        let mut row1 = HashMap::new();
        row1.insert("name".into(), "Cash In Hand".into());
        row1.insert("group".into(), "Cash-in-Hand".into());
        row1.insert("opening_balance".into(), "5000".into());

        let mut row2 = HashMap::new();
        row2.insert("name".into(), "".into()); // invalid

        let req = ExcelImportRequest {
            company_id: 1,
            financial_year_id: None,
            category: "Ledgers".into(),
            file_name: "ledgers.xlsx".into(),
            rows: vec![row1.clone(), row1, row2],
        };

        let res = execute_excel_import(&mut db.conn, &req).unwrap();
        assert_eq!(res.imported_count, 1);
        assert_eq!(res.skipped_count, 1);
        assert_eq!(res.failed_count, 1);
    }
}
