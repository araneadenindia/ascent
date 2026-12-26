import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  CreditCard,
  RefreshCw,
  Save,
  ShieldCheck,
  UserPlus,
} from "lucide-react";
import {
  adminFetch,
  formatIstDateTime,
  statusBadgeClass,
} from "@/lib/adminApi";

/* =====================================================================
   1. PAYMENT SETTINGS — SUPER ADMIN ONLY, ZERO SECRETS (/admin/payment-settings)
===================================================================== */
export function AdminPaymentSettings() {
  const [data, setData] = useState<any>(null);
  const [pinging, setPinging] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(async (ping = false) => {
    setPinging(ping);
    setErr(null);
    try {
      const res = await adminFetch<any>(`/api/admin/payment-settings${ping ? "?ping=1" : ""}`);
      setData(res);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Failed to load payment settings.");
    } finally {
      setPinging(false);
    }
  }, []);

  useEffect(() => {
    load(false);
  }, [load]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[24px] font-bold text-nocturne">Cashfree Payment Settings</h1>
          <p className="text-[14px] text-muted-foreground">
            Non-secret gateway status, environment health, webhook telemetry, and verification history
          </p>
        </div>
        <button
          type="button"
          disabled={pinging}
          onClick={() => load(true)}
          className="btn-primary h-10 px-4 text-[13.5px]"
        >
          <RefreshCw className={`size-4 ${pinging ? "animate-spin" : ""}`} />
          <span>{pinging ? "Pinging Cashfree..." : "Verify Gateway Connection"}</span>
        </button>
      </div>

      {err && <div className="rounded border border-destructive/30 bg-destructive/10 p-3 text-[13.5px] text-destructive">{err}</div>}

      {data && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <div className="rounded-lg border border-hairline bg-white p-6 space-y-4">
            <div className="flex items-center gap-2 text-emerald">
              <CreditCard className="size-5" />
              <h2 className="text-[16px] font-bold text-nocturne">Gateway Configuration</h2>
            </div>
            <dl className="divide-y divide-hairline text-[14px]">
              <div className="flex justify-between py-2.5">
                <dt className="text-muted-foreground">Active Environment</dt>
                <dd className="font-bold uppercase text-nocturne">{data.environment}</dd>
              </div>
              <div className="flex justify-between py-2.5">
                <dt className="text-muted-foreground">Cashfree API Version</dt>
                <dd className="font-mono font-semibold">{data.apiVersion}</dd>
              </div>
              <div className="flex justify-between py-2.5">
                <dt className="text-muted-foreground">Gateway Status</dt>
                <dd>
                  <span className={`rounded border px-2 py-0.5 text-[11.5px] font-semibold ${statusBadgeClass(data.gatewayStatus?.status)}`}>
                    {data.gatewayStatus?.status}
                  </span>
                </dd>
              </div>
              <div className="flex justify-between py-2.5">
                <dt className="text-muted-foreground">Merchant Credentials</dt>
                <dd className="font-semibold text-emerald">
                  {data.merchantConfigured ? "Configured on Server (Hidden)" : "Missing"}
                </dd>
              </div>
              <div className="flex justify-between py-2.5">
                <dt className="text-muted-foreground">Webhook Signature Secret</dt>
                <dd className="font-semibold text-emerald">
                  {data.webhookConfigured ? "Configured on Server (Hidden)" : "Missing"}
                </dd>
              </div>
            </dl>
            <p className="rounded-md bg-paper p-3 text-[12.5px] text-muted-foreground">
              {data.secretStorageNote}
            </p>
          </div>

          <div className="rounded-lg border border-hairline bg-white p-6 space-y-4">
            <h2 className="text-[16px] font-bold text-nocturne">Operational Telemetry</h2>
            <dl className="divide-y divide-hairline text-[14px]">
              <div className="py-2.5">
                <dt className="text-muted-foreground text-[12.5px]">Registered Webhook Endpoint</dt>
                <dd className="mt-1 break-all font-mono text-[13px] font-semibold text-nocturne">
                  {data.webhookEndpointUrl}
                </dd>
              </div>
              <div className="flex justify-between py-2.5">
                <dt className="text-muted-foreground">Last Verified Payment (IST)</dt>
                <dd className="tabular-nums">{formatIstDateTime(data.lastVerifiedPaymentAt)}</dd>
              </div>
              <div className="flex justify-between py-2.5">
                <dt className="text-muted-foreground">Last Webhook Received (IST)</dt>
                <dd className="tabular-nums">{formatIstDateTime(data.lastWebhookReceivedAt)}</dd>
              </div>
              <div className="flex justify-between py-2.5">
                <dt className="text-muted-foreground">Total Webhook Events Logged</dt>
                <dd className="font-bold tabular-nums">{data.totalWebhooksLogged}</dd>
              </div>
              <div className="flex justify-between py-2.5">
                <dt className="text-muted-foreground">Last Reconciliation Run (IST)</dt>
                <dd className="tabular-nums">{formatIstDateTime(data.lastReconciliationAt)}</dd>
              </div>
            </dl>
          </div>
        </div>
      )}
    </div>
  );
}

/* =====================================================================
   2. ADMINISTRATORS & RBAC (/admin/users)
===================================================================== */
export function AdminUsersPage() {
  const [users, setUsers] = useState<any[]>([]);
  const [roles, setRoles] = useState<string[]>([]);
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [role, setRole] = useState("BOOKING_MANAGER");
  const [password, setPassword] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await adminFetch<any>("/api/admin/users");
    setUsers(res.users || []);
    setRoles(res.roles || []);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    setMsg(null);
    try {
      await adminFetch("/api/admin/users", {
        method: "POST",
        body: JSON.stringify({ email, name, role, password }),
      });
      setMsg(`Created ${role} administrator account for ${email}.`);
      setEmail("");
      setName("");
      setPassword("");
      await load();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Failed to create administrator.");
    }
  }

  async function updateUser(id: number, patch: Record<string, unknown>) {
    await adminFetch(`/api/admin/users/${id}`, {
      method: "PATCH",
      body: JSON.stringify(patch),
    });
    await load();
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-[24px] font-bold text-nocturne">Administrators &amp; Role Access</h1>
        <p className="text-[14px] text-muted-foreground">
          Provision authorized staff accounts across SUPER ADMIN, EVENT MANAGER, BOOKING MANAGER, and FINANCE MANAGER roles
        </p>
      </div>

      {msg && <div className="rounded border border-emerald/30 bg-emerald/10 p-3 text-[13.5px] font-semibold text-emerald">{msg}</div>}
      {err && <div className="rounded border border-destructive/30 bg-destructive/10 p-3 text-[13.5px] font-semibold text-destructive">{err}</div>}

      <form onSubmit={handleCreate} className="rounded-lg border border-hairline bg-white p-5 space-y-4">
        <div className="flex items-center gap-2">
          <UserPlus className="size-4 text-emerald" />
          <h2 className="text-[16px] font-bold text-nocturne">Provision New Administrator</h2>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <input required placeholder="Full Name" value={name} onChange={(e) => setName(e.target.value)} className="h-10 rounded border px-3 text-[13.5px]" />
          <input required type="email" placeholder="staff@ascentecoresorts.in" value={email} onChange={(e) => setEmail(e.target.value)} className="h-10 rounded border px-3 text-[13.5px]" />
          <select value={role} onChange={(e) => setRole(e.target.value)} className="h-10 rounded border px-3 text-[13.5px]">
            {roles.map((r) => (
              <option key={r} value={r}>{r.replace("_", " ")}</option>
            ))}
          </select>
          <input required type="password" minLength={8} placeholder="Temp Password (8+ chars)" value={password} onChange={(e) => setPassword(e.target.value)} className="h-10 rounded border px-3 text-[13.5px]" />
        </div>
        <button type="submit" className="btn-primary h-10 px-4 text-[13.5px]">
          <ShieldCheck className="size-4" />
          <span>Create Account</span>
        </button>
      </form>

      <div className="overflow-hidden rounded-lg border bg-white">
        <table className="w-full text-left text-[13.5px]">
          <thead className="border-b bg-paper text-[12px] uppercase text-muted-foreground">
            <tr>
              <th className="px-4 py-3">Administrator</th>
              <th className="px-3 py-3">Role</th>
              <th className="px-3 py-3">Status</th>
              <th className="px-3 py-3">Last Login (IST)</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-hairline">
            {users.map((u) => (
              <tr key={u.id}>
                <td className="px-4 py-3">
                  <p className="font-semibold text-nocturne">{u.name}</p>
                  <p className="text-[12px] text-muted-foreground">{u.email}</p>
                </td>
                <td className="px-3 py-3">
                  <select
                    value={u.role}
                    onChange={(e) => updateUser(u.id, { role: e.target.value })}
                    className="h-8 rounded border px-2 text-[12.5px] font-semibold"
                  >
                    {roles.map((r) => (
                      <option key={r} value={r}>{r.replace("_", " ")}</option>
                    ))}
                  </select>
                </td>
                <td className="px-3 py-3">
                  <span className={`rounded border px-2 py-0.5 text-[11px] font-semibold ${u.is_active ? "border-emerald/30 bg-emerald/10 text-emerald" : "border-destructive/30 bg-destructive/10 text-destructive"}`}>
                    {u.is_active ? "ACTIVE" : "DISABLED"}
                  </span>
                  {u.locked_until && new Date(u.locked_until).getTime() > Date.now() && (
                    <span className="ml-1.5 rounded bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-800">
                      LOCKED
                    </span>
                  )}
                </td>
                <td className="px-3 py-3 text-[12px] text-muted-foreground tabular-nums">
                  {formatIstDateTime(u.last_login_at)}
                </td>
                <td className="px-4 py-3 text-right space-x-2">
                  {u.locked_until && (
                    <button type="button" onClick={() => updateUser(u.id, { unlock: true })} className="rounded border px-2.5 py-1 text-[12px] font-semibold">
                      Unlock
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => updateUser(u.id, { isActive: !u.is_active })}
                    className="rounded border px-2.5 py-1 text-[12px] font-semibold"
                  >
                    {u.is_active ? "Disable" : "Enable"}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* =====================================================================
   3. IMMUTABLE AUDIT LOGS (/admin/audit-logs)
===================================================================== */
export function AdminAuditLogs() {
  const [data, setData] = useState<any>(null);
  const [actionFilter, setActionFilter] = useState("");

  const load = useCallback(async () => {
    const qs = actionFilter.trim() ? `?action=${encodeURIComponent(actionFilter.trim())}` : "";
    const res = await adminFetch<any>(`/api/admin/audit-logs${qs}`);
    setData(res);
  }, [actionFilter]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-[24px] font-bold text-nocturne">Immutable Audit Logs</h1>
        <p className="text-[14px] text-muted-foreground">
          Append-only administrative and security audit trail enforced at the database trigger level (passwords &amp; secrets redacted)
        </p>
      </div>

      <form onSubmit={(e) => { e.preventDefault(); load(); }} className="flex gap-2 max-w-md">
        <input value={actionFilter} onChange={(e) => setActionFilter(e.target.value)} placeholder="Filter by action (e.g. REFUND, CMS, LOGIN)..." className="h-10 flex-1 rounded-md border bg-white px-3 text-[14px]" />
        <button type="submit" className="btn-primary h-10 px-4 text-[13.5px]">Filter</button>
      </form>

      <div className="overflow-hidden rounded-lg border bg-white">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[860px] text-left text-[12.5px]">
            <thead className="border-b bg-paper text-[11.5px] uppercase text-muted-foreground">
              <tr>
                <th className="px-4 py-3">Timestamp (IST)</th>
                <th className="px-3 py-3">Actor &amp; Role</th>
                <th className="px-3 py-3">Action</th>
                <th className="px-3 py-3">Resource</th>
                <th className="px-3 py-3">Correlation ID</th>
                <th className="px-4 py-3">IP</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-hairline">
              {!data?.logs?.length ? (
                <tr><td colSpan={6} className="py-8 text-center text-muted-foreground">No audit entries found.</td></tr>
              ) : (
                data.logs.map((l: any) => (
                  <tr key={l.id}>
                    <td className="px-4 py-2.5 tabular-nums text-muted-foreground">{formatIstDateTime(l.created_at)}</td>
                    <td className="px-3 py-2.5">
                      <p className="font-semibold text-nocturne">{l.actor_email}</p>
                      <p className="text-[11px] text-muted-foreground">{l.actor_role}</p>
                    </td>
                    <td className="px-3 py-2.5 font-mono font-bold text-nocturne">{l.action}</td>
                    <td className="px-3 py-2.5 font-mono text-muted-foreground">
                      {l.resource_type}{l.resource_id ? `:${l.resource_id}` : ""}
                    </td>
                    <td className="px-3 py-2.5 font-mono text-[11px] text-muted-foreground">{l.correlation_id?.slice(0, 12)}</td>
                    <td className="px-4 py-2.5 font-mono text-[11.5px]">{l.ip_address || "—"}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {data?.recentLogins?.length > 0 && (
        <div className="rounded-lg border bg-white p-5">
          <h2 className="text-[15.5px] font-bold text-nocturne">Recent Login Activity</h2>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-[12.5px]">
              <thead className="border-b bg-paper text-[11px] uppercase text-muted-foreground">
                <tr>
                  <th className="px-3 py-2">Time (IST)</th>
                  <th className="px-3 py-2">Email</th>
                  <th className="px-3 py-2">Outcome</th>
                  <th className="px-3 py-2">IP</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-hairline">
                {data.recentLogins.map((lg: any) => (
                  <tr key={lg.id}>
                    <td className="px-3 py-2 tabular-nums">{formatIstDateTime(lg.created_at)}</td>
                    <td className="px-3 py-2 font-medium">{lg.email}</td>
                    <td className="px-3 py-2">
                      <span className={`rounded border px-2 py-0.5 text-[11px] font-semibold ${lg.success ? "border-emerald/30 bg-emerald/10 text-emerald" : "border-destructive/30 bg-destructive/10 text-destructive"}`}>
                        {lg.reason}
                      </span>
                    </td>
                    <td className="px-3 py-2 font-mono">{lg.ip_address || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

/* =====================================================================
   4. GENERAL BUSINESS, RECEIPT & TAX SETTINGS (/admin/settings)
===================================================================== */
export function AdminGeneralSettings() {
  const [bp, setBp] = useState<any>(null);
  const [rc, setRc] = useState<any>(null);
  const [cp, setCp] = useState<any>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    adminFetch<any>("/api/admin/settings").then((res) => {
      setBp(res.businessProfile);
      setRc(res.receiptConfig);
      setCp(res.cancellationPolicy);
    });
  }, []);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    setErr(null);
    try {
      await adminFetch("/api/admin/settings", {
        method: "PATCH",
        body: JSON.stringify({
          businessProfile: bp,
          receiptConfig: rc,
          cancellationPolicy: cp,
        }),
      });
      setMsg("Business & receipt configuration saved. Applies to future receipts only (historical receipts stay immutable).");
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Failed to save settings.");
    }
  }

  if (!bp) return <p className="text-muted-foreground">Loading settings...</p>;

  return (
    <form onSubmit={save} className="max-w-3xl space-y-6">
      <div>
        <h1 className="text-[24px] font-bold text-nocturne">General Business &amp; Receipt Settings</h1>
        <p className="text-[14px] text-muted-foreground">
          Configure verified business identity, optional GSTIN/tax settings (leave blank/unchecked to issue standard Payment Receipts), and receipt numbering prefix
        </p>
      </div>

      {msg && (
        <div className="flex items-center gap-2 rounded border border-emerald/30 bg-emerald/10 p-3 text-[13.5px] font-semibold text-emerald">
          <CheckCircle2 className="size-4" />
          <span>{msg}</span>
        </div>
      )}
      {err && (
        <div className="flex items-center gap-2 rounded border border-destructive/30 bg-destructive/10 p-3 text-[13.5px] text-destructive">
          <AlertCircle className="size-4" />
          <span>{err}</span>
        </div>
      )}

      <div className="rounded-lg border bg-white p-6 space-y-4">
        <h2 className="text-[16px] font-bold text-nocturne">Verified Business Profile</h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-[12.5px] font-semibold">Legal Business Name</label>
            <input value={bp.legalName} onChange={(e) => setBp({ ...bp, legalName: e.target.value })} className="mt-1 h-10 w-full rounded border px-3 text-[14px]" />
          </div>
          <div>
            <label className="block text-[12.5px] font-semibold">Contact Phone</label>
            <input value={bp.phone} onChange={(e) => setBp({ ...bp, phone: e.target.value })} className="mt-1 h-10 w-full rounded border px-3 text-[14px]" />
          </div>
          <div>
            <label className="block text-[12.5px] font-semibold">Contact Email</label>
            <input value={bp.email} onChange={(e) => setBp({ ...bp, email: e.target.value })} className="mt-1 h-10 w-full rounded border px-3 text-[14px]" />
          </div>
          <div>
            <label className="block text-[12.5px] font-semibold">GSTIN (Optional — only if applicable)</label>
            <input value={bp.gstin || ""} onChange={(e) => setBp({ ...bp, gstin: e.target.value })} placeholder="Leave blank if not invoicing GST" className="mt-1 h-10 w-full rounded border px-3 font-mono text-[13.5px]" />
          </div>
        </div>
        <div>
          <label className="block text-[12.5px] font-semibold">Registered Venue Address</label>
          <input value={bp.address} onChange={(e) => setBp({ ...bp, address: e.target.value })} className="mt-1 h-10 w-full rounded border px-3 text-[14px]" />
        </div>
        <div className="flex flex-wrap items-center gap-4 border-t border-hairline pt-4">
          <label className="flex items-center gap-2 text-[13.5px] font-semibold">
            <input type="checkbox" checked={Boolean(bp.taxEnabled)} onChange={(e) => setBp({ ...bp, taxEnabled: e.target.checked })} className="size-4 accent-emerald" />
            <span>Issue as GST Tax Invoice (requires configured GSTIN &amp; rate)</span>
          </label>
          {bp.taxEnabled && (
            <input
              type="number"
              min="0"
              max="28"
              step="0.5"
              value={bp.taxRatePercent || 0}
              onChange={(e) => setBp({ ...bp, taxRatePercent: Number(e.target.value) })}
              placeholder="GST %"
              className="h-9 w-24 rounded border px-2 text-[13.5px] tabular-nums"
            />
          )}
        </div>
      </div>

      <div className="rounded-lg border bg-white p-6 space-y-4">
        <h2 className="text-[16px] font-bold text-nocturne">Receipt &amp; Refund Numbering</h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-[12.5px] font-semibold">Receipt Prefix</label>
            <input value={rc.receiptPrefix} onChange={(e) => setRc({ ...rc, receiptPrefix: e.target.value })} className="mt-1 h-10 w-full rounded border px-3 font-mono text-[13.5px]" />
          </div>
          <div>
            <label className="block text-[12.5px] font-semibold">Refund Document Prefix</label>
            <input value={rc.refundPrefix} onChange={(e) => setRc({ ...rc, refundPrefix: e.target.value })} className="mt-1 h-10 w-full rounded border px-3 font-mono text-[13.5px]" />
          </div>
        </div>
        <div>
          <label className="block text-[12.5px] font-semibold">Receipt Footer Note</label>
          <textarea rows={2} value={rc.footerNote} onChange={(e) => setRc({ ...rc, footerNote: e.target.value })} className="mt-1 w-full rounded border p-2.5 text-[13.5px]" />
        </div>
      </div>

      <button type="submit" className="btn-primary h-10 px-5 text-[14px]">
        <Save className="size-4" />
        <span>Save Configuration</span>
      </button>
    </form>
  );
}
