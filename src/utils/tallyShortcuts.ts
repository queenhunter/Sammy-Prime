export interface ShortcutSpec {
  key: string;
  action: string;
  context: "Global" | "Gateway" | "Voucher" | "Master" | "Reports" | "Print/Export";
  status: "Implemented" | "Partial" | "Incompatible";
  notes: string;
}

export const TALLY_SHORTCUT_MATRIX: ShortcutSpec[] = [
  // Global / Navigation
  { key: "F1", action: "Help", context: "Global", status: "Implemented", notes: "Opens TallyPrime Help & Shortcut Reference modal" },
  { key: "Alt+G", action: "Go To", context: "Global", status: "Implemented", notes: "Opens Go To search modal to jump to any screen/report" },
  { key: "Ctrl+G", action: "Switch To", context: "Global", status: "Implemented", notes: "Switches screen without preserving stack" },
  { key: "Esc", action: "Back / Close / Exit", context: "Global", status: "Implemented", notes: "Closes dropdown/modal, pops drill-down, or returns to Gateway" },
  { key: "Ctrl+Q", action: "Quit Screen", context: "Global", status: "Implemented", notes: "Exits current screen immediately to Gateway" },
  { key: "Alt+K", action: "Company Menu", context: "Global", status: "Implemented", notes: "Opens Company Management" },
  { key: "Alt+Y", action: "Data Menu (Backup/Restore)", context: "Global", status: "Implemented", notes: "Opens Backup & Restore" },
  { key: "F3", action: "Change Company", context: "Global", status: "Implemented", notes: "Opens Company Management" },
  { key: "Alt+F3", action: "Select Company", context: "Global", status: "Implemented", notes: "Opens Company Management" },
  { key: "F11", action: "Company Features", context: "Global", status: "Implemented", notes: "Opens Settings / Features" },
  { key: "F12", action: "Configure", context: "Global", status: "Implemented", notes: "Opens Settings / Configuration" },
  { key: "Ctrl+N", action: "Calculator", context: "Global", status: "Incompatible", notes: "Reserved by WebView2/Browser for New Window; use OS Calculator" },

  // Gateway & Masters
  { key: "C", action: "Create Master", context: "Gateway", status: "Implemented", notes: "Opens Masters screen" },
  { key: "V", action: "Vouchers", context: "Gateway", status: "Implemented", notes: "Opens Voucher Entry" },
  { key: "K", action: "Day Book", context: "Gateway", status: "Implemented", notes: "Opens Day Book report" },
  { key: "T", action: "Trial Balance", context: "Gateway", status: "Implemented", notes: "Opens Trial Balance report" },
  { key: "S", action: "Stock Summary", context: "Gateway", status: "Implemented", notes: "Opens Stock Summary report" },
  { key: "I", action: "Import Data", context: "Gateway", status: "Implemented", notes: "Opens 13-Category Excel Import" },
  { key: "B", action: "Backup & Restore", context: "Gateway", status: "Implemented", notes: "Opens Backup & Restore" },
  { key: "Alt+C", action: "Inline Master Creation", context: "Master", status: "Implemented", notes: "Creates Ledger or Stock Item inline from any TallySearchSelect" },
  { key: "Ctrl+A", action: "Accept / Save", context: "Voucher", status: "Implemented", notes: "Saves current Voucher or Master form" },

  // Voucher Entry
  { key: "F2", action: "Change Date", context: "Voucher", status: "Implemented", notes: "Focuses Voucher Date / Report Date filter" },
  { key: "Alt+F2", action: "Change Period", context: "Reports", status: "Implemented", notes: "Focuses Financial Period / Date range" },
  { key: "F4", action: "Contra Voucher", context: "Voucher", status: "Implemented", notes: "Switches to Contra Voucher" },
  { key: "F5", action: "Payment Voucher", context: "Voucher", status: "Implemented", notes: "Switches to Payment Voucher" },
  { key: "F6", action: "Receipt Voucher", context: "Voucher", status: "Implemented", notes: "Switches to Receipt Voucher" },
  { key: "F7", action: "Journal Voucher", context: "Voucher", status: "Implemented", notes: "Switches to Journal Voucher" },
  { key: "F8", action: "Sales Voucher", context: "Voucher", status: "Implemented", notes: "Switches to Sales Voucher" },
  { key: "F9", action: "Purchase Voucher", context: "Voucher", status: "Implemented", notes: "Switches to Purchase Voucher" },
  { key: "Alt+F5", action: "Debit Note", context: "Voucher", status: "Implemented", notes: "Switches to Debit Note" },
  { key: "Alt+F6", action: "Credit Note", context: "Voucher", status: "Implemented", notes: "Switches to Credit Note" },
  { key: "Ctrl+H", action: "Change Mode", context: "Voucher", status: "Implemented", notes: "Toggles Item Invoice vs Accounting Voucher mode" },

  // Reports & Print
  { key: "Enter", action: "Drill Down / Select", context: "Reports", status: "Implemented", notes: "Drills down from Trial Balance into Ledger Vouchers" },
  { key: "Ctrl+P", action: "Print / Export PDF", context: "Print/Export", status: "Implemented", notes: "Exports A4 PDF Invoice or prints current report" },
];
