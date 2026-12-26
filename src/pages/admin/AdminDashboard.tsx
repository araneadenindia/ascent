import { useCallback, useEffect, useState } from "react";
import { AlertCircle } from "lucide-react";
import {
  adminFetch,
  formatIstDateTime,
  formatPaiseInr,
  statusBadgeClass,
} from "@/lib/adminApi";
import { Link } from "@/components/site/Link";

interface DashboardData {
  periodLabel: string;
  bookings: {
    total: number;
    confirmed: number;
    pending: number;
    failed: number;
    cancelled: number;
  };
  attendees: {
    total: number;
    paidTickets: number;
    complimentaryTickets: number;
    remainingInventory: number | null;
  };
  revenue: {
    grossCollectedPaise: number;
    refundsPaise: number;
    netCollectedPaise: number;
    pendingPaise: number;
    failedAttempts: number;
  };
  recentTransactions: Array<any>;
}

export function AdminDashboard() {
  const [preset, setPreset] = useState<string>("30d");
  const [data, setData] = useState<DashboardData | null>(null);
  const [recentBookings, setRecentBookings] = useState<any[]>([]);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [dashRes, bookRes] = await Promise.all([
        adminFetch<DashboardData>(`/api/admin/dashboard?preset=${encodeURIComponent(preset)}`),
        adminFetch<{ bookings: any[] }>(`/api/admin/bookings?page=1&pageSize=6`),
      ]);
      setData(dashRes);
      setRecentBookings(bookRes.bookings || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load dashboard summary.");
    }
  }, [preset]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="space-y-8 max-w-6xl">
      {/* Simple header with ONE date filter */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-[26px] font-bold tracking-[-0.02em] text-nocturne">
            Overview
          </h1>
          <p className="mt-0.5 text-[14.5px] text-muted-foreground">
            Bookings, ticket sales, and verified collections at a glance.
          </p>
        </div>

        <select
          aria-label="Date range"
          value={preset}
          onChange={(e) => setPreset(e.target.value)}
          className="h-10 rounded-md border border-input bg-white px-3.5 text-[14px] font-medium text-nocturne"
        >
          <option value="today">Today</option>
          <option value="yesterday">Yesterday</option>
          <option value="7d">Last 7 days</option>
          <option value="30d">Last 30 days</option>
          <option value="all">All time</option>
        </select>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-md border border-destructive/30 bg-destructive/10 p-4 text-[14px] text-destructive">
          <AlertCircle className="size-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {data && (
        <>
          {/* 5 Core Questions — Clean Key Figures */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-lg border border-hairline bg-white p-5">
              <p className="text-[13.5px] font-medium text-muted-foreground">
                Total Bookings
              </p>
              <p className="mt-2 text-[32px] font-bold leading-none text-nocturne tabular-nums">
                {data.bookings.total}
              </p>
              <p className="mt-2 text-[13px] text-emerald font-medium tabular-nums">
                {data.bookings.confirmed} confirmed
              </p>
            </div>

            <div className="rounded-lg border border-hairline bg-white p-5">
              <p className="text-[13.5px] font-medium text-muted-foreground">
                Tickets Sold
              </p>
              <p className="mt-2 text-[32px] font-bold leading-none text-nocturne tabular-nums">
                {data.attendees.total}
              </p>
              <p className="mt-2 text-[13px] text-muted-foreground tabular-nums">
                {data.attendees.paidTickets} paid • {data.attendees.complimentaryTickets} free
              </p>
            </div>

            <div className="rounded-lg border border-hairline bg-white p-5">
              <p className="text-[13.5px] font-medium text-muted-foreground">
                Money Collected
              </p>
              <p
                data-testid="kpi-net"
                className="mt-2 text-[32px] font-bold leading-none text-emerald tabular-nums"
              >
                {formatPaiseInr(data.revenue.netCollectedPaise)}
              </p>
              <p className="mt-2 text-[13px] text-muted-foreground tabular-nums">
                {data.revenue.refundsPaise > 0
                  ? `${formatPaiseInr(data.revenue.refundsPaise)} refunded`
                  : "Verified payments only"}
              </p>
            </div>

            <div className="rounded-lg border border-hairline bg-white p-5">
              <p className="text-[13.5px] font-medium text-muted-foreground">
                Pending / Failed
              </p>
              <p className="mt-2 text-[32px] font-bold leading-none text-nocturne tabular-nums">
                {data.bookings.pending + data.bookings.failed}
              </p>
              <p className="mt-2 text-[13px] text-muted-foreground tabular-nums">
                {data.bookings.pending} pending • {data.bookings.failed} failed
              </p>
            </div>
          </div>

          {/* Latest Bookings & Recent Payments */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <section className="rounded-lg border border-hairline bg-white">
              <div className="flex items-center justify-between border-b border-hairline px-5 py-4">
                <h2 className="text-[16px] font-bold text-nocturne">Latest Bookings</h2>
                <Link
                  to="/admin/bookings"
                  className="text-[13.5px] font-semibold text-emerald hover:underline"
                >
                  View all
                </Link>
              </div>
              <div className="divide-y divide-hairline">
                {recentBookings.length === 0 ? (
                  <p className="px-5 py-10 text-center text-[14.5px] text-muted-foreground">
                    No bookings yet.
                  </p>
                ) : (
                  recentBookings.map((b) => (
                    <div
                      key={b.id}
                      className="flex items-center justify-between gap-4 px-5 py-3.5 text-[14px]"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-nocturne">
                          {b.customer_name}
                        </p>
                        <p className="text-[12.5px] text-muted-foreground tabular-nums">
                          {b.booking_ref} • {b.total_attendees} guest{b.total_attendees === 1 ? "" : "s"}
                        </p>
                      </div>
                      <div className="shrink-0 text-right">
                        <p className="font-semibold text-nocturne tabular-nums">
                          {formatPaiseInr(b.total_payable * 100)}
                        </p>
                        <span
                          className={`mt-0.5 inline-block rounded border px-2 py-0.5 text-[11px] font-semibold ${statusBadgeClass(
                            b.booking_status
                          )}`}
                        >
                          {b.booking_status.replace("_", " ")}
                        </span>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </section>

            <section className="rounded-lg border border-hairline bg-white">
              <div className="flex items-center justify-between border-b border-hairline px-5 py-4">
                <h2 className="text-[16px] font-bold text-nocturne">Recent Payments</h2>
                <Link
                  to="/admin/transactions"
                  className="text-[13.5px] font-semibold text-emerald hover:underline"
                >
                  View all
                </Link>
              </div>
              <div className="divide-y divide-hairline">
                {data.recentTransactions.length === 0 ? (
                  <p className="px-5 py-10 text-center text-[14.5px] text-muted-foreground">
                    No payment transactions yet.
                  </p>
                ) : (
                  data.recentTransactions.slice(0, 6).map((t) => (
                    <div
                      key={t.id}
                      className="flex items-center justify-between gap-4 px-5 py-3.5 text-[14px]"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-nocturne">
                          {t.customer_name}
                        </p>
                        <p className="text-[12.5px] text-muted-foreground tabular-nums">
                          {formatIstDateTime(t.verified_at || t.created_at)}
                        </p>
                      </div>
                      <div className="shrink-0 text-right">
                        <p className="font-semibold text-nocturne tabular-nums">
                          {formatPaiseInr(t.amount_paise)}
                        </p>
                        <span
                          className={`mt-0.5 inline-block rounded border px-2 py-0.5 text-[11px] font-semibold ${statusBadgeClass(
                            t.payment_status
                          )}`}
                        >
                          {t.payment_status}
                        </span>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </section>
          </div>
        </>
      )}
    </div>
  );
}
