import React, { useState } from "react";
import * as XLSX from "xlsx";
import { FileSpreadsheet, Download, Upload, CheckCircle2, AlertTriangle } from "lucide-react";
import { api } from "../api";
import type { ImportHistoryRecord } from "../types";

interface ImportDataProps {
  companyId: number | null;
  financialYearId: number | null;
  importHistory: ImportHistoryRecord[];
  onImported: () => Promise<void>;
}

const CATEGORIES: Record<
  string,
  { sheet: string; required: string[]; optional: string[]; sample: Record<string, string>[] }
> = {
  Groups: {
    sheet: "Groups",
    required: ["name", "nature"],
    optional: [],
    sample: [
      { name: "Local Debtors", nature: "Assets" },
      { name: "Office Expenses", nature: "Expenses" },
    ],
  },
  Ledgers: {
    sheet: "Ledgers",
    required: ["name", "group"],
    optional: ["opening_balance", "balance_type"],
    sample: [
      { name: "Main Cash Account", group: "Cash-in-Hand", opening_balance: "25000", balance_type: "Dr" },
      { name: "Apex Suppliers Ltd", group: "Sundry Creditors", opening_balance: "12000", balance_type: "Cr" },
    ],
  },
  "Customers & Suppliers": {
    sheet: "Parties",
    required: ["name", "group"],
    optional: ["opening_balance", "balance_type"],
    sample: [
      { name: "Beacon Retail Store", group: "Sundry Debtors", opening_balance: "15000", balance_type: "Dr" },
      { name: "Metro Wholesale Co", group: "Sundry Creditors", opening_balance: "8500", balance_type: "Cr" },
    ],
  },
  Units: {
    sheet: "Units",
    required: ["symbol"],
    optional: ["formal_name"],
    sample: [
      { symbol: "Pcs", formal_name: "Pieces" },
      { symbol: "Kg", formal_name: "Kilograms" },
    ],
  },
  "Stock Groups": {
    sheet: "StockGroups",
    required: ["name"],
    optional: [],
    sample: [{ name: "Electronics" }, { name: "Office Supplies" }],
  },
  "Stock Items": {
    sheet: "StockItems",
    required: ["name"],
    optional: ["opening_qty", "opening_rate"],
    sample: [
      { name: "Wireless Mouse", opening_qty: "50", opening_rate: "450" },
      { name: "A4 Paper Ream", opening_qty: "120", opening_rate: "320" },
    ],
  },
  "Opening Balances": {
    sheet: "OpeningBalances",
    required: ["name", "group", "opening_balance"],
    optional: ["balance_type"],
    sample: [
      { name: "City Bank Current A/C", group: "Bank Accounts", opening_balance: "100000", balance_type: "Dr" },
    ],
  },
  "Sales Vouchers": {
    sheet: "SalesVouchers",
    required: ["voucher_number", "voucher_date", "amount"],
    optional: ["narration"],
    sample: [
      { voucher_number: "SAL-001", voucher_date: "2026-12-01", amount: "15000", narration: "Cash sales invoice" },
    ],
  },
  "Purchase Vouchers": {
    sheet: "PurchaseVouchers",
    required: ["voucher_number", "voucher_date", "amount"],
    optional: ["narration"],
    sample: [
      { voucher_number: "PUR-001", voucher_date: "2026-12-02", amount: "9500", narration: "Stock purchase bill" },
    ],
  },
  "Payment Vouchers": {
    sheet: "PaymentVouchers",
    required: ["voucher_number", "voucher_date", "amount"],
    optional: ["narration"],
    sample: [
      { voucher_number: "PAY-001", voucher_date: "2026-12-03", amount: "4000", narration: "Supplier payment" },
    ],
  },
  "Receipt Vouchers": {
    sheet: "ReceiptVouchers",
    required: ["voucher_number", "voucher_date", "amount"],
    optional: ["narration"],
    sample: [
      { voucher_number: "REC-001", voucher_date: "2026-12-04", amount: "7500", narration: "Customer receipt" },
    ],
  },
  "Contra Vouchers": {
    sheet: "ContraVouchers",
    required: ["voucher_number", "voucher_date", "amount"],
    optional: ["narration"],
    sample: [
      { voucher_number: "CON-001", voucher_date: "2026-12-05", amount: "20000", narration: "Cash deposited to bank" },
    ],
  },
  "Journal Vouchers": {
    sheet: "JournalVouchers",
    required: ["voucher_number", "voucher_date", "amount"],
    optional: ["narration"],
    sample: [
      { voucher_number: "JRN-001", voucher_date: "2026-12-06", amount: "1200", narration: "Adjustment entry" },
    ],
  },
};

export const ImportData: React.FC<ImportDataProps> = ({
  companyId,
  financialYearId,
  importHistory,
  onImported,
}) => {
  const [category, setCategory] = useState<string>("Ledgers");
  const [fileName, setFileName] = useState<string>("");
  const [rows, setRows] = useState<Record<string, string>[]>([]);
  const [busy, setBusy] = useState(false);
  const [resultMsg, setResultMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const spec = CATEGORIES[category];

  const handleDownloadSample = () => {
    const ws = XLSX.utils.json_to_sheet(spec.sample);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, spec.sheet);
    XLSX.writeFile(wb, `SammyPrime_${spec.sheet}_Template.xlsx`);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    setResultMsg(null);
    setErrorMsg(null);
    const buf = await file.arrayBuffer();
    const wb = XLSX.read(buf, { type: "array" });
    const firstSheet = wb.SheetNames[0];
    const ws = wb.Sheets[firstSheet];
    const parsed = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, { defval: "" });
    const normalized = parsed.map((r) => {
      const out: Record<string, string> = {};
      for (const [k, v] of Object.entries(r)) {
        out[k.trim().toLowerCase().replace(/\s+/g, "_")] = String(v ?? "").trim();
      }
      return out;
    });
    setRows(normalized);
  };

  const validateRow = (r: Record<string, string>): string | null => {
    for (const req of spec.required) {
      if (!r[req] || r[req].trim() === "") {
        return `Missing ${req}`;
      }
    }
    return null;
  };

  const validCount = rows.filter((r) => validateRow(r) === null).length;
  const invalidCount = rows.length - validCount;

  const handleStartImport = async () => {
    if (!companyId) {
      setErrorMsg("Please select a company first.");
      return;
    }
    setBusy(true);
    setResultMsg(null);
    setErrorMsg(null);
    try {
      const res = await api.importExcelData({
        companyId,
        financialYearId,
        category,
        fileName,
        rows,
      });
      setResultMsg(
        `Imported ${res.importedCount}, Skipped ${res.skippedCount}, Failed ${res.failedCount} (out of ${res.totalRows} rows).`
      );
      if (res.errors.length > 0) {
        setErrorMsg(res.errors.slice(0, 5).join(" | "));
      }
      await onImported();
    } catch (err) {
      setErrorMsg(String(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
      <div className="card card-gold">
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "12px", marginBottom: "14px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "8px", fontWeight: 600 }}>
            <FileSpreadsheet size={18} color="#D4AF37" />
            <span>Tally-Style Excel Import System (.xlsx)</span>
          </div>
          <div style={{ display: "flex", gap: "10px", alignItems: "center" }}>
            <select className="select" value={category} onChange={(e) => { setCategory(e.target.value); setRows([]); setFileName(""); }}>
              {Object.keys(CATEGORIES).map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
            <button type="button" className="btn btn-outline" onClick={handleDownloadSample}>
              <Download size={14} />
              <span>Download Sample Excel</span>
            </button>
            <label className="btn btn-gold" style={{ cursor: "pointer" }}>
              <Upload size={14} />
              <span>Select Excel File</span>
              <input type="file" accept=".xlsx,.xls" onChange={handleFileChange} style={{ display: "none" }} />
            </label>
          </div>
        </div>

        <div style={{ fontSize: "12px", color: "var(--text-secondary)" }}>
          Required columns: <span className="tabular-nums" style={{ color: "var(--gold-light)" }}>{spec.required.join(", ")}</span>
          {spec.optional.length > 0 && (
            <> · Optional: <span className="tabular-nums">{spec.optional.join(", ")}</span></>
          )}
        </div>

        {fileName && (
          <div style={{ marginTop: "12px", display: "flex", alignItems: "center", justifyContent: "space-between", padding: "10px 12px", background: "var(--bg-elevated)", borderRadius: "8px" }}>
            <div style={{ fontSize: "13px" }}>
              <strong>{fileName}</strong> — {rows.length} rows detected ({validCount} ready, {invalidCount} invalid)
            </div>
            <button type="button" className="btn btn-gold" onClick={handleStartImport} disabled={busy || rows.length === 0}>
              {busy ? "Importing..." : "Start Import"}
            </button>
          </div>
        )}

        {resultMsg && (
          <div style={{ marginTop: "10px", display: "flex", alignItems: "center", gap: "6px", color: "var(--success)", fontSize: "13px" }}>
            <CheckCircle2 size={15} />
            <span>{resultMsg}</span>
          </div>
        )}
        {errorMsg && (
          <div style={{ marginTop: "10px", display: "flex", alignItems: "center", gap: "6px", color: "var(--danger)", fontSize: "13px" }}>
            <AlertTriangle size={15} />
            <span>{errorMsg}</span>
          </div>
        )}
      </div>

      {rows.length > 0 && (
        <div className="card">
          <div style={{ fontWeight: 600, marginBottom: "12px" }}>Preview &amp; Validation (First 20 Rows)</div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>#</th>
                  <th>Status</th>
                  {spec.required.concat(spec.optional).map((col) => (
                    <th key={col}>{col}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.slice(0, 20).map((r, i) => {
                  const err = validateRow(r);
                  return (
                    <tr key={i}>
                      <td className="tabular-nums">{i + 1}</td>
                      <td>
                        <span className={`badge ${err ? "badge-muted" : "badge-success"}`}>
                          {err ?? "Ready"}
                        </span>
                      </td>
                      {spec.required.concat(spec.optional).map((col) => (
                        <td key={col}>{r[col] || "—"}</td>
                      ))}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <div className="card">
        <div style={{ fontWeight: 600, marginBottom: "12px" }}>Recent Import History</div>
        {importHistory.length === 0 ? (
          <div style={{ fontSize: "13px", color: "var(--text-muted)" }}>No imports recorded yet.</div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Source</th>
                  <th>Label</th>
                  <th>Status</th>
                  <th>Processed</th>
                  <th>Failed</th>
                  <th>Started</th>
                </tr>
              </thead>
              <tbody>
                {importHistory.map((h) => (
                  <tr key={h.id}>
                    <td>{h.sourceType}</td>
                    <td>{h.sourceLabel}</td>
                    <td><span className="badge badge-gold">{h.status}</span></td>
                    <td className="tabular-nums">{h.recordsProcessed}</td>
                    <td className="tabular-nums">{h.recordsFailed}</td>
                    <td className="tabular-nums">{h.startedAt}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
