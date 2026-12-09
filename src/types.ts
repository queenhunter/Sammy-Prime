export type NavSection =
  | "gateway"
  | "dashboard"
  | "companies"
  | "accounting"
  | "vouchers"
  | "sales"
  | "purchase"
  | "inventory"
  | "banking"
  | "reports"
  | "import"
  | "backup"
  | "network"
  | "users"
  | "roles"
  | "audit"
  | "settings";

export interface Company {
  id: number;
  name: string;
  formalName: string | null;
  currencySymbol: string;
  currencyCode: string;
  country: string | null;
  booksBeginningFrom: string | null;
  isActive: boolean;
}

export interface CreateCompanyInput {
  name: string;
  formalName?: string;
  currencySymbol?: string;
  currencyCode?: string;
  country?: string;
  fyLabel: string;
  fyStartDate: string;
  fyEndDate: string;
}

export interface FinancialYear {
  id: number;
  companyId: number;
  label: string;
  startDate: string;
  endDate: string;
  isCurrent: boolean;
  isLocked: boolean;
}

export interface RecentVoucher {
  id: number;
  voucherNumber: string;
  voucherType: string;
  voucherDate: string;
  partyName: string | null;
  totalAmount: number;
}

export interface DashboardSummary {
  hasData: boolean;
  totalSales: number;
  totalPurchases: number;
  receivables: number;
  payables: number;
  cashAndBank: number;
  voucherCount: number;
  ledgerCount: number;
  recentVouchers: RecentVoucher[];
}

export interface BackupRecord {
  id: number;
  fileName: string;
  filePath: string;
  sizeBytes: number;
  integrityStatus: string;
  notes: string | null;
  createdAt: string;
}

export interface AppSetting {
  key: string;
  value: string;
  updatedAt: string;
}

export interface ImportHistoryRecord {
  id: number;
  sourceType: string;
  sourceLabel: string;
  status: string;
  recordsProcessed: number;
  recordsFailed: number;
  startedAt: string;
  completedAt: string | null;
}

export interface TallyReadinessStatus {
  xmlEndpoint: string;
  odbcDsn: string;
  bulkImportEnabled: boolean;
  validationRequired: boolean;
  message: string;
}

export interface DetectedTallySource {
  name: string;
  path: string;
  sourceType: string;
  sizeBytes: number;
}

export interface TallyConnectionTest {
  connected: boolean;
  endpoint: string;
  companies: string[];
  message: string;
}

export interface TallyPreview {
  companyName: string;
  groupCount: number;
  ledgerCount: number;
  stockItemCount: number;
  voucherCount: number;
  totalDebit: number;
  totalCredit: number;
}

export interface TallyImportResult {
  companyId: number;
  companyName: string;
  groupsImported: number;
  ledgersImported: number;
  stockItemsImported: number;
  vouchersImported: number;
  recordsSkipped: number;
  errors: string[];
  totalDebit: number;
  totalCredit: number;
  validationPassed: boolean;
}

export interface ConnectedClient {
  username: string;
  role: string;
  lastSeen: string;
}

export interface HostStatus {
  running: boolean;
  port: number;
  lanIp: string;
  apiUrl: string;
  connectedClients: ConnectedClient[];
}

export interface AuthUser {
  id: number;
  username: string;
  fullName: string;
  roleName: string;
  permissions: string[];
  companyIds: number[];
  isActive: boolean;
}

export interface LoginResponse {
  token: string;
  expiresAt: string;
  user: AuthUser;
}

export interface UserRecord {
  id: number;
  username: string;
  fullName: string;
  email: string | null;
  roleId: number | null;
  roleName: string;
  isActive: boolean;
  companyIds: number[];
  lastLoginAt: string | null;
}

export interface RoleRecord {
  id: number;
  name: string;
  description: string | null;
  isSystem: boolean;
  permissions: string[];
}

export interface AuditLogRecord {
  id: number;
  username: string;
  action: string;
  companyId: number | null;
  details: string | null;
  createdAt: string;
}

export interface GroupRecord {
  id: number;
  name: string;
  nature: string;
  isPrimary: boolean;
}

export interface LedgerRecord {
  id: number;
  groupId: number;
  groupName: string;
  name: string;
  alias: string | null;
  openingBalance: number;
  openingBalanceType: string;
}

export interface UnitRecord {
  id: number;
  symbol: string;
  formalName: string | null;
}

export interface StockGroupRecord {
  id: number;
  name: string;
}

export interface StockItemRecord {
  id: number;
  stockGroupId: number | null;
  unitId: number | null;
  unitSymbol: string | null;
  name: string;
  alias: string | null;
  sku: string | null;
  openingQty: number;
  openingRate: number;
  openingValue: number;
}

export interface DayBookRow {
  id: number;
  voucherNumber: string;
  voucherType: string;
  voucherDate: string;
  partyName: string | null;
  narration: string | null;
  totalAmount: number;
}

export interface TrialBalanceRow {
  ledgerId: number;
  ledgerName: string;
  groupName: string;
  nature: string;
  debitTotal: number;
  creditTotal: number;
  closingBalance: number;
  closingType: string;
}

export interface StockSummaryRow {
  stockItemId: number;
  name: string;
  unitSymbol: string;
  openingQty: number;
  inQty: number;
  outQty: number;
  closingQty: number;
  closingValue: number;
}
