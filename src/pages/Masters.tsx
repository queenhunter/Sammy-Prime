import React, { useCallback, useEffect, useState } from "react";
import { PlusCircle } from "lucide-react";
import { api } from "../api";
import type { Company, GroupRecord, LedgerRecord, StockItemRecord, UnitRecord } from "../types";

interface MastersProps {
  company: Company | null;
}

export const Masters: React.FC<MastersProps> = ({ company }) => {
  const [tab, setTab] = useState<"ledgers" | "items" | "groups" | "units">("ledgers");
  const [groups, setGroups] = useState<GroupRecord[]>([]);
  const [ledgers, setLedgers] = useState<LedgerRecord[]>([]);
  const [units, setUnits] = useState<UnitRecord[]>([]);
  const [items, setItems] = useState<StockItemRecord[]>([]);
  const [msg, setMsg] = useState<string | null>(null);

  // Forms
  const [gName, setGName] = useState("");
  const [gNature, setGNature] = useState("Assets");
  const [lName, setLName] = useState("");
  const [lGroupId, setLGroupId] = useState<number>(0);
  const [lOb, setLOb] = useState("0");
  const [lObType, setLObType] = useState("Dr");
  const [uSymbol, setUSymbol] = useState("");
  const [iName, setIName] = useState("");
  const [iSku, setISku] = useState("");
  const [iUnitId, setIUnitId] = useState<number>(0);
  const [iQty, setIQty] = useState("0");
  const [iRate, setIRate] = useState("0");

  const loadAll = useCallback(async () => {
    if (!company) return;
    const [g, l, u, s] = await Promise.all([
      api.listGroups(company.id),
      api.searchLedgers(company.id, ""),
      api.listUnits(company.id),
      api.searchStockItems(company.id, ""),
    ]);
    setGroups(g);
    setLedgers(l);
    setUnits(u);
    setItems(s);
    if (g.length > 0 && lGroupId === 0) setLGroupId(g[0].id);
    if (u.length > 0 && iUnitId === 0) setIUnitId(u[0].id);
  }, [company, lGroupId, iUnitId]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  if (!company) {
    return (
      <div className="card">
        <div className="empty-state">
          <div className="empty-state-title">No Company Selected</div>
          <div className="empty-state-desc">Select a company first to manage masters.</div>
        </div>
      </div>
    );
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
      <div className="card" style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
        {(["ledgers", "items", "groups", "units"] as const).map((t) => (
          <button
            key={t}
            type="button"
            className={`btn ${tab === t ? "btn-gold" : "btn-outline"}`}
            onClick={() => setTab(t)}
          >
            {t.toUpperCase()}
          </button>
        ))}
      </div>

      {msg && (
        <div className="card" style={{ borderColor: "var(--gold-primary)", color: "var(--gold-light)" }}>
          {msg}
        </div>
      )}

      {tab === "groups" && (
        <div className="card" style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
          <div style={{ display: "flex", gap: "8px" }}>
            <input className="input" placeholder="Group Name (e.g. Sundry Debtors)" value={gName} onChange={(e) => setGName(e.target.value)} style={{ flex: 1 }} />
            <select className="input" value={gNature} onChange={(e) => setGNature(e.target.value)}>
              <option value="Assets">Assets</option>
              <option value="Liabilities">Liabilities</option>
              <option value="Income">Income</option>
              <option value="Expenses">Expenses</option>
            </select>
            <button
              type="button"
              className="btn btn-gold"
              onClick={async () => {
                if (!gName.trim()) return;
                await api.createGroup(company.id, gName, gNature);
                setGName("");
                setMsg("Group created.");
                loadAll();
              }}
            >
              <PlusCircle size={14} /> Create Group
            </button>
          </div>
          <div className="table-wrap">
            <table>
              <thead><tr><th>Name</th><th>Nature</th></tr></thead>
              <tbody>{groups.map((g) => <tr key={g.id}><td>{g.name}</td><td><span className="badge badge-muted">{g.nature}</span></td></tr>)}</tbody>
            </table>
          </div>
        </div>
      )}

      {tab === "ledgers" && (
        <div className="card" style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
          <div style={{ display: "grid", gridTemplateColumns: "1.5fr 1fr 120px 80px auto", gap: "8px" }}>
            <input className="input" placeholder="Ledger Name (e.g. Cash A/C)" value={lName} onChange={(e) => setLName(e.target.value)} />
            <select className="input" value={lGroupId} onChange={(e) => setLGroupId(Number(e.target.value))}>
              {groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
            </select>
            <input className="input tabular-nums" type="number" placeholder="Opening" value={lOb} onChange={(e) => setLOb(e.target.value)} />
            <select className="input" value={lObType} onChange={(e) => setLObType(e.target.value)}>
              <option value="Dr">Dr</option>
              <option value="Cr">Cr</option>
            </select>
            <button
              type="button"
              className="btn btn-gold"
              onClick={async () => {
                if (!lName.trim() || !lGroupId) return;
                await api.createLedger(company.id, lGroupId, lName, null, parseFloat(lOb) || 0, lObType);
                setLName("");
                setMsg("Ledger created.");
                loadAll();
              }}
            >
              <PlusCircle size={14} /> Create
            </button>
          </div>
          <div className="table-wrap">
            <table>
              <thead><tr><th>Ledger</th><th>Group</th><th style={{ textAlign: "right" }}>Opening</th></tr></thead>
              <tbody>
                {ledgers.map((l) => (
                  <tr key={l.id}>
                    <td>{l.name}</td>
                    <td><span className="badge badge-muted">{l.groupName}</span></td>
                    <td className="tabular-nums" style={{ textAlign: "right" }}>{l.openingBalance.toFixed(2)} {l.openingBalanceType}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === "units" && (
        <div className="card" style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
          <div style={{ display: "flex", gap: "8px" }}>
            <input className="input" placeholder="Unit Symbol (e.g. Pcs, Kg, Box)" value={uSymbol} onChange={(e) => setUSymbol(e.target.value)} style={{ flex: 1 }} />
            <button
              type="button"
              className="btn btn-gold"
              onClick={async () => {
                if (!uSymbol.trim()) return;
                await api.createUnit(company.id, uSymbol, null);
                setUSymbol("");
                setMsg("Unit created.");
                loadAll();
              }}
            >
              <PlusCircle size={14} /> Create Unit
            </button>
          </div>
          <div className="table-wrap">
            <table>
              <thead><tr><th>Symbol</th></tr></thead>
              <tbody>{units.map((u) => <tr key={u.id}><td>{u.symbol}</td></tr>)}</tbody>
            </table>
          </div>
        </div>
      )}

      {tab === "items" && (
        <div className="card" style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
          <div style={{ display: "grid", gridTemplateColumns: "1.5fr 1fr 100px 90px 90px auto", gap: "8px" }}>
            <input className="input" placeholder="Stock Item Name (e.g. Detergent Powder)" value={iName} onChange={(e) => setIName(e.target.value)} />
            <input className="input" placeholder="SKU / Alias (e.g. DET-01)" value={iSku} onChange={(e) => setISku(e.target.value)} />
            <select className="input" value={iUnitId} onChange={(e) => setIUnitId(Number(e.target.value))}>
              <option value={0}>Unit</option>
              {units.map((u) => <option key={u.id} value={u.id}>{u.symbol}</option>)}
            </select>
            <input className="input tabular-nums" type="number" placeholder="Qty" value={iQty} onChange={(e) => setIQty(e.target.value)} />
            <input className="input tabular-nums" type="number" placeholder="Rate" value={iRate} onChange={(e) => setIRate(e.target.value)} />
            <button
              type="button"
              className="btn btn-gold"
              onClick={async () => {
                if (!iName.trim()) return;
                await api.createStockItem(
                  company.id,
                  null,
                  iUnitId || null,
                  iName,
                  null,
                  iSku.trim() || null,
                  parseFloat(iQty) || 0,
                  parseFloat(iRate) || 0
                );
                setIName("");
                setISku("");
                setMsg("Stock Item created.");
                loadAll();
              }}
            >
              <PlusCircle size={14} /> Create
            </button>
          </div>
          <div className="table-wrap">
            <table>
              <thead><tr><th>Item</th><th>SKU</th><th>Unit</th><th style={{ textAlign: "right" }}>Opening Qty</th><th style={{ textAlign: "right" }}>Rate</th></tr></thead>
              <tbody>
                {items.map((s) => (
                  <tr key={s.id}>
                    <td>{s.name}</td>
                    <td>{s.sku ?? "—"}</td>
                    <td>{s.unitSymbol ?? "Pcs"}</td>
                    <td className="tabular-nums" style={{ textAlign: "right" }}>{s.openingQty}</td>
                    <td className="tabular-nums" style={{ textAlign: "right" }}>{s.openingRate.toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
