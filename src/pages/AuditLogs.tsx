import React, { useEffect, useState } from "react";
import { ScrollText } from "lucide-react";
import { api } from "../api";
import type { AuditLogRecord } from "../types";

export const AuditLogs: React.FC = () => {
  const [logs, setLogs] = useState<AuditLogRecord[]>([]);

  useEffect(() => {
    api.listAuditLogs().then(setLogs).catch(() => {});
  }, []);

  return (
    <div className="card">
      <div style={{ display: "flex", alignItems: "center", gap: "8px", fontWeight: 600, marginBottom: "14px" }}>
        <ScrollText size={17} color="#D4AF37" />
        <span>Audit Logs ({logs.length})</span>
      </div>
      {logs.length === 0 ? (
        <div style={{ fontSize: "13px", color: "var(--text-muted)" }}>No audit events recorded yet.</div>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Timestamp</th>
                <th>User</th>
                <th>Action</th>
                <th>Details</th>
              </tr>
            </thead>
            <tbody>
              {logs.map((l) => (
                <tr key={l.id}>
                  <td className="tabular-nums">{l.createdAt}</td>
                  <td style={{ color: "var(--text-primary)", fontWeight: 600 }}>{l.username}</td>
                  <td><span className="badge badge-gold">{l.action}</span></td>
                  <td>{l.details ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
