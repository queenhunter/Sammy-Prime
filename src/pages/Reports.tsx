import React, { useEffect, useState } from "react";
import { api } from "../api";
import type { Company, DayBookRow, FinancialYear, StockSummaryRow, TrialBalanceRow } from "../types";

interface ReportsProps {
  company: Company | null;
  fy: FinancialYear | null;
  initialTab?: "daybook" | "trial" | "stock" | "pl" | "bs";
}

export const Reports: React.FC<ReportsProps> = ({ company, fy, initialTab = "daybook" }) => {
  const [tab, setTab] = useState<"daybook" | "trial" | "stock" | "pl" | "bs">(initialTab);
  const [dayBook, setDayBook] = useState<DayBookRow[]>([]);
  const [trial, setTrial] = useState<TrialBalanceRow[]>([]);
  const [stock, setStock] = useState<StockSummaryRow[]>([]);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    if (!company || !fy) return;
    api.getDayBook(company.id, fy.id).then(setDayBook).catch(() => {});
    api.getTrialBalance(company.id, fy.id).then(setTrial).catch(() => {});
    api.getStockSummary(company.id, fy.id).then(setStock).catch(() => {});
  }, [company, fy]);

  if (!company || !fy) {
    return (
      <div className="card">
        <div className="empty-state">
          <div className="empty-state-title">No Active Company</div>
          <div className="empty-state-desc">Select a company to view financial reports.</div>
        </div>
      </div>
    );
  }

  const income = trial.filter((r) => r.nature === "Income");
  const expenses = trial.filter((r) => r.nature === "Expenses");
  const totalIncome = income.reduce((s, r) => s + (r.closingType === "Cr" ? r.closingBalance : -r.closingBalance), 0);
  const totalExpenses = expenses.reduce((s, r) => s + (r.closingType === "Dr" ? r.closingBalance : -r.closingBalance), 0);
  const netProfit = totalIncome - totalExpenses;

  const assets = trial.filter((r) => r.nature === "Assets");
  const liabilities = trial.filter((r) => r.nature === "Liabilities");

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
      <div className="card" style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
        {[
          { id: "daybook", label: "Day Book" },
          { id: "trial", label: "Trial Balance" },
          { id: "stock", label: "Stock Summary" },
          { id: "pl", label: "Profit & Loss" },
          { id: "bs", label: "Balance Sheet" },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            className={`btn ${tab === t.id ? "btn-gold" : "btn-outline"}`}
            onClick={() => setTab(t.id as typeof tab)}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === "daybook" && (
        <div className="card">
          <div className="table-wrap">
            <table>
              <thead>
                <tr><th>Date</th><th>Voucher No</th><th>Type</th><th>Party</th><th>Narration</th><th style={{ textAlign: "right" }}>Amount</th></tr>
              </thead>
              <tbody>
                {dayBook.map((r) => (
                  <tr key={r.id}>
                    <td className="tabular-nums">{r.voucherDate}</td>
                    <td className="tabular-nums">{r.voucherNumber}</td>
                    <td><span className="badge badge-gold">{r.voucherType}</span></td>
                    <td>{r.partyName ?? "—"}</td>
                    <td>{r.narration ?? "—"}</td>
                    <td className="tabular-nums" style={{ textAlign: "right" }}>{r.totalAmount.toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === "trial" && (
        <div className="card">
          <div className="table-wrap">
            <table>
              <thead>
                <tr><th>Ledger</th><th>Group</th><th style={{ textAlign: "right" }}>Debit</th><th style={{ textAlign: "right" }}>Credit</th><th style={{ textAlign: "right" }}>Closing</th></tr>
              </thead>
              <tbody>
                {trial.map((r) => (
                  <tr key={r.ledgerId}>
                    <td>{r.ledgerName}</td>
                    <td><span className="badge badge-muted">{r.groupName}</span></td>
                    <td className="tabular-nums" style={{ textAlign: "right" }}>{r.debitTotal.toFixed(2)}</td>
                    <td className="tabular-nums" style={{ textAlign: "right" }}>{r.creditTotal.toFixed(2)}</td>
                    <td className="tabular-nums" style={{ textAlign: "right", color: "var(--gold-light)" }}>
                      {r.closingBalance.toFixed(2)} {r.closingType}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === "stock" && (
        <div className="card">
          <div className="table-wrap">
            <table>
              <thead>
                <tr><th>Stock Item</th><th>Unit</th><th style={{ textAlign: "right" }}>Opening</th><th style={{ textAlign: "right" }}>In</th><th style={{ textAlign: "right" }}>Out</th><th style={{ textAlign: "right" }}>Closing Qty</th><th style={{ textAlign: "right" }}>Closing Value</th></tr>
              </thead>
              <tbody>
                {stock.map((s) => (
                  <tr key={s.stockItemId}>
                    <td>{s.name}</td>
                    <td>{s.unitSymbol}</td>
                    <td className="tabular-nums" style={{ textAlign: "right" }}>{s.openingQty}</td>
                    <td className="tabular-nums" style={{ textAlign: "right" }}>{s.inQty}</td>
                    <td className="tabular-nums" style={{ textAlign: "right" }}>{s.outQty}</td>
                    <td className="tabular-nums" style={{ textAlign: "right", color: "var(--gold-light)" }}>{s.closingQty}</td>
                    <td className="tabular-nums" style={{ textAlign: "right" }}>{s.closingValue.toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === "pl" && (
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "16px" }}>
          <div className="card">
            <strong style={{ display: "block", marginBottom: "10px" }}>Expenses</strong>
            {expenses.map((e) => (
              <div key={e.ledgerId} style={{ display: "flex", justifyContent: "space-between", fontSize: "13px", padding: "4px 0" }}>
                <span>{e.ledgerName}</span>
                <span className="tabular-nums">{e.closingBalance.toFixed(2)}</span>
              </div>
            ))}
            <div style={{ borderTop: "1px solid var(--border-subtle)", marginTop: "10px", paddingTop: "8px", display: "flex", justifyContent: "space-between", fontWeight: 700 }}>
              <span>Net Profit / (Loss)</span>
              <span className="tabular-nums" style={{ color: netProfit >= 0 ? "var(--success)" : "var(--danger)" }}>{netProfit.toFixed(2)}</span>
            </div>
          </div>
          <div className="card">
            <strong style={{ display: "block", marginBottom: "10px" }}>Income</strong>
            {income.map((i) => (
              <div key={i.ledgerId} style={{ display: "flex", justifyContent: "space-between", fontSize: "13px", padding: "4px 0" }}>
                <span>{i.ledgerName}</span>
                <span className="tabular-nums">{i.closingBalance.toFixed(2)}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === "bs" && (
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "16px" }}>
          <div className="card">
            <strong style={{ display: "block", marginBottom: "10px" }}>Liabilities</strong>
            {liabilities.map((l) => (
              <div key={l.ledgerId} style={{ display: "flex", justifyContent: "space-between", fontSize: "13px", padding: "4px 0" }}>
                <span>{l.ledgerName}</span>
                <span className="tabular-nums">{l.closingBalance.toFixed(2)} {l.closingType}</span>
              </div>
            ))}
          </div>
          <div className="card">
            <strong style={{ display: "block", marginBottom: "10px" }}>Assets</strong>
            {assets.map((a) => (
              <div key={a.ledgerId} style={{ display: "flex", justifyContent: "space-between", fontSize: "13px", padding: "4px 0" }}>
                <span>{a.ledgerName}</span>
                <span className="tabular-nums">{a.closingBalance.toFixed(2)} {a.closingType}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
