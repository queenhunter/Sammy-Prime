export interface TallyShortcutDef {
  id: string;
  keys: string;
  action: string;
  context: string;
  description: string;
}

export const TALLY_SHORTCUTS: TallyShortcutDef[] = [
  { id: "help", keys: "F1", action: "Help", context: "Global", description: "Open TallyPrime-compatible Help & Shortcut Reference" },
  { id: "date", keys: "F2", action: "Change Date / Period", context: "Gateway / Reports", description: "Switch active Financial Year or date period" },
  { id: "company", keys: "F3", action: "Switch Open Company", context: "Global", description: "Focus Company selector to switch open company" },
  { id: "select_company", keys: "Alt+F3", action: "Select Company", context: "Global", description: "Open Company Management to select or create a company" },
  { id: "shut_company", keys: "Ctrl+F3", action: "Shut Company", context: "Global", description: "Clear active company selection" },
  { id: "contra", keys: "F4", action: "Contra Voucher", context: "Vouchers", description: "Open Vouchers (Contra context)" },
  { id: "payment", keys: "F5", action: "Payment Voucher", context: "Vouchers", description: "Open Vouchers (Payment context)" },
  { id: "receipt", keys: "F6", action: "Receipt Voucher", context: "Vouchers", description: "Open Vouchers (Receipt context)" },
  { id: "journal", keys: "F7", action: "Journal Voucher", context: "Vouchers", description: "Open Vouchers (Journal context)" },
  { id: "sales", keys: "F8", action: "Sales Voucher", context: "Vouchers / Sales", description: "Open Sales module" },
  { id: "purchase", keys: "F9", action: "Purchase Voucher", context: "Vouchers / Purchase", description: "Open Purchase module" },
  { id: "other_vouchers", keys: "F10", action: "Voucher / Master List", context: "Vouchers / Masters", description: "Open Accounting & Master List" },
  { id: "features", keys: "F11", action: "Company Features", context: "Global", description: "Open Company Management & Tally Features" },
  { id: "config", keys: "F12", action: "Configuration", context: "Global", description: "Open Application Settings" },
  { id: "accept", keys: "Ctrl+A", action: "Accept / Save", context: "Forms", description: "Submit or save the active form" },
  { id: "back", keys: "Esc", action: "Back / Close", context: "Global", description: "Close active modal or return to Dashboard" },
  { id: "goto", keys: "Alt+G", action: "Go To", context: "Global", description: "Open Go To quick navigation palette" },
  { id: "switch_report", keys: "Ctrl+G", action: "Switch Report", context: "Reports", description: "Open Financial Reports switcher" },
  { id: "create_master", keys: "Alt+C", action: "Create Master", context: "Entry / Forms", description: "Jump to Company / Master creation" },
  { id: "print", keys: "Ctrl+P", action: "Print", context: "Vouchers / Reports", description: "Print current view" },
  { id: "print_menu", keys: "Alt+P", action: "Print Menu", context: "Vouchers / Reports", description: "Open print dialog" },
  { id: "quit", keys: "Ctrl+Q", action: "Quit Application", context: "Global", description: "Exit Sammy Prime" },
  { id: "debit_note", keys: "Alt+F5", action: "Debit Note", context: "Vouchers", description: "Open Purchase / Debit Note context" },
  { id: "credit_note", keys: "Alt+F6", action: "Credit Note", context: "Vouchers", description: "Open Sales / Credit Note context" },
  { id: "stock_journal", keys: "Alt+F7", action: "Stock Journal", context: "Inventory", description: "Open Inventory module" },
  { id: "delivery_note", keys: "Alt+F8", action: "Delivery Note", context: "Inventory / Sales", description: "Open Sales / Delivery context" },
  { id: "receipt_note", keys: "Alt+F9", action: "Receipt Note", context: "Inventory / Purchase", description: "Open Purchase / Receipt Note context" },
  { id: "nav_next", keys: "Tab / Enter", action: "Next Field", context: "Forms & Tables", description: "Move to next field or confirm selection" },
  { id: "nav_prev", keys: "Shift+Tab", action: "Previous Field", context: "Forms & Tables", description: "Move to previous field" },
  { id: "drill_down", keys: "Ctrl+Enter", action: "Alter / Drill Down", context: "Tables & Reports", description: "Inspect or alter highlighted item" },
];
