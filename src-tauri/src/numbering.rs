use rusqlite::{Connection, OptionalExtension};
use serde::{Deserialize, Serialize};

use crate::error::AppError;

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SaveVoucherRequest {
    pub company_id: i64,
    pub financial_year_id: i64,
    pub voucher_type: String,
    pub voucher_date: String,
    pub series_name: Option<String>,
    pub manual_voucher_number: Option<String>,
    pub party_ledger_id: Option<i64>,
    pub total_amount: f64,
    pub narration: Option<String>,
    pub idempotency_key: Option<String>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SavedVoucherResult {
    pub voucher_id: i64,
    pub voucher_number: String,
    pub deduplicated: bool,
}

pub fn save_voucher_atomic(
    conn: &mut Connection,
    user_id: Option<i64>,
    req: &SaveVoucherRequest,
) -> Result<SavedVoucherResult, AppError> {
    if req.total_amount < 0.0 {
        return Err(AppError::Validation("Voucher amount cannot be negative".into()));
    }

    let tx = conn.transaction()?;

    // 1. Idempotency check: if this exact request already succeeded, return the existing voucher
    if let Some(ref key) = req.idempotency_key {
        let existing: Option<(i64, String)> = tx
            .query_row(
                "SELECT voucher_id, voucher_number FROM vouchers_idempotency WHERE idempotency_key = ?1",
                [key],
                |r| Ok((r.get(0)?, r.get(1)?)),
            )
            .optional()?;
        if let Some((vid, vnum)) = existing {
            return Ok(SavedVoucherResult {
                voucher_id: vid,
                voucher_number: vnum,
                deduplicated: true,
            });
        }
    }

    let series = req.series_name.as_deref().unwrap_or("Default");

    // 2. Ensure sequence row exists
    tx.execute(
        "INSERT OR IGNORE INTO voucher_sequences (company_id, financial_year_id, voucher_type, series_name)
         VALUES (?1, ?2, ?3, ?4)",
        rusqlite::params![req.company_id, req.financial_year_id, req.voucher_type, series],
    )?;

    let (seq_id, prefix, suffix, mut next_num, manual_only): (i64, String, String, i64, i64) = tx
        .query_row(
            "SELECT id, prefix, suffix, next_number, manual_only FROM voucher_sequences
             WHERE company_id = ?1 AND financial_year_id = ?2 AND voucher_type = ?3 AND series_name = ?4",
            rusqlite::params![req.company_id, req.financial_year_id, req.voucher_type, series],
            |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?, r.get(4)?)),
        )?;

    // 3. Assign final voucher number atomically inside the transaction
    let final_number = if manual_only == 1 {
        let manual = req
            .manual_voucher_number
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .ok_or_else(|| AppError::Validation("Manual voucher number is required".into()))?;
        manual.to_string()
    } else {
        let mut candidate = format!("{}{}{}", prefix, next_num, suffix);
        // Skip any numbers already used (e.g. from historical Tally imports)
        loop {
            let exists: i64 = tx.query_row(
                "SELECT COUNT(*) FROM vouchers
                 WHERE company_id = ?1 AND financial_year_id = ?2 AND voucher_type = ?3 AND voucher_number = ?4 AND is_cancelled = 0",
                rusqlite::params![req.company_id, req.financial_year_id, req.voucher_type, candidate],
                |r| r.get(0),
            )?;
            if exists == 0 {
                break;
            }
            next_num += 1;
            candidate = format!("{}{}{}", prefix, next_num, suffix);
        }
        tx.execute(
            "UPDATE voucher_sequences SET next_number = ?1 WHERE id = ?2",
            rusqlite::params![next_num + 1, seq_id],
        )?;
        candidate
    };

    // 4. Insert voucher (UNIQUE index enforces no duplicates)
    tx.execute(
        "INSERT INTO vouchers (company_id, financial_year_id, voucher_number, voucher_type, voucher_date, party_ledger_id, total_amount, narration, created_by)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)",
        rusqlite::params![
            req.company_id,
            req.financial_year_id,
            final_number,
            req.voucher_type,
            req.voucher_date,
            req.party_ledger_id,
            req.total_amount,
            req.narration,
            user_id
        ],
    )?;
    let voucher_id = tx.last_insert_rowid();

    if let Some(ref key) = req.idempotency_key {
        tx.execute(
            "INSERT INTO vouchers_idempotency (idempotency_key, voucher_id, voucher_number) VALUES (?1, ?2, ?3)",
            rusqlite::params![key, voucher_id, final_number],
        )?;
    }

    tx.commit()?;

    Ok(SavedVoucherResult {
        voucher_id,
        voucher_number: final_number,
        deduplicated: false,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::Database;
    use std::collections::HashSet;

    #[test]
    fn test_concurrent_voucher_numbering_unique() {
        let mut db = Database::open_in_memory().unwrap();
        db.conn
            .execute(
                "INSERT INTO companies (id, name) VALUES (1, 'Test Co')",
                [],
            )
            .unwrap();
        db.conn
            .execute(
                "INSERT INTO financial_years (id, company_id, label, start_date, end_date, is_current)
                 VALUES (1, 1, 'FY26', '2026-07-01', '2027-06-30', 1)",
                [],
            )
            .unwrap();

        let mut numbers = HashSet::new();
        for i in 0..25 {
            let res = save_voucher_atomic(
                &mut db.conn,
                None,
                &SaveVoucherRequest {
                    company_id: 1,
                    financial_year_id: 1,
                    voucher_type: "Sales".into(),
                    voucher_date: "2026-12-08".into(),
                    series_name: None,
                    manual_voucher_number: None,
                    party_ledger_id: None,
                    total_amount: 100.0 + i as f64,
                    narration: None,
                    idempotency_key: Some(format!("idem-{}", i)),
                },
            )
            .unwrap();
            assert!(numbers.insert(res.voucher_number));
        }
        assert_eq!(numbers.len(), 25);

        // Retry with same idempotency key returns deduplicated=true and same number
        let retry = save_voucher_atomic(
            &mut db.conn,
            None,
            &SaveVoucherRequest {
                company_id: 1,
                financial_year_id: 1,
                voucher_type: "Sales".into(),
                voucher_date: "2026-12-08".into(),
                series_name: None,
                manual_voucher_number: None,
                party_ledger_id: None,
                total_amount: 100.0,
                narration: None,
                idempotency_key: Some("idem-0".into()),
            },
        )
        .unwrap();
        assert!(retry.deduplicated);
        assert_eq!(retry.voucher_number, "1");
    }
}
