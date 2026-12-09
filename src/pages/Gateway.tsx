import React, { useEffect, useState } from "react";
import { Wrench, Building2 } from "lucide-react";
import type { Company, NavSection } from "../types";

interface GatewayProps {
  company: Company | null;
  onNavigate: (section: NavSection) => void;
}

interface MenuItem {
  label: string;
  hotkey: string;
  section: NavSection;
  group: string;
}

const MENU_ITEMS: MenuItem[] = [
  { label: "Create / Alter Masters", hotkey: "C", section: "accounting", group: "MASTERS" },
  { label: "Vouchers (F4–F9)", hotkey: "V", section: "vouchers", group: "TRANSACTIONS" },
  { label: "Day Book", hotkey: "K", section: "reports", group: "TRANSACTIONS" },
  { label: "Trial Balance", hotkey: "T", section: "reports", group: "REPORTS" },
  { label: "Stock Summary", hotkey: "S", section: "inventory", group: "REPORTS" },
  { label: "Excel Import (13 Categories)", hotkey: "I", section: "import", group: "UTILITIES" },
  { label: "Backup & Restore / Tally Bridge", hotkey: "B", section: "backup", group: "UTILITIES" },
  { label: "Dashboard Overview", hotkey: "D", section: "dashboard", group: "OVERVIEW" },
];

export const Gateway: React.FC<GatewayProps> = ({ company, onNavigate }) => {
  const [selectedIdx, setSelectedIdx] = useState(0);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;

      if (e.key === "ArrowDown") {
        e.preventDefault();
        setSelectedIdx((i) => (i + 1) % MENU_ITEMS.length);
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setSelectedIdx((i) => (i - 1 + MENU_ITEMS.length) % MENU_ITEMS.length);
      } else if (e.key === "Enter") {
        e.preventDefault();
        onNavigate(MENU_ITEMS[selectedIdx].section);
      } else if (!e.ctrlKey && !e.altKey && !e.metaKey && e.key.length === 1) {
        const match = MENU_ITEMS.find(
          (m) => m.hotkey.toLowerCase() === e.key.toLowerCase()
        );
        if (match) {
          e.preventDefault();
          onNavigate(match.section);
        }
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [selectedIdx, onNavigate]);

  const groups = ["MASTERS", "TRANSACTIONS", "REPORTS", "UTILITIES", "OVERVIEW"];

  return (
    <div style={{ display: "grid", gridTemplateColumns: "1.2fr 1fr", gap: "18px" }}>
      <div className="card card-gold">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "14px" }}>
          <div>
            <div style={{ fontSize: "11px", color: "var(--gold-primary)", fontWeight: 700, letterSpacing: "0.08em" }}>
              GATEWAY OF SAMMY PRIME
            </div>
            <div style={{ fontSize: "18px", fontWeight: 700, marginTop: "2px" }}>
              {company ? company.name : "No Company Selected"}
            </div>
          </div>
          <span className="badge badge-gold">↑ ↓ Enter / Hotkey</span>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
          {groups.map((grp) => (
            <div key={grp}>
              <div style={{ fontSize: "10px", fontWeight: 700, color: "var(--text-muted)", letterSpacing: "0.08em", marginBottom: "4px" }}>
                {grp}
              </div>
              {MENU_ITEMS.filter((m) => m.group === grp).map((item) => {
                const idx = MENU_ITEMS.indexOf(item);
                const active = idx === selectedIdx;
                return (
                  <div
                    key={item.label}
                    onClick={() => onNavigate(item.section)}
                    onMouseEnter={() => setSelectedIdx(idx)}
                    style={{
                      padding: "8px 12px",
                      borderRadius: "6px",
                      cursor: "pointer",
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      background: active ? "rgba(212, 175, 55, 0.16)" : "transparent",
                      border: active ? "1px solid rgba(212, 175, 55, 0.45)" : "1px solid transparent",
                      color: active ? "var(--gold-light)" : "var(--text-primary)",
                      fontSize: "13px",
                      fontWeight: active ? 600 : 400,
                    }}
                  >
                    <span>{item.label}</span>
                    <span className="badge badge-muted">{item.hotkey}</span>
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
        <div className="card">
          <div style={{ display: "flex", alignItems: "center", gap: "8px", fontWeight: 600, marginBottom: "10px" }}>
            <Building2 size={16} color="#D4AF37" />
            <span>Active Company</span>
          </div>
          {company ? (
            <div style={{ fontSize: "13px", color: "var(--text-secondary)", lineHeight: 1.7 }}>
              <div><strong style={{ color: "var(--text-primary)" }}>{company.formalName || company.name}</strong></div>
              <div>Currency: {company.currencySymbol} ({company.currencyCode})</div>
              <div>Books From: {company.booksBeginningFrom ?? "—"}</div>
            </div>
          ) : (
            <button type="button" className="btn btn-gold" onClick={() => onNavigate("companies")}>
              Select or Create Company (Alt+F3)
            </button>
          )}
        </div>

        <div className="card">
          <div style={{ display: "flex", alignItems: "center", gap: "8px", fontWeight: 600, marginBottom: "10px" }}>
            <Wrench size={16} color="#D4AF37" />
            <span>TallyPrime 6.2 Shortcuts</span>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px", fontSize: "12px", color: "var(--text-secondary)" }}>
            <div><span className="badge badge-gold">F4</span> Contra</div>
            <div><span className="badge badge-gold">F5</span> Payment</div>
            <div><span className="badge badge-gold">F6</span> Receipt</div>
            <div><span className="badge badge-gold">F7</span> Journal</div>
            <div><span className="badge badge-gold">F8</span> Sales</div>
            <div><span className="badge badge-gold">F9</span> Purchase</div>
            <div><span className="badge badge-muted">Alt+C</span> Inline Create</div>
            <div><span className="badge badge-muted">Ctrl+A</span> Accept / Save</div>
          </div>
        </div>
      </div>
    </div>
  );
};
