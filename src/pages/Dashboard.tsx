import React from "react";
import {
  TrendingUp,
  ShoppingCart,
  ArrowDownLeft,
  ArrowUpRight,
  Landmark,
  FileSpreadsheet,
  Activity,
  Building2,
  PlusCircle,
  FileDown,
} from "lucide-react";
import { exportInvoicePdf } from "../utils/invoicePdf";
import type { Company, DashboardSummary, NavSection } from "../types";

interface DashboardProps {
  company: Company | null;
  summary: DashboardSummary | null;
  loading: boolean;
  error: string | null;
  onNavigate: (section: NavSection) => void;
}

function formatMoney(amount: number, symbol: string): string {
  return `${symbol} ${amount.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export const Dashboard: React.FC<DashboardProps> = ({
  company,
  summary,
  loading,
  error,
  onNavigate,
}) => {
  const symbol = company?.currencySymbol ?? "BDT";
  const sales = summary?.totalSales ?? 0;
  const purchases = summary?.totalPurchases ?? 0;
  const maxFlow = Math.max(sales, purchases, 1);

  if (loading) {
    return (
      <div className="card">
        <div className="empty-state">
          <div className="empty-state-title">Loading financial overview...</div>
          <div className="empty-state-desc">Querying local SQLite database.</div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="card" style={{ borderColor: "rgba(239, 68, 68, 0.45)" }}>
        <div className="empty-state">
          <div className="empty-state-title" style={{ color: "var(--danger)" }}>
            Unable to load dashboard
          </div>
          <div className="empty-state-desc">{error}</div>
        </div>
      </div>
    );
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
      {/* Quick Actions Bar */}
      <div
        className="card"
        style={{
          padding: "12px 16px",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          flexWrap: "wrap",
          gap: "10px",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "13px", fontWeight: 600 }}>
          <PlusCircle size={16} color="#D4AF37" />
          <span>Quick Voucher Actions</span>
        </div>
        <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
          <button type="button" className="btn btn-outline" style={{ padding: "6px 11px", fontSize: "12px" }} onClick={() => onNavigate("sales")}>
            Sales <span className="badge badge-gold" style={{ marginLeft: "4px" }}>F8</span>
          </button>
          <button type="button" className="btn btn-outline" style={{ padding: "6px 11px", fontSize: "12px" }} onClick={() => onNavigate("purchase")}>
            Purchase <span className="badge badge-gold" style={{ marginLeft: "4px" }}>F9</span>
          </button>
          <button type="button" className="btn btn-outline" style={{ padding: "6px 11px", fontSize: "12px" }} onClick={() => onNavigate("banking")}>
            Payment <span className="badge badge-muted" style={{ marginLeft: "4px" }}>F5</span>
          </button>
          <button type="button" className="btn btn-outline" style={{ padding: "6px 11px", fontSize: "12px" }} onClick={() => onNavigate("banking")}>
            Receipt <span className="badge badge-muted" style={{ marginLeft: "4px" }}>F6</span>
          </button>
          <button type="button" className="btn btn-outline" style={{ padding: "6px 11px", fontSize: "12px" }} onClick={() => onNavigate("vouchers")}>
            Journal <span className="badge badge-muted" style={{ marginLeft: "4px" }}>F7</span>
          </button>
          <button type="button" className="btn btn-outline" style={{ padding: "6px 11px", fontSize: "12px" }} onClick={() => onNavigate("vouchers")}>
            Contra <span className="badge badge-muted" style={{ marginLeft: "4px" }}>F4</span>
          </button>
        </div>
      </div>

      {/* Primary KPIs */}
      <div className="kpi-grid" style={{ marginBottom: 0 }}>
        <div className="card card-gold">
          <div className="kpi-label">
            <span>Total Sales</span>
            <TrendingUp size={16} color="#D4AF37" />
          </div>
          <div className="kpi-value tabular-nums" style={{ color: "var(--gold-light)" }}>
            {formatMoney(sales, symbol)}
          </div>
          <div className="kpi-sub">Selected financial year</div>
        </div>

        <div className="card">
          <div className="kpi-label">
            <span>Total Purchases</span>
            <ShoppingCart size={16} color="#A6B0C3" />
          </div>
          <div className="kpi-value tabular-nums">
            {formatMoney(purchases, symbol)}
          </div>
          <div className="kpi-sub">Selected financial year</div>
        </div>

        <div className="card">
          <div className="kpi-label">
            <span>Receivables</span>
            <ArrowDownLeft size={16} color="#22C55E" />
          </div>
          <div className="kpi-value tabular-nums">
            {formatMoney(summary?.receivables ?? 0, symbol)}
          </div>
          <div className="kpi-sub">Sundry Debtors</div>
        </div>

        <div className="card">
          <div className="kpi-label">
            <span>Payables</span>
            <ArrowUpRight size={16} color="#F59E0B" />
          </div>
          <div className="kpi-value tabular-nums">
            {formatMoney(summary?.payables ?? 0, symbol)}
          </div>
          <div className="kpi-sub">Sundry Creditors</div>
        </div>

        <div className="card">
          <div className="kpi-label">
            <span>Cash &amp; Bank Balances</span>
            <Landmark size={16} color="#D4AF37" />
          </div>
          <div className="kpi-value tabular-nums">
            {formatMoney(summary?.cashAndBank ?? 0, symbol)}
          </div>
          <div className="kpi-sub">Liquid accounts</div>
        </div>
      </div>

      {/* Main Content Grid */}
      <div style={{ display: "grid", gridTemplateColumns: "2fr 1fr", gap: "16px" }}>
        <div className="card">
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "14px" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "8px", fontWeight: 600 }}>
              <FileSpreadsheet size={17} color="#D4AF37" />
              <span>Recent Vouchers &amp; Transactions</span>
            </div>
            <span className="badge badge-muted">{summary?.voucherCount ?? 0} total</span>
          </div>

          {!company ? (
            <div className="empty-state">
              <Building2 size={32} color="#64748B" style={{ margin: "0 auto" }} />
              <div className="empty-state-title">No Company Selected</div>
              <div className="empty-state-desc">
                Create a company or connect to TallyPrime in Backup &amp; Restore to import real accounting records.
              </div>
              <div style={{ display: "flex", gap: "10px", justifyContent: "center", marginTop: "16px" }}>
                <button type="button" className="btn btn-gold" onClick={() => onNavigate("companies")}>
                  Company Management (Alt+F3)
                </button>
                <button type="button" className="btn btn-outline" onClick={() => onNavigate("backup")}>
                  TallyPrime Bridge
                </button>
              </div>
            </div>
          ) : summary && summary.recentVouchers.length > 0 ? (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Voucher No</th>
                    <th>Type</th>
                    <th>Party</th>
                    <th style={{ textAlign: "right" }}>Amount</th>
                    <th style={{ textAlign: "right" }}>PDF</th>
                  </tr>
                </thead>
                <tbody>
                  {summary.recentVouchers.map((v) => (
                    <tr key={v.id}>
                      <td className="tabular-nums">{v.voucherDate}</td>
                      <td className="tabular-nums" style={{ color: "var(--text-primary)" }}>{v.voucherNumber}</td>
                      <td><span className="badge badge-gold">{v.voucherType}</span></td>
                      <td>{v.partyName ?? "—"}</td>
                      <td className="tabular-nums" style={{ textAlign: "right", color: "var(--text-primary)" }}>
                        {formatMoney(v.totalAmount, symbol)}
                      </td>
                      <td style={{ textAlign: "right" }}>
                        <button
                          type="button"
                          className="btn btn-outline"
                          style={{ padding: "3px 8px", fontSize: "11px" }}
                          onClick={() =>
                            exportInvoicePdf({
                              company: {
                                name: company.formalName || company.name,
                                currencySymbol: symbol,
                                declaration: "We declare that this invoice shows the actual price of the goods/services described.",
                                authorisedSignatory: "Authorised Signatory",
                              },
                              invoiceNumber: v.voucherNumber,
                              invoiceDate: v.voucherDate,
                              voucherType: v.voucherType,
                              partyName: v.partyName ?? "Cash / Party",
                              items: [],
                              totalAmount: v.totalAmount,
                            })
                          }
                        >
                          <FileDown size={12} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="empty-state">
              <FileSpreadsheet size={32} color="#64748B" style={{ margin: "0 auto" }} />
              <div className="empty-state-title">No Vouchers Recorded Yet</div>
              <div className="empty-state-desc">
                {company.name} has no imported or recorded vouchers for this financial year.
              </div>
            </div>
          )}
        </div>

        <div className="card">
          <div style={{ display: "flex", alignItems: "center", gap: "8px", fontWeight: 600, marginBottom: "14px" }}>
            <Activity size={17} color="#D4AF37" />
            <span>Income &amp; Expense Overview</span>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
            <div>
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: "12px", marginBottom: "5px" }}>
                <span style={{ color: "var(--text-secondary)" }}>Sales / Income</span>
                <span className="tabular-nums" style={{ color: "var(--gold-light)" }}>{formatMoney(sales, symbol)}</span>
              </div>
              <div style={{ height: "7px", background: "var(--bg-elevated)", borderRadius: "4px", overflow: "hidden" }}>
                <div style={{ width: `${Math.round((sales / maxFlow) * 100)}%`, height: "100%", background: "var(--gold-primary)" }} />
              </div>
            </div>

            <div>
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: "12px", marginBottom: "5px" }}>
                <span style={{ color: "var(--text-secondary)" }}>Purchases / Expense</span>
                <span className="tabular-nums" style={{ color: "var(--text-primary)" }}>{formatMoney(purchases, symbol)}</span>
              </div>
              <div style={{ height: "7px", background: "var(--bg-elevated)", borderRadius: "4px", overflow: "hidden" }}>
                <div style={{ width: `${Math.round((purchases / maxFlow) * 100)}%`, height: "100%", background: "#64748B" }} />
              </div>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px", marginTop: "4px" }}>
              <div style={{ padding: "10px 12px", borderRadius: "8px", background: "var(--bg-elevated)", border: "1px solid var(--border-subtle)" }}>
                <div style={{ fontSize: "11px", color: "var(--text-muted)" }}>Active Ledgers</div>
                <div className="tabular-nums" style={{ fontSize: "18px", fontWeight: 700, marginTop: "2px" }}>
                  {summary?.ledgerCount ?? 0}
                </div>
              </div>
              <div style={{ padding: "10px 12px", borderRadius: "8px", background: "var(--bg-elevated)", border: "1px solid var(--border-subtle)" }}>
                <div style={{ fontSize: "11px", color: "var(--text-muted)" }}>Vouchers</div>
                <div className="tabular-nums" style={{ fontSize: "18px", fontWeight: 700, marginTop: "2px" }}>
                  {summary?.voucherCount ?? 0}
                </div>
              </div>
            </div>

            <div style={{ fontSize: "11px", color: "var(--text-muted)", lineHeight: 1.5 }}>
              All figures are sourced directly from Sammy Prime&apos;s local SQLite database.
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
