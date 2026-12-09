import React, { useCallback, useEffect, useRef, useState } from "react";
import { Plus, Trash2, CheckCircle2, FileDown } from "lucide-react";
import { api } from "../api";
import { TallySearchSelect } from "../components/TallySearchSelect";
import { exportInvoicePdf } from "../utils/invoicePdf";
import type { Company, FinancialYear, NavSection } from "../types";

interface VoucherEntryProps {
  company: Company | null;
  fy: FinancialYear | null;
  initialType?: string;
  onNavigate: (section: NavSection) => void;
  onSaved?: () => void;
}

interface DrCrLine {
  ledgerId: number | null;
  ledgerName: string;
  entryType: "Dr" | "Cr";
  amount: number;
}

interface InvLine {
  stockItemId: number | null;
  itemName: string;
  unitSymbol: string;
  quantity: number;
  rate: number;
  amount: number;
}

const VOUCHER_TYPES = ["Contra", "Payment", "Receipt", "Journal", "Sales", "Purchase", "Debit Note", "Credit Note"];

export const VoucherEntry: React.FC<VoucherEntryProps> = ({
  company,
  fy,
  initialType = "Sales",
  onNavigate,
  onSaved,
}) => {
  const [voucherType, setVoucherType] = useState(initialType);
  const [voucherDate, setVoucherDate] = useState(new Date().toISOString().slice(0, 10));
  const [partyLedgerId, setPartyLedgerId] = useState<number | null>(null);
  const [partyName, setPartyName] = useState("");
  const [narration, setNarration] = useState("");
  const [entries, setEntries] = useState<DrCrLine[]>([
    { ledgerId: null, ledgerName: "", entryType: "Dr", amount: 0 },
    { ledgerId: null, ledgerName: "", entryType: "Cr", amount: 0 },
  ]);
  const [invEntries, setInvEntries] = useState<InvLine[]>([]);
  const [status, setStatus] = useState<{ ok: boolean; msg: string } | null>(null);
  const [lastVoucherNo, setLastVoucherNo] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [itemMode, setItemMode] = useState(true);
  const [inlineCreate, setInlineCreate] = useState<"ledger" | "item" | null>(null);
  const [quickName, setQuickName] = useState("");
  const dateInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setVoucherType(initialType);
  }, [initialType]);

  const searchLedgers = useCallback(
    async (q: string) => {
      if (!company) return [];
      const res = await api.searchLedgers(company.id, q);
      return res.map((l) => ({ id: l.id, label: l.name, sublabel: l.groupName }));
    },
    [company]
  );

  const searchStock = useCallback(
    async (q: string) => {
      if (!company) return [];
      const res = await api.searchStockItems(company.id, q);
      return res.map((s) => ({
        id: s.id,
        label: s.name,
        sublabel: `${s.sku ? s.sku + " • " : ""}${s.unitSymbol ?? "Pcs"}`,
      }));
    },
    [company]
  );

  const totalDr = entries
    .filter((e) => e.entryType === "Dr")
    .reduce((s, e) => s + (Number(e.amount) || 0), 0);
  const totalCr = entries
    .filter((e) => e.entryType === "Cr")
    .reduce((s, e) => s + (Number(e.amount) || 0), 0);

  const handleSave = useCallback(async () => {
    if (!company || !fy) {
      setStatus({ ok: false, msg: "Select an active company and financial year first." });
      return;
    }
    const validEntries = entries.filter((e) => e.ledgerId && e.amount > 0);
    if (validEntries.length < 2) {
      setStatus({ ok: false, msg: "Enter at least one Debit and one Credit ledger." });
      return;
    }
    if (Math.abs(totalDr - totalCr) > 0.01) {
      setStatus({
        ok: false,
        msg: `Debit (${totalDr.toFixed(2)}) must equal Credit (${totalCr.toFixed(2)}).`,
      });
      return;
    }

    setSaving(true);
    setStatus(null);
    try {
      const res = await api.saveFullVoucher({
        companyId: company.id,
        financialYearId: fy.id,
        voucherType,
        voucherDate,
        partyLedgerId,
        narration: narration.trim() || null,
        entries: validEntries.map((e) => ({
          ledgerId: e.ledgerId!,
          entryType: e.entryType,
          amount: Number(e.amount),
        })),
        inventoryEntries: invEntries
          .filter((i) => i.stockItemId && i.quantity > 0)
          .map((i) => ({
            stockItemId: i.stockItemId!,
            quantity: Number(i.quantity),
            rate: Number(i.rate),
            amount: Number(i.amount),
            movementType: voucherType === "Purchase" ? "In" : "Out",
          })),
      });
      setLastVoucherNo(res.voucherNumber);
      setStatus({
        ok: true,
        msg: `${voucherType} #${res.voucherNumber} saved successfully.`,
      });
      onSaved?.();
    } catch (err) {
      setStatus({ ok: false, msg: String(err) });
    } finally {
      setSaving(false);
    }
  }, [company, fy, entries, invEntries, narration, onSaved, partyLedgerId, totalCr, totalDr, voucherDate, voucherType]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.key.toLowerCase() === "a") {
        e.preventDefault();
        handleSave();
      } else if (e.key === "F2" && !e.altKey && !e.ctrlKey) {
        e.preventDefault();
        dateInputRef.current?.focus();
      } else if (e.ctrlKey && e.key.toLowerCase() === "h") {
        e.preventDefault();
        setItemMode((m) => !m);
      } else if (e.altKey && e.key === "F5") {
        e.preventDefault();
        setVoucherType("Debit Note");
      } else if (e.altKey && e.key === "F6") {
        e.preventDefault();
        setVoucherType("Credit Note");
      } else if (!e.altKey && !e.ctrlKey) {
        const map: Record<string, string> = {
          F4: "Contra",
          F5: "Payment",
          F6: "Receipt",
          F7: "Journal",
          F8: "Sales",
          F9: "Purchase",
        };
        if (map[e.key]) {
          e.preventDefault();
          setVoucherType(map[e.key]);
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [handleSave]);

  if (!company || !fy) {
    return (
      <div className="card">
        <div className="empty-state">
          <div className="empty-state-title">No Active Company</div>
          <div className="empty-state-desc">Select or create a company to record vouchers.</div>
          <button type="button" className="btn btn-gold" onClick={() => onNavigate("companies")}>
            Company Management (Alt+F3)
          </button>
        </div>
      </div>
    );
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
      <div className="card card-gold" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "10px" }}>
        <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
          {VOUCHER_TYPES.map((vt) => (
            <button
              key={vt}
              type="button"
              className={`btn ${voucherType === vt ? "btn-gold" : "btn-outline"}`}
              style={{ padding: "6px 12px", fontSize: "12px" }}
              onClick={() => setVoucherType(vt)}
            >
              {vt}
            </button>
          ))}
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
          <input
            ref={dateInputRef}
            type="date"
            className="input"
            value={voucherDate}
            onChange={(e) => setVoucherDate(e.target.value)}
          />
          <span className="badge badge-muted">F2 Date • Ctrl+H Mode • Ctrl+A Save</span>
        </div>
      </div>

      {status && (
        <div
          className="card"
          style={{
            borderColor: status.ok ? "var(--success)" : "var(--danger)",
            color: status.ok ? "var(--success)" : "var(--danger)",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <span>{status.msg}</span>
          {status.ok && lastVoucherNo && (
            <button
              type="button"
              className="btn btn-outline"
              style={{ padding: "4px 10px", fontSize: "12px" }}
              onClick={() =>
                exportInvoicePdf({
                  company: {
                    name: company.formalName || company.name,
                    currencySymbol: company.currencySymbol,
                  },
                  invoiceNumber: lastVoucherNo,
                  invoiceDate: voucherDate,
                  voucherType,
                  partyName: partyName || "Cash / Party",
                  narration,
                  items: invEntries
                    .filter((i) => i.stockItemId)
                    .map((i) => ({
                      description: i.itemName,
                      quantity: i.quantity,
                      unit: i.unitSymbol,
                      rate: i.rate,
                      amount: i.amount,
                    })),
                  totalAmount: totalDr,
                })
              }
            >
              <FileDown size={14} /> Print PDF
            </button>
          )}
        </div>
      )}

      <div className="card" style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px" }}>
          <div>
            <label style={{ fontSize: "12px", color: "var(--text-secondary)", display: "block", marginBottom: "4px" }}>
              Party A/C Name (Optional — type to search, Alt+C to create)
            </label>
            <TallySearchSelect
              placeholder="Search party ledger..."
              valueLabel={partyName}
              onSearch={searchLedgers}
              onSelect={(opt) => {
                setPartyLedgerId(opt.id);
                setPartyName(opt.label);
              }}
              onAltCreate={() => setInlineCreate("ledger")}
            />
          </div>
          <div>
            <label style={{ fontSize: "12px", color: "var(--text-secondary)", display: "block", marginBottom: "4px" }}>
              Narration
            </label>
            <input
              type="text"
              className="input"
              placeholder="Being goods sold / payment made..."
              value={narration}
              onChange={(e) => setNarration(e.target.value)}
              style={{ width: "100%" }}
            />
          </div>
        </div>

        {/* Accounting Dr/Cr Lines */}
        <div>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px" }}>
            <strong style={{ fontSize: "13px" }}>Accounting Entries (Double-Entry)</strong>
            <button
              type="button"
              className="btn btn-outline"
              style={{ padding: "4px 10px", fontSize: "12px" }}
              onClick={() =>
                setEntries([...entries, { ledgerId: null, ledgerName: "", entryType: "Dr", amount: 0 }])
              }
            >
              <Plus size={13} /> Add Line
            </button>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
            {entries.map((row, idx) => (
              <div key={idx} style={{ display: "grid", gridTemplateColumns: "80px 1fr 140px 36px", gap: "8px", alignItems: "center" }}>
                <select
                  className="input"
                  value={row.entryType}
                  onChange={(e) => {
                    const next = [...entries];
                    next[idx].entryType = e.target.value as "Dr" | "Cr";
                    setEntries(next);
                  }}
                >
                  <option value="Dr">Dr</option>
                  <option value="Cr">Cr</option>
                </select>
                <TallySearchSelect
                  placeholder="Type ledger name..."
                  valueLabel={row.ledgerName}
                  onSearch={searchLedgers}
                  onSelect={(opt) => {
                    const next = [...entries];
                    next[idx].ledgerId = opt.id;
                    next[idx].ledgerName = opt.label;
                    setEntries(next);
                  }}
                  onAltCreate={() => setInlineCreate("ledger")}
                />
                <input
                  type="number"
                  className="input tabular-nums"
                  placeholder="0.00"
                  value={row.amount || ""}
                  onChange={(e) => {
                    const next = [...entries];
                    next[idx].amount = parseFloat(e.target.value) || 0;
                    setEntries(next);
                  }}
                />
                <button
                  type="button"
                  className="btn btn-outline"
                  style={{ padding: "6px" }}
                  onClick={() => setEntries(entries.filter((_, i) => i !== idx))}
                >
                  <Trash2 size={14} />
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* Inventory Lines for Sales / Purchase / Notes */}
        {itemMode && (voucherType === "Sales" || voucherType === "Purchase" || voucherType === "Debit Note" || voucherType === "Credit Note") && (
          <div>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px" }}>
              <strong style={{ fontSize: "13px" }}>
                Inventory Items (Type e.g. &quot;DET&quot; to search)
              </strong>
              <button
                type="button"
                className="btn btn-outline"
                style={{ padding: "4px 10px", fontSize: "12px" }}
                onClick={() =>
                  setInvEntries([
                    ...invEntries,
                    { stockItemId: null, itemName: "", unitSymbol: "Pcs", quantity: 1, rate: 0, amount: 0 },
                  ])
                }
              >
                <Plus size={13} /> Add Item
              </button>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
              {invEntries.map((item, idx) => (
                <div key={idx} style={{ display: "grid", gridTemplateColumns: "1fr 90px 100px 110px 36px", gap: "8px", alignItems: "center" }}>
                  <TallySearchSelect
                    placeholder="Type item name or SKU (e.g. DET)..."
                    valueLabel={item.itemName}
                    onSearch={searchStock}
                    onSelect={(opt) => {
                      const next = [...invEntries];
                      next[idx].stockItemId = opt.id;
                      next[idx].itemName = opt.label;
                      setInvEntries(next);
                    }}
                    onAltCreate={() => setInlineCreate("ledger")}
                  />
                  <input
                    type="number"
                    className="input tabular-nums"
                    placeholder="Qty"
                    value={item.quantity || ""}
                    onChange={(e) => {
                      const next = [...invEntries];
                      next[idx].quantity = parseFloat(e.target.value) || 0;
                      next[idx].amount = next[idx].quantity * next[idx].rate;
                      setInvEntries(next);
                    }}
                  />
                  <input
                    type="number"
                    className="input tabular-nums"
                    placeholder="Rate"
                    value={item.rate || ""}
                    onChange={(e) => {
                      const next = [...invEntries];
                      next[idx].rate = parseFloat(e.target.value) || 0;
                      next[idx].amount = next[idx].quantity * next[idx].rate;
                      setInvEntries(next);
                    }}
                  />
                  <input
                    type="number"
                    className="input tabular-nums"
                    readOnly
                    value={item.amount.toFixed(2)}
                  />
                  <button
                    type="button"
                    className="btn btn-outline"
                    style={{ padding: "6px" }}
                    onClick={() => setInvEntries(invEntries.filter((_, i) => i !== idx))}
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", paddingTop: "10px", borderTop: "1px solid var(--border-subtle)" }}>
          <div className="tabular-nums" style={{ fontSize: "13px", color: "var(--text-secondary)" }}>
            Total Dr: <strong style={{ color: "var(--gold-light)" }}>{totalDr.toFixed(2)}</strong> | Total Cr:{" "}
            <strong style={{ color: "var(--gold-light)" }}>{totalCr.toFixed(2)}</strong>
          </div>
          <button type="button" className="btn btn-gold" disabled={saving} onClick={handleSave}>
            <CheckCircle2 size={15} /> {saving ? "Saving..." : "Accept / Save (Ctrl+A)"}
          </button>
        </div>
      </div>

      {inlineCreate && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(0,0,0,0.6)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 100,
          }}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              e.stopPropagation();
              setInlineCreate(null);
            }
          }}
        >
          <div className="card card-gold" style={{ width: "380px", display: "flex", flexDirection: "column", gap: "12px" }}>
            <div style={{ fontWeight: 700, color: "var(--gold-light)" }}>
              Quick Create {inlineCreate === "ledger" ? "Ledger" : "Stock Item"} (Alt+C)
            </div>
            <input
              autoFocus
              className="input"
              placeholder={inlineCreate === "ledger" ? "Ledger Name" : "Stock Item Name"}
              value={quickName}
              onChange={(e) => setQuickName(e.target.value)}
            />
            <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px" }}>
              <button type="button" className="btn btn-outline" onClick={() => setInlineCreate(null)}>
                Cancel (Esc)
              </button>
              <button
                type="button"
                className="btn btn-gold"
                onClick={async () => {
                  if (!quickName.trim() || !company) return;
                  if (inlineCreate === "ledger") {
                    const groups = await api.listGroups(company.id);
                    const gid = groups[0]?.id;
                    if (gid) await api.createLedger(company.id, gid, quickName.trim(), null, 0, "Dr");
                  } else {
                    await api.createStockItem(company.id, null, null, quickName.trim(), null, null, 0, 0);
                  }
                  setQuickName("");
                  setInlineCreate(null);
                  setStatus({ ok: true, msg: `Created "${quickName.trim()}" inline.` });
                }}
              >
                Create
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
