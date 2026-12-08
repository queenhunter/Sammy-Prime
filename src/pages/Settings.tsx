import React, { useState } from "react";
import { Settings as SettingsIcon, Save, Keyboard, Search } from "lucide-react";
import { api } from "../api";
import { TALLY_SHORTCUTS } from "../shortcuts/tallyShortcuts";
import type { AppSetting } from "../types";

interface SettingsProps {
  settings: AppSetting[];
  onRefresh: () => Promise<void>;
}

export const Settings: React.FC<SettingsProps> = ({ settings, onRefresh }) => {
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [shortcutQuery, setShortcutQuery] = useState("");

  const filteredShortcuts = TALLY_SHORTCUTS.filter(
    (s) =>
      s.keys.toLowerCase().includes(shortcutQuery.toLowerCase()) ||
      s.action.toLowerCase().includes(shortcutQuery.toLowerCase()) ||
      s.context.toLowerCase().includes(shortcutQuery.toLowerCase())
  );

  const handleSave = async (key: string, currentValue: string) => {
    const val = drafts[key] ?? currentValue;
    setSavingKey(key);
    try {
      await api.updateAppSetting(key, val);
      await onRefresh();
    } finally {
      setSavingKey(null);
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
      <div className="card">
        <div style={{ display: "flex", alignItems: "center", gap: "8px", fontWeight: 600, marginBottom: "16px" }}>
          <SettingsIcon size={17} color="#D4AF37" />
          <span>Application Settings</span>
        </div>
        <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Setting Key</th>
              <th>Value</th>
              <th>Last Updated</th>
              <th style={{ textAlign: "right" }}>Save</th>
            </tr>
          </thead>
          <tbody>
            {settings.map((s) => (
              <tr key={s.key}>
                <td className="tabular-nums" style={{ color: "#F1F5F9" }}>{s.key}</td>
                <td>
                  <input
                    className="input"
                    value={drafts[s.key] ?? s.value}
                    onChange={(e) =>
                      setDrafts((prev) => ({ ...prev, [s.key]: e.target.value }))
                    }
                    style={{ width: "260px" }}
                  />
                </td>
                <td className="tabular-nums">{s.updatedAt}</td>
                <td style={{ textAlign: "right" }}>
                  <button
                    type="button"
                    className="btn btn-outline"
                    style={{ padding: "5px 10px", fontSize: "12px" }}
                    disabled={savingKey === s.key}
                    onClick={() => handleSave(s.key, s.value)}
                  >
                    <Save size={13} />
                    <span>{savingKey === s.key ? "Saving..." : "Save"}</span>
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      </div>

      <div className="card">
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "14px", gap: "12px", flexWrap: "wrap" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "8px", fontWeight: 600 }}>
            <Keyboard size={17} color="#D4AF37" />
            <span>TallyPrime 6.2 Keyboard Shortcut Reference</span>
          </div>
          <div style={{ position: "relative" }}>
            <Search size={14} color="#64748B" style={{ position: "absolute", left: "10px", top: "9px" }} />
            <input
              className="input"
              placeholder="Search shortcuts..."
              value={shortcutQuery}
              onChange={(e) => setShortcutQuery(e.target.value)}
              style={{ width: "240px", paddingLeft: "30px" }}
            />
          </div>
        </div>
        <div className="table-wrap">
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
              {filteredShortcuts.map((s) => (
                <tr key={s.id}>
                  <td><span className="badge badge-gold tabular-nums">{s.keys}</span></td>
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
