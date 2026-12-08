import React, { useEffect, useState } from "react";
import {
  DatabaseBackup,
  ShieldCheck,
  RotateCcw,
  CheckCircle2,
  FolderSearch,
  PlugZap,
  Download,
} from "lucide-react";
import { api } from "../api";
import type {
  BackupRecord,
  DetectedTallySource,
  TallyConnectionTest,
  TallyImportResult,
  TallyPreview,
} from "../types";

interface BackupRestoreProps {
  backups: BackupRecord[];
  onRefresh: () => Promise<void>;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const BackupRestore: React.FC<BackupRestoreProps> = ({
  backups,
  onRefresh,
}) => {
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [tallyHost, setTallyHost] = useState<string>("localhost");
  const [tallyPort, setTallyPort] = useState<string>("9000");
  const [tallySources, setTallySources] = useState<DetectedTallySource[]>([]);
  const [selectedSource, setSelectedSource] = useState<string>("");
  const [connTest, setConnTest] = useState<TallyConnectionTest | null>(null);
  const [companyName, setCompanyName] = useState<string>("");
  const [fyLabel, setFyLabel] = useState<string>("FY 2026-27");
  const [fyStart, setFyStart] = useState<string>("2026-07-01");
  const [fyEnd, setFyEnd] = useState<string>("2027-06-30");
  const [preview, setPreview] = useState<TallyPreview | null>(null);
  const [importResult, setImportResult] = useState<TallyImportResult | null>(null);

  useEffect(() => {
    api.scanTallyBackups().then((list) => {
      setTallySources(list);
      if (list.length > 0) setSelectedSource(list[0].path);
    }).catch(() => {});
    api.getAppSettings().then((settings) => {
      const h = settings.find((s) => s.key === "tally_xml_host")?.value;
      const p = settings.find((s) => s.key === "tally_xml_port")?.value;
      if (h) setTallyHost(h.replace(/^https?:\/\//, ""));
      if (p) setTallyPort(p);
    }).catch(() => {});
  }, []);

  const saveBridgeSettings = async () => {
    const cleanHost = tallyHost.trim() || "localhost";
    const cleanPort = tallyPort.trim() || "9000";
    await api.updateAppSetting("tally_xml_host", cleanHost);
    await api.updateAppSetting("tally_xml_port", cleanPort);
  };

  const handleTestTally = async () => {
    setBusy(true);
    setErrorMsg(null);
    try {
      await saveBridgeSettings();
      const res = await api.testTallyXmlConnection();
      setConnTest(res);
      if (res.companies.length > 0 && !companyName) {
        setCompanyName(res.companies[0]);
      }
    } catch (err) {
      setErrorMsg(String(err));
    } finally {
      setBusy(false);
    }
  };

  const handlePreviewTally = async () => {
    if (!companyName.trim()) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const p = await api.previewTallyImport(companyName.trim());
      setPreview(p);
    } catch (err) {
      setErrorMsg(String(err));
    } finally {
      setBusy(false);
    }
  };

  const handleImportTally = async () => {
    if (!companyName.trim()) return;
    setBusy(true);
    setErrorMsg(null);
    setImportResult(null);
    try {
      const res = await api.importTallyData(companyName.trim(), fyLabel, fyStart, fyEnd);
      setImportResult(res);
      await onRefresh();
    } catch (err) {
      setErrorMsg(String(err));
    } finally {
      setBusy(false);
    }
  };

  const handleCreateBackup = async () => {
    setBusy(true);
    setStatusMsg(null);
    setErrorMsg(null);
    try {
      const rec = await api.createBackup(notes.trim() || undefined);
      setNotes("");
      setStatusMsg(`Backup created: ${rec.fileName} (integrity: ${rec.integrityStatus})`);
      await onRefresh();
    } catch (err) {
      setErrorMsg(String(err));
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyIntegrity = async () => {
    setBusy(true);
    setStatusMsg(null);
    setErrorMsg(null);
    try {
      const res = await api.verifyDbIntegrity();
      setStatusMsg(`Active database integrity check: ${res}`);
    } catch (err) {
      setErrorMsg(String(err));
    } finally {
      setBusy(false);
    }
  };

  const handleRestore = async (backup: BackupRecord) => {
    setBusy(true);
    setStatusMsg(null);
    setErrorMsg(null);
    try {
      const res = await api.restoreBackup(backup.id);
      setStatusMsg(`${res} from ${backup.fileName}`);
      await onRefresh();
    } catch (err) {
      setErrorMsg(String(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
      <div className="card card-gold">
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "12px" }}>
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: "8px", fontWeight: 600, fontSize: "15px" }}>
              <DatabaseBackup size={18} color="#D4AF37" />
              <span>Sammy Prime Database Backup &amp; Integrity</span>
            </div>
            <div style={{ fontSize: "12px", color: "var(--text-secondary)", marginTop: "4px" }}>
              Creates verified SQLite snapshots in Sammy Prime&apos;s backup directory. Original Tally backups in Data/ are never modified.
            </div>
          </div>
          <div style={{ display: "flex", gap: "10px", alignItems: "center" }}>
            <input
              className="input"
              placeholder="Optional backup note..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              style={{ width: "220px" }}
            />
            <button type="button" className="btn btn-gold" onClick={handleCreateBackup} disabled={busy}>
              <DatabaseBackup size={15} />
              <span>Create Backup</span>
            </button>
            <button type="button" className="btn btn-outline" onClick={handleVerifyIntegrity} disabled={busy}>
              <ShieldCheck size={15} />
              <span>Verify Integrity</span>
            </button>
          </div>
        </div>

        {statusMsg && (
          <div style={{ marginTop: "12px", display: "flex", alignItems: "center", gap: "8px", color: "#34D399", fontSize: "13px" }}>
            <CheckCircle2 size={15} />
            <span>{statusMsg}</span>
          </div>
        )}
        {errorMsg && (
          <div style={{ marginTop: "12px", color: "#F87171", fontSize: "13px" }}>{errorMsg}</div>
        )}
      </div>

      <div className="card">
        <div style={{ fontWeight: 600, marginBottom: "14px" }}>
          Backup History ({backups.length})
        </div>
        {backups.length === 0 ? (
          <div className="empty-state">
            <div className="empty-state-title">No Backups Created Yet</div>
            <div className="empty-state-desc">
              Click &ldquo;Create Backup&rdquo; above to generate a verified snapshot of your Sammy Prime SQLite database.
            </div>
          </div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>File Name</th>
                  <th>Created</th>
                  <th>Size</th>
                  <th>Integrity</th>
                  <th>Notes</th>
                  <th style={{ textAlign: "right" }}>Action</th>
                </tr>
              </thead>
              <tbody>
                {backups.map((b) => (
                  <tr key={b.id}>
                    <td className="tabular-nums" style={{ color: "#F1F5F9" }}>{b.fileName}</td>
                    <td className="tabular-nums">{b.createdAt}</td>
                    <td className="tabular-nums">{formatBytes(b.sizeBytes)}</td>
                    <td>
                      <span className="badge badge-success">{b.integrityStatus}</span>
                    </td>
                    <td>{b.notes ?? "—"}</td>
                    <td style={{ textAlign: "right" }}>
                      <button
                        type="button"
                        className="btn btn-outline"
                        style={{ padding: "5px 10px", fontSize: "12px" }}
                        onClick={() => handleRestore(b)}
                        disabled={busy}
                      >
                        <RotateCcw size={13} />
                        <span>Restore</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="card">
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "12px", marginBottom: "14px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "8px", fontWeight: 600 }}>
            <FolderSearch size={17} color="#D4AF37" />
            <span>TallyPrime Bridge Connection (XML / Local)</span>
          </div>
          <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
            <input
              className="input"
              value={tallyHost}
              onChange={(e) => setTallyHost(e.target.value)}
              placeholder="localhost"
              style={{ width: "130px" }}
              aria-label="Tally XML Host"
            />
            <input
              className="input tabular-nums"
              value={tallyPort}
              onChange={(e) => setTallyPort(e.target.value)}
              placeholder="9000"
              style={{ width: "76px" }}
              aria-label="Tally XML Port"
            />
            <button type="button" className="btn btn-outline" onClick={handleTestTally} disabled={busy}>
              <PlugZap size={15} />
              <span>Test &amp; Connect</span>
            </button>
          </div>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px", marginBottom: "14px" }}>
          <div>
            <label style={{ display: "block", fontSize: "12px", color: "var(--text-secondary)", marginBottom: "4px" }}>
              Detected Tally Backups &amp; Data Folders (Read-Only)
            </label>
            <select
              className="select"
              style={{ width: "100%" }}
              value={selectedSource}
              onChange={(e) => setSelectedSource(e.target.value)}
            >
              {tallySources.length === 0 ? (
                <option value="">No TBK/Company folders detected in Data/</option>
              ) : (
                tallySources.map((s) => (
                  <option key={s.path} value={s.path}>
                    {s.name} ({s.sourceType})
                  </option>
                ))
              )}
            </select>
          </div>
          <div>
            <label style={{ display: "block", fontSize: "12px", color: "var(--text-secondary)", marginBottom: "4px" }}>
              Tally Company Name (Discovered via XML)
            </label>
            {connTest && connTest.companies.length > 0 ? (
              <select
                className="select"
                style={{ width: "100%" }}
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
              >
                {connTest.companies.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            ) : (
              <input
                className="input"
                style={{ width: "100%" }}
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                placeholder="Click Test & Connect or enter exact Tally company name..."
              />
            )}
          </div>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr auto auto", gap: "10px", alignItems: "end" }}>
          <div>
            <label style={{ display: "block", fontSize: "12px", color: "var(--text-secondary)", marginBottom: "4px" }}>FY Label</label>
            <input className="input" style={{ width: "100%" }} value={fyLabel} onChange={(e) => setFyLabel(e.target.value)} />
          </div>
          <div>
            <label style={{ display: "block", fontSize: "12px", color: "var(--text-secondary)", marginBottom: "4px" }}>FY Start</label>
            <input className="input" type="date" style={{ width: "100%" }} value={fyStart} onChange={(e) => setFyStart(e.target.value)} />
          </div>
          <div>
            <label style={{ display: "block", fontSize: "12px", color: "var(--text-secondary)", marginBottom: "4px" }}>FY End</label>
            <input className="input" type="date" style={{ width: "100%" }} value={fyEnd} onChange={(e) => setFyEnd(e.target.value)} />
          </div>
          <button type="button" className="btn btn-outline" onClick={handlePreviewTally} disabled={busy || !companyName.trim()}>
            Preview Data
          </button>
          <button type="button" className="btn btn-gold" onClick={handleImportTally} disabled={busy || !companyName.trim()}>
            <Download size={15} />
            <span>Start Import</span>
          </button>
        </div>

        {connTest && (
          <div style={{ marginTop: "12px", fontSize: "12px", color: connTest.connected ? "#34D399" : "#F59E0B" }}>
            {connTest.message}
          </div>
        )}

        {preview && (
          <div style={{ marginTop: "12px", padding: "10px 12px", background: "var(--bg-elevated)", borderRadius: "8px", fontSize: "12px" }}>
            Preview for <strong>{preview.companyName}</strong>: {preview.groupCount} groups, {preview.ledgerCount} ledgers, {preview.stockItemCount} stock items.
          </div>
        )}

        {importResult && (
          <div style={{ marginTop: "12px", padding: "10px 12px", background: "rgba(16, 185, 129, 0.1)", borderRadius: "8px", fontSize: "12px", color: "#34D399" }}>
            Imported <strong>{importResult.companyName}</strong>: {importResult.ledgersImported} ledgers imported, {importResult.recordsSkipped} skipped. Validation: {importResult.validationPassed ? "PASSED" : "FAILED"}.
          </div>
        )}
      </div>
    </div>
  );
};
