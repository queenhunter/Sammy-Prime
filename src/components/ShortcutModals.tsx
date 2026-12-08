import React, { useState } from "react";
import { X, Search, Keyboard, Compass } from "lucide-react";
import { TALLY_SHORTCUTS } from "../shortcuts/tallyShortcuts";
import type { NavSection } from "../types";

interface HelpModalProps {
  onClose: () => void;
}

export const HelpModal: React.FC<HelpModalProps> = ({ onClose }) => {
  const [query, setQuery] = useState("");
  const filtered = TALLY_SHORTCUTS.filter(
    (s) =>
      s.keys.toLowerCase().includes(query.toLowerCase()) ||
      s.action.toLowerCase().includes(query.toLowerCase()) ||
      s.context.toLowerCase().includes(query.toLowerCase())
  );

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(5, 9, 18, 0.78)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        zIndex: 50,
      }}
      onClick={onClose}
    >
      <div
        className="card card-gold"
        style={{ width: "680px", maxHeight: "80vh", display: "flex", flexDirection: "column", gap: "14px" }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "8px", fontWeight: 600, fontSize: "15px" }}>
            <Keyboard size={18} color="#D4AF37" />
            <span>TallyPrime 6.2 Keyboard Shortcuts (F1)</span>
          </div>
          <button type="button" className="btn btn-outline" style={{ padding: "4px 8px" }} onClick={onClose}>
            <X size={15} />
          </button>
        </div>

        <div style={{ position: "relative" }}>
          <Search size={14} color="#64748B" style={{ position: "absolute", left: "10px", top: "10px" }} />
          <input
            className="input"
            autoFocus
            placeholder="Search shortcuts (e.g. F8, Sales, Ctrl+A)..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            style={{ width: "100%", paddingLeft: "32px" }}
          />
        </div>

        <div className="table-wrap" style={{ overflowY: "auto", maxHeight: "55vh" }}>
          <table>
            <thead>
              <tr>
                <th>Shortcut</th>
                <th>Action</th>
                <th>Context</th>
                <th>Description</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((s) => (
                <tr key={s.id}>
                  <td>
                    <span className="badge badge-gold tabular-nums">{s.keys}</span>
                  </td>
                  <td style={{ color: "#F1F5F9", fontWeight: 600 }}>{s.action}</td>
                  <td>{s.context}</td>
                  <td>{s.description}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

interface GoToModalProps {
  onSelect: (section: NavSection) => void;
  onClose: () => void;
}

const GOTO_TARGETS: { id: NavSection; label: string; hint: string }[] = [
  { id: "dashboard", label: "Dashboard", hint: "Esc" },
  { id: "companies", label: "Company Management", hint: "Alt+F3 / F11" },
  { id: "accounting", label: "Accounting (Chart of Accounts)", hint: "F10" },
  { id: "vouchers", label: "Vouchers", hint: "F4–F7" },
  { id: "sales", label: "Sales", hint: "F8" },
  { id: "purchase", label: "Purchase", hint: "F9" },
  { id: "inventory", label: "Inventory", hint: "Alt+F7" },
  { id: "banking", label: "Banking", hint: "F5 / F6" },
  { id: "reports", label: "Financial Reports", hint: "Ctrl+G" },
  { id: "backup", label: "Backup & Restore", hint: "Tally Import" },
  { id: "settings", label: "Settings", hint: "F12" },
];

export const GoToModal: React.FC<GoToModalProps> = ({ onSelect, onClose }) => {
  const [query, setQuery] = useState("");
  const filtered = GOTO_TARGETS.filter((t) =>
    t.label.toLowerCase().includes(query.toLowerCase())
  );

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(5, 9, 18, 0.78)",
        display: "flex",
        alignItems: "flex-start",
        justifyContent: "center",
        paddingTop: "12vh",
        zIndex: 50,
      }}
      onClick={onClose}
    >
      <div
        className="card card-gold"
        style={{ width: "460px", display: "flex", flexDirection: "column", gap: "12px" }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "8px", fontWeight: 600 }}>
            <Compass size={17} color="#D4AF37" />
            <span>Go To (Alt+G)</span>
          </div>
          <button type="button" className="btn btn-outline" style={{ padding: "4px 8px" }} onClick={onClose}>
            <X size={14} />
          </button>
        </div>

        <input
          className="input"
          autoFocus
          placeholder="Type module or report name..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && filtered.length > 0) {
              onSelect(filtered[0].id);
              onClose();
            }
          }}
        />

        <div style={{ display: "flex", flexDirection: "column", gap: "4px", maxHeight: "300px", overflowY: "auto" }}>
          {filtered.map((t) => (
            <button
              key={t.id}
              type="button"
              className="nav-item"
              style={{ justifyContent: "space-between" }}
              onClick={() => {
                onSelect(t.id);
                onClose();
              }}
            >
              <span>{t.label}</span>
              <span className="badge badge-muted tabular-nums">{t.hint}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
