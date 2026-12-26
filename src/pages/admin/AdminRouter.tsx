import { useEffect, useState } from "react";
import { Loader2, ShieldAlert } from "lucide-react";
import { adminFetch, setCsrfToken, type AdminUser } from "@/lib/adminApi";
import { normalizeRoutePath, useRouter } from "@/lib/router";
import { AdminLayout, type LiveConnectionState } from "@/pages/admin/AdminLayout";
import { AdminLogin } from "@/pages/admin/AdminLogin";
import { AdminDashboard } from "@/pages/admin/AdminDashboard";
import { AdminBookings } from "@/pages/admin/AdminBookings";
import { AdminTicketPricing } from "@/pages/admin/AdminTicketPricing";
import {
  AdminReceipts,
  AdminReconciliation,
  AdminRefunds,
  AdminReports,
  AdminTransactions,
} from "@/pages/admin/AdminFinancials";
import {
  AdminAttendeesPage,
  AdminCmsPage,
  AdminCustomersPage,
  AdminEventsPage,
} from "@/pages/admin/AdminEventsAndCms";
import {
  AdminAuditLogs,
  AdminGeneralSettings,
  AdminPaymentSettings,
  AdminUsersPage,
} from "@/pages/admin/AdminSystem";

const ROUTE_REQUIRED_PERMISSION: Record<string, string> = {
  "/admin": "dashboard:view",
  "/admin/events": "events:read",
  "/admin/cms": "cms:read",
  "/admin/ticket-pricing": "pricing:read",
  "/admin/bookings": "bookings:read",
  "/admin/customers": "customers:read",
  "/admin/attendees": "attendees:read",
  "/admin/transactions": "transactions:read",
  "/admin/receipts": "receipts:read",
  "/admin/refunds": "refunds:read",
  "/admin/reconciliation": "reconciliation:read",
  "/admin/reports": "reports:read",
  "/admin/payment-settings": "payment_settings:read",
  "/admin/users": "users:read",
  "/admin/audit-logs": "audit:read",
  "/admin/settings": "settings:read",
};

export function AdminRouter() {
  const { pathname, navigate } = useRouter();
  const route = normalizeRoutePath(pathname);

  const [user, setUser] = useState<AdminUser | null>(null);
  const [checking, setChecking] = useState(true);
  const [liveState, setLiveState] = useState<LiveConnectionState>("reconnecting");
  const [liveTick, setLiveTick] = useState(0);

  useEffect(() => {
    let active = true;
    adminFetch<{ user: AdminUser; csrfToken: string }>("/api/admin/auth/me")
      .then((res) => {
        if (!active) return;
        setCsrfToken(res.csrfToken);
        setUser(res.user);
      })
      .catch(() => {
        if (!active) return;
        setCsrfToken(null);
        setUser(null);
      })
      .finally(() => {
        if (active) setChecking(false);
      });
    return () => {
      active = false;
    };
  }, []);

  // Honest real-time SSE connection for authenticated admin sessions
  useEffect(() => {
    if (!user) {
      setLiveState("offline");
      return;
    }

    let es: EventSource | null = null;
    try {
      es = new EventSource("/api/admin/realtime/stream", { withCredentials: true });
      es.addEventListener("connected", () => setLiveState("live"));
      es.addEventListener("booking_updated", () => setLiveTick((t) => t + 1));
      es.addEventListener("dashboard_updated", () => setLiveTick((t) => t + 1));
      es.addEventListener("pricing_updated", () => setLiveTick((t) => t + 1));
      es.onopen = () => setLiveState("live");
      es.onerror = () => {
        setLiveState(navigator.onLine ? "reconnecting" : "offline");
      };
    } catch {
      setLiveState("offline");
    }

    const onOffline = () => setLiveState("offline");
    const onOnline = () => setLiveState("reconnecting");
    window.addEventListener("offline", onOffline);
    window.addEventListener("online", onOnline);

    return () => {
      es?.close();
      window.removeEventListener("offline", onOffline);
      window.removeEventListener("online", onOnline);
    };
  }, [user]);

  useEffect(() => {
    if (checking) return;
    if (!user && route !== "/admin/login") {
      navigate("/admin/login", { replace: true });
    } else if (user && route === "/admin/login") {
      navigate("/admin", { replace: true });
    }
  }, [checking, user, route, navigate]);

  async function handleLogout() {
    try {
      await adminFetch("/api/admin/auth/logout", { method: "POST" });
    } catch {
      // Clear local state regardless
    }
    setCsrfToken(null);
    setUser(null);
    navigate("/admin/login", { replace: true });
  }

  if (checking) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[#f7f7f5]">
        <div className="flex items-center gap-2.5 text-[14.5px] font-medium text-nocturne">
          <Loader2 className="size-5 animate-spin text-emerald" />
          <span>Checking sign-in...</span>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <AdminLogin
        onSuccess={(loggedInUser) => {
          setUser(loggedInUser);
          navigate("/admin", { replace: true });
        }}
      />
    );
  }

  const requiredPerm = ROUTE_REQUIRED_PERMISSION[route];
  const hasAccess = !requiredPerm || user.permissions.includes(requiredPerm);

  let content = <AdminDashboard key={`dash-${liveTick}`} />;
  if (!hasAccess) {
    content = (
      <div className="mx-auto max-w-lg rounded-lg border border-hairline bg-white p-8 text-center">
        <ShieldAlert className="mx-auto size-10 text-destructive" />
        <h1 className="mt-3 text-[22px] font-bold text-nocturne">Access Restricted</h1>
        <p className="mt-2 text-[14.5px] text-muted-foreground">
          Your role ({user.role.replace("_", " ")}) does not have access to this page.
        </p>
      </div>
    );
  } else {
    switch (route) {
      case "/admin":
        content = <AdminDashboard key={`dash-${liveTick}`} />;
        break;
      case "/admin/events":
        content = <AdminEventsPage user={user} />;
        break;
      case "/admin/cms":
        content = <AdminCmsPage user={user} />;
        break;
      case "/admin/ticket-pricing":
        content = <AdminTicketPricing user={user} />;
        break;
      case "/admin/bookings":
        content = <AdminBookings user={user} key={`bookings-${liveTick}`} />;
        break;
      case "/admin/customers":
        content = <AdminCustomersPage />;
        break;
      case "/admin/attendees":
        content = <AdminAttendeesPage />;
        break;
      case "/admin/transactions":
        content = <AdminTransactions key={`txns-${liveTick}`} />;
        break;
      case "/admin/receipts":
        content = <AdminReceipts user={user} />;
        break;
      case "/admin/refunds":
        content = <AdminRefunds />;
        break;
      case "/admin/reconciliation":
        content = <AdminReconciliation />;
        break;
      case "/admin/reports":
        content = <AdminReports user={user} />;
        break;
      case "/admin/payment-settings":
        content = <AdminPaymentSettings />;
        break;
      case "/admin/users":
        content = <AdminUsersPage />;
        break;
      case "/admin/audit-logs":
        content = <AdminAuditLogs />;
        break;
      case "/admin/settings":
        content = <AdminGeneralSettings />;
        break;
      default:
        content = <AdminDashboard key={`dash-${liveTick}`} />;
        break;
    }
  }

  return (
    <AdminLayout user={user} pathname={route} liveState={liveState} onLogout={handleLogout}>
      {content}
    </AdminLayout>
  );
}
