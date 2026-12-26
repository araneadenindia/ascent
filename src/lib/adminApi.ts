export type AdminRole =
  | "SUPER_ADMIN"
  | "EVENT_MANAGER"
  | "BOOKING_MANAGER"
  | "FINANCE_MANAGER";

export interface AdminUser {
  id: number | null;
  email: string;
  name: string;
  role: AdminRole;
  permissions: string[];
}

// In-memory CSRF token only — never written to localStorage or sessionStorage
let memoryCsrfToken: string | null = null;

export function setCsrfToken(token: string | null) {
  memoryCsrfToken = token;
}

export function getCsrfToken() {
  return memoryCsrfToken;
}

export async function adminFetch<T = any>(
  url: string,
  options: RequestInit = {}
): Promise<T> {
  const method = (options.method || "GET").toUpperCase();
  const headers = new Headers(options.headers || {});
  if (
    options.body &&
    typeof options.body === "string" &&
    !headers.has("Content-Type")
  ) {
    headers.set("Content-Type", "application/json");
  }
  if (["POST", "PUT", "PATCH", "DELETE"].includes(method) && memoryCsrfToken) {
    headers.set("x-csrf-token", memoryCsrfToken);
  }

  const res = await fetch(url, {
    ...options,
    method,
    headers,
    credentials: "include",
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(
      typeof data?.error === "string"
        ? data.error
        : `Request failed (HTTP ${res.status})`
    ) as Error & { status?: number };
    err.status = res.status;
    throw err;
  }
  return data as T;
}

export function formatPaiseInr(paise: number | null | undefined): string {
  const rupees = Number(paise || 0) / 100;
  return `₹${new Intl.NumberFormat("en-IN", {
    minimumFractionDigits: rupees % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(rupees)}`;
}

export function formatIstDateTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return (
    new Intl.DateTimeFormat("en-IN", {
      timeZone: "Asia/Kolkata",
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    }).format(d) + " IST"
  );
}

export function statusBadgeClass(status: string | null | undefined): string {
  switch (String(status || "").toUpperCase()) {
    case "CONFIRMED":
    case "SUCCESS":
    case "ISSUED":
    case "MATCHED":
    case "RESOLVED":
    case "CONNECTED":
    case "UPCOMING":
    case "LIVE":
      return "bg-emerald/15 text-emerald border-emerald/25";
    case "PENDING":
    case "INITIATED":
    case "INVESTIGATING":
    case "PARTIALLY_REFUNDED":
    case "PENDING_ORDER":
      return "bg-amber-500/15 text-amber-800 border-amber-500/30";
    case "FAILED":
    case "CANCELLED":
    case "EXPIRED":
    case "USER_DROPPED":
    case "VOIDED":
    case "AMOUNT_MISMATCH":
    case "GATEWAY_DISCREPANCY":
    case "MISSING_INTERNAL":
    case "REFUND_DISCREPANCY":
      return "bg-destructive/12 text-destructive border-destructive/25";
    case "REFUNDED":
    case "SUPERSEDED":
    case "CLOSED":
      return "bg-slate-200 text-slate-700 border-slate-300";
    default:
      return "bg-paper text-nocturne border-hairline";
  }
}
