import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FileText,
  GitCompare,
  RefreshCw,
  Search,
  X,
} from "lucide-react";
import {
  adminFetch,
  formatIstDateTime,
  formatPaiseInr,
  statusBadgeClass,
  type AdminUser,
} from "@/lib/adminApi";

/* =====================================================================
   1. TRANSACTIONS LEDGER (/admin/transactions)
===================================================================== */
export function AdminTransactions() {
  const [rows, setRows] = useState<any[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("ALL");
  const [loading, setLoading] = useState(true);
  const [detail, setDetail] = useState<any | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ page: String(page), pageSize: "20" });
      if (q.trim()) qs.set("q", q.trim());
      if (status !== "ALL") qs.set("status", status);
      const res = await adminFetch<any>(`/api/admin/transactions?${qs.toString()}`);
      setRows(res.transactions || []);
      setTotal(res.total || 0);
      setTotalPages(res.totalPages || 1);
    } finally {
      setLoading(false);
    }
  }, [page, q, status]);

  useEffect(() => {
    load();
  }, [load]);

  async function openTxn(id: number) {
    const res = await adminFetch<any>(`/api/admin/transactions/${id}`);
    setDetail(res);
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-[24px] font-bold text-nocturne">Transaction Ledger</h1>
        <p className="text-[14px] text-muted-foreground">
          {total} payment attempt{total === 1 ? "" : "s"} recorded • Every checkout attempt is preserved separately
        </p>
      </div>

      <div className="rounded-lg border border-hairline bg-white p-4 space-y-3">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setPage(1);
            load();
          }}
          className="flex flex-wrap gap-2"
        >
          <div className="relative flex-1 min-w-[240px]">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search Txn Ref, CF Order ID, CF Payment ID, Booking Ref, Customer..."
              className="h-10 w-full rounded-md border border-input bg-white pr-3 pl-9 text-[14px]"
            />
          </div>
          <button type="submit" className="btn-primary h-10 px-4 text-[13.5px]">
            Search
          </button>
        </form>
        <div className="flex flex-wrap gap-1.5">
          {["ALL", "INITIATED", "PENDING", "SUCCESS", "FAILED", "CANCELLED", "USER_DROPPED", "PARTIALLY_REFUNDED", "REFUNDED"].map(
            (st) => (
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
                    : "border-hairline bg-paper text-nocturne"
                }`}
              >
                {st.replace("_", " ")}
              </button>
            )
          )}
        </div>
      </div>

      <div className="overflow-hidden rounded-lg border border-hairline bg-white">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[960px] text-left text-[13px]">
            <thead className="border-b border-hairline bg-paper text-[11.5px] uppercase text-muted-foreground">
              <tr>
                <th className="px-4 py-3">Txn / Booking</th>
                <th className="px-3 py-3">Customer</th>
                <th className="px-3 py-3">Cashfree Order / Payment</th>
                <th className="px-3 py-3">Method</th>
                <th className="px-3 py-3">Amount</th>
                <th className="px-3 py-3">Status</th>
                <th className="px-3 py-3">Initiated / Verified (IST)</th>
                <th className="px-4 py-3 text-right">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-hairline">
              {loading ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-muted-foreground">
                    Loading transaction ledger...
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-muted-foreground">
                    No transactions recorded yet.
                  </td>
                </tr>
              ) : (
                rows.map((t) => (
                  <tr key={t.id} className="hover:bg-paper/60">
                    <td className="px-4 py-3 font-mono">
                      <p className="font-bold text-nocturne">{t.txn_ref || `TXN-${t.id}`}</p>
                      <p className="text-[11.5px] text-muted-foreground">{t.booking_ref}</p>
                    </td>
                    <td className="px-3 py-3">
                      <p className="font-semibold text-nocturne">{t.customer_name}</p>
                      <p className="text-[11.5px] text-muted-foreground tabular-nums">+91 {t.mobile}</p>
                    </td>
                    <td className="px-3 py-3 font-mono text-[12px]">
                      <p className="text-nocturne">{t.cashfree_order_id}</p>
                      <p className="text-muted-foreground">{t.cashfree_payment_id || "—"}</p>
                    </td>
                    <td className="px-3 py-3 uppercase text-[12px] font-medium">
                      {t.payment_method || "—"}
                    </td>
                    <td className="px-3 py-3 font-bold tabular-nums">{formatPaiseInr(t.amount_paise)}</td>
                    <td className="px-3 py-3">
                      <span className={`inline-flex rounded border px-2 py-0.5 text-[11px] font-semibold ${statusBadgeClass(t.payment_status)}`}>
                        {t.payment_status}
                      </span>
                    </td>
                    <td className="px-3 py-3 text-[11.5px] text-muted-foreground tabular-nums">
                      <p>Init: {formatIstDateTime(t.created_at)}</p>
                      {t.verified_at && <p className="text-emerald">Ver: {formatIstDateTime(t.verified_at)}</p>}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => openTxn(t.id)}
                        className="rounded border border-nocturne/30 px-2.5 py-1 text-[12px] font-semibold text-nocturne hover:border-nocturne"
                      >
                        Inspect
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <div className="flex items-center justify-between border-t border-hairline bg-paper px-4 py-3 text-[13px]">
          <span>Page {page} of {totalPages}</span>
          <div className="flex gap-2">
            <button type="button" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="rounded border bg-white px-3 py-1 disabled:opacity-40">Prev</button>
            <button type="button" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)} className="rounded border bg-white px-3 py-1 disabled:opacity-40">Next</button>
          </div>
        </div>
      </div>

      {/* Transaction Detail Modal */}
      {detail && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-nocturne/60 backdrop-blur-xs"
          onClick={(e) => {
            if (e.target === e.currentTarget) setDetail(null);
          }}
        >
          <div className="flex h-full w-full max-w-2xl flex-col bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b bg-nocturne px-6 py-4 text-white">
              <div>
                <p className="text-[12px] text-champagne">Financial Transaction Audit</p>
                <h2 className="font-mono text-[18px] font-bold text-white">
                  {detail.transaction.txn_ref}
                </h2>
              </div>
              <button type="button" onClick={() => setDetail(null)} className="grid size-8 place-items-center rounded border border-white/25 text-white">
                <X className="size-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-6 space-y-5 text-[13.5px]">
              <dl className="grid grid-cols-2 gap-3 rounded-lg border border-hairline bg-paper p-4 tabular-nums">
                <div><dt className="text-muted-foreground">Booking Ref</dt><dd className="font-mono font-bold">{detail.transaction.booking_ref}</dd></div>
                <div><dt className="text-muted-foreground">Amount</dt><dd className="font-bold">{formatPaiseInr(detail.transaction.amount_paise)} INR</dd></div>
                <div><dt className="text-muted-foreground">Cashfree Order ID</dt><dd className="font-mono text-[12px]">{detail.transaction.cashfree_order_id}</dd></div>
                <div><dt className="text-muted-foreground">Cashfree Payment Ref</dt><dd className="font-mono text-[12px]">{detail.transaction.cashfree_payment_id || "—"}</dd></div>
                <div><dt className="text-muted-foreground">Gateway Status</dt><dd className="font-semibold">{detail.transaction.raw_status || "—"}</dd></div>
                <div><dt className="text-muted-foreground">Internal Verification</dt><dd className="font-semibold">{detail.transaction.payment_status}</dd></div>
                <div><dt className="text-muted-foreground">Initiated (IST)</dt><dd>{formatIstDateTime(detail.transaction.created_at)}</dd></div>
                <div><dt className="text-muted-foreground">Verified (IST)</dt><dd>{formatIstDateTime(detail.transaction.verified_at)}</dd></div>
              </dl>

              {detail.receipt && (
                <div className="flex items-center justify-between rounded-md border border-emerald/30 bg-emerald/5 p-3.5">
                  <div>
                    <p className="font-semibold text-emerald">Linked Official Receipt</p>
                    <p className="font-mono text-[13px]">{detail.receipt.receipt_number}</p>
                  </div>
                  <a
                    href={`/api/admin/receipts/${encodeURIComponent(detail.receipt.receipt_number)}/pdf`}
                    className="btn-primary h-9 px-3.5 text-[12.5px]"
                  >
                    <Download className="size-3.5" />
                    <span>PDF</span>
                  </a>
                </div>
              )}

              <div>
                <h3 className="font-bold text-nocturne">Webhook Event History ({detail.webhooks.length})</h3>
                {detail.webhooks.length === 0 ? (
                  <p className="mt-1 text-muted-foreground">No webhook events logged for this order.</p>
                ) : (
                  <ul className="mt-2 space-y-1.5">
                    {detail.webhooks.map((w: any) => (
                      <li key={w.id} className="rounded border border-hairline p-2.5 text-[12.5px]">
                        <strong>{w.event_type}</strong> • Sig: {w.signature_valid ? "VALID" : "INVALID"} • {w.processing_status} • {formatIstDateTime(w.received_at)}
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div>
                <h3 className="font-bold text-nocturne">Transaction Timeline</h3>
                <ol className="mt-2 space-y-2 border-l-2 border-emerald/30 pl-4">
                  {detail.timeline.map((ev: any) => (
                    <li key={ev.id} className="text-[12.5px]">
                      <p className="font-semibold text-nocturne">{ev.summary}</p>
                      <p className="text-muted-foreground tabular-nums">{formatIstDateTime(ev.created_at)}</p>
                    </li>
                  ))}
                </ol>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* =====================================================================
   2. IMMUTABLE RECEIPTS (/admin/receipts)
===================================================================== */
export function AdminReceipts({ user }: { user: AdminUser }) {
  const canCorrect = user.permissions.includes("receipts:correct");
  const [rows, setRows] = useState<any[]>([]);
  const [q, setQ] = useState("");
  const [loading, setLoading] = useState(true);
  const [replaceTarget, setReplaceTarget] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [msg, setMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = q.trim() ? `?q=${encodeURIComponent(q.trim())}` : "";
      const res = await adminFetch<any>(`/api/admin/receipts${qs}`);
      setRows(res.receipts || []);
    } finally {
      setLoading(false);
    }
  }, [q]);

  useEffect(() => {
    load();
  }, [load]);

  async function handleReplace(e: React.FormEvent) {
    e.preventDefault();
    if (!replaceTarget) return;
    await adminFetch(`/api/admin/receipts/${encodeURIComponent(replaceTarget)}/replace`, {
      method: "POST",
      body: JSON.stringify({ reason }),
    });
    setMsg(`Replacement receipt issued superseding ${replaceTarget}.`);
    setReplaceTarget(null);
    setReason("");
    await load();
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-[24px] font-bold text-nocturne">Official Receipts</h1>
        <p className="text-[14px] text-muted-foreground">
          Immutable sequential receipts generated strictly after server-side payment verification
        </p>
      </div>

      {msg && (
        <div className="rounded-md border border-emerald/30 bg-emerald/10 p-3 text-[13.5px] font-semibold text-emerald">
          {msg}
        </div>
      )}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          load();
        }}
        className="flex gap-2 max-w-md"
      >
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search receipt no, booking ref, customer..."
          className="h-10 flex-1 rounded-md border border-input bg-white px-3 text-[14px]"
        />
        <button type="submit" className="btn-primary h-10 px-4 text-[13.5px]">Search</button>
      </form>

      {replaceTarget && (
        <form onSubmit={handleReplace} className="rounded-lg border border-amber-500/40 bg-amber-50 p-4 space-y-3">
          <p className="text-[14px] font-bold text-nocturne">
            Issue Replacement Receipt for {replaceTarget} (Original will be marked SUPERSEDED)
          </p>
          <input
            type="text"
            required
            minLength={5}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Documented correction reason..."
            className="h-9 w-full rounded border border-input bg-white px-3 text-[13.5px]"
          />
          <div className="flex gap-2">
            <button type="submit" className="btn-primary h-9 px-4 text-[13px]">Issue Replacement</button>
            <button type="button" onClick={() => setReplaceTarget(null)} className="rounded border bg-white px-3 text-[13px]">Cancel</button>
          </div>
        </form>
      )}

      <div className="overflow-hidden rounded-lg border border-hairline bg-white">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] text-left text-[13.5px]">
            <thead className="border-b border-hairline bg-paper text-[12px] uppercase text-muted-foreground">
              <tr>
                <th className="px-4 py-3">Receipt Number</th>
                <th className="px-3 py-3">Booking / Guest</th>
                <th className="px-3 py-3">Type / Status</th>
                <th className="px-3 py-3">Verified Amount</th>
                <th className="px-3 py-3">Issued (IST)</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-hairline">
              {loading ? (
                <tr><td colSpan={6} className="py-8 text-center text-muted-foreground">Loading receipts...</td></tr>
              ) : rows.length === 0 ? (
                <tr><td colSpan={6} className="py-8 text-center text-muted-foreground">No receipts issued yet.</td></tr>
              ) : (
                rows.map((r) => (
                  <tr key={r.id}>
                    <td className="px-4 py-3 font-mono font-bold text-nocturne">{r.receipt_number}</td>
                    <td className="px-3 py-3">
                      <p className="font-semibold text-nocturne">{r.customer_name}</p>
                      <p className="font-mono text-[12px] text-muted-foreground">{r.booking_ref}</p>
                    </td>
                    <td className="px-3 py-3">
                      <span className={`inline-flex rounded border px-2 py-0.5 text-[11px] font-semibold ${statusBadgeClass(r.status)}`}>
                        {r.status}
                      </span>
                      <p className="mt-0.5 text-[11.5px] text-muted-foreground">{r.receipt_type.replace("_", " ")}</p>
                    </td>
                    <td className="px-3 py-3 font-bold tabular-nums">{formatPaiseInr(r.amount_paise)}</td>
                    <td className="px-3 py-3 text-[12px] text-muted-foreground tabular-nums">{formatIstDateTime(r.issued_at)}</td>
                    <td className="px-4 py-3 text-right space-x-2">
                      <a
                        href={`/api/admin/receipts/${encodeURIComponent(r.receipt_number)}/pdf`}
                        className="inline-flex items-center gap-1 rounded border border-nocturne bg-nocturne px-3 py-1 text-[12px] font-semibold text-white"
                      >
                        <Download className="size-3.5" />
                        <span>PDF</span>
                      </a>
                      {canCorrect && r.status === "ISSUED" && (
                        <button
                          type="button"
                          onClick={() => setReplaceTarget(r.receipt_number)}
                          className="rounded border border-hairline px-2.5 py-1 text-[12px] font-semibold text-nocturne hover:border-nocturne"
                        >
                          Replace
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

/* =====================================================================
   3. REFUNDS LEDGER (/admin/refunds)
===================================================================== */
export function AdminRefunds() {
  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminFetch<any>("/api/admin/refunds");
      setRows(res.refunds || []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function verifyRefund(refundRef: string) {
    setErr(null);
    setMsg(null);
    try {
      const res = await adminFetch<any>(`/api/admin/refunds/${encodeURIComponent(refundRef)}/verify`, {
        method: "POST",
      });
      setMsg(`Refund ${refundRef} verified from Cashfree: ${res.refund.status}`);
      await load();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Verification failed.");
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-[24px] font-bold text-nocturne">Refund Ledger</h1>
        <p className="text-[14px] text-muted-foreground">
          Authorized Cashfree refunds are tracked separately from original receipts and verified against gateway settlement. Initiate new refunds from any verified booking in Bookings.
        </p>
      </div>
      {msg && <div className="rounded border border-emerald/30 bg-emerald/10 p-3 text-[13.5px] font-semibold text-emerald">{msg}</div>}
      {err && <div className="rounded border border-destructive/30 bg-destructive/10 p-3 text-[13.5px] font-semibold text-destructive">{err}</div>}

      <div className="overflow-hidden rounded-lg border border-hairline bg-white">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[860px] text-left text-[13.5px]">
            <thead className="border-b border-hairline bg-paper text-[12px] uppercase text-muted-foreground">
              <tr>
                <th className="px-4 py-3">Refund Doc / Ref</th>
                <th className="px-3 py-3">Booking / Receipt</th>
                <th className="px-3 py-3">Type / Amount</th>
                <th className="px-3 py-3">Status</th>
                <th className="px-3 py-3">Reason &amp; Actor</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-hairline">
              {loading ? (
                <tr><td colSpan={6} className="py-8 text-center text-muted-foreground">Loading refunds...</td></tr>
              ) : rows.length === 0 ? (
                <tr><td colSpan={6} className="py-8 text-center text-muted-foreground">No refunds recorded yet.</td></tr>
              ) : (
                rows.map((r) => (
                  <tr key={r.id}>
                    <td className="px-4 py-3 font-mono">
                      <p className="font-bold text-nocturne">{r.refund_doc_number}</p>
                      <p className="text-[11.5px] text-muted-foreground">{r.cashfree_refund_id}</p>
                    </td>
                    <td className="px-3 py-3">
                      <p className="font-semibold text-nocturne">{r.booking_ref}</p>
                      <p className="text-[12px] text-muted-foreground">Orig Receipt: {r.original_receipt_number || "—"}</p>
                    </td>
                    <td className="px-3 py-3 tabular-nums">
                      <p className="font-bold text-destructive">{formatPaiseInr(r.amount_paise)}</p>
                      <p className="text-[11.5px] text-muted-foreground">{r.refund_type}</p>
                    </td>
                    <td className="px-3 py-3">
                      <span className={`inline-flex rounded border px-2 py-0.5 text-[11px] font-semibold ${statusBadgeClass(r.status)}`}>
                        {r.status}
                      </span>
                    </td>
                    <td className="px-3 py-3 text-[12.5px]">
                      <p className="text-nocturne">{r.reason}</p>
                      <p className="text-muted-foreground">{r.initiated_by_email}</p>
                    </td>
                    <td className="px-4 py-3 text-right space-x-2">
                      {r.status !== "SUCCESS" && (
                        <button
                          type="button"
                          onClick={() => verifyRefund(r.refund_ref)}
                          className="rounded border border-emerald px-2.5 py-1 text-[12px] font-semibold text-emerald hover:bg-emerald hover:text-white"
                        >
                          Verify Status
                        </button>
                      )}
                      <a
                        href={`/api/admin/refunds/${encodeURIComponent(r.refund_ref)}/pdf`}
                        className="inline-flex items-center gap-1 rounded border border-hairline px-2.5 py-1 text-[12px] font-semibold text-nocturne"
                      >
                        <Download className="size-3.5" />
                        <span>PDF</span>
                      </a>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

/* =====================================================================
   4. PAYMENT RECONCILIATION (/admin/reconciliation)
===================================================================== */
export function AdminReconciliation() {
  const [data, setData] = useState<any>(null);
  const [running, setRunning] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await adminFetch<any>("/api/admin/reconciliation");
    setData(res);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function runReconciliation() {
    setRunning(true);
    setMsg(null);
    try {
      const res = await adminFetch<any>("/api/admin/reconciliation/run", { method: "POST" });
      setMsg(
        `Reconciliation ${res.run.run_ref} completed: ${res.run.total_checked} checked, ${res.run.matched_count} matched, ${res.run.discrepancy_count} discrepancies.`
      );
      await load();
    } finally {
      setRunning(false);
    }
  }

  async function resolveItem(id: number) {
    await adminFetch(`/api/admin/reconciliation/items/${id}`, {
      method: "PATCH",
      body: JSON.stringify({
        resolutionStatus: "RESOLVED",
        note: "Reviewed and reconciled by authorized staff",
      }),
    });
    await load();
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[24px] font-bold text-nocturne">Payment Reconciliation</h1>
          <p className="text-[14px] text-muted-foreground">
            Compare internal ledger against Cashfree gateway records without automatically overwriting verified history
          </p>
        </div>
        <button
          type="button"
          disabled={running}
          onClick={runReconciliation}
          className="btn-primary h-10 px-4 text-[13.5px]"
        >
          <GitCompare className={`size-4 ${running ? "animate-spin" : ""}`} />
          <span>{running ? "Running Reconciliation..." : "Run Gateway Reconciliation"}</span>
        </button>
      </div>

      {msg && (
        <div className="flex items-center gap-2 rounded-md border border-emerald/30 bg-emerald/10 p-3 text-[13.5px] font-semibold text-emerald">
          <CheckCircle2 className="size-4" />
          <span>{msg}</span>
        </div>
      )}

      {data?.latestRun && (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <div className="rounded-lg border border-hairline bg-white p-4">
            <p className="text-[12px] text-muted-foreground">Checked Orders</p>
            <p className="text-[22px] font-bold tabular-nums">{data.latestRun.total_checked}</p>
          </div>
          <div className="rounded-lg border border-hairline bg-white p-4">
            <p className="text-[12px] text-muted-foreground">Matched</p>
            <p className="text-[22px] font-bold text-emerald tabular-nums">{data.latestRun.matched_count}</p>
          </div>
          <div className="rounded-lg border border-hairline bg-white p-4">
            <p className="text-[12px] text-muted-foreground">Discrepancies</p>
            <p className="text-[22px] font-bold text-destructive tabular-nums">{data.latestRun.discrepancy_count}</p>
          </div>
          <div className="rounded-lg border border-hairline bg-white p-4">
            <p className="text-[12px] text-muted-foreground">Last Run (IST)</p>
            <p className="mt-1 text-[13px] font-semibold tabular-nums">
              {formatIstDateTime(data.latestRun.completed_at)}
            </p>
          </div>
        </div>
      )}

      <div className="overflow-hidden rounded-lg border border-hairline bg-white">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] text-left text-[13px]">
            <thead className="border-b border-hairline bg-paper text-[11.5px] uppercase text-muted-foreground">
              <tr>
                <th className="px-4 py-3">Order / Booking</th>
                <th className="px-3 py-3">Internal vs Gateway</th>
                <th className="px-3 py-3">Amount Check</th>
                <th className="px-3 py-3">Category</th>
                <th className="px-3 py-3">Resolution</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-hairline">
              {!data?.items?.length ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-muted-foreground">
                    Run reconciliation to compare internal records against Cashfree.
                  </td>
                </tr>
              ) : (
                data.items.map((it: any) => (
                  <tr key={it.id}>
                    <td className="px-4 py-3 font-mono">
                      <p className="font-semibold text-nocturne">{it.cashfree_order_id}</p>
                      <p className="text-[11.5px] text-muted-foreground">{it.booking_ref || "—"}</p>
                    </td>
                    <td className="px-3 py-3">
                      <span className="font-semibold">{it.internal_status}</span> →{" "}
                      <span>{it.gateway_status}</span>
                    </td>
                    <td className="px-3 py-3 tabular-nums">
                      {formatPaiseInr(it.internal_amount_paise)} /{" "}
                      {it.gateway_amount_paise != null ? formatPaiseInr(it.gateway_amount_paise) : "—"}
                    </td>
                    <td className="px-3 py-3">
                      <span className={`inline-flex rounded border px-2 py-0.5 text-[11px] font-semibold ${statusBadgeClass(it.category)}`}>
                        {it.category}
                      </span>
                    </td>
                    <td className="px-3 py-3 text-[12px]">{it.resolution_status}</td>
                    <td className="px-4 py-3 text-right">
                      {it.resolution_status === "OPEN" && (
                        <button
                          type="button"
                          onClick={() => resolveItem(it.id)}
                          className="rounded border border-nocturne px-2.5 py-1 text-[12px] font-semibold"
                        >
                          Mark Resolved
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

/* =====================================================================
   5. REPORTS & EXPORTS — CSV, EXCEL (.XLSX), PDF (/admin/reports)
===================================================================== */
export function AdminReports({ user }: { user: AdminUser }) {
  const canExport = user.permissions.includes("reports:financial_export");
  const [type, setType] = useState("revenue");
  const [preset, setPreset] = useState("30d");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [report, setReport] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);

  const buildQuery = useCallback(() => {
    const qs = new URLSearchParams({ type, preset });
    if (preset === "custom" && from && to) {
      qs.set("from", from);
      qs.set("to", to);
    }
    return qs.toString();
  }, [type, preset, from, to]);

  const load = useCallback(async () => {
    setLoading(true);
    setErr(null);
    try {
      const res = await adminFetch<any>(`/api/admin/reports?${buildQuery()}`);
      setReport(res.report);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Failed to load report.");
    } finally {
      setLoading(false);
    }
  }, [buildQuery]);

  useEffect(() => {
    if (preset !== "custom" || (from && to)) load();
  }, [load, preset, from, to]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[24px] font-bold text-nocturne">Reports &amp; Exports</h1>
          <p className="text-[14px] text-muted-foreground">
            Verified backend financial &amp; operational reporting • Timezone: Asia/Kolkata (IST)
          </p>
        </div>

        {canExport && (
          <div className="flex flex-wrap gap-2">
            <a
              href={`/api/admin/reports/export?${buildQuery()}&format=csv`}
              className="inline-flex h-9 items-center gap-1.5 rounded-md border border-hairline bg-white px-3 text-[13px] font-semibold text-nocturne hover:border-nocturne"
            >
              <Download className="size-3.5" />
              <span>Export CSV</span>
            </a>
            <a
              href={`/api/admin/reports/export?${buildQuery()}&format=xlsx`}
              className="inline-flex h-9 items-center gap-1.5 rounded-md border border-emerald bg-emerald/10 px-3 text-[13px] font-semibold text-emerald hover:bg-emerald hover:text-white"
            >
              <FileSpreadsheet className="size-3.5" />
              <span>Export Excel (.xlsx)</span>
            </a>
            <a
              href={`/api/admin/reports/export?${buildQuery()}&format=pdf`}
              className="btn-primary h-9 px-3.5 text-[13px]"
            >
              <FileText className="size-3.5" />
              <span>Export PDF</span>
            </a>
          </div>
        )}
      </div>

      {/* Report Type & Period Selector */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-hairline bg-white p-4">
        <div className="flex flex-wrap gap-1.5">
          {[
            { id: "revenue", label: "Revenue Report" },
            { id: "bookings", label: "Booking Report" },
            { id: "payments", label: "Payment Report" },
            { id: "attendees", label: "Attendee Report" },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setType(t.id)}
              className={`rounded-md border px-3 py-1.5 text-[13px] font-semibold ${
                type === t.id
                  ? "border-nocturne bg-nocturne text-white"
                  : "border-hairline bg-paper text-nocturne"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={preset}
            onChange={(e) => setPreset(e.target.value)}
            className="h-9 rounded-md border border-input bg-white px-3 text-[13px]"
          >
            <option value="today">Today</option>
            <option value="yesterday">Yesterday</option>
            <option value="7d">Last 7 Days</option>
            <option value="30d">Last 30 Days</option>
            <option value="all">All Time</option>
            <option value="custom">Custom Range</option>
          </select>
          {preset === "custom" && (
            <>
              <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="h-9 rounded border px-2 text-[13px]" />
              <input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="h-9 rounded border px-2 text-[13px]" />
            </>
          )}
          <button type="button" onClick={load} className="inline-flex h-9 items-center gap-1 rounded border bg-paper px-3 text-[13px] font-medium">
            <RefreshCw className={`size-3.5 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>

      {err && (
        <div className="flex items-center gap-2 rounded border border-destructive/30 bg-destructive/10 p-3 text-[13.5px] text-destructive">
          <AlertCircle className="size-4" />
          <span>{err}</span>
        </div>
      )}

      {report && (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            {report.summaryPairs?.map(([k, v]: [string, any]) => (
              <div key={k} className="rounded-lg border border-hairline bg-white p-4">
                <p className="text-[12.5px] text-muted-foreground">{k}</p>
                <p className="mt-1 text-[22px] font-bold text-nocturne tabular-nums">{v}</p>
              </div>
            ))}
          </div>

          <div className="overflow-hidden rounded-lg border border-hairline bg-white">
            <div className="border-b border-hairline bg-paper px-4 py-2.5 text-[12.5px] font-semibold text-muted-foreground">
              {report.title} — {report.periodLabel} ({report.rows.length} rows)
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-[13px]">
                <thead className="border-b border-hairline bg-white text-[11.5px] uppercase text-muted-foreground">
                  <tr>
                    {report.columns.map((c: any) => (
                      <th key={c.key} className="px-4 py-2.5">{c.header}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-hairline tabular-nums">
                  {report.rows.length === 0 ? (
                    <tr>
                      <td colSpan={report.columns.length} className="py-8 text-center text-muted-foreground">
                        No verified records in selected reporting period.
                      </td>
                    </tr>
                  ) : (
                    report.rows.map((r: any, i: number) => (
                      <tr key={i}>
                        {report.columns.map((c: any) => (
                          <td key={c.key} className="px-4 py-2.5">{String(r[c.key] ?? "—")}</td>
                        ))}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
