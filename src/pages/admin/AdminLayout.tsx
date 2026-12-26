import { useState, type ReactNode } from "react";
import {
  Calendar,
  CreditCard,
  ExternalLink,
  FileCheck2,
  FileSpreadsheet,
  FileText,
  IndianRupee,
  LayoutDashboard,
  LogOut,
  Menu,
  RotateCcw,
  Settings,
  ShieldCheck,
  Ticket,
  Users,
  X,
} from "lucide-react";
import { Link } from "@/components/site/Link";
import { type AdminUser } from "@/lib/adminApi";
import { cn } from "@/lib/utils";

export type LiveConnectionState = "live" | "reconnecting" | "offline";

interface NavItem {
  to: string;
  label: string;
  permission: string;
  icon: typeof LayoutDashboard;
}

interface NavGroup {
  heading: string;
  items: NavItem[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    heading: "OVERVIEW",
    items: [
      { to: "/admin", label: "Dashboard", permission: "dashboard:view", icon: LayoutDashboard },
    ],
  },
  {
    heading: "EVENT MANAGEMENT",
    items: [
      { to: "/admin/events", label: "Events", permission: "events:read", icon: Calendar },
      { to: "/admin/cms", label: "Website Editor", permission: "cms:read", icon: FileText },
      { to: "/admin/ticket-pricing", label: "Ticket Pricing", permission: "pricing:read", icon: IndianRupee },
    ],
  },
  {
    heading: "OPERATIONS",
    items: [
      { to: "/admin/bookings", label: "Bookings", permission: "bookings:read", icon: Ticket },
      { to: "/admin/customers", label: "Customers", permission: "customers:read", icon: Users },
    ],
  },
  {
    heading: "FINANCIAL",
    items: [
      { to: "/admin/transactions", label: "Payments", permission: "transactions:read", icon: CreditCard },
      { to: "/admin/receipts", label: "Receipts", permission: "receipts:read", icon: FileCheck2 },
      { to: "/admin/refunds", label: "Refunds", permission: "refunds:read", icon: RotateCcw },
      { to: "/admin/reports", label: "Reports", permission: "reports:read", icon: FileSpreadsheet },
    ],
  },
  {
    heading: "SETTINGS",
    items: [
      { to: "/admin/settings", label: "Business Settings", permission: "settings:read", icon: Settings },
      { to: "/admin/payment-settings", label: "Payment Settings", permission: "payment_settings:read", icon: CreditCard },
      { to: "/admin/users", label: "Administrators", permission: "users:read", icon: ShieldCheck },
    ],
  },
];

interface AdminLayoutProps {
  user: AdminUser;
  pathname: string;
  liveState: LiveConnectionState;
  onLogout: () => Promise<void>;
  children: ReactNode;
}

export function AdminLayout({
  user,
  pathname,
  liveState,
  onLogout,
  children,
}: AdminLayoutProps) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const permSet = new Set(user.permissions);

  const visibleGroups = NAV_GROUPS.map((g) => ({
    ...g,
    items: g.items.filter((i) => permSet.has(i.permission)),
  })).filter((g) => g.items.length > 0);

  const renderNav = (closeDrawer?: () => void) => (
    <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5" aria-label="Admin navigation">
      {visibleGroups.map((group) => (
        <div key={group.heading}>
          <p className="px-3 text-[11px] font-semibold tracking-wider text-white/50">
            {group.heading}
          </p>
          <ul className="mt-1.5 space-y-0.5">
            {group.items.map((item) => {
              const Icon = item.icon;
              const active =
                item.to === "/admin"
                  ? pathname === "/admin"
                  : pathname === item.to || pathname.startsWith(`${item.to}/`);
              return (
                <li key={item.to}>
                  <Link
                    to={item.to}
                    onClick={closeDrawer}
                    className={cn(
                      "flex items-center gap-2.5 rounded-md px-3 py-2 text-[14px] font-medium transition-colors",
                      active
                        ? "bg-emerald text-white font-semibold"
                        : "text-white/80 hover:bg-white/10 hover:text-white"
                    )}
                  >
                    <Icon className="size-4 shrink-0" aria-hidden />
                    <span>{item.label}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}

      {/* Subtle secondary links for authorized roles without cluttering main menu */}
      {(permSet.has("reconciliation:read") || permSet.has("audit:read")) && (
        <div className="border-t border-white/10 pt-3 px-3 space-y-1 text-[13px]">
          {permSet.has("reconciliation:read") && (
            <Link
              to="/admin/reconciliation"
              onClick={closeDrawer}
              className="block py-1 text-white/60 hover:text-white"
            >
              Payment Reconciliation
            </Link>
          )}
          {permSet.has("audit:read") && (
            <Link
              to="/admin/audit-logs"
              onClick={closeDrawer}
              className="block py-1 text-white/60 hover:text-white"
            >
              Activity Log
            </Link>
          )}
        </div>
      )}
    </nav>
  );

  const liveBadge =
    liveState === "live"
      ? { label: "Live", dot: "bg-emerald", text: "text-emerald" }
      : liveState === "reconnecting"
      ? { label: "Reconnecting", dot: "bg-amber-500", text: "text-amber-700" }
      : { label: "Offline", dot: "bg-destructive", text: "text-destructive" };

  return (
    <div className="flex min-h-dvh bg-[#f7f7f5] text-foreground">
      {/* Desktop Sidebar */}
      <aside className="hidden w-60 shrink-0 flex-col bg-nocturne text-white lg:flex">
        <div className="flex h-16 items-center gap-2.5 border-b border-white/10 px-4">
          <img
            src="/ascent-emblem.svg"
            alt="Ascent official emblem"
            className="h-9 w-auto object-contain"
          />
          <div className="min-w-0 leading-tight">
            <p className="truncate text-[15px] font-bold text-white">ASCENT</p>
            <p className="truncate text-[12px] text-white/70">Event Admin</p>
          </div>
        </div>
        {renderNav()}
        <div className="border-t border-white/10 px-4 py-3 text-[12.5px]">
          <p className="truncate font-semibold text-white">{user.name}</p>
          <p className="truncate text-[11.5px] text-white/60">{user.role.replace("_", " ")}</p>
        </div>
      </aside>

      {/* Mobile Sidebar Drawer */}
      {drawerOpen && (
        <div
          className="fixed inset-0 z-50 flex bg-nocturne/70 backdrop-blur-xs lg:hidden"
          onClick={(e) => {
            if (e.target === e.currentTarget) setDrawerOpen(false);
          }}
        >
          <div className="flex w-64 max-w-[85vw] flex-col bg-nocturne text-white shadow-2xl">
            <div className="flex h-16 items-center justify-between border-b border-white/10 px-4">
              <span className="text-[15px] font-bold text-white">ASCENT Admin</span>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label="Close navigation"
                className="grid size-8 place-items-center rounded border border-white/20 text-white"
              >
                <X className="size-4" />
              </button>
            </div>
            {renderNav(() => setDrawerOpen(false))}
          </div>
        </div>
      )}

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-hairline bg-white px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open admin menu"
              className="grid size-9 place-items-center rounded-md border border-hairline text-nocturne lg:hidden"
            >
              <Menu className="size-4" />
            </button>

            <span
              data-testid="admin-live-indicator"
              className={`inline-flex items-center gap-1.5 text-[13px] font-medium ${liveBadge.text}`}
            >
              <span className={`size-2 rounded-full ${liveBadge.dot}`} />
              <span>{liveBadge.label}</span>
            </span>
          </div>

          <div className="flex items-center gap-2.5 sm:gap-3">
            <Link
              to="/events/new-year-eve-2027"
              className="inline-flex h-9 items-center gap-1.5 rounded-md border border-hairline bg-white px-3 text-[13px] font-medium text-nocturne hover:border-nocturne"
            >
              <span className="hidden sm:inline">View Event Page</span>
              <ExternalLink className="size-3.5" aria-hidden />
            </Link>

            <button
              type="button"
              data-testid="admin-logout-btn"
              onClick={onLogout}
              className="inline-flex h-9 items-center gap-1.5 rounded-md border border-hairline px-3 text-[13px] font-medium text-nocturne transition-colors hover:border-destructive hover:text-destructive"
            >
              <LogOut className="size-3.5" aria-hidden />
              <span>Sign Out</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-5 sm:p-7 lg:p-8">{children}</main>
      </div>
    </div>
  );
}
