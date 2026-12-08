import React, { useEffect, useState } from "react";
import { Users, UserPlus, ShieldAlert } from "lucide-react";
import { api } from "../api";
import type { Company, RoleRecord, UserRecord } from "../types";

interface UserManagementProps {
  companies: Company[];
}

export const UserManagement: React.FC<UserManagementProps> = ({ companies }) => {
  const [hasSuperAdmin, setHasSuperAdmin] = useState<boolean>(true);
  const [users, setUsers] = useState<UserRecord[]>([]);
  const [roles, setRoles] = useState<RoleRecord[]>([]);
  const [username, setUsername] = useState("");
  const [fullName, setFullName] = useState("");
  const [password, setPassword] = useState("");
  const [roleId, setRoleId] = useState<number>(3);
  const [selectedCompanies, setSelectedCompanies] = useState<number[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = async () => {
    try {
      const [sa, uList, rList] = await Promise.all([
        api.checkSuperAdminExists(),
        api.listUsers(),
        api.listRoles(),
      ]);
      setHasSuperAdmin(sa);
      setUsers(uList);
      setRoles(rList);
      if (rList.length > 0 && !rList.some((r) => r.id === roleId)) {
        setRoleId(rList[0].id);
      }
    } catch (err) {
      setError(String(err));
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleSetupSuperAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api.setupSuperAdmin(username, fullName, password);
      setUsername("");
      setFullName("");
      setPassword("");
      await load();
    } catch (err) {
      setError(String(err));
    } finally {
      setBusy(false);
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api.createUser({
        username,
        fullName,
        password,
        roleId,
        companyIds: selectedCompanies,
      });
      setUsername("");
      setFullName("");
      setPassword("");
      setSelectedCompanies([]);
      await load();
    } catch (err) {
      setError(String(err));
    } finally {
      setBusy(false);
    }
  };

  const handleToggle = async (u: UserRecord) => {
    setError(null);
    try {
      await api.toggleUserActive(u.id, !u.isActive);
      await load();
    } catch (err) {
      setError(String(err));
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
      {!hasSuperAdmin && (
        <div className="card card-gold">
          <div style={{ display: "flex", alignItems: "center", gap: "8px", fontWeight: 600, marginBottom: "10px" }}>
            <ShieldAlert size={18} color="#D4AF37" />
            <span>Initial Super Admin Setup Required</span>
          </div>
          <form onSubmit={handleSetupSuperAdmin} style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr auto", gap: "10px", alignItems: "end" }}>
            <input className="input" placeholder="Super Admin Username" value={username} onChange={(e) => setUsername(e.target.value)} required />
            <input className="input" placeholder="Full Name" value={fullName} onChange={(e) => setFullName(e.target.value)} required />
            <input className="input" type="password" placeholder="Password (min 6 chars)" value={password} onChange={(e) => setPassword(e.target.value)} required />
            <button type="submit" className="btn btn-gold" disabled={busy}>Create Super Admin</button>
          </form>
        </div>
      )}

      {hasSuperAdmin && (
        <div className="card">
          <div style={{ display: "flex", alignItems: "center", gap: "8px", fontWeight: 600, marginBottom: "12px" }}>
            <UserPlus size={17} color="#D4AF37" />
            <span>Create Employee Account</span>
          </div>
          <form onSubmit={handleCreateUser} style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr 1fr auto", gap: "10px", alignItems: "end" }}>
            <input className="input" placeholder="Username" value={username} onChange={(e) => setUsername(e.target.value)} required />
            <input className="input" placeholder="Full Name" value={fullName} onChange={(e) => setFullName(e.target.value)} required />
            <input className="input" type="password" placeholder="Password (min 6 chars)" value={password} onChange={(e) => setPassword(e.target.value)} required />
            <select className="select" value={roleId} onChange={(e) => setRoleId(Number(e.target.value))}>
              {roles.map((r) => (
                <option key={r.id} value={r.id}>{r.name}</option>
              ))}
            </select>
            <button type="submit" className="btn btn-gold" disabled={busy}>Add Employee</button>
          </form>
          {companies.length > 0 && (
            <div style={{ marginTop: "10px", display: "flex", gap: "12px", flexWrap: "wrap", fontSize: "12px", color: "var(--text-secondary)" }}>
              <span>Company Access:</span>
              {companies.map((c) => (
                <label key={c.id} style={{ display: "flex", alignItems: "center", gap: "4px", cursor: "pointer" }}>
                  <input
                    type="checkbox"
                    checked={selectedCompanies.includes(c.id)}
                    onChange={(e) =>
                      setSelectedCompanies((prev) =>
                        e.target.checked ? [...prev, c.id] : prev.filter((id) => id !== c.id)
                      )
                    }
                  />
                  <span>{c.name}</span>
                </label>
              ))}
            </div>
          )}
        </div>
      )}

      {error && <div style={{ color: "var(--danger)", fontSize: "13px" }}>{error}</div>}

      <div className="card">
        <div style={{ display: "flex", alignItems: "center", gap: "8px", fontWeight: 600, marginBottom: "12px" }}>
          <Users size={17} color="#D4AF37" />
          <span>Users ({users.length})</span>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Username</th>
                <th>Full Name</th>
                <th>Role</th>
                <th>Status</th>
                <th>Last Login</th>
                <th style={{ textAlign: "right" }}>Action</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id}>
                  <td style={{ color: "var(--text-primary)", fontWeight: 600 }}>{u.username}</td>
                  <td>{u.fullName}</td>
                  <td><span className="badge badge-gold">{u.roleName}</span></td>
                  <td>
                    <span className={`badge ${u.isActive ? "badge-success" : "badge-muted"}`}>
                      {u.isActive ? "Active" : "Inactive"}
                    </span>
                  </td>
                  <td className="tabular-nums">{u.lastLoginAt ?? "—"}</td>
                  <td style={{ textAlign: "right" }}>
                    <button
                      type="button"
                      className="btn btn-outline"
                      style={{ padding: "4px 10px", fontSize: "12px" }}
                      onClick={() => handleToggle(u)}
                    >
                      {u.isActive ? "Deactivate" : "Reactivate"}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
