import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Download,
  Mail,
  MessageSquarePlus,
  RotateCcw,
  Search,
  X,
  XCircle,
} from "lucide-react";
import {
  adminFetch,
  formatIstDateTime,
  formatPaiseInr,
  statusBadgeClass,
  type AdminUser,
} from "@/lib/adminApi";

const BOOKING_STATUSES = [
  "ALL",
  "CONFIRMED",
  "PENDING",
  "FAILED",
  "CANCELLED",
  "EXPIRED",
  "PARTIALLY_REFUNDED",
  "REFUNDED",
] as const;

export function AdminBookings({ user }: { user: AdminUser }) {
  const perms = new Set(user.permissions);
  const [rows, setRows] = useState<any[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("ALL");
  const [preset, setPreset] = useState("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Selected Booking Detail Drawer
  const [detail, setDetail] = useState<any | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [actionMsg, setActionMsg] = useState<string | null>(null);
  const [actionErr, setActionErr] = useState<string | null>(null);

  // Action forms inside detail view
  const [noteText, setNoteText] = useState("");
  const [cancelReason, setCancelReason] = useState("");
  const [showCancelForm, setShowCancelForm] = useState(false);
  const [showRefundForm, setShowRefundForm] = useState(false);
  const [refundAmountInr, setRefundAmountInr] = useState("");
  const [refundReason, setRefundReason] = useState("");

  const loadList = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({
        page: String(page),
        pageSize: "20",
        preset,
      });
      if (q.trim()) qs.set("q", q.trim());
      if (status !== "ALL") qs.set("status", status);
      const res = await adminFetch<any>(`/api/admin/bookings?${qs.toString()}`);
      setRows(res.bookings || []);
      setTotal(res.total || 0);
      setTotalPages(res.totalPages || 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load bookings.");
    } finally {
      setLoading(false);
    }
  }, [page, q, status, preset]);

  useEffect(() => {
    loadList();
  }, [loadList]);

  async function openDetail(bookingRef: string) {
    setDetailLoading(true);
    setActionMsg(null);
    setActionErr(null);
    setShowCancelForm(false);
    setShowRefundForm(false);
    try {
      const data = await adminFetch<any>(
        `/api/admin/bookings/${encodeURIComponent(bookingRef)}`
      );
      setDetail(data);
      const maxRefundRupees = ((data.booking.refundableBalancePaise || 0) / 100).toFixed(2);
      setRefundAmountInr(maxRefundRupees);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load booking details.");
    } finally {
      setDetailLoading(false);
    }
  }

  async function handleAddNote(e: React.FormEvent) {
    e.preventDefault();
    if (!detail || !noteText.trim()) return;
    setActionErr(null);
    setActionMsg(null);
    try {
      await adminFetch(`/api/admin/bookings/${encodeURIComponent(detail.booking.booking_ref)}/notes`, {
        method: "POST",
        body: JSON.stringify({ note: noteText.trim() }),
      });
      setNoteText("");
      setActionMsg("Internal staff note recorded.");
      await openDetail(detail.booking.booking_ref);
    } catch (err) {
      setActionErr(err instanceof Error ? err.message : "Could not add note.");
    }
  }

  async function handleResend() {
    if (!detail) return;
    setActionErr(null);
    setActionMsg(null);
    try {
      const res = await adminFetch<any>(
        `/api/admin/bookings/${encodeURIComponent(detail.booking.booking_ref)}/resend-confirmation`,
        { method: "POST" }
      );
      setActionMsg(res.message);
      await openDetail(detail.booking.booking_ref);
    } catch (err) {
      setActionErr(err instanceof Error ? err.message : "Could not resend confirmation.");
    }
  }

  async function handleCancel(e: React.FormEvent) {
    e.preventDefault();
    if (!detail) return;
    setActionErr(null);
    setActionMsg(null);
    try {
      await adminFetch(
        `/api/admin/bookings/${encodeURIComponent(detail.booking.booking_ref)}/cancel`,
        {
          method: "POST",
          body: JSON.stringify({ reason: cancelReason }),
        }
      );
      setCancelReason("");
      setShowCancelForm(false);
      setActionMsg("Booking cancelled and logged in audit trail.");
      await Promise.all([openDetail(detail.booking.booking_ref), loadList()]);
    } catch (err) {
      setActionErr(err instanceof Error ? err.message : "Cancellation failed.");
    }
  }

  async function handleInitiateRefund(e: React.FormEvent) {
    e.preventDefault();
    if (!detail) return;
    setActionErr(null);
    setActionMsg(null);
    try {
      const res = await adminFetch<any>("/api/admin/refunds", {
        method: "POST",
        body: JSON.stringify({
          bookingRef: detail.booking.booking_ref,
          amountInr: Number(refundAmountInr),
          reason: refundReason,
        }),
      });
      setRefundReason("");
      setShowRefundForm(false);
      setActionMsg(
        `Refund ${res.refund.refund_doc_number} initiated (${res.refund.status}). Verify gateway settlement in Refunds.`
      );
      await Promise.all([openDetail(detail.booking.booking_ref), loadList()]);
    } catch (err) {
      setActionErr(err instanceof Error ? err.message : "Refund initiation failed.");
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-[24px] font-bold text-nocturne">Bookings Management</h1>
          <p className="text-[14px] text-muted-foreground">
            {total} booking record{total === 1 ? "" : "s"} • Search by ID, reference, customer, mobile, email, or Cashfree order ID
          </p>
        </div>
        <select
          aria-label="Date period filter"
          value={preset}
          onChange={(e) => {
            setPreset(e.target.value);
            setPage(1);
          }}
          className="h-9 rounded-md border border-input bg-white px-3 text-[13.5px]"
        >
          <option value="all">All Dates</option>
          <option value="today">Today (IST)</option>
          <option value="yesterday">Yesterday (IST)</option>
          <option value="7d">Last 7 Days</option>
          <option value="30d">Last 30 Days</option>
        </select>
      </div>

      {/* Search & Status Filters */}
      <div className="rounded-lg border border-hairline bg-white p-4 space-y-3">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setPage(1);
            loadList();
          }}
          className="flex flex-wrap gap-2"
        >
          <div className="relative flex-1 min-w-[240px]">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <input
              type="search"
              data-testid="bookings-search-input"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search booking ref, name, mobile, email, or CF order ID..."
              className="h-10 w-full rounded-md border border-input bg-white pr-3 pl-9 text-[14px]"
            />
          </div>
          <button type="submit" className="btn-primary h-10 px-4 text-[13.5px]">
            Search
          </button>
        </form>

        <div className="flex flex-wrap gap-1.5">
          {BOOKING_STATUSES.map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => {
                setStatus(st);
                setPage(1);
              }}
              className={`rounded-md border px-2.5 py-1 text-[12px] font-semibold ${
                status === st
                  ? "border-nocturne bg-nocturne text-white"
                  : "border-hairline bg-paper text-nocturne hover:border-nocturne"
              }`}
            >
              {st.replace("_", " ")}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="rounded-md border border-destructive/30 bg-destructive/10 p-3.5 text-[14px] text-destructive">
          {error}
        </div>
      )}

      {/* Paginated Bookings Table */}
      <div className="overflow-hidden rounded-lg border border-hairline bg-white">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[920px] text-left text-[13.5px]">
            <thead className="border-b border-hairline bg-paper text-[12px] uppercase text-muted-foreground">
              <tr>
                <th className="px-4 py-3">Booking</th>
                <th className="px-3 py-3">Customer</th>
                <th className="px-3 py-3">Event &amp; Time (IST)</th>
                <th className="px-3 py-3">Passes</th>
                <th className="px-3 py-3">Payable / Paid</th>
                <th className="px-3 py-3">Booking / Payment</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-hairline">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-muted-foreground">
                    Loading bookings...
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-muted-foreground">
                    No bookings found matching current filters.
                  </td>
                </tr>
              ) : (
                rows.map((b) => (
                  <tr key={b.id} className="hover:bg-paper/60">
                    <td className="px-4 py-3">
                      <p className="font-mono font-bold text-nocturne">{b.booking_ref}</p>
                      <p className="text-[11.5px] text-muted-foreground">ID #{b.id}</p>
                    </td>
                    <td className="px-3 py-3">
                      <p className="font-semibold text-nocturne">{b.customer_name}</p>
                      <p className="text-[12px] text-muted-foreground tabular-nums">
                        +91 {b.mobile} • {b.email}
                      </p>
                    </td>
                    <td className="px-3 py-3">
                      <p className="font-medium text-nocturne">{b.event_name}</p>
                      <p className="text-[12px] text-muted-foreground tabular-nums">
                        {formatIstDateTime(b.created_at)}
                      </p>
                    </td>
                    <td className="px-3 py-3 tabular-nums">
                      <p className="font-semibold text-nocturne">{b.total_attendees} attendees</p>
                      <p className="text-[12px] text-muted-foreground">
                        {b.paid_tickets} paid + {b.complimentary_tickets} free
                      </p>
                    </td>
                    <td className="px-3 py-3 tabular-nums">
                      <p className="font-bold text-nocturne">{formatPaiseInr(b.total_payable * 100)}</p>
                      <p className="text-[12px] text-emerald font-medium">
                        Paid: {formatPaiseInr(b.amount_paid_paise)}
                      </p>
                    </td>
                    <td className="px-3 py-3 space-y-1">
                      <span
                        className={`inline-flex rounded border px-2 py-0.5 text-[11.5px] font-semibold ${statusBadgeClass(
                          b.booking_status
                        )}`}
                      >
                        {b.booking_status}
                      </span>
                      <p className="text-[11.5px] text-muted-foreground">
                        Pay: {b.payment_status || "—"}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => openDetail(b.booking_ref)}
                        className="rounded-md border border-nocturne/30 px-3 py-1.5 text-[12.5px] font-semibold text-nocturne hover:border-nocturne hover:bg-paper"
                      >
                        View Details
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Footer */}
        <div className="flex items-center justify-between border-t border-hairline bg-paper px-4 py-3 text-[13px]">
          <span className="text-muted-foreground">
            Page {page} of {totalPages} ({total} total)
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => p - 1)}
              className="rounded border border-hairline bg-white px-3 py-1 font-medium disabled:opacity-40"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => p + 1)}
              className="rounded border border-hairline bg-white px-3 py-1 font-medium disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      </div>

      {/* Detailed Booking Slide-Over Drawer */}
      {(detail || detailLoading) && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-nocturne/60 backdrop-blur-xs"
          onClick={(e) => {
            if (e.target === e.currentTarget) setDetail(null);
          }}
        >
          <div className="flex h-full w-full max-w-2xl flex-col bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-hairline bg-nocturne px-6 py-4 text-white">
              <div>
                <p className="text-[12px] font-semibold text-champagne">Booking Details &amp; Audit Timeline</p>
                <h2 className="font-mono text-[19px] font-bold text-white">
                  {detail?.booking?.booking_ref || "Loading..."}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setDetail(null)}
                aria-label="Close booking details"
                className="grid size-9 place-items-center rounded border border-white/25 text-white"
              >
                <X className="size-4" />
              </button>
            </div>

            {detailLoading || !detail ? (
              <div className="p-10 text-center text-muted-foreground">Loading booking record...</div>
            ) : (
              <div className="flex-1 overflow-y-auto p-6 space-y-6">
                {actionMsg && (
                  <div className="flex items-center gap-2 rounded-md border border-emerald/30 bg-emerald/10 p-3 text-[13.5px] font-medium text-emerald">
                    <CheckCircle2 className="size-4 shrink-0" />
                    <span>{actionMsg}</span>
                  </div>
                )}
                {actionErr && (
                  <div className="flex items-center gap-2 rounded-md border border-destructive/30 bg-destructive/10 p-3 text-[13.5px] font-medium text-destructive">
                    <AlertCircle className="size-4 shrink-0" />
                    <span>{actionErr}</span>
                  </div>
                )}

                {/* Action Bar */}
                <div className="flex flex-wrap gap-2">
                  {detail.receipts?.[0] && (
                    <a
                      href={`/api/admin/receipts/${encodeURIComponent(
                        detail.receipts[detail.receipts.length - 1].receipt_number
                      )}/pdf`}
                      className="btn-primary h-9 px-3.5 text-[13px]"
                    >
                      <Download className="size-3.5" />
                      <span>Download Receipt PDF</span>
                    </a>
                  )}
                  {perms.has("bookings:resend") &&
                    ["CONFIRMED", "PARTIALLY_REFUNDED"].includes(detail.booking.booking_status) && (
                      <button
                        type="button"
                        onClick={handleResend}
                        className="inline-flex h-9 items-center gap-1.5 rounded-md border border-hairline bg-paper px-3 text-[13px] font-semibold text-nocturne hover:border-nocturne"
                      >
                        <Mail className="size-3.5" />
                        <span>Resend Confirmation</span>
                      </button>
                    )}
                  {perms.has("refunds:create") && detail.booking.refundableBalancePaise > 0 && (
                    <button
                      type="button"
                      onClick={() => setShowRefundForm((v) => !v)}
                      className="inline-flex h-9 items-center gap-1.5 rounded-md border border-amber-600/40 bg-amber-50 px-3 text-[13px] font-semibold text-amber-900"
                    >
                      <RotateCcw className="size-3.5" />
                      <span>Initiate Refund</span>
                    </button>
                  )}
                  {perms.has("bookings:cancel") &&
                    !["CANCELLED", "REFUNDED"].includes(detail.booking.booking_status) && (
                      <button
                        type="button"
                        onClick={() => setShowCancelForm((v) => !v)}
                        className="inline-flex h-9 items-center gap-1.5 rounded-md border border-destructive/40 px-3 text-[13px] font-semibold text-destructive"
                      >
                        <XCircle className="size-3.5" />
                        <span>Cancel Booking</span>
                      </button>
                    )}
                </div>

                {/* Initiate Refund Sub-Form */}
                {showRefundForm && (
                  <form
                    onSubmit={handleInitiateRefund}
                    className="rounded-lg border border-amber-500/40 bg-amber-50/50 p-4 space-y-3"
                  >
                    <p className="text-[14px] font-bold text-nocturne">
                      Initiate Cashfree Refund (Refundable Balance:{" "}
                      {formatPaiseInr(detail.booking.refundableBalancePaise)})
                    </p>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label className="block text-[12.5px] font-semibold">Refund Amount (INR)</label>
                        <input
                          type="number"
                          step="0.01"
                          min="1"
                          max={(detail.booking.refundableBalancePaise / 100).toFixed(2)}
                          required
                          value={refundAmountInr}
                          onChange={(e) => setRefundAmountInr(e.target.value)}
                          className="mt-1 h-9 w-full rounded border border-input bg-white px-3 text-[14px] tabular-nums"
                        />
                      </div>
                      <div>
                        <label className="block text-[12.5px] font-semibold">Reason (Required)</label>
                        <input
                          type="text"
                          required
                          minLength={5}
                          value={refundReason}
                          onChange={(e) => setRefundReason(e.target.value)}
                          placeholder="Customer requested cancellation..."
                          className="mt-1 h-9 w-full rounded border border-input bg-white px-3 text-[13.5px]"
                        />
                      </div>
                    </div>
                    <button type="submit" className="btn-primary h-9 px-4 text-[13px]">
                      Submit Refund to Cashfree
                    </button>
                  </form>
                )}

                {/* Cancel Sub-Form */}
                {showCancelForm && (
                  <form
                    onSubmit={handleCancel}
                    className="rounded-lg border border-destructive/30 bg-destructive/5 p-4 space-y-3"
                  >
                    <p className="text-[14px] font-bold text-destructive">Cancel Booking</p>
                    <input
                      type="text"
                      required
                      minLength={4}
                      value={cancelReason}
                      onChange={(e) => setCancelReason(e.target.value)}
                      placeholder="Documented reason for cancellation..."
                      className="h-9 w-full rounded border border-input bg-white px-3 text-[13.5px]"
                    />
                    <button
                      type="submit"
                      className="inline-flex h-9 items-center rounded-md bg-destructive px-4 text-[13px] font-semibold text-white"
                    >
                      Confirm Cancellation
                    </button>
                  </form>
                )}

                {/* Customer + Event + Ticket Info */}
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="rounded-lg border border-hairline bg-paper p-4 text-[13.5px] space-y-1.5">
                    <p className="text-[11.5px] font-bold uppercase text-emerald">Customer</p>
                    <p className="font-bold text-nocturne">{detail.booking.customer_name}</p>
                    <p className="tabular-nums">+91 {detail.booking.mobile}</p>
                    <p className="break-all text-muted-foreground">{detail.booking.email}</p>
                  </div>
                  <div className="rounded-lg border border-hairline bg-paper p-4 text-[13.5px] space-y-1.5 tabular-nums">
                    <p className="text-[11.5px] font-bold uppercase text-emerald">Tickets &amp; Payment</p>
                    <p>
                      <strong>{detail.booking.total_attendees}</strong> attendees ({detail.booking.paid_tickets} paid +{" "}
                      {detail.booking.complimentary_tickets} free)
                    </p>
                    <p>
                      Payable: <strong>{formatPaiseInr(detail.booking.total_payable * 100)}</strong> | Paid:{" "}
                      <strong className="text-emerald">{formatPaiseInr(detail.booking.amount_paid_paise)}</strong>
                    </p>
                    {detail.booking.refunded_amount_paise > 0 && (
                      <p className="text-destructive font-semibold">
                        Refunded: {formatPaiseInr(detail.booking.refunded_amount_paise)}
                      </p>
                    )}
                  </div>
                </div>

                {/* All Payment Attempts Preserved */}
                <div>
                  <h3 className="text-[14px] font-bold text-nocturne">
                    Payment Attempts ({detail.payments.length})
                  </h3>
                  <div className="mt-2 space-y-2">
                    {detail.payments.map((p: any) => (
                      <div
                        key={p.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-hairline p-3 text-[13px]"
                      >
                        <div>
                          <p className="font-mono font-semibold text-nocturne">{p.cashfree_order_id}</p>
                          <p className="text-[12px] text-muted-foreground">
                            {p.txn_ref} • CF Pay: {p.cashfree_payment_id || "—"} • {p.payment_method || "—"}
                          </p>
                        </div>
                        <div className="text-right">
                          <span
                            className={`inline-flex rounded border px-2 py-0.5 text-[11px] font-semibold ${statusBadgeClass(
                              p.payment_status
                            )}`}
                          >
                            {p.payment_status}
                          </span>
                          <p className="mt-0.5 text-[11.5px] text-muted-foreground tabular-nums">
                            {formatIstDateTime(p.verified_at || p.created_at)}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Chronological Activity Timeline */}
                <div>
                  <h3 className="text-[14px] font-bold text-nocturne">
                    Chronological Activity Timeline ({detail.timeline.length})
                  </h3>
                  <ol className="mt-2.5 space-y-2.5 border-l-2 border-emerald/30 pl-4">
                    {detail.timeline.map((ev: any) => (
                      <li key={ev.id} className="text-[13px]">
                        <p className="font-semibold text-nocturne">{ev.summary}</p>
                        <p className="text-[11.5px] text-muted-foreground tabular-nums">
                          {formatIstDateTime(ev.created_at)} • {ev.actor_type} ({ev.actor_label})
                        </p>
                      </li>
                    ))}
                  </ol>
                </div>

                {/* Internal Staff Notes */}
                {perms.has("bookings:notes") && (
                  <div>
                    <h3 className="text-[14px] font-bold text-nocturne">Internal Staff Notes</h3>
                    <form onSubmit={handleAddNote} className="mt-2 flex gap-2">
                      <input
                        type="text"
                        value={noteText}
                        onChange={(e) => setNoteText(e.target.value)}
                        placeholder="Add an internal operational note..."
                        className="h-9 flex-1 rounded-md border border-input px-3 text-[13.5px]"
                      />
                      <button type="submit" className="btn-primary h-9 px-3.5 text-[13px]">
                        <MessageSquarePlus className="size-3.5" />
                        <span>Add</span>
                      </button>
                    </form>
                    {detail.notes.length > 0 && (
                      <ul className="mt-3 space-y-2">
                        {detail.notes.map((n: any) => (
                          <li key={n.id} className="rounded border border-hairline bg-paper p-3 text-[13px]">
                            <p className="text-nocturne">{n.note}</p>
                            <p className="mt-1 text-[11.5px] text-muted-foreground">
                              {n.admin_name} • {formatIstDateTime(n.created_at)}
                            </p>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
