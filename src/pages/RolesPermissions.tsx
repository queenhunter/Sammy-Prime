import React, { useEffect, useState } from "react";
import { Shield } from "lucide-react";
import { api } from "../api";
import type { RoleRecord } from "../types";

export const RolesPermissions: React.FC = () => {
  const [roles, setRoles] = useState<RoleRecord[]>([]);

  useEffect(() => {
    api.listRoles().then(setRoles).catch(() => {});
  }, []);

  return (
    <div className="card">
      <div style={{ display: "flex", alignItems: "center", gap: "8px", fontWeight: 600, marginBottom: "14px" }}>
        <Shield size={17} color="#D4AF37" />
        <span>Roles &amp; Permissions</span>
      </div>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Role</th>
              <th>Description</th>
              <th>Type</th>
            </tr>
          </thead>
          <tbody>
            {roles.map((r) => (
              <tr key={r.id}>
                <td><span className="badge badge-gold">{r.name}</span></td>
                <td>{r.description ?? "—"}</td>
                <td><span className="badge badge-muted">{r.isSystem ? "System Default" : "Custom"}</span></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
