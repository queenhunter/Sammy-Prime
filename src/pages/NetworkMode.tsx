import React, { useEffect, useState } from "react";
import { Wifi, Server, Laptop, Copy, Check, Play, Square, PlugZap } from "lucide-react";
import { api } from "../api";
import type { HostStatus } from "../types";

export const NetworkMode: React.FC = () => {
  const [hostStatus, setHostStatus] = useState<HostStatus | null>(null);
  const [port, setPort] = useState("8765");
  const [clientUrl, setClientUrl] = useState("");
  const [clientStatus, setClientStatus] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = async () => {
    try {
      const s = await api.getHostStatus();
      setHostStatus(s);
      setPort(String(s.port));
    } catch (err) {
      setError(String(err));
    }
  };

  useEffect(() => {
    refresh();
  }, []);

  const handleStartHost = async () => {
    setBusy(true);
    setError(null);
    try {
      const s = await api.startHostMode(Number(port) || 8765);
      setHostStatus(s);
    } catch (err) {
      setError(String(err));
    } finally {
      setBusy(false);
    }
  };

  const handleStopHost = async () => {
    setBusy(true);
    setError(null);
    try {
      const s = await api.stopHostMode();
      setHostStatus(s);
    } catch (err) {
      setError(String(err));
    } finally {
      setBusy(false);
    }
  };

  const handleCopy = () => {
    if (!hostStatus) return;
    navigator.clipboard.writeText(hostStatus.apiUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleTestClient = async () => {
    if (!clientUrl.trim()) return;
    setBusy(true);
    setClientStatus(null);
    setError(null);
    try {
      const msg = await api.testClientConnection(clientUrl.trim());
      setClientStatus(msg);
      await api.updateAppSetting("client_host_url", clientUrl.trim());
    } catch (err) {
      setError(String(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "16px" }}>
        {/* Host Mode */}
        <div className="card card-gold">
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "14px" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "8px", fontWeight: 600 }}>
              <Server size={18} color="#D4AF37" />
              <span>Host Mode (Central Office Server)</span>
            </div>
            <span className={`badge ${hostStatus?.running ? "badge-success" : "badge-muted"}`}>
              {hostStatus?.running ? "Running" : "Stopped"}
            </span>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: "12px", fontSize: "13px" }}>
            <div style={{ display: "flex", gap: "10px", alignItems: "center" }}>
              <label style={{ color: "var(--text-secondary)", minWidth: "80px" }}>API Port</label>
              <input
                className="input tabular-nums"
                value={port}
                onChange={(e) => setPort(e.target.value)}
                disabled={hostStatus?.running}
                style={{ width: "100px" }}
              />
              {!hostStatus?.running ? (
                <button type="button" className="btn btn-gold" onClick={handleStartHost} disabled={busy}>
                  <Play size={14} />
                  <span>Start Host</span>
                </button>
              ) : (
                <button type="button" className="btn btn-outline" onClick={handleStopHost} disabled={busy}>
                  <Square size={14} />
                  <span>Stop Host</span>
                </button>
              )}
            </div>

            {hostStatus && (
              <div style={{ padding: "12px", background: "var(--bg-elevated)", borderRadius: "8px", border: "1px solid var(--border-subtle)" }}>
                <div style={{ fontSize: "11px", color: "var(--text-muted)" }}>Local Network API Address</div>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginTop: "4px" }}>
                  <span className="tabular-nums" style={{ fontSize: "15px", fontWeight: 700, color: "var(--gold-light)" }}>
                    {hostStatus.apiUrl}
                  </span>
                  <button type="button" className="btn btn-outline" style={{ padding: "4px 10px", fontSize: "12px" }} onClick={handleCopy}>
                    {copied ? <Check size={13} /> : <Copy size={13} />}
                    <span>{copied ? "Copied" : "Copy"}</span>
                  </button>
                </div>
              </div>
            )}

            <div style={{ fontSize: "12px", color: "var(--text-muted)" }}>
              The host computer must remain running and connected to the office LAN so employee computers can read and write to the central SQLite database.
            </div>
          </div>
        </div>

        {/* Client Mode */}
        <div className="card">
          <div style={{ display: "flex", alignItems: "center", gap: "8px", fontWeight: 600, marginBottom: "14px" }}>
            <Laptop size={18} color="#D4AF37" />
            <span>Client Mode (Connect to Office Host)</span>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
            <div>
              <label style={{ display: "block", fontSize: "12px", color: "var(--text-secondary)", marginBottom: "4px" }}>
                Host API Address
              </label>
              <div style={{ display: "flex", gap: "8px" }}>
                <input
                  className="input tabular-nums"
                  style={{ flex: 1 }}
                  value={clientUrl}
                  onChange={(e) => setClientUrl(e.target.value)}
                  placeholder="http://192.168.1.100:8765"
                />
                <button type="button" className="btn btn-gold" onClick={handleTestClient} disabled={busy || !clientUrl.trim()}>
                  <PlugZap size={14} />
                  <span>Test</span>
                </button>
              </div>
            </div>

            {clientStatus && (
              <div style={{ fontSize: "12px", color: "var(--success)" }}>{clientStatus}</div>
            )}
            {error && (
              <div style={{ fontSize: "12px", color: "var(--danger)" }}>{error}</div>
            )}

            <div style={{ fontSize: "12px", color: "var(--text-muted)" }}>
              Clients connect over the local office network via HTTP/JSON API. Direct Windows folder (SMB) access to the SQLite file is never required.
            </div>
          </div>
        </div>
      </div>

      <div className="card">
        <div style={{ display: "flex", alignItems: "center", gap: "8px", fontWeight: 600, marginBottom: "12px" }}>
          <Wifi size={17} color="#D4AF37" />
          <span>Connected Clients ({hostStatus?.connectedClients.length ?? 0})</span>
        </div>
        {!hostStatus || hostStatus.connectedClients.length === 0 ? (
          <div style={{ fontSize: "13px", color: "var(--text-muted)" }}>
            No remote employee clients are currently connected.
          </div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Username</th>
                  <th>Role</th>
                  <th>Last Seen</th>
                </tr>
              </thead>
              <tbody>
                {hostStatus.connectedClients.map((c) => (
                  <tr key={c.username}>
                    <td style={{ color: "var(--text-primary)", fontWeight: 600 }}>{c.username}</td>
                    <td><span className="badge badge-gold">{c.role}</span></td>
                    <td className="tabular-nums">{c.lastSeen}</td>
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
