import React, { useCallback, useEffect, useRef, useState } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { api } from "./api";
import { Sidebar } from "./components/Sidebar";
import { GoToModal, HelpModal } from "./components/ShortcutModals";
import { Dashboard } from "./pages/Dashboard";
import { CompanyManagement } from "./pages/CompanyManagement";
import { BackupRestore } from "./pages/BackupRestore";
import { Settings } from "./pages/Settings";
import { NetworkMode } from "./pages/NetworkMode";
import { UserManagement } from "./pages/UserManagement";
import { RolesPermissions } from "./pages/RolesPermissions";
import { AuditLogs } from "./pages/AuditLogs";
import { ImportData } from "./pages/ImportData";
import { Gateway } from "./pages/Gateway";
import { VoucherEntry } from "./pages/VoucherEntry";
import { Masters } from "./pages/Masters";
import { Reports } from "./pages/Reports";
import type {
  AppSetting,
  BackupRecord,
  Company,
  DashboardSummary,
  FinancialYear,
  ImportHistoryRecord,
  NavSection,
  TallyReadinessStatus,
} from "./types";

const SECTION_TITLES: Record<NavSection, string> = {
  gateway: "Gateway of Sammy Prime",
  dashboard: "Dashboard",
  companies: "Company Management",
  accounting: "Accounting",
  vouchers: "Vouchers",
  sales: "Sales",
  purchase: "Purchase",
  inventory: "Inventory",
  banking: "Banking",
  reports: "Financial Reports",
  import: "Import Data (Excel)",
  backup: "Backup & Restore",
  network: "Network — Host & Client Mode",
  users: "User Management",
  roles: "Roles & Permissions",
  audit: "Audit Logs",
  settings: "Settings",
};

export const App: React.FC = () => {
  const [activeSection, setActiveSection] = useState<NavSection>("dashboard");
  const [companies, setCompanies] = useState<Company[]>([]);
  const [selectedCompanyId, setSelectedCompanyId] = useState<number | null>(null);
  const [financialYears, setFinancialYears] = useState<FinancialYear[]>([]);
  const [selectedFyId, setSelectedFyId] = useState<number | null>(null);
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [backups, setBackups] = useState<BackupRecord[]>([]);
  const [settings, setSettings] = useState<AppSetting[]>([]);
  const [importHistory, setImportHistory] = useState<ImportHistoryRecord[]>([]);
  const [tallyStatus, setTallyStatus] = useState<TallyReadinessStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showHelp, setShowHelp] = useState(false);
  const [showGoTo, setShowGoTo] = useState(false);
  const companySelectRef = useRef<HTMLSelectElement>(null);
  const fySelectRef = useRef<HTMLSelectElement>(null);

  const loadBaseData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [compList, bkpList, setList, impList, tally] = await Promise.all([
        api.listCompanies(),
        api.listBackups(),
        api.getAppSettings(),
        api.listImportHistory(),
        api.getTallyReadiness(),
      ]);
      setCompanies(compList);
      setBackups(bkpList);
      setSettings(setList);
      setImportHistory(impList);
      setTallyStatus(tally);

      if (compList.length > 0) {
        const cid = selectedCompanyId ?? compList[0].id;
        setSelectedCompanyId(cid);
        const fys = await api.listFinancialYears(cid);
        setFinancialYears(fys);
        const currentFy = fys.find((f) => f.isCurrent) ?? fys[0] ?? null;
        const fyId = currentFy ? currentFy.id : null;
        setSelectedFyId(fyId);
        const dash = await api.getDashboardSummary(cid, fyId);
        setSummary(dash);
      } else {
        setFinancialYears([]);
        setSelectedFyId(null);
        const dash = await api.getDashboardSummary(null, null);
        setSummary(dash);
      }
    } catch (err) {
      setError(String(err));
    } finally {
      setLoading(false);
    }
  }, [selectedCompanyId]);

  useEffect(() => {
    loadBaseData();
  }, [loadBaseData]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target?.tagName === "INPUT" ||
        target?.tagName === "TEXTAREA" ||
        target?.tagName === "SELECT" ||
        target?.isContentEditable;

      if (e.key === "F1") {
        e.preventDefault();
        setShowHelp((v) => !v);
        return;
      }
      if (e.key === "Escape") {
        if (showHelp) { setShowHelp(false); return; }
        if (showGoTo) { setShowGoTo(false); return; }
        setActiveSection("dashboard");
        return;
      }
      if (e.altKey && e.key.toLowerCase() === "g") {
        e.preventDefault();
        setShowGoTo((v) => !v);
        return;
      }
      if (e.ctrlKey && e.key.toLowerCase() === "g") {
        e.preventDefault();
        setActiveSection("reports");
        return;
      }
      if (e.ctrlKey && e.key.toLowerCase() === "q") {
        e.preventDefault();
        getCurrentWindow().close().catch(() => {});
        return;
      }
      if (e.ctrlKey && e.key.toLowerCase() === "p") {
        e.preventDefault();
        window.print();
        return;
      }
      if (e.altKey && e.key.toLowerCase() === "p") {
        e.preventDefault();
        window.print();
        return;
      }
      if (e.ctrlKey && e.key.toLowerCase() === "a") {
        if (!isTyping) {
          e.preventDefault();
          window.dispatchEvent(new CustomEvent("sammy:accept"));
        }
        return;
      }
      if (e.altKey && e.key.toLowerCase() === "c") {
        e.preventDefault();
        setActiveSection("companies");
        return;
      }
      if (e.key === "F2") { e.preventDefault(); fySelectRef.current?.focus(); return; }
      if (e.key === "F3" && e.altKey) { e.preventDefault(); setActiveSection("companies"); return; }
      if (e.key === "F3" && e.ctrlKey) {
        e.preventDefault();
        setSelectedCompanyId(null);
        setSelectedFyId(null);
        return;
      }
      if (e.key === "F3") { e.preventDefault(); companySelectRef.current?.focus(); return; }
      if (e.key === "F4") { e.preventDefault(); setActiveSection("vouchers"); return; }
      if (e.key === "F5" && e.altKey) { e.preventDefault(); setActiveSection("purchase"); return; }
      if (e.key === "F5") { e.preventDefault(); setActiveSection("banking"); return; }
      if (e.key === "F6" && e.altKey) { e.preventDefault(); setActiveSection("sales"); return; }
      if (e.key === "F6") { e.preventDefault(); setActiveSection("banking"); return; }
      if (e.key === "F7" && e.altKey) { e.preventDefault(); setActiveSection("inventory"); return; }
      if (e.key === "F7") { e.preventDefault(); setActiveSection("vouchers"); return; }
      if (e.key === "F8" && e.altKey) { e.preventDefault(); setActiveSection("sales"); return; }
      if (e.key === "F8") { e.preventDefault(); setActiveSection("sales"); return; }
      if (e.key === "F9" && e.altKey) { e.preventDefault(); setActiveSection("purchase"); return; }
      if (e.key === "F9") { e.preventDefault(); setActiveSection("purchase"); return; }
      if (e.key === "F10") { e.preventDefault(); setActiveSection("accounting"); return; }
      if (e.key === "F11") { e.preventDefault(); setActiveSection("companies"); return; }
      if (e.key === "F12") { e.preventDefault(); setActiveSection("settings"); return; }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [showHelp, showGoTo]);

  const handleCompanyChange = async (cid: number) => {
    setSelectedCompanyId(cid);
    const fys = await api.listFinancialYears(cid);
    setFinancialYears(fys);
    const currentFy = fys.find((f) => f.isCurrent) ?? fys[0] ?? null;
    const fyId = currentFy ? currentFy.id : null;
    setSelectedFyId(fyId);
    const dash = await api.getDashboardSummary(cid, fyId);
    setSummary(dash);
  };

  const handleFyChange = async (fyId: number) => {
    setSelectedFyId(fyId);
    const dash = await api.getDashboardSummary(selectedCompanyId, fyId);
    setSummary(dash);
  };

  const selectedCompany = companies.find((c) => c.id === selectedCompanyId) ?? null;

  return (
    <div className="app-shell">
      <Sidebar active={activeSection} onSelect={setActiveSection} />

      <div className="main-area">
        <header className="topbar">
          <div className="topbar-title">{SECTION_TITLES[activeSection]}</div>
          <div className="topbar-controls">
            <select
              ref={companySelectRef}
              className="select"
              aria-label="Select Company"
              title="Switch Company (F3)"
              value={selectedCompanyId ?? ""}
              onChange={(e) => e.target.value && handleCompanyChange(Number(e.target.value))}
              disabled={companies.length === 0}
            >
              {companies.length === 0 ? (
                <option value="">No Company</option>
              ) : (
                companies.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))
              )}
            </select>

            <select
              ref={fySelectRef}
              className="select"
              aria-label="Select Financial Year"
              title="Change Period (F2)"
              value={selectedFyId ?? ""}
              onChange={(e) => e.target.value && handleFyChange(Number(e.target.value))}
              disabled={financialYears.length === 0}
            >
              {financialYears.length === 0 ? (
                <option value="">No Financial Year</option>
              ) : (
                financialYears.map((fy) => (
                  <option key={fy.id} value={fy.id}>
                    {fy.label}
                  </option>
                ))
              )}
            </select>
          </div>
        </header>

        <main className="content-scroll">
          {activeSection === "dashboard" && (
            <Dashboard
              company={selectedCompany}
              summary={summary}
              loading={loading}
              error={error}
              onNavigate={setActiveSection}
            />
          )}

          {activeSection === "companies" && (
            <CompanyManagement
              companies={companies}
              importHistory={importHistory}
              tallyStatus={tallyStatus}
              onCreated={loadBaseData}
            />
          )}

          {activeSection === "import" && (
            <ImportData
              companyId={selectedCompanyId}
              financialYearId={selectedFyId}
              importHistory={importHistory}
              onImported={loadBaseData}
            />
          )}

          {activeSection === "backup" && (
            <BackupRestore backups={backups} onRefresh={loadBaseData} />
          )}

          {activeSection === "network" && <NetworkMode />}

          {activeSection === "users" && <UserManagement companies={companies} />}

          {activeSection === "roles" && <RolesPermissions />}

          {activeSection === "audit" && <AuditLogs />}

          {activeSection === "settings" && (
            <Settings settings={settings} onRefresh={loadBaseData} />
          )}

          {activeSection === "gateway" && (
            <Gateway company={selectedCompany} onNavigate={setActiveSection} />
          )}

          {activeSection === "accounting" && <Masters company={selectedCompany} />}

          {activeSection === "vouchers" && (
            <VoucherEntry
              company={selectedCompany}
              fy={financialYears.find((f) => f.id === selectedFyId) ?? null}
              initialType="Journal"
              onNavigate={setActiveSection}
              onSaved={loadBaseData}
            />
          )}

          {activeSection === "sales" && (
            <VoucherEntry
              company={selectedCompany}
              fy={financialYears.find((f) => f.id === selectedFyId) ?? null}
              initialType="Sales"
              onNavigate={setActiveSection}
              onSaved={loadBaseData}
            />
          )}

          {activeSection === "purchase" && (
            <VoucherEntry
              company={selectedCompany}
              fy={financialYears.find((f) => f.id === selectedFyId) ?? null}
              initialType="Purchase"
              onNavigate={setActiveSection}
              onSaved={loadBaseData}
            />
          )}

          {activeSection === "inventory" && (
            <Reports company={selectedCompany} fy={financialYears.find((f) => f.id === selectedFyId) ?? null} initialTab="stock" />
          )}

          {activeSection === "banking" && (
            <VoucherEntry
              company={selectedCompany}
              fy={financialYears.find((f) => f.id === selectedFyId) ?? null}
              initialType="Payment"
              onNavigate={setActiveSection}
              onSaved={loadBaseData}
            />
          )}

          {activeSection === "reports" && (
            <Reports company={selectedCompany} fy={financialYears.find((f) => f.id === selectedFyId) ?? null} initialTab="daybook" />
          )}
        </main>
      </div>

      {showHelp && <HelpModal onClose={() => setShowHelp(false)} />}
      {showGoTo && (
        <GoToModal
          onSelect={(s) => setActiveSection(s)}
          onClose={() => setShowGoTo(false)}
        />
      )}
    </div>
  );
};

export default App;
