import { useCallback, useEffect, useState } from "react";
import { AlertCircle, CheckCircle2, Clock, History, RotateCcw, Save, Send } from "lucide-react";
import {
  adminFetch,
  formatIstDateTime,
  statusBadgeClass,
  type AdminUser,
} from "@/lib/adminApi";
import {
  calculateTicketPricing,
  formatInr,
  type DynamicPricingConfig,
} from "@/lib/eventPricing";

const DEFAULT_SLUG = "new-year-eve-2027";

export function AdminTicketPricing({ user }: { user: AdminUser }) {
  const canPublish = user.permissions.includes("pricing:publish");
  const [slug, setSlug] = useState(DEFAULT_SLUG);
  const [events, setEvents] = useState<Array<{ slug: string; name: string }>>([]);
  const [active, setActive] = useState<DynamicPricingConfig | null>(null);
  const [scheduled, setScheduled] = useState<DynamicPricingConfig | null>(null);
  const [scheduledAt, setScheduledAt] = useState<string | null>(null);
  const [history, setHistory] = useState<any[]>([]);
  const [updatedBy, setUpdatedBy] = useState<string | null>(null);
  const [publishedAt, setPublishedAt] = useState<string | null>(null);

  // Editable form state
  const [editing, setEditing] = useState(false);
  const [unitPriceInr, setUnitPriceInr] = useState("999");
  const [groupOfferEnabled, setGroupOfferEnabled] = useState(true);
  const [groupBuyCount, setGroupBuyCount] = useState("5");
  const [groupFreeCount, setGroupFreeCount] = useState("1");
  const [groupOfferDescription, setGroupOfferDescription] = useState("Buy 5 tickets, Get 1 Free");
  const [foodOfferEnabled, setFoodOfferEnabled] = useState(true);
  const [foodDiscountPercent, setFoodDiscountPercent] = useState("50");
  const [foodOfferDescription, setFoodOfferDescription] = useState("");
  const [minPerBooking, setMinPerBooking] = useState("1");
  const [maxPerBooking, setMaxPerBooking] = useState("24");
  const [maxInventory, setMaxInventory] = useState("");
  const [salesOpenAt, setSalesOpenAt] = useState("");
  const [salesCloseAt, setSalesCloseAt] = useState("");
  const [status, setStatus] = useState<"ACTIVE" | "SCHEDULED" | "DRAFT" | "DISABLED">("ACTIVE");
  const [reason, setReason] = useState("");
  const [scheduleTime, setScheduleTime] = useState("");

  const [confirmPublish, setConfirmPublish] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const hydrateForm = (cfg: DynamicPricingConfig) => {
    setUnitPriceInr(String(cfg.unitPriceInr));
    setGroupOfferEnabled(cfg.groupOfferEnabled);
    setGroupBuyCount(String(cfg.groupBuyCount));
    setGroupFreeCount(String(cfg.groupFreeCount));
    setGroupOfferDescription(cfg.groupOfferDescription);
    setFoodOfferEnabled(cfg.foodOfferEnabled);
    setFoodDiscountPercent(String(cfg.foodDiscountPercent));
    setFoodOfferDescription(cfg.foodOfferDescription);
    setMinPerBooking(String(cfg.minPerBooking));
    setMaxPerBooking(String(cfg.maxPerBooking));
    setMaxInventory(cfg.maxInventory === null ? "" : String(cfg.maxInventory));
    setSalesOpenAt(cfg.salesOpenAt || "");
    setSalesCloseAt(cfg.salesCloseAt || "");
    setStatus(cfg.status);
  };

  const load = useCallback(async () => {
    setErr(null);
    try {
      const [evRes, prRes] = await Promise.all([
        adminFetch<{ events: Array<{ slug: string; name: string }> }>("/api/admin/events"),
        adminFetch<any>(`/api/admin/pricing/${encodeURIComponent(slug)}`),
      ]);
      setEvents(evRes.events || []);
      setActive(prRes.active);
      setScheduled(prRes.scheduled);
      setScheduledAt(prRes.scheduledEffectiveAt);
      setHistory(prRes.history || []);
      setUpdatedBy(prRes.updatedBy);
      setPublishedAt(prRes.publishedAt);
      hydrateForm(prRes.draft || prRes.active);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Could not load ticket pricing.");
    }
  }, [slug]);

  useEffect(() => {
    load();
  }, [load]);

  const previewConfig: DynamicPricingConfig = {
    version: active?.version || 1,
    unitPricePaise: Math.max(100, Math.round(Number(unitPriceInr || 0) * 100)),
    unitPriceInr: Math.max(1, Number(unitPriceInr || 1)),
    currency: "INR",
    groupOfferEnabled,
    groupBuyCount: Math.max(1, Number(groupBuyCount || 1)),
    groupFreeCount: Math.max(0, Number(groupFreeCount || 0)),
    groupOfferDescription,
    foodOfferEnabled,
    foodDiscountPercent: Math.max(0, Math.min(100, Number(foodDiscountPercent || 0))),
    foodOfferDescription,
    minPerBooking: Math.max(1, Number(minPerBooking || 1)),
    maxPerBooking: Math.max(1, Number(maxPerBooking || 24)),
    maxInventory: maxInventory.trim() === "" ? null : Number(maxInventory),
    salesOpenAt: salesOpenAt.trim() || null,
    salesCloseAt: salesCloseAt.trim() || null,
    status,
    effectiveAt: null,
  };

  const payload = () => ({
    unitPriceInr: Number(unitPriceInr),
    groupOfferEnabled,
    groupBuyCount: Number(groupBuyCount),
    groupFreeCount: Number(groupFreeCount),
    groupOfferDescription,
    foodOfferEnabled,
    foodDiscountPercent: Number(foodDiscountPercent),
    foodOfferDescription,
    minPerBooking: Number(minPerBooking),
    maxPerBooking: Number(maxPerBooking),
    maxInventory: maxInventory.trim() === "" ? null : Number(maxInventory),
    salesOpenAt: salesOpenAt.trim() || null,
    salesCloseAt: salesCloseAt.trim() || null,
    status,
    reason: reason.trim() || "Updated by administrator",
  });

  async function saveDraft() {
    setSaving(true);
    setErr(null);
    setMsg(null);
    try {
      await adminFetch(`/api/admin/pricing/${encodeURIComponent(slug)}/draft`, {
        method: "PATCH",
        body: JSON.stringify(payload()),
      });
      setMsg("Pricing draft saved. Live event pricing has not changed yet.");
      await load();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Could not save draft.");
    } finally {
      setSaving(false);
    }
  }

  async function publishNow() {
    setSaving(true);
    setErr(null);
    setMsg(null);
    try {
      await adminFetch(`/api/admin/pricing/${encodeURIComponent(slug)}/publish`, {
        method: "POST",
        body: JSON.stringify(payload()),
      });
      setConfirmPublish(false);
      setEditing(false);
      setReason("");
      setMsg("New ticket pricing is now live! The public event page and calculator update automatically.");
      await load();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Could not publish pricing.");
    } finally {
      setSaving(false);
    }
  }

  async function scheduleChange() {
    if (!scheduleTime) {
      setErr("Choose a future date and time to schedule this pricing change.");
      return;
    }
    setSaving(true);
    setErr(null);
    setMsg(null);
    try {
      await adminFetch(`/api/admin/pricing/${encodeURIComponent(slug)}/schedule`, {
        method: "POST",
        body: JSON.stringify({
          ...payload(),
          effectiveAt: new Date(scheduleTime).toISOString(),
        }),
      });
      setMsg("Pricing change scheduled. Current active pricing stays live until that time.");
      await load();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Could not schedule pricing change.");
    } finally {
      setSaving(false);
    }
  }

  async function rollbackTo(version: number) {
    setSaving(true);
    setErr(null);
    setMsg(null);
    try {
      await adminFetch(`/api/admin/pricing/${encodeURIComponent(slug)}/rollback`, {
        method: "POST",
        body: JSON.stringify({ version, reason: `Restored pricing from version ${version}` }),
      });
      setMsg(`Restored settings from version ${version} as a new live version.`);
      await load();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Rollback failed.");
    } finally {
      setSaving(false);
    }
  }

  const previewRows = [1, 5, 6, 11, 12]
    .filter((n) => n >= previewConfig.minPerBooking && n <= previewConfig.maxPerBooking)
    .map((n) => calculateTicketPricing(n, previewConfig));

  return (
    <div className="space-y-6 max-w-5xl">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[24px] font-bold text-nocturne">Ticket Pricing</h1>
          <p className="mt-1 text-[14.5px] text-muted-foreground">
            Update entry pass prices, group offers, food discounts, and booking limits. Changes update the event page live.
          </p>
        </div>

        {events.length > 1 && (
          <select
            value={slug}
            onChange={(e) => setSlug(e.target.value)}
            className="h-10 rounded-md border border-input bg-white px-3 text-[14px]"
          >
            {events.map((ev) => (
              <option key={ev.slug} value={ev.slug}>
                {ev.name}
              </option>
            ))}
          </select>
        )}
      </div>

      {msg && (
        <div className="flex items-center gap-2 rounded-md border border-emerald/30 bg-emerald/10 p-3.5 text-[14px] font-medium text-emerald">
          <CheckCircle2 className="size-4 shrink-0" />
          <span>{msg}</span>
        </div>
      )}
      {err && (
        <div className="flex items-center gap-2 rounded-md border border-destructive/30 bg-destructive/10 p-3.5 text-[14px] font-medium text-destructive">
          <AlertCircle className="size-4 shrink-0" />
          <span>{err}</span>
        </div>
      )}

      {/* Current Live Pricing Summary */}
      {active && (
        <section className="rounded-lg border border-hairline bg-white p-6">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-hairline pb-4">
            <div>
              <div className="flex items-center gap-2.5">
                <h2 className="text-[17px] font-bold text-nocturne">Current Active Pricing</h2>
                <span className={`rounded border px-2 py-0.5 text-[12px] font-semibold ${statusBadgeClass(active.status)}`}>
                  {active.status}
                </span>
              </div>
              <p className="mt-1 text-[13px] text-muted-foreground">
                Version {active.version} • Last updated {formatIstDateTime(publishedAt)}
                {updatedBy ? ` by ${updatedBy}` : ""}
              </p>
            </div>
            {canPublish && !editing && (
              <button
                type="button"
                data-testid="edit-pricing-btn"
                onClick={() => {
                  hydrateForm(active);
                  setEditing(true);
                }}
                className="btn-primary h-10 px-5 text-[14px]"
              >
                Edit Pricing
              </button>
            )}
          </div>

          <div className="mt-5 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <p className="text-[13px] text-muted-foreground">Entry Price</p>
              <p data-testid="active-unit-price" className="mt-1 text-[26px] font-bold text-nocturne tabular-nums">
                {formatInr(active.unitPriceInr)}
              </p>
              <p className="text-[12.5px] text-muted-foreground">per person</p>
            </div>
            <div>
              <p className="text-[13px] text-muted-foreground">Group Offer</p>
              <p className="mt-1 text-[16px] font-bold text-nocturne">
                {active.groupOfferEnabled
                  ? `Buy ${active.groupBuyCount}, Get ${active.groupFreeCount} Free`
                  : "Disabled"}
              </p>
              <p className="text-[12.5px] text-muted-foreground">{active.groupOfferDescription}</p>
            </div>
            <div>
              <p className="text-[13px] text-muted-foreground">Food &amp; Beverage Offer</p>
              <p className="mt-1 text-[16px] font-bold text-nocturne tabular-nums">
                {active.foodOfferEnabled ? `${active.foodDiscountPercent}% OFF` : "Disabled"}
              </p>
              <p className="text-[12.5px] text-muted-foreground">Separate from entry ticket</p>
            </div>
            <div>
              <p className="text-[13px] text-muted-foreground">Booking Limits</p>
              <p className="mt-1 text-[16px] font-bold text-nocturne tabular-nums">
                {active.minPerBooking} – {active.maxPerBooking} guests
              </p>
              <p className="text-[12.5px] text-muted-foreground">
                Capacity: {active.maxInventory === null ? "Not capped" : active.maxInventory}
              </p>
            </div>
          </div>

          {scheduled && scheduledAt && (
            <div className="mt-5 flex items-center gap-2.5 rounded-md border border-amber-500/35 bg-amber-50 px-4 py-3 text-[13.5px] text-amber-900">
              <Clock className="size-4 shrink-0" />
              <span>
                <strong>Scheduled change:</strong> {formatInr(scheduled.unitPriceInr)}/person activates automatically on{" "}
                <strong>{formatIstDateTime(scheduledAt)}</strong>.
              </span>
            </div>
          )}
        </section>
      )}

      {/* Clean Pricing Editor */}
      {editing && canPublish && (
        <section className="rounded-lg border border-nocturne/25 bg-white p-6 space-y-6">
          <div className="flex items-center justify-between border-b border-hairline pb-4">
            <div>
              <h2 className="text-[18px] font-bold text-nocturne">Edit Ticket Pricing</h2>
              <p className="text-[13.5px] text-muted-foreground">
                Changes only affect new bookings. Past bookings and receipts keep their original prices.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setEditing(false);
                setConfirmPublish(false);
              }}
              className="text-[13.5px] font-medium text-muted-foreground hover:text-nocturne"
            >
              Cancel
            </button>
          </div>

          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            {/* Base Ticket Price */}
            <div className="space-y-3 rounded-md border border-hairline bg-paper p-4">
              <h3 className="text-[15px] font-bold text-nocturne">Base Ticket Price</h3>
              <div>
                <label htmlFor="price-inr" className="block text-[13px] font-medium text-nocturne">
                  Entry price per person (INR)
                </label>
                <input
                  id="price-inr"
                  data-testid="input-unit-price"
                  type="number"
                  min={1}
                  value={unitPriceInr}
                  onChange={(e) => setUnitPriceInr(e.target.value)}
                  className="mt-1 h-11 w-full rounded-md border border-input bg-white px-3 text-[18px] font-bold text-nocturne tabular-nums"
                />
              </div>
              <div>
                <label htmlFor="price-status" className="block text-[13px] font-medium text-nocturne">
                  Pricing Status
                </label>
                <select
                  id="price-status"
                  value={status}
                  onChange={(e) => setStatus(e.target.value as any)}
                  className="mt-1 h-10 w-full rounded-md border border-input bg-white px-3 text-[14px]"
                >
                  <option value="ACTIVE">Active (Open for booking)</option>
                  <option value="DISABLED">Disabled (Pause bookings)</option>
                </select>
              </div>
            </div>

            {/* Group Offer */}
            <div className="space-y-3 rounded-md border border-hairline bg-paper p-4">
              <div className="flex items-center justify-between">
                <h3 className="text-[15px] font-bold text-nocturne">Group Offer</h3>
                <label className="flex items-center gap-2 text-[13px] font-medium">
                  <input
                    type="checkbox"
                    checked={groupOfferEnabled}
                    onChange={(e) => setGroupOfferEnabled(e.target.checked)}
                    className="size-4 accent-emerald"
                  />
                  <span>Enabled</span>
                </label>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="group-buy" className="block text-[13px] font-medium">
                    Paid tickets required
                  </label>
                  <input
                    id="group-buy"
                    data-testid="input-group-buy"
                    type="number"
                    min={1}
                    max={50}
                    disabled={!groupOfferEnabled}
                    value={groupBuyCount}
                    onChange={(e) => {
                      setGroupBuyCount(e.target.value);
                      setGroupOfferDescription(`Buy ${e.target.value} tickets, Get ${groupFreeCount} Free`);
                    }}
                    className="mt-1 h-10 w-full rounded-md border border-input bg-white px-3 tabular-nums disabled:opacity-50"
                  />
                </div>
                <div>
                  <label htmlFor="group-free" className="block text-[13px] font-medium">
                    Free tickets awarded
                  </label>
                  <input
                    id="group-free"
                    data-testid="input-group-free"
                    type="number"
                    min={0}
                    max={20}
                    disabled={!groupOfferEnabled}
                    value={groupFreeCount}
                    onChange={(e) => {
                      setGroupFreeCount(e.target.value);
                      setGroupOfferDescription(`Buy ${groupBuyCount} tickets, Get ${e.target.value} Free`);
                    }}
                    className="mt-1 h-10 w-full rounded-md border border-input bg-white px-3 tabular-nums disabled:opacity-50"
                  />
                </div>
              </div>
              <input
                type="text"
                value={groupOfferDescription}
                onChange={(e) => setGroupOfferDescription(e.target.value)}
                placeholder="Offer description shown on website"
                className="h-10 w-full rounded-md border border-input bg-white px-3 text-[13.5px]"
              />
            </div>

            {/* Food & Beverage Offer */}
            <div className="space-y-3 rounded-md border border-hairline bg-paper p-4">
              <div className="flex items-center justify-between">
                <h3 className="text-[15px] font-bold text-nocturne">Food &amp; Beverage Offer</h3>
                <label className="flex items-center gap-2 text-[13px] font-medium">
                  <input
                    type="checkbox"
                    checked={foodOfferEnabled}
                    onChange={(e) => setFoodOfferEnabled(e.target.checked)}
                    className="size-4 accent-emerald"
                  />
                  <span>Enabled</span>
                </label>
              </div>
              <div>
                <label htmlFor="food-pct" className="block text-[13px] font-medium">
                  Discount percentage (%)
                </label>
                <input
                  id="food-pct"
                  type="number"
                  min={0}
                  max={100}
                  disabled={!foodOfferEnabled}
                  value={foodDiscountPercent}
                  onChange={(e) => setFoodDiscountPercent(e.target.value)}
                  className="mt-1 h-10 w-full rounded-md border border-input bg-white px-3 tabular-nums disabled:opacity-50"
                />
              </div>
              <textarea
                rows={2}
                value={foodOfferDescription}
                onChange={(e) => setFoodOfferDescription(e.target.value)}
                className="w-full rounded-md border border-input bg-white p-2.5 text-[13.5px]"
              />
              <p className="text-[12px] text-muted-foreground">
                Food and beverages are billed separately at the venue and are never included in the online entry pass payment.
              </p>
            </div>

            {/* Booking Limits & Dates */}
            <div className="space-y-3 rounded-md border border-hairline bg-paper p-4">
              <h3 className="text-[15px] font-bold text-nocturne">Booking Limits</h3>
              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-[12px] font-medium">Min guests</label>
                  <input
                    type="number"
                    min={1}
                    value={minPerBooking}
                    onChange={(e) => setMinPerBooking(e.target.value)}
                    className="mt-1 h-10 w-full rounded-md border border-input bg-white px-2.5 tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[12px] font-medium">Max guests</label>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={maxPerBooking}
                    onChange={(e) => setMaxPerBooking(e.target.value)}
                    className="mt-1 h-10 w-full rounded-md border border-input bg-white px-2.5 tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[12px] font-medium">Total capacity</label>
                  <input
                    type="number"
                    min={0}
                    value={maxInventory}
                    onChange={(e) => setMaxInventory(e.target.value)}
                    placeholder="Open"
                    className="mt-1 h-10 w-full rounded-md border border-input bg-white px-2.5 tabular-nums"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[12px] font-medium">Sales open (optional)</label>
                  <input
                    type="datetime-local"
                    value={salesOpenAt ? salesOpenAt.slice(0, 16) : ""}
                    onChange={(e) => setSalesOpenAt(e.target.value ? new Date(e.target.value).toISOString() : "")}
                    className="mt-1 h-9 w-full rounded-md border border-input bg-white px-2 text-[12.5px]"
                  />
                </div>
                <div>
                  <label className="block text-[12px] font-medium">Sales close (optional)</label>
                  <input
                    type="datetime-local"
                    value={salesCloseAt ? salesCloseAt.slice(0, 16) : ""}
                    onChange={(e) => setSalesCloseAt(e.target.value ? new Date(e.target.value).toISOString() : "")}
                    className="mt-1 h-9 w-full rounded-md border border-input bg-white px-2 text-[12.5px]"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Live Preview Calculator Table */}
          <div className="rounded-md border border-hairline p-4">
            <h3 className="text-[14.5px] font-bold text-nocturne">Live Customer Price Preview</h3>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-left text-[13.5px] tabular-nums">
                <thead>
                  <tr className="border-b border-hairline text-[12px] text-muted-foreground">
                    <th className="py-2 pr-3">Guests</th>
                    <th className="py-2 px-3">Paid Tickets</th>
                    <th className="py-2 px-3">Free Tickets</th>
                    <th className="py-2 px-3">Savings</th>
                    <th className="py-2 pl-3 text-right">Customer Pays</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-hairline">
                  {previewRows.map((r) => (
                    <tr key={r.totalAttendees}>
                      <td className="py-2 pr-3 font-semibold">{r.totalAttendees}</td>
                      <td className="py-2 px-3">{r.paidTickets}</td>
                      <td className="py-2 px-3 font-semibold text-emerald">{r.complimentaryTickets}</td>
                      <td className="py-2 px-3 text-emerald">{formatInr(r.savingsAmount)}</td>
                      <td className="py-2 pl-3 text-right font-bold">{formatInr(r.totalPayable)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Reason + Actions */}
          <div className="space-y-4 border-t border-hairline pt-4">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div>
                <label className="block text-[13px] font-medium text-nocturne">
                  Reason for change (saved in pricing history)
                </label>
                <input
                  type="text"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="e.g. Early bird pricing update"
                  className="mt-1 h-10 w-full rounded-md border border-input bg-white px-3 text-[14px]"
                />
              </div>
              <div>
                <label className="block text-[13px] font-medium text-nocturne">
                  Schedule for later (optional)
                </label>
                <div className="mt-1 flex gap-2">
                  <input
                    type="datetime-local"
                    value={scheduleTime}
                    onChange={(e) => setScheduleTime(e.target.value)}
                    className="h-10 flex-1 rounded-md border border-input bg-white px-2.5 text-[13.5px]"
                  />
                  <button
                    type="button"
                    disabled={saving || !scheduleTime}
                    onClick={scheduleChange}
                    className="inline-flex h-10 items-center gap-1.5 rounded-md border border-nocturne px-3.5 text-[13px] font-semibold text-nocturne disabled:opacity-40"
                  >
                    <Clock className="size-4" />
                    <span>Schedule</span>
                  </button>
                </div>
              </div>
            </div>

            {!confirmPublish ? (
              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  disabled={saving}
                  onClick={saveDraft}
                  className="inline-flex h-10 items-center gap-1.5 rounded-md border border-hairline bg-paper px-4 text-[14px] font-semibold text-nocturne hover:border-nocturne"
                >
                  <Save className="size-4" />
                  <span>Save Draft</span>
                </button>
                <button
                  type="button"
                  disabled={saving}
                  data-testid="request-publish-pricing-btn"
                  onClick={() => setConfirmPublish(true)}
                  className="btn-primary h-10 px-5 text-[14px]"
                >
                  <Send className="size-4" />
                  <span>Publish New Pricing Live</span>
                </button>
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-emerald/40 bg-emerald/10 p-4">
                <p className="text-[14px] font-medium text-nocturne">
                  Confirm publishing <strong>{formatInr(Number(unitPriceInr))}/person</strong>{" "}
                  {groupOfferEnabled ? `(Buy ${groupBuyCount}, Get ${groupFreeCount} Free)` : "(No group offer)"} to the live event website?
                </p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmPublish(false)}
                    className="rounded-md border border-hairline bg-white px-4 py-2 text-[13.5px] font-medium"
                  >
                    Go Back
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    data-testid="confirm-publish-pricing-btn"
                    onClick={publishNow}
                    className="btn-primary h-9 px-5 text-[13.5px]"
                  >
                    {saving ? "Publishing..." : "Confirm & Publish Live"}
                  </button>
                </div>
              </div>
            )}
          </div>
        </section>
      )}

      {/* Pricing Version History & Safe Rollback */}
      <section className="rounded-lg border border-hairline bg-white p-6">
        <div className="flex items-center gap-2">
          <History className="size-4 text-nocturne" />
          <h2 className="text-[16px] font-bold text-nocturne">Pricing History</h2>
        </div>
        <p className="mt-1 text-[13px] text-muted-foreground">
          Every published change is kept permanently. Restoring an earlier version creates a new version without altering past bookings.
        </p>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[680px] text-left text-[13.5px]">
            <thead className="border-b border-hairline text-[12px] text-muted-foreground">
              <tr>
                <th className="py-2 pr-3">Version</th>
                <th className="py-2 px-3">Price &amp; Offer</th>
                <th className="py-2 px-3">Updated By</th>
                <th className="py-2 px-3">Date &amp; Reason</th>
                <th className="py-2 pl-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-hairline">
              {history.map((h) => (
                <tr key={h.id}>
                  <td className="py-3 pr-3 font-semibold tabular-nums">
                    v{h.version}
                    {active?.version === h.version && (
                      <span className="ml-2 rounded bg-emerald/15 px-1.5 py-0.5 text-[11px] font-semibold text-emerald">
                        Live
                      </span>
                    )}
                  </td>
                  <td className="py-3 px-3 tabular-nums">
                    <strong>{formatInr(h.newConfig?.unitPriceInr || 0)}</strong>
                    <span className="ml-2 text-[12.5px] text-muted-foreground">
                      {h.newConfig?.groupOfferEnabled
                        ? `Buy ${h.newConfig.groupBuyCount}, Get ${h.newConfig.groupFreeCount} Free`
                        : "No group offer"}
                    </span>
                  </td>
                  <td className="py-3 px-3 text-[13px]">{h.changedByEmail}</td>
                  <td className="py-3 px-3 text-[12.5px] text-muted-foreground">
                    <p>{h.reason}</p>
                    <p className="tabular-nums">{formatIstDateTime(h.publishedAt)}</p>
                  </td>
                  <td className="py-3 pl-3 text-right">
                    {canPublish && active?.version !== h.version && (
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => rollbackTo(h.version)}
                        className="inline-flex items-center gap-1 rounded border border-hairline px-2.5 py-1 text-[12.5px] font-medium hover:border-nocturne"
                      >
                        <RotateCcw className="size-3.5" />
                        <span>Restore</span>
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
