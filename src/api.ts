import { invoke } from "@tauri-apps/api/core";
import type {
  AppSetting,
  BackupRecord,
  Company,
  CreateCompanyInput,
  DashboardSummary,
  DetectedTallySource,
  FinancialYear,
  ImportHistoryRecord,
  TallyConnectionTest,
  TallyImportResult,
  TallyPreview,
  TallyReadinessStatus,
} from "./types";

export const api = {
  listCompanies: () => invoke<Company[]>("list_companies"),
  createCompany: (input: CreateCompanyInput) =>
    invoke<Company>("create_company", { input }),
  listFinancialYears: (companyId: number) =>
    invoke<FinancialYear[]>("list_financial_years", { companyId }),
  getDashboardSummary: (
    companyId: number | null,
    financialYearId: number | null
  ) =>
    invoke<DashboardSummary>("get_dashboard_summary", {
      companyId,
      financialYearId,
    }),
  createBackup: (notes?: string) =>
    invoke<BackupRecord>("create_backup", { notes: notes ?? null }),
  listBackups: () => invoke<BackupRecord[]>("list_backups"),
  verifyDbIntegrity: () => invoke<string>("verify_db_integrity"),
  restoreBackup: (backupId: number) =>
    invoke<string>("restore_backup", { backupId }),
  getAppSettings: () => invoke<AppSetting[]>("get_app_settings"),
  updateAppSetting: (key: string, value: string) =>
    invoke<void>("update_app_setting", { key, value }),
  listImportHistory: () =>
    invoke<ImportHistoryRecord[]>("list_import_history"),
  getTallyReadiness: () =>
    invoke<TallyReadinessStatus>("get_tally_readiness"),
  scanTallyBackups: (customDir?: string) =>
    invoke<DetectedTallySource[]>("scan_tally_backups", {
      customDir: customDir ?? null,
    }),
  testTallyXmlConnection: () =>
    invoke<TallyConnectionTest>("test_tally_xml_connection"),
  previewTallyImport: (companyName: string) =>
    invoke<TallyPreview>("preview_tally_import", { companyName }),
  importTallyData: (
    companyName: string,
    fyLabel: string,
    fyStart: string,
    fyEnd: string
  ) =>
    invoke<TallyImportResult>("import_tally_data", {
      companyName,
      fyLabel,
      fyStart,
      fyEnd,
    }),
  getHostStatus: () => invoke<import("./types").HostStatus>("get_host_status"),
  startHostMode: (port: number) =>
    invoke<import("./types").HostStatus>("start_host_mode", { port }),
  stopHostMode: () => invoke<import("./types").HostStatus>("stop_host_mode"),
  testClientConnection: (hostUrl: string) =>
    invoke<string>("test_client_connection", { hostUrl }),
  checkSuperAdminExists: () => invoke<boolean>("check_super_admin_exists"),
  setupSuperAdmin: (username: string, fullName: string, password: string) =>
    invoke<import("./types").LoginResponse>("setup_super_admin", {
      username,
      fullName,
      password,
    }),
  loginLocal: (username: string, password: string) =>
    invoke<import("./types").LoginResponse>("login_local", {
      username,
      password,
    }),
  listUsers: () => invoke<import("./types").UserRecord[]>("list_users"),
  createUser: (input: {
    username: string;
    fullName: string;
    email?: string;
    password: string;
    roleId: number;
    companyIds: number[];
  }) => invoke<number>("create_user", { input }),
  toggleUserActive: (userId: number, active: boolean) =>
    invoke<void>("toggle_user_active", { userId, active }),
  listRoles: () => invoke<import("./types").RoleRecord[]>("list_roles"),
  listAuditLogs: () =>
    invoke<import("./types").AuditLogRecord[]>("list_audit_logs"),
  importExcelData: (req: {
    companyId: number;
    financialYearId: number | null;
    category: string;
    fileName: string;
    rows: Record<string, string>[];
  }) =>
    invoke<{
      category: string;
      fileName: string;
      totalRows: number;
      importedCount: number;
      skippedCount: number;
      failedCount: number;
      errors: string[];
    }>("import_excel_data", { req }),
};
