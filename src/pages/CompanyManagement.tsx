import React, { useState } from "react";
import { Building2, Plus, RefreshCw, ShieldCheck } from "lucide-react";
import { api } from "../api";
import type { Company, ImportHistoryRecord, TallyReadinessStatus } from "../types";

interface CompanyManagementProps {
  companies: Company[];
  importHistory: ImportHistoryRecord[];
  tallyStatus: TallyReadinessStatus | null;
  onCreated: () => Promise<void>;
}

export const CompanyManagement: React.FC<CompanyManagementProps> = ({
  companies,
  importHistory,
  tallyStatus,
  onCreated,
}) => {
  const [name, setName] = useState("");
  const [formalName, setFormalName] = useState("");
  const [currencyCode, setCurrencyCode] = useState("BDT");
  const [fyLabel, setFyLabel] = useState("FY 2026-27");
  const [fyStart, setFyStart] = useState("2026-07-01");
  const [fyEnd, setFyEnd] = useState("2027-06-30");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      await api.createCompany({
        name,
        formalName: formalName || undefined,
        currencySymbol: currencyCode,
        currencyCode,
        country: "Bangladesh",
        fyLabel,
        fyStartDate: fyStart,
        fyEndDate: fyEnd,
      });
      setName("");
      setFormalName("");
      await onCreated();
    } catch (err) {
      setError(String(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "16px" }}>
        <div className="card">
          <div style={{ display: "flex", alignItems: "center", gap: "8px", fontWeight: 600, marginBottom: "14px" }}>
            <Plus size={17} color="#D4AF37" />
            <span>Create Company</span>
          </div>
          <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
            <div>
              <label style={{ display: "block", fontSize: "12px", color: "var(--text-secondary)", marginBottom: "4px" }}>
                Company Name *
              </label>
              <input
                className="input"
                style={{ width: "100%" }}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Acme Trading Ltd."
                required
              />
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "2fr 1fr", gap: "10px" }}>
              <div>
                <label style={{ display: "block", fontSize: "12px", color: "var(--text-secondary)", marginBottom: "4px" }}>
                  Formal Name
                </label>
                <input
                  className="input"
                  style={{ width: "100%" }}
                  value={formalName}
                  onChange={(e) => setFormalName(e.target.value)}
                  placeholder="Optional legal name"
                />
              </div>
              <div>
                <label style={{ display: "block", fontSize: "12px", color: "var(--text-secondary)", marginBottom: "4px" }}>
                  Currency
                </label>
                <input
                  className="input"
                  style={{ width: "100%" }}
                  value={currencyCode}
                  onChange={(e) => setCurrencyCode(e.target.value)}
                />
              </div>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: "10px" }}>
              <div>
                <label style={{ display: "block", fontSize: "12px", color: "var(--text-secondary)", marginBottom: "4px" }}>
                  Financial Year
                </label>
                <input
                  className="input"
                  style={{ width: "100%" }}
                  value={fyLabel}
                  onChange={(e) => setFyLabel(e.target.value)}
                  required
                />
              </div>
              <div>
                <label style={{ display: "block", fontSize: "12px", color: "var(--text-secondary)", marginBottom: "4px" }}>
                  Start Date
                </label>
                <input
                  className="input"
                  type="date"
                  style={{ width: "100%" }}
                  value={fyStart}
                  onChange={(e) => setFyStart(e.target.value)}
                  required
                />
              </div>
              <div>
                <label style={{ display: "block", fontSize: "12px", color: "var(--text-secondary)", marginBottom: "4px" }}>
                  End Date
                </label>
                <input
                  className="input"
                  type="date"
                  style={{ width: "100%" }}
                  value={fyEnd}
                  onChange={(e) => setFyEnd(e.target.value)}
                  required
                />
              </div>
            </div>
            {error && <div style={{ color: "#F87171", fontSize: "12px" }}>{error}</div>}
            <div>
              <button type="submit" className="btn btn-gold" disabled={saving}>
                {saving ? "Creating..." : "Create Company"}
              </button>
            </div>
          </form>
        </div>

        <div className="card card-gold">
          <div style={{ display: "flex", alignItems: "center", gap: "8px", fontWeight: 600, marginBottom: "14px" }}>
            <RefreshCw size={17} color="#D4AF37" />
            <span>TallyPrime XML / ODBC Integration</span>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: "10px", fontSize: "13px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", padding: "8px 12px", background: "var(--bg-elevated)", borderRadius: "8px" }}>
              <span style={{ color: "var(--text-secondary)" }}>XML Endpoint</span>
              <span className="tabular-nums" style={{ color: "var(--text-primary)" }}>
                {tallyStatus?.xmlEndpoint ?? "http://localhost:9000"}
              </span>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", padding: "8px 12px", background: "var(--bg-elevated)", borderRadius: "8px" }}>
              <span style={{ color: "var(--text-secondary)" }}>ODBC DSN</span>
              <span className="tabular-nums" style={{ color: "var(--text-primary)" }}>
                {tallyStatus?.odbcDsn ?? "TallyODBC64_9000"}
              </span>
            </div>
            <div style={{ display: "flex", alignItems: "flex-start", gap: "8px", padding: "10px 12px", background: "rgba(16, 185, 129, 0.08)", borderRadius: "8px", border: "1px solid rgba(16, 185, 129, 0.25)" }}>
              <ShieldCheck size={16} color="#34D399" style={{ marginTop: "2px", flexShrink: 0 }} />
              <span style={{ fontSize: "12px", color: "#A7F3D0" }}>
                {tallyStatus?.message ??
                  "Original Tally backups in Data/ are never modified. Bulk import remains disabled until extraction and financial accuracy are validated."}
              </span>
            </div>
          </div>
        </div>
      </div>

      <div className="card">
        <div style={{ display: "flex", alignItems: "center", gap: "8px", fontWeight: 600, marginBottom: "12px" }}>
          <Building2 size={17} color="#D4AF37" />
          <span>Registered Companies ({companies.length})</span>
        </div>
        {companies.length === 0 ? (
          <div className="empty-state">
            <div className="empty-state-title">No Companies Yet</div>
            <div className="empty-state-desc">Create your first company above to initialize its financial year and ledgers.</div>
          </div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Formal Name</th>
                  <th>Currency</th>
                  <th>Books From</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {companies.map((c) => (
                  <tr key={c.id}>
                    <td style={{ color: "#F1F5F9", fontWeight: 600 }}>{c.name}</td>
                    <td>{c.formalName ?? "—"}</td>
                    <td className="tabular-nums">{c.currencyCode}</td>
                    <td className="tabular-nums">{c.booksBeginningFrom ?? "—"}</td>
                    <td>
                      <span className="badge badge-success">{c.isActive ? "Active" : "Inactive"}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="card">
        <div style={{ fontWeight: 600, marginBottom: "12px" }}>Tally Import History</div>
        {importHistory.length === 0 ? (
          <div style={{ fontSize: "13px", color: "var(--text-muted)" }}>
            No TallyPrime imports have been executed yet.
          </div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Source</th>
                  <th>Label</th>
                  <th>Status</th>
                  <th>Processed</th>
                  <th>Started</th>
                </tr>
              </thead>
              <tbody>
                {importHistory.map((h) => (
                  <tr key={h.id}>
                    <td>{h.sourceType}</td>
                    <td>{h.sourceLabel}</td>
                    <td><span className="badge badge-muted">{h.status}</span></td>
                    <td className="tabular-nums">{h.recordsProcessed}</td>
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
