import React from "react";
import {
  LayoutDashboard,
  Building2,
  BookOpen,
  FileSpreadsheet,
  TrendingUp,
  ShoppingCart,
  Package,
  Landmark,
  BarChart3,
  DatabaseBackup,
  Settings,
  Wifi,
  Users,
  Shield,
  ScrollText,
} from "lucide-react";
import type { NavSection } from "../types";

interface SidebarProps {
  active: NavSection;
  onSelect: (section: NavSection) => void;
}

const NAV_ITEMS: { id: NavSection; label: string; hint?: string; icon: React.ReactNode }[] = [
  { id: "gateway", label: "Gateway of Sammy", hint: "Home", icon: <BookOpen size={17} /> },
  { id: "dashboard", label: "Dashboard", hint: "Esc", icon: <LayoutDashboard size={17} /> },
  { id: "companies", label: "Company Management", hint: "Alt+F3", icon: <Building2 size={17} /> },
  { id: "accounting", label: "Accounting", hint: "F10", icon: <BookOpen size={17} /> },
  { id: "vouchers", label: "Vouchers", hint: "F4–F7", icon: <FileSpreadsheet size={17} /> },
  { id: "sales", label: "Sales", hint: "F8", icon: <TrendingUp size={17} /> },
  { id: "purchase", label: "Purchase", hint: "F9", icon: <ShoppingCart size={17} /> },
  { id: "inventory", label: "Inventory", hint: "Alt+F7", icon: <Package size={17} /> },
  { id: "banking", label: "Banking", hint: "F5/F6", icon: <Landmark size={17} /> },
  { id: "reports", label: "Financial Reports", hint: "Ctrl+G", icon: <BarChart3 size={17} /> },
  { id: "import", label: "Import Data (Excel)", icon: <FileSpreadsheet size={17} /> },
  { id: "backup", label: "Backup & Restore", icon: <DatabaseBackup size={17} /> },
  { id: "network", label: "Network (Host/Client)", icon: <Wifi size={17} /> },
  { id: "users", label: "User Management", icon: <Users size={17} /> },
  { id: "roles", label: "Roles & Permissions", icon: <Shield size={17} /> },
  { id: "audit", label: "Audit Logs", icon: <ScrollText size={17} /> },
  { id: "settings", label: "Settings", hint: "F12", icon: <Settings size={17} /> },
];

export const Sidebar: React.FC<SidebarProps> = ({ active, onSelect }) => {
  return (
    <aside className="sidebar">
      <div className="sidebar-brand">
        <div className="brand-title">
          <div className="brand-badge">SP</div>
          <span>SAMMY PRIME</span>
        </div>
        <div className="brand-tagline">Your Business. Your Numbers. Your Control.</div>
      </div>

      <nav className="sidebar-nav" aria-label="Main Navigation">
        {NAV_ITEMS.map((item) => (
          <button
            key={item.id}
            type="button"
            className={`nav-item ${active === item.id ? "active" : ""}`}
            onClick={() => onSelect(item.id)}
          >
            {item.icon}
            <span style={{ flex: 1 }}>{item.label}</span>
            {item.hint && (
              <span style={{ fontSize: "10px", color: "var(--text-muted)", fontFamily: "monospace" }}>
                {item.hint}
              </span>
            )}
          </button>
        ))}
      </nav>

      <div className="sidebar-footer">
        <span>Phase 1 Foundation</span>
        <span className="badge badge-gold">v0.1.0</span>
      </div>
    </aside>
  );
};
