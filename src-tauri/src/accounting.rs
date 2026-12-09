use rusqlite::Connection;
use serde::{Deserialize, Serialize};

use crate::error::AppError;
use crate::numbering::{save_voucher_atomic, SaveVoucherRequest, SavedVoucherResult};

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GroupRecord {
    pub id: i64,
    pub name: String,
    pub nature: String,
    pub is_primary: bool,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LedgerRecord {
    pub id: i64,
    pub group_id: i64,
    pub group_name: String,
    pub name: String,
    pub alias: Option<String>,
    pub opening_balance: f64,
    pub opening_balance_type: String,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UnitRecord {
    pub id: i64,
    pub symbol: String,
    pub formal_name: Option<String>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct StockGroupRecord {
    pub id: i64,
    pub name: String,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct StockItemRecord {
    pub id: i64,
    pub stock_group_id: Option<i64>,
    pub unit_id: Option<i64>,
    pub unit_symbol: Option<String>,
    pub name: String,
    pub alias: Option<String>,
    pub sku: Option<String>,
    pub opening_qty: f64,
    pub opening_rate: f64,
    pub opening_value: f64,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct VoucherEntryInput {
    pub ledger_id: i64,
    pub entry_type: String, // "Dr" | "Cr"
    pub amount: f64,
    pub narration: Option<String>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct InventoryEntryInput {
    pub stock_item_id: i64,
    pub quantity: f64,
    pub rate: f64,
    pub amount: f64,
    pub movement_type: String, // "In" | "Out"
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FullVoucherInput {
    pub company_id: i64,
    pub financial_year_id: i64,
    pub voucher_type: String,
    pub voucher_date: String,
    pub party_ledger_id: Option<i64>,
    pub narration: Option<String>,
    pub idempotency_key: Option<String>,
    pub entries: Vec<VoucherEntryInput>,
    pub inventory_entries: Vec<InventoryEntryInput>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DayBookRow {
    pub id: i64,
    pub voucher_number: String,
    pub voucher_type: String,
    pub voucher_date: String,
    pub party_name: Option<String>,
    pub narration: Option<String>,
    pub total_amount: f64,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TrialBalanceRow {
    pub ledger_id: i64,
    pub ledger_name: String,
    pub group_name: String,
    pub nature: String,
    pub debit_total: f64,
    pub credit_total: f64,
    pub closing_balance: f64,
    pub closing_type: String,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct StockSummaryRow {
    pub stock_item_id: i64,
    pub name: String,
    pub unit_symbol: String,
    pub opening_qty: f64,
    pub in_qty: f64,
    pub out_qty: f64,
    pub closing_qty: f64,
    pub closing_value: f64,
}

pub fn search_ledgers(
    conn: &Connection,
    company_id: i64,
    query: &str,
) -> Result<Vec<LedgerRecord>, AppError> {
    let pattern = format!("%{}%", query.trim());
    let mut stmt = conn.prepare(
        "SELECT l.id, l.group_id, g.name, l.name, l.alias, l.opening_balance, l.opening_balance_type
         FROM ledgers l
         JOIN groups g ON g.id = l.group_id
         WHERE l.company_id = ?1 AND l.is_active = 1
           AND (l.name LIKE ?2 OR COALESCE(l.alias, '') LIKE ?2 OR COALESCE(l.tax_no, '') LIKE ?2)
         ORDER BY l.name ASC LIMIT 50",
    )?;
    let rows = stmt.query_map(rusqlite::params![company_id, pattern], |r| {
        Ok(LedgerRecord {
            id: r.get(0)?,
            group_id: r.get(1)?,
            group_name: r.get(2)?,
            name: r.get(3)?,
            alias: r.get(4)?,
            opening_balance: r.get(5)?,
            opening_balance_type: r.get(6)?,
        })
    })?;
    Ok(rows.collect::<Result<Vec<_>, _>>()?)
}

pub fn search_stock_items(
    conn: &Connection,
    company_id: i64,
    query: &str,
) -> Result<Vec<StockItemRecord>, AppError> {
    let pattern = format!("%{}%", query.trim());
    let mut stmt = conn.prepare(
        "SELECT s.id, s.stock_group_id, s.unit_id, u.symbol, s.name, s.alias, s.sku, s.opening_qty, s.opening_rate, s.opening_value
         FROM stock_items s
         LEFT JOIN units u ON u.id = s.unit_id
         WHERE s.company_id = ?1 AND s.is_active = 1
           AND (s.name LIKE ?2 OR COALESCE(s.alias, '') LIKE ?2 OR COALESCE(s.sku, '') LIKE ?2)
         ORDER BY s.name ASC LIMIT 50",
    )?;
    let rows = stmt.query_map(rusqlite::params![company_id, pattern], |r| {
        Ok(StockItemRecord {
            id: r.get(0)?,
            stock_group_id: r.get(1)?,
            unit_id: r.get(2)?,
            unit_symbol: r.get(3)?,
            name: r.get(4)?,
            alias: r.get(5)?,
            sku: r.get(6)?,
            opening_qty: r.get(7)?,
            opening_rate: r.get(8)?,
            opening_value: r.get(9)?,
        })
    })?;
    Ok(rows.collect::<Result<Vec<_>, _>>()?)
}

pub fn save_full_voucher(
    conn: &mut Connection,
    user_id: Option<i64>,
    req: &FullVoucherInput,
) -> Result<SavedVoucherResult, AppError> {
    if req.entries.is_empty() {
        return Err(AppError::Validation("At least one accounting entry is required".into()));
    }
    let total_dr: f64 = req
        .entries
        .iter()
        .filter(|e| e.entry_type == "Dr")
        .map(|e| e.amount)
        .sum();
    let total_cr: f64 = req
        .entries
        .iter()
        .filter(|e| e.entry_type == "Cr")
        .map(|e| e.amount)
        .sum();

    if (total_dr - total_cr).abs() > 0.01 {
        return Err(AppError::Validation(format!(
            "Double-entry mismatch: Debit ({:.2}) must equal Credit ({:.2})",
            total_dr, total_cr
        )));
    }

    let saved = save_voucher_atomic(
        conn,
        user_id,
        &SaveVoucherRequest {
            company_id: req.company_id,
            financial_year_id: req.financial_year_id,
            voucher_type: req.voucher_type.clone(),
            voucher_date: req.voucher_date.clone(),
            series_name: None,
            manual_voucher_number: None,
            party_ledger_id: req.party_ledger_id,
            total_amount: total_dr,
            narration: req.narration.clone(),
            idempotency_key: req.idempotency_key.clone(),
        },
    )?;

    if !saved.deduplicated {
        let tx = conn.transaction()?;
        for e in &req.entries {
            tx.execute(
                "INSERT INTO voucher_entries (voucher_id, ledger_id, entry_type, amount, narration)
                 VALUES (?1, ?2, ?3, ?4, ?5)",
                rusqlite::params![saved.voucher_id, e.ledger_id, e.entry_type, e.amount, e.narration],
            )?;
        }
        for inv in &req.inventory_entries {
            tx.execute(
                "INSERT INTO inventory_entries (voucher_id, stock_item_id, quantity, rate, amount, movement_type)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
                rusqlite::params![
                    saved.voucher_id,
                    inv.stock_item_id,
                    inv.quantity,
                    inv.rate,
                    inv.amount,
                    inv.movement_type
                ],
            )?;
        }
        tx.commit()?;
    }

    Ok(saved)
}

pub fn get_day_book(
    conn: &Connection,
    company_id: i64,
    fy_id: i64,
) -> Result<Vec<DayBookRow>, AppError> {
    let mut stmt = conn.prepare(
        "SELECT v.id, v.voucher_number, v.voucher_type, v.voucher_date, l.name, v.narration, v.total_amount
         FROM vouchers v
         LEFT JOIN ledgers l ON l.id = v.party_ledger_id
         WHERE v.company_id = ?1 AND v.financial_year_id = ?2 AND v.is_cancelled = 0
         ORDER BY v.voucher_date DESC, v.id DESC LIMIT 200",
    )?;
    let rows = stmt.query_map(rusqlite::params![company_id, fy_id], |r| {
        Ok(DayBookRow {
            id: r.get(0)?,
            voucher_number: r.get(1)?,
            voucher_type: r.get(2)?,
            voucher_date: r.get(3)?,
            party_name: r.get(4)?,
            narration: r.get(5)?,
            total_amount: r.get(6)?,
        })
    })?;
    Ok(rows.collect::<Result<Vec<_>, _>>()?)
}

pub fn get_trial_balance(
    conn: &Connection,
    company_id: i64,
    fy_id: i64,
) -> Result<Vec<TrialBalanceRow>, AppError> {
    let mut stmt = conn.prepare(
        "SELECT l.id, l.name, g.name, g.nature, l.opening_balance, l.opening_balance_type,
                COALESCE(SUM(CASE WHEN ve.entry_type = 'Dr' AND v.id IS NOT NULL THEN ve.amount ELSE 0 END), 0.0) as dr_sum,
                COALESCE(SUM(CASE WHEN ve.entry_type = 'Cr' AND v.id IS NOT NULL THEN ve.amount ELSE 0 END), 0.0) as cr_sum
         FROM ledgers l
         JOIN groups g ON g.id = l.group_id
         LEFT JOIN voucher_entries ve ON ve.ledger_id = l.id
         LEFT JOIN vouchers v ON v.id = ve.voucher_id AND v.financial_year_id = ?2 AND v.is_cancelled = 0
         WHERE l.company_id = ?1 AND l.is_active = 1
         GROUP BY l.id
         ORDER BY g.nature, l.name",
    )?;
    let rows = stmt.query_map(rusqlite::params![company_id, fy_id], |r| {
        let ob: f64 = r.get(4)?;
        let ob_type: String = r.get(5)?;
        let dr: f64 = r.get(6)?;
        let cr: f64 = r.get(7)?;
        let net_ob = if ob_type == "Cr" { -ob } else { ob };
        let net = net_ob + dr - cr;
        Ok(TrialBalanceRow {
            ledger_id: r.get(0)?,
            ledger_name: r.get(1)?,
            group_name: r.get(2)?,
            nature: r.get(3)?,
            debit_total: dr,
            credit_total: cr,
            closing_balance: net.abs(),
            closing_type: if net >= 0.0 { "Dr".into() } else { "Cr".into() },
        })
    })?;
    Ok(rows.collect::<Result<Vec<_>, _>>()?)
}

pub fn get_stock_summary(
    conn: &Connection,
    company_id: i64,
    fy_id: i64,
) -> Result<Vec<StockSummaryRow>, AppError> {
    let mut stmt = conn.prepare(
        "SELECT s.id, s.name, COALESCE(u.symbol, 'Pcs'), s.opening_qty, s.opening_rate,
                COALESCE(SUM(CASE WHEN ie.movement_type = 'In' AND v.id IS NOT NULL THEN ie.quantity ELSE 0 END), 0.0) as in_qty,
                COALESCE(SUM(CASE WHEN ie.movement_type = 'Out' AND v.id IS NOT NULL THEN ie.quantity ELSE 0 END), 0.0) as out_qty
         FROM stock_items s
         LEFT JOIN units u ON u.id = s.unit_id
         LEFT JOIN inventory_entries ie ON ie.stock_item_id = s.id
         LEFT JOIN vouchers v ON v.id = ie.voucher_id AND v.financial_year_id = ?2 AND v.is_cancelled = 0
         WHERE s.company_id = ?1 AND s.is_active = 1
         GROUP BY s.id
         ORDER BY s.name",
    )?;
    let rows = stmt.query_map(rusqlite::params![company_id, fy_id], |r| {
        let oq: f64 = r.get(3)?;
        let rate: f64 = r.get(4)?;
        let iq: f64 = r.get(5)?;
        let outq: f64 = r.get(6)?;
        let cq = oq + iq - outq;
        Ok(StockSummaryRow {
            stock_item_id: r.get(0)?,
            name: r.get(1)?,
            unit_symbol: r.get(2)?,
            opening_qty: oq,
            in_qty: iq,
            out_qty: outq,
            closing_qty: cq,
            closing_value: cq * rate,
        })
    })?;
    Ok(rows.collect::<Result<Vec<_>, _>>()?)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::Database;

    #[test]
    fn test_double_entry_and_stock_search() {
        let mut db = Database::open_in_memory().unwrap();
        db.conn.execute("INSERT INTO companies (id, name) VALUES (1, 'Test Co')", []).unwrap();
        db.conn.execute("INSERT INTO financial_years (id, company_id, label, start_date, end_date, is_current) VALUES (1, 1, 'FY26', '2026-07-01', '2027-06-30', 1)", []).unwrap();
        db.conn.execute("INSERT INTO groups (id, company_id, name, nature) VALUES (1, 1, 'Cash', 'Assets'), (2, 1, 'Sales', 'Income')", []).unwrap();
        db.conn.execute("INSERT INTO ledgers (id, company_id, group_id, name) VALUES (1, 1, 1, 'Cash A/C'), (2, 1, 2, 'Sales A/C')", []).unwrap();
        db.conn.execute("INSERT INTO stock_items (id, company_id, name, sku, opening_qty, opening_rate) VALUES (1, 1, 'Detergent Powder', 'DET-01', 100.0, 50.0)", []).unwrap();

        let found = search_stock_items(&db.conn, 1, "DET").unwrap();
        assert_eq!(found.len(), 1);
        assert_eq!(found[0].name, "Detergent Powder");

        // Unbalanced voucher must fail
        let bad = save_full_voucher(
            &mut db.conn,
            None,
            &FullVoucherInput {
                company_id: 1,
                financial_year_id: 1,
                voucher_type: "Sales".into(),
                voucher_date: "2026-12-09".into(),
                party_ledger_id: Some(1),
                narration: None,
                idempotency_key: None,
                entries: vec![VoucherEntryInput { ledger_id: 1, entry_type: "Dr".into(), amount: 500.0, narration: None }],
                inventory_entries: vec![],
            },
        );
        assert!(bad.is_err());

        // Balanced voucher succeeds and updates Stock Summary
        let ok = save_full_voucher(
            &mut db.conn,
            None,
            &FullVoucherInput {
                company_id: 1,
                financial_year_id: 1,
                voucher_type: "Sales".into(),
                voucher_date: "2026-12-09".into(),
                party_ledger_id: Some(1),
                narration: Some("Cash sale".into()),
                idempotency_key: None,
                entries: vec![
                    VoucherEntryInput { ledger_id: 1, entry_type: "Dr".into(), amount: 500.0, narration: None },
                    VoucherEntryInput { ledger_id: 2, entry_type: "Cr".into(), amount: 500.0, narration: None },
                ],
                inventory_entries: vec![InventoryEntryInput {
                    stock_item_id: 1,
                    quantity: 10.0,
                    rate: 50.0,
                    amount: 500.0,
                    movement_type: "Out".into(),
                }],
            },
        )
        .unwrap();
        assert_eq!(ok.voucher_number, "1");

        let stock = get_stock_summary(&db.conn, 1, 1).unwrap();
        assert_eq!(stock[0].closing_qty, 90.0);
    }
}
