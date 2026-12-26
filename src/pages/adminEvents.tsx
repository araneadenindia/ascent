import { useCallback, useState } from "react";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Download,
  Lock,
  RefreshCw,
  Search,
  Shield,
} from "lucide-react";
import { Link } from "@/components/site/Link";
import { formatInr } from "@/lib/eventPricing";
import {
  downloadAdminBookingsCsv,
  fetchAdminBookings,
  fetchAdminSummary,
  updateAdminEventConfig,
  type AdminBookingRow,
  type AdminSummaryResponse,
} from "@/lib/eventsApi";

const EVENT_SLUG = "new-year-eve-2027";
const STATUS_FILTERS = ["ALL", "CONFIRMED", "PENDING", "FAILED", "CANCELLED", "EXPIRED"] as const;

export function AdminEvents() {
  // Admin key stays strictly in component memory — never written to localStorage/sessionStorage
  const [adminKeyInput, setAdminKeyInput] = useState("");
  const [activeKey, setActiveKey] = useState<string | null>(null);

  const [summary, setSummary] = useState<AdminSummaryResponse | null>(null);
  const [bookings, setBookings] = useState<AdminBookingRow[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);

  // Config editor fields
  const [capacityInput, setCapacityInput] = useState("");
  const [maxPerBookingInput, setMaxPerBookingInput] = useState("24");
  const [bookingEnabled, setBookingEnabled] = useState(true);
  const [salesCloseAt, setSalesCloseAt] = useState("");
  const [eventStatus, setEventStatus] = useState("UPCOMING");

  const loadDashboard = useCallback(
    async (key: string, q = "", status = "ALL") => {
      setLoading(true);
      setError(null);
      try {
        const [sum, list] = await Promise.all([
          fetchAdminSummary(EVENT_SLUG, key),
          fetchAdminBookings(EVENT_SLUG, key, { q, status }),
        ]);
        setSummary(sum);
        setBookings(list);
        setActiveKey(key);
        setCapacityInput(
          sum.event.inventory.totalCapacity === null
            ? ""
            : String(sum.event.inventory.totalCapacity)
        );
        setMaxPerBookingInput(String(sum.event.maxPerBooking));
        setBookingEnabled(sum.event.bookingEnabled);
        setSalesCloseAt(sum.event.salesCloseAt ?? "");
        setEventStatus(sum.event.status);
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Unable to load admin dashboard."
        );
        if (!activeKey) {
          setSummary(null);
        }
      } finally {
        setLoading(false);
      }
    },
    [activeKey]
  );

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    if (!adminKeyInput.trim()) return;
    await loadDashboard(adminKeyInput.trim(), "", "ALL");
  }

  async function handleFilterSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!activeKey) return;
    await loadDashboard(activeKey, searchQuery, statusFilter);
  }

  async function handleStatusChange(nextStatus: string) {
    setStatusFilter(nextStatus);
    if (!activeKey) return;
    await loadDashboard(activeKey, searchQuery, nextStatus);
  }

  async function handleSaveConfig(e: React.FormEvent) {
    e.preventDefault();
    if (!activeKey) return;
    setError(null);
    setSaveMessage(null);
    try {
      await updateAdminEventConfig(EVENT_SLUG, activeKey, {
        totalCapacity: capacityInput.trim() === "" ? null : Number(capacityInput),
        maxPerBooking: Number(maxPerBookingInput),
        bookingEnabled,
        salesCloseAt: salesCloseAt.trim() || null,
        status: eventStatus,
      });
      setSaveMessage("Event inventory and booking settings updated.");
      await loadDashboard(activeKey, searchQuery, statusFilter);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save configuration.");
    }
  }

  async function handleExportCsv() {
    if (!activeKey) return;
    setError(null);
    try {
      const csv = await downloadAdminBookingsCsv(EVENT_SLUG, activeKey);
      const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${EVENT_SLUG}-bookings.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : "CSV export failed.");
    }
  }

  return (
    <div className="min-h-dvh bg-paper text-foreground">
      <header className="border-b border-white/15 bg-nocturne text-white">
        <div className="container-x flex h-[72px] items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <img
              src="/ascent-emblem.svg"
              alt="Ascent Eco Resorts official emblem"
              width={36}
              height={46}
              className="h-10 w-auto object-contain"
            />
            <div>
              <p className="text-[16px] font-bold text-white">
                ASCENT Event Booking Admin
              </p>
              <p className="text-[12px] text-champagne">
                ASCENT NEW YEAR EVE 2027 • Operations Console
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {summary && (
              <span className="hidden rounded-md border border-champagne/40 bg-champagne/10 px-2.5 py-1 text-[12px] font-semibold uppercase text-champagne sm:inline-flex">
                Cashfree: {summary.paymentEnvironment}
              </span>
            )}
            <Link
              to="/events/new-year-eve-2027"
              className="inline-flex items-center gap-1.5 rounded-md border border-white/25 px-3 py-1.5 text-[13.5px] font-medium text-white hover:border-champagne hover:text-champagne"
            >
              <ArrowLeft className="size-3.5" aria-hidden />
              <span>Event Microsite</span>
            </Link>
          </div>
        </div>
      </header>

      <main className="container-x py-10 sm:py-12">
        {!activeKey || !summary ? (
          <div className="mx-auto max-w-md rounded-lg border border-hairline bg-white p-7 shadow-xs">
            <div className="flex items-center gap-2.5 text-emerald">
              <Shield className="size-5" aria-hidden />
              <span className="text-[13px] font-semibold uppercase tracking-wider">
                Authorized Staff Only
              </span>
            </div>
            <h1 className="mt-3 text-[24px] font-bold text-nocturne">
              Event Booking Management
            </h1>
            <p className="mt-2 text-[14.5px] text-muted-foreground">
              Sign in with the server-configured admin access key to view verified bookings, export guest lists, and manage ticket inventory.
            </p>

            {error && (
              <div
                role="alert"
                className="mt-4 flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/10 p-3 text-[13.5px] font-medium text-destructive"
              >
                <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleLogin} className="mt-5 space-y-4">
              <div>
                <label
                  htmlFor="admin-access-key"
                  className="block text-[14px] font-semibold text-nocturne"
                >
                  Admin Access Key
                </label>
                <input
                  id="admin-access-key"
                  type="password"
                  autoComplete="off"
                  required
                  value={adminKeyInput}
                  onChange={(e) => setAdminKeyInput(e.target.value)}
                  placeholder="Enter server admin key"
                  className="mt-1.5 h-11 w-full rounded-md border border-input bg-white px-3.5 text-[15px] text-nocturne"
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="btn-primary h-11 w-full"
              >
                <Lock className="size-4" aria-hidden />
                <span>{loading ? "Verifying..." : "Unlock Admin Console"}</span>
              </button>
            </form>
          </div>
        ) : (
          <div className="space-y-8">
            {/* Top Summary Metrics */}
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
              {[
                {
                  label: "Confirmed Attendees",
                  value: String(summary.inventory.confirmedAttendees),
                },
                {
                  label: "Paid / Free Passes",
                  value: `${summary.inventory.paidTickets} / ${summary.inventory.complimentaryTickets}`,
                },
                {
                  label: "Verified Revenue",
                  value: formatInr(summary.inventory.confirmedRevenueInr),
                },
                {
                  label: "Pending Holds",
                  value: String(summary.inventory.pendingAttendees),
                },
                {
                  label: "Remaining Capacity",
                  value:
                    summary.inventory.remainingCapacity === null
                      ? "Configurable"
                      : String(summary.inventory.remainingCapacity),
                },
              ].map((stat) => (
                <div
                  key={stat.label}
                  className="rounded-lg border border-hairline bg-white p-5"
                >
                  <p className="text-[13px] font-medium text-muted-foreground">
                    {stat.label}
                  </p>
                  <p className="mt-1.5 text-[24px] font-bold text-nocturne tabular-nums">
                    {stat.value}
                  </p>
                </div>
              ))}
            </div>

            {error && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/10 p-3.5 text-[14px] font-medium text-destructive"
              >
                <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden />
                <span>{error}</span>
              </div>
            )}

            {saveMessage && (
              <div className="flex items-center gap-2 rounded-md border border-emerald/30 bg-emerald/10 p-3.5 text-[14px] font-semibold text-emerald">
                <CheckCircle2 className="size-4 shrink-0" aria-hidden />
                <span>{saveMessage}</span>
              </div>
            )}

            {/* Inventory & Booking Controls */}
            <section className="rounded-lg border border-hairline bg-white p-6">
              <h2 className="text-[19px] font-bold text-nocturne">
                Inventory &amp; Sales Configuration
              </h2>
              <p className="mt-1 text-[14px] text-muted-foreground">
                Configure real event capacity, per-booking limits, sales closing timestamp, and live availability. Payment secrets are managed exclusively in server deployment environment variables.
              </p>

              <form
                onSubmit={handleSaveConfig}
                className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5 lg:items-end"
              >
                <div>
                  <label
                    htmlFor="cfg-capacity"
                    className="block text-[13.5px] font-semibold text-nocturne"
                  >
                    Total Ticket Capacity
                  </label>
                  <input
                    id="cfg-capacity"
                    type="number"
                    min={0}
                    value={capacityInput}
                    onChange={(e) => setCapacityInput(e.target.value)}
                    placeholder="Blank = unlimited"
                    className="mt-1.5 h-10 w-full rounded-md border border-input bg-white px-3 text-[14.5px] tabular-nums"
                  />
                </div>

                <div>
                  <label
                    htmlFor="cfg-max"
                    className="block text-[13.5px] font-semibold text-nocturne"
                  >
                    Max / Booking
                  </label>
                  <input
                    id="cfg-max"
                    type="number"
                    min={1}
                    max={100}
                    value={maxPerBookingInput}
                    onChange={(e) => setMaxPerBookingInput(e.target.value)}
                    className="mt-1.5 h-10 w-full rounded-md border border-input bg-white px-3 text-[14.5px] tabular-nums"
                  />
                </div>

                <div>
                  <label
                    htmlFor="cfg-status"
                    className="block text-[13.5px] font-semibold text-nocturne"
                  >
                    Event Status
                  </label>
                  <select
                    id="cfg-status"
                    value={eventStatus}
                    onChange={(e) => setEventStatus(e.target.value)}
                    className="mt-1.5 h-10 w-full rounded-md border border-input bg-white px-3 text-[14.5px]"
                  >
                    <option value="UPCOMING">UPCOMING</option>
                    <option value="LIVE">LIVE</option>
                    <option value="SOLD_OUT">SOLD_OUT</option>
                    <option value="CLOSED">CLOSED</option>
                    <option value="COMPLETED">COMPLETED</option>
                  </select>
                </div>

                <label className="flex h-10 items-center gap-2.5 rounded-md border border-hairline bg-paper px-3 text-[14px] font-medium text-nocturne">
                  <input
                    type="checkbox"
                    checked={bookingEnabled}
                    onChange={(e) => setBookingEnabled(e.target.checked)}
                    className="size-4 accent-emerald"
                  />
                  <span>Online Bookings Open</span>
                </label>

                <button type="submit" className="btn-primary h-10 w-full">
                  Save Settings
                </button>
              </form>
            </section>

            {/* Bookings Search, Filter & Export */}
            <section className="rounded-lg border border-hairline bg-white p-6">
              <div className="flex flex-col justify-between gap-4 border-b border-hairline pb-5 lg:flex-row lg:items-center">
                <div>
                  <h2 className="text-[19px] font-bold text-nocturne">
                    Event Bookings ({bookings.length})
                  </h2>
                  <p className="text-[14px] text-muted-foreground">
                    Search by booking reference, guest name, or mobile number.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => loadDashboard(activeKey, searchQuery, statusFilter)}
                    className="inline-flex h-10 items-center gap-2 rounded-md border border-hairline px-3.5 text-[14px] font-semibold text-nocturne hover:border-nocturne"
                  >
                    <RefreshCw className="size-4" aria-hidden />
                    <span>Refresh</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleExportCsv}
                    className="btn-primary h-10 px-4 text-[14px]"
                  >
                    <Download className="size-4" aria-hidden />
                    <span>Export CSV</span>
                  </button>
                </div>
              </div>

              {/* Filters */}
              <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <form onSubmit={handleFilterSubmit} className="flex flex-1 gap-2 max-w-md">
                  <div className="relative flex-1">
                    <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                    <input
                      type="search"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Booking ID, name, or mobile..."
                      className="h-10 w-full rounded-md border border-input bg-white pr-3 pl-9 text-[14px]"
                    />
                  </div>
                  <button
                    type="submit"
                    className="inline-flex h-10 items-center rounded-md border border-nocturne bg-nocturne px-4 text-[14px] font-semibold text-white"
                  >
                    Search
                  </button>
                </form>

                <div className="flex flex-wrap gap-1.5">
                  {STATUS_FILTERS.map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => handleStatusChange(st)}
                      className={`rounded-md border px-3 py-1.5 text-[12.5px] font-semibold transition-colors ${
                        statusFilter === st
                          ? "border-nocturne bg-nocturne text-white"
                          : "border-hairline bg-paper text-nocturne hover:border-nocturne"
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>
              </div>

              {/* Bookings Table */}
              <div className="mt-5 overflow-x-auto">
                <table className="w-full min-w-[780px] text-left text-[14px]">
                  <thead>
                    <tr className="border-b border-hairline text-[12.5px] font-semibold uppercase text-muted-foreground">
                      <th className="py-3 pr-3">Booking Ref</th>
                      <th className="py-3 px-2">Guest</th>
                      <th className="py-3 px-2">Passes</th>
                      <th className="py-3 px-2">Amount</th>
                      <th className="py-3 px-2">Status</th>
                      <th className="py-3 pl-2">Cashfree Reference</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-hairline">
                    {bookings.length === 0 ? (
                      <tr>
                        <td
                          colSpan={6}
                          className="py-10 text-center text-[15px] text-muted-foreground"
                        >
                          No bookings match the current filter.
                        </td>
                      </tr>
                    ) : (
                      bookings.map((b) => (
                        <tr key={b.id} className="hover:bg-paper/60">
                          <td className="py-3.5 pr-3 font-mono font-semibold text-nocturne">
                            {b.booking_ref}
                          </td>
                          <td className="py-3.5 px-2">
                            <p className="font-semibold text-nocturne">{b.customer_name}</p>
                            <p className="text-[13px] text-muted-foreground tabular-nums">
                              +91 {b.mobile} • {b.email}
                            </p>
                          </td>
                          <td className="py-3.5 px-2 tabular-nums">
                            <p className="font-semibold text-nocturne">
                              {b.total_attendees} total
                            </p>
                            <p className="text-[12.5px] text-muted-foreground">
                              {b.paid_tickets} paid + {b.complimentary_tickets} free
                            </p>
                          </td>
                          <td className="py-3.5 px-2 font-bold text-nocturne tabular-nums">
                            {formatInr(b.total_payable)}
                          </td>
                          <td className="py-3.5 px-2">
                            <span
                              className={`inline-flex rounded-md px-2.5 py-0.5 text-[12px] font-semibold ${
                                b.booking_status === "CONFIRMED"
                                  ? "bg-emerald/15 text-emerald"
                                  : b.booking_status === "PENDING"
                                  ? "bg-travertine text-bronze"
                                  : "bg-destructive/10 text-destructive"
                              }`}
                            >
                              {b.booking_status}
                            </span>
                          </td>
                          <td className="py-3.5 pl-2 font-mono text-[12.5px] text-muted-foreground">
                            <p>{b.cashfree_payment_id || "—"}</p>
                            <p className="text-[11.5px]">{b.cashfree_order_id || ""}</p>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        )}
      </main>
    </div>
  );
}
