import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  Plus,
  Save,
  Search,
  Send,
  Undo2,
} from "lucide-react";
import {
  adminFetch,
  formatIstDateTime,
  formatPaiseInr,
  statusBadgeClass,
  type AdminUser,
} from "@/lib/adminApi";

/* =====================================================================
   1. EVENTS MANAGER (/admin/events)
===================================================================== */
export function AdminEventsPage({ user }: { user: AdminUser }) {
  const canWrite = user.permissions.includes("events:write");
  const [events, setEvents] = useState<any[]>([]);
  const [selected, setSelected] = useState<any | null>(null);
  const [creating, setCreating] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const [form, setForm] = useState({
    name: "",
    slug: "",
    tagline: "",
    description: "",
    eventDate: "2026-12-31T19:00:00+05:30",
    venue: "ASCENT Eco Resorts & Conventions, Rajahmundry",
    ticketPriceInr: "999",
    buyCount: "5",
    freeCount: "1",
    totalCapacity: "",
    maxPerBooking: "24",
    salesCloseAt: "",
    status: "UPCOMING",
    bookingEnabled: true,
    isPublished: true,
    isArchived: false,
  });

  const load = useCallback(async () => {
    const res = await adminFetch<any>("/api/admin/events");
    setEvents(res.events || []);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  function startEdit(ev: any) {
    setCreating(false);
    setSelected(ev);
    setForm({
      name: ev.name,
      slug: ev.slug,
      tagline: ev.tagline,
      description: ev.description,
      eventDate: ev.eventDate,
      venue: ev.venue,
      ticketPriceInr: String(ev.ticketPriceInr),
      buyCount: String(ev.buyCount),
      freeCount: String(ev.freeCount),
      totalCapacity: ev.inventory?.totalCapacity == null ? "" : String(ev.inventory.totalCapacity),
      maxPerBooking: String(ev.maxPerBooking),
      salesCloseAt: ev.salesCloseAt || "",
      status: ev.status,
      bookingEnabled: ev.bookingEnabled,
      isPublished: ev.isPublished,
      isArchived: ev.isArchived,
    });
    setMsg(null);
    setErr(null);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    setMsg(null);
    try {
      const payload = {
        name: form.name,
        slug: form.slug,
        tagline: form.tagline,
        description: form.description,
        eventDate: form.eventDate,
        venue: form.venue,
        ticketPriceInr: Number(form.ticketPriceInr),
        buyCount: Number(form.buyCount),
        freeCount: Number(form.freeCount),
        totalCapacity: form.totalCapacity.trim() === "" ? null : Number(form.totalCapacity),
        maxPerBooking: Number(form.maxPerBooking),
        salesCloseAt: form.salesCloseAt.trim() || null,
        status: form.status,
        bookingEnabled: form.bookingEnabled,
        isPublished: form.isPublished,
        isArchived: form.isArchived,
      };
      if (creating) {
        await adminFetch("/api/admin/events", { method: "POST", body: JSON.stringify(payload) });
        setMsg(`Event "${form.name}" created.`);
        setCreating(false);
      } else if (selected) {
        await adminFetch(`/api/admin/events/${encodeURIComponent(selected.slug)}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
        setMsg(`Event "${form.name}" updated. Existing booking & receipt snapshots remain preserved.`);
        setSelected(null);
      }
      await load();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Could not save event.");
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[24px] font-bold text-nocturne">Events Management</h1>
          <p className="text-[14px] text-muted-foreground">
            Create, edit, publish, unpublish, archive, and configure ticket pricing &amp; capacity
          </p>
        </div>
        {canWrite && (
          <button
            type="button"
            onClick={() => {
              setSelected(null);
              setCreating(true);
              setForm({
                name: "",
                slug: "",
                tagline: "",
                description: "",
                eventDate: "2027-01-14T18:00:00+05:30",
                venue: "ASCENT Eco Resorts & Conventions, Rajahmundry",
                ticketPriceInr: "999",
                buyCount: "5",
                freeCount: "1",
                totalCapacity: "",
                maxPerBooking: "24",
                salesCloseAt: "",
                status: "UPCOMING",
                bookingEnabled: true,
                isPublished: false,
                isArchived: false,
              });
            }}
            className="btn-primary h-10 px-4 text-[13.5px]"
          >
            <Plus className="size-4" />
            <span>Create Event</span>
          </button>
        )}
      </div>

      {msg && <div className="rounded border border-emerald/30 bg-emerald/10 p-3 text-[13.5px] font-semibold text-emerald">{msg}</div>}
      {err && <div className="rounded border border-destructive/30 bg-destructive/10 p-3 text-[13.5px] font-semibold text-destructive">{err}</div>}

      {(creating || selected) && canWrite && (
        <form onSubmit={handleSubmit} className="rounded-lg border border-hairline bg-white p-6 space-y-4">
          <h2 className="text-[17px] font-bold text-nocturne">
            {creating ? "Create New Event" : `Edit Event: ${selected.name}`}
          </h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label className="block text-[12.5px] font-semibold">Event Name</label>
              <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="mt-1 h-10 w-full rounded border px-3 text-[14px]" />
            </div>
            <div>
              <label className="block text-[12.5px] font-semibold">URL Slug</label>
              <input required disabled={!creating} value={form.slug} onChange={(e) => setForm({ ...form, slug: e.target.value })} placeholder="sankranti-gala-2027" className="mt-1 h-10 w-full rounded border px-3 font-mono text-[13.5px] disabled:bg-paper" />
            </div>
            <div>
              <label className="block text-[12.5px] font-semibold">Event Date (ISO / IST)</label>
              <input required value={form.eventDate} onChange={(e) => setForm({ ...form, eventDate: e.target.value })} className="mt-1 h-10 w-full rounded border px-3 text-[13.5px]" />
            </div>
            <div>
              <label className="block text-[12.5px] font-semibold">Tagline</label>
              <input value={form.tagline} onChange={(e) => setForm({ ...form, tagline: e.target.value })} className="mt-1 h-10 w-full rounded border px-3 text-[14px]" />
            </div>
            <div>
              <label className="block text-[12.5px] font-semibold">Entry Pass Price (INR)</label>
              <input type="number" min="1" required value={form.ticketPriceInr} onChange={(e) => setForm({ ...form, ticketPriceInr: e.target.value })} className="mt-1 h-10 w-full rounded border px-3 tabular-nums" />
            </div>
            <div>
              <label className="block text-[12.5px] font-semibold">Total Capacity (blank = configurable)</label>
              <input type="number" min="0" value={form.totalCapacity} onChange={(e) => setForm({ ...form, totalCapacity: e.target.value })} className="mt-1 h-10 w-full rounded border px-3 tabular-nums" />
            </div>
            <div>
              <label className="block text-[12.5px] font-semibold">Max Tickets / Booking</label>
              <input type="number" min="1" max="100" value={form.maxPerBooking} onChange={(e) => setForm({ ...form, maxPerBooking: e.target.value })} className="mt-1 h-10 w-full rounded border px-3 tabular-nums" />
            </div>
            <div>
              <label className="block text-[12.5px] font-semibold">Status</label>
              <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })} className="mt-1 h-10 w-full rounded border px-3 text-[13.5px]">
                <option value="UPCOMING">UPCOMING</option>
                <option value="LIVE">LIVE</option>
                <option value="SOLD_OUT">SOLD_OUT</option>
                <option value="CLOSED">CLOSED</option>
                <option value="COMPLETED">COMPLETED</option>
              </select>
            </div>
            <div>
              <label className="block text-[12.5px] font-semibold">Sales Close Timestamp</label>
              <input value={form.salesCloseAt} onChange={(e) => setForm({ ...form, salesCloseAt: e.target.value })} placeholder="2026-12-31T23:30:00+05:30" className="mt-1 h-10 w-full rounded border px-3 text-[13px]" />
            </div>
          </div>

          <div>
            <label className="block text-[12.5px] font-semibold">Description</label>
            <textarea rows={3} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className="mt-1 w-full rounded border p-3 text-[14px]" />
          </div>

          <div className="flex flex-wrap gap-5 text-[13.5px] font-medium">
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={form.bookingEnabled} onChange={(e) => setForm({ ...form, bookingEnabled: e.target.checked })} className="size-4 accent-emerald" />
              <span>Bookings Open</span>
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={form.isPublished} onChange={(e) => setForm({ ...form, isPublished: e.target.checked })} className="size-4 accent-emerald" />
              <span>Published on /events</span>
            </label>
            {!creating && (
              <label className="flex items-center gap-2 text-destructive">
                <input type="checkbox" checked={form.isArchived} onChange={(e) => setForm({ ...form, isArchived: e.target.checked })} className="size-4" />
                <span>Archived</span>
              </label>
            )}
          </div>

          <div className="flex gap-2">
            <button type="submit" className="btn-primary h-10 px-5 text-[13.5px]">
              <Save className="size-4" />
              <span>Save Event</span>
            </button>
            <button type="button" onClick={() => { setCreating(false); setSelected(null); }} className="rounded border px-4 text-[13.5px]">
              Cancel
            </button>
          </div>
        </form>
      )}

      <div className="grid grid-cols-1 gap-4">
        {events.map((ev) => (
          <div key={ev.id} className="flex flex-col justify-between gap-4 rounded-lg border border-hairline bg-white p-5 sm:flex-row sm:items-center">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-[17px] font-bold text-nocturne">{ev.name}</h3>
                <span className={`rounded border px-2 py-0.5 text-[11px] font-semibold ${statusBadgeClass(ev.status)}`}>
                  {ev.status}
                </span>
                <span className="rounded bg-paper px-2 py-0.5 text-[11px] font-semibold text-muted-foreground">
                  {ev.isPublished ? "Published" : "Unpublished"}
                </span>
                {ev.isArchived && (
                  <span className="rounded bg-destructive/10 px-2 py-0.5 text-[11px] font-semibold text-destructive">
                    Archived
                  </span>
                )}
              </div>
              <p className="mt-1 text-[13.5px] text-muted-foreground">
                /{ev.slug} • ₹{ev.ticketPriceInr}/pass • Confirmed Attendees: {ev.inventory.confirmedAttendees} • Capacity:{" "}
                {ev.inventory.totalCapacity == null ? "Configurable" : ev.inventory.totalCapacity}
              </p>
            </div>
            {canWrite && (
              <button
                type="button"
                onClick={() => startEdit(ev)}
                className="rounded-md border border-nocturne px-4 py-2 text-[13px] font-semibold text-nocturne hover:bg-nocturne hover:text-white"
              >
                Edit Event
              </button>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

/* =====================================================================
   2. WEBSITE & EVENT CMS — DRAFT -> PREVIEW -> PUBLISH (/admin/cms)
===================================================================== */
export function AdminCmsPage({ user }: { user: AdminUser }) {
  const canWrite = user.permissions.includes("cms:write");
  const canPublish = user.permissions.includes("cms:publish");

  const [sections, setSections] = useState<any[]>([]);
  const [inventory, setInventory] = useState<any[]>([]);
  const [activeId, setActiveId] = useState<number | null>(null);
  const [draftObj, setDraftObj] = useState<Record<string, any>>({});
  const [isEnabled, setIsEnabled] = useState(true);
  const [sortOrder, setSortOrder] = useState(1);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await adminFetch<any>("/api/admin/cms/sections");
    const list = res.sections || [];
    setSections(list);
    setInventory(res.inventory || []);
    if (list.length > 0 && activeId === null) {
      setActiveId(list[0].id);
      setDraftObj(list[0].draft || {});
      setIsEnabled(list[0].isEnabled);
      setSortOrder(list[0].sortOrder);
    }
  }, [activeId]);

  useEffect(() => {
    load();
  }, [load]);

  const activeSec = sections.find((s) => s.id === activeId) || null;

  function selectSection(s: any) {
    setActiveId(s.id);
    setDraftObj(JSON.parse(JSON.stringify(s.draft || {})));
    setIsEnabled(s.isEnabled);
    setSortOrder(s.sortOrder);
    setMsg(null);
    setErr(null);
  }

  async function saveDraft() {
    if (!activeSec) return;
    setErr(null);
    setMsg(null);
    try {
      await adminFetch(`/api/admin/cms/sections/${activeSec.id}/draft`, {
        method: "PATCH",
        body: JSON.stringify({ draft: draftObj, isEnabled, sortOrder }),
      });
      setMsg("Draft saved. Public website remains unchanged until published.");
      await load();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Failed to save draft.");
    }
  }

  async function publishSection() {
    if (!activeSec) return;
    setErr(null);
    setMsg(null);
    try {
      // Save current editor state as draft first, then publish
      await adminFetch(`/api/admin/cms/sections/${activeSec.id}/draft`, {
        method: "PATCH",
        body: JSON.stringify({ draft: draftObj, isEnabled, sortOrder }),
      });
      await adminFetch(`/api/admin/cms/sections/${activeSec.id}/publish`, {
        method: "POST",
      });
      setMsg(`Published "${activeSec.title}" live to the public website!`);
      await load();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Failed to publish.");
    }
  }

  async function discardDraft() {
    if (!activeSec) return;
    await adminFetch(`/api/admin/cms/sections/${activeSec.id}/discard`, { method: "POST" });
    setMsg("Unpublished draft changes discarded.");
    const res = await adminFetch<any>("/api/admin/cms/sections");
    const updated = (res.sections || []).find((x: any) => x.id === activeSec.id);
    setSections(res.sections || []);
    if (updated) selectSection(updated);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[24px] font-bold text-nocturne">Content Management System (CMS)</h1>
          <p className="text-[14px] text-muted-foreground">
            Workflow: <strong>DRAFT → PREVIEW → PUBLISH</strong> • Payment calculations remain strictly system-controlled
          </p>
        </div>
        <a
          href="/events/new-year-eve-2027?preview=1"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex h-10 items-center gap-1.5 rounded-md border border-nocturne bg-white px-4 text-[13.5px] font-semibold text-nocturne hover:bg-paper"
        >
          <Eye className="size-4" />
          <span>Preview Draft Microsite</span>
        </a>
      </div>

      {msg && (
        <div className="flex items-center gap-2 rounded border border-emerald/30 bg-emerald/10 p-3 text-[13.5px] font-semibold text-emerald">
          <CheckCircle2 className="size-4" />
          <span>{msg}</span>
        </div>
      )}
      {err && (
        <div className="flex items-center gap-2 rounded border border-destructive/30 bg-destructive/10 p-3 text-[13.5px] font-semibold text-destructive">
          <AlertCircle className="size-4" />
          <span>{err}</span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Section List */}
        <div className="rounded-lg border border-hairline bg-white p-3 space-y-1 lg:col-span-4">
          <p className="px-2 py-1 text-[11.5px] font-bold uppercase text-muted-foreground">
            Editable Sections ({sections.length})
          </p>
          {sections.map((s) => (
            <button
              key={s.id}
              type="button"
              data-testid={`cms-section-${s.sectionKey}`}
              onClick={() => selectSection(s)}
              className={`w-full rounded-md border p-3 text-left transition-colors ${
                s.id === activeId
                  ? "border-nocturne bg-nocturne text-white"
                  : "border-transparent hover:bg-paper"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[13.5px] font-semibold">{s.title}</span>
                {s.hasUnpublishedChanges && (
                  <span className="rounded bg-amber-500 px-1.5 py-0.5 text-[10px] font-bold text-white">
                    DRAFT
                  </span>
                )}
              </div>
              <p className={`mt-0.5 text-[11.5px] ${s.id === activeId ? "text-white/75" : "text-muted-foreground"}`}>
                {s.scope} • {s.isEnabled ? "Visible" : "Hidden"}
              </p>
            </button>
          ))}
        </div>

        {/* Dedicated Section Editor */}
        <div className="rounded-lg border border-hairline bg-white p-6 space-y-4 lg:col-span-8">
          {!activeSec ? (
            <p className="text-muted-foreground">Select a section to edit.</p>
          ) : (
            <>
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-hairline pb-4">
                <div>
                  <h2 className="text-[18px] font-bold text-nocturne">{activeSec.title}</h2>
                  <p className="text-[13px] text-muted-foreground">{activeSec.description}</p>
                  <p className="mt-1 text-[11.5px] text-muted-foreground">
                    Last published: {formatIstDateTime(activeSec.publishedAt)} by {activeSec.publishedBy || "—"}
                  </p>
                </div>
                <div className="flex items-center gap-3 text-[13px]">
                  <label className="flex items-center gap-1.5 font-medium">
                    <input
                      type="checkbox"
                      checked={isEnabled}
                      onChange={(e) => setIsEnabled(e.target.checked)}
                      className="size-4 accent-emerald"
                    />
                    <span>Enabled</span>
                  </label>
                  <label className="flex items-center gap-1.5 font-medium">
                    <span>Order:</span>
                    <input
                      type="number"
                      value={sortOrder}
                      onChange={(e) => setSortOrder(Number(e.target.value))}
                      className="h-8 w-14 rounded border px-2 tabular-nums"
                    />
                  </label>
                </div>
              </div>

              {/* Dynamic Structured Fields */}
              <div className="space-y-4">
                {Object.entries(draftObj).map(([key, val]) => {
                  if (Array.isArray(val)) {
                    return (
                      <div key={key} className="rounded-md border border-hairline bg-paper p-4 space-y-3">
                        <div className="flex items-center justify-between">
                          <label className="text-[13px] font-bold uppercase text-nocturne">{key}</label>
                          <button
                            type="button"
                            onClick={() => {
                              const sample = val[0] ? Object.fromEntries(Object.keys(val[0]).map((k) => [k, ""])) : { title: "", summary: "" };
                              setDraftObj({ ...draftObj, [key]: [...val, sample] });
                            }}
                            className="rounded border bg-white px-2.5 py-1 text-[12px] font-semibold"
                          >
                            + Add Item
                          </button>
                        </div>
                        {val.map((item: any, idx: number) => (
                          <div key={idx} className="grid grid-cols-1 gap-2 rounded border border-hairline bg-white p-3 sm:grid-cols-2">
                            {Object.entries(item).map(([subKey, subVal]) => (
                              <div key={subKey}>
                                <label className="block text-[11px] font-semibold uppercase text-muted-foreground">
                                  {subKey}
                                </label>
                                <input
                                  type="text"
                                  value={String(subVal ?? "")}
                                  onChange={(e) => {
                                    const copy = [...val];
                                    copy[idx] = { ...copy[idx], [subKey]: e.target.value };
                                    setDraftObj({ ...draftObj, [key]: copy });
                                  }}
                                  className="mt-0.5 h-9 w-full rounded border border-input px-2.5 text-[13px]"
                                />
                              </div>
                            ))}
                          </div>
                        ))}
                      </div>
                    );
                  }

                  const isLong = String(val ?? "").length > 85 || /description|body|note|address/i.test(key);
                  return (
                    <div key={key}>
                      <label htmlFor={`cms-field-${key}`} className="block text-[12.5px] font-semibold text-nocturne">
                        {key}
                      </label>
                      {isLong ? (
                        <textarea
                          id={`cms-field-${key}`}
                          rows={3}
                          value={String(val ?? "")}
                          onChange={(e) => setDraftObj({ ...draftObj, [key]: e.target.value })}
                          className="mt-1 w-full rounded-md border border-input bg-white p-2.5 text-[14px]"
                        />
                      ) : (
                        <input
                          id={`cms-field-${key}`}
                          type="text"
                          value={String(val ?? "")}
                          onChange={(e) => setDraftObj({ ...draftObj, [key]: e.target.value })}
                          className="mt-1 h-10 w-full rounded-md border border-input bg-white px-3 text-[14px]"
                        />
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Save Draft / Discard / Publish Controls */}
              <div className="flex flex-wrap items-center gap-2.5 border-t border-hairline pt-4">
                {canWrite && (
                  <button
                    type="button"
                    data-testid="cms-save-draft-btn"
                    onClick={saveDraft}
                    className="inline-flex h-10 items-center gap-1.5 rounded-md border border-nocturne bg-white px-4 text-[13.5px] font-semibold text-nocturne hover:bg-paper"
                  >
                    <Save className="size-4" />
                    <span>Save Draft</span>
                  </button>
                )}
                {canPublish && (
                  <button
                    type="button"
                    data-testid="cms-publish-btn"
                    onClick={publishSection}
                    className="btn-primary h-10 px-5 text-[13.5px]"
                  >
                    <Send className="size-4" />
                    <span>Publish Live</span>
                  </button>
                )}
                {canWrite && activeSec.hasUnpublishedChanges && (
                  <button
                    type="button"
                    onClick={discardDraft}
                    className="inline-flex h-10 items-center gap-1.5 rounded-md border border-destructive/30 px-3 text-[13px] font-semibold text-destructive"
                  >
                    <Undo2 className="size-3.5" />
                    <span>Discard Draft</span>
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Explicit Content Editability Inventory */}
      <section className="rounded-lg border border-hairline bg-white p-5">
        <h2 className="text-[16px] font-bold text-nocturne">
          Website Content Governance Inventory (Editable vs System vs Static)
        </h2>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-left text-[13px]">
            <thead className="border-b border-hairline bg-paper text-[11.5px] uppercase text-muted-foreground">
              <tr>
                <th className="px-3 py-2">Website Area</th>
                <th className="px-3 py-2">Classification</th>
                <th className="px-3 py-2">Scope</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-hairline">
              {inventory.map((it, i) => (
                <tr key={i}>
                  <td className="px-3 py-2 font-medium text-nocturne">{it.area}</td>
                  <td className="px-3 py-2">
                    <span className={`inline-flex rounded border px-2 py-0.5 text-[11px] font-semibold ${
                      it.classification === "CMS_EDITABLE"
                        ? "border-emerald/30 bg-emerald/10 text-emerald"
                        : it.classification === "SYSTEM_CONTROLLED"
                        ? "border-amber-500/30 bg-amber-50 text-amber-800"
                        : "border-hairline bg-paper text-muted-foreground"
                    }`}>
                      {it.classification.replace("_", " ")}
                    </span>
                  </td>
                  <td className="px-3 py-2 font-mono text-[12px] text-muted-foreground">{it.scope}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

/* =====================================================================
   3. CUSTOMERS DIRECTORY (/admin/customers)
===================================================================== */
export function AdminCustomersPage() {
  const [rows, setRows] = useState<any[]>([]);
  const [q, setQ] = useState("");
  const [history, setHistory] = useState<{ mobile: string; bookings: any[] } | null>(null);

  const load = useCallback(async () => {
    const qs = q.trim() ? `?q=${encodeURIComponent(q.trim())}` : "";
    const res = await adminFetch<any>(`/api/admin/customers${qs}`);
    setRows(res.customers || []);
  }, [q]);

  useEffect(() => {
    load();
  }, [load]);

  async function viewHistory(mobile: string) {
    const res = await adminFetch<any>(`/api/admin/customers/${encodeURIComponent(mobile)}`);
    setHistory(res);
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-[24px] font-bold text-nocturne">Customer Directory</h1>
        <p className="text-[14px] text-muted-foreground">
          Aggregated booking, attendance, payment, and refund summary per customer. Financial records cannot be arbitrarily deleted.
        </p>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          load();
        }}
        className="flex gap-2 max-w-md"
      >
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search customer name, mobile, email..." className="h-10 w-full rounded-md border bg-white pr-3 pl-9 text-[14px]" />
        </div>
        <button type="submit" className="btn-primary h-10 px-4 text-[13.5px]">Search</button>
      </form>

      <div className="overflow-hidden rounded-lg border border-hairline bg-white">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[780px] text-left text-[13.5px]">
            <thead className="border-b bg-paper text-[12px] uppercase text-muted-foreground">
              <tr>
                <th className="px-4 py-3">Customer</th>
                <th className="px-3 py-3">Bookings</th>
                <th className="px-3 py-3">Confirmed Attendees</th>
                <th className="px-3 py-3">Successful Payments</th>
                <th className="px-3 py-3">Refunds</th>
                <th className="px-3 py-3">Last Booking (IST)</th>
                <th className="px-4 py-3 text-right">History</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-hairline tabular-nums">
              {rows.length === 0 ? (
                <tr><td colSpan={7} className="py-8 text-center text-muted-foreground">No customer records found.</td></tr>
              ) : (
                rows.map((c) => (
                  <tr key={c.mobile}>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-nocturne">{c.customer_name}</p>
                      <p className="text-[12px] text-muted-foreground">+91 {c.mobile} • {c.email}</p>
                    </td>
                    <td className="px-3 py-3 font-semibold">{c.total_bookings}</td>
                    <td className="px-3 py-3">{c.total_attendees}</td>
                    <td className="px-3 py-3 font-semibold text-emerald">{formatPaiseInr(c.total_paid_paise)}</td>
                    <td className="px-3 py-3 text-destructive">{formatPaiseInr(c.total_refunded_paise)}</td>
                    <td className="px-3 py-3 text-[12px] text-muted-foreground">{formatIstDateTime(c.last_booking_at)}</td>
                    <td className="px-4 py-3 text-right">
                      <button type="button" onClick={() => viewHistory(c.mobile)} className="rounded border px-3 py-1 text-[12px] font-semibold">
                        View History
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {history && (
        <div className="rounded-lg border border-hairline bg-white p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-[16px] font-bold text-nocturne">Booking History for +91 {history.mobile}</h2>
            <button type="button" onClick={() => setHistory(null)} className="text-[13px] font-semibold text-muted-foreground">Close</button>
          </div>
          <div className="space-y-2">
            {history.bookings.map((b) => (
              <div key={b.id} className="flex flex-wrap items-center justify-between gap-2 rounded border bg-paper p-3 text-[13px]">
                <div>
                  <span className="font-mono font-bold">{b.booking_ref}</span> — {b.event_name} ({b.total_attendees} attendees)
                </div>
                <div className="flex items-center gap-3">
                  <span className="font-bold tabular-nums">{formatPaiseInr(b.total_payable * 100)}</span>
                  <span className={`rounded border px-2 py-0.5 text-[11px] font-semibold ${statusBadgeClass(b.booking_status)}`}>{b.booking_status}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

/* =====================================================================
   4. VERIFIED ATTENDEES MANIFEST (/admin/attendees)
===================================================================== */
export function AdminAttendeesPage() {
  const [data, setData] = useState<any>(null);
  const [q, setQ] = useState("");

  const load = useCallback(async () => {
    const qs = q.trim() ? `?q=${encodeURIComponent(q.trim())}` : "";
    const res = await adminFetch<any>(`/api/admin/attendees${qs}`);
    setData(res);
  }, [q]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-[24px] font-bold text-nocturne">Verified Attendee Manifest</h1>
        <p className="text-[14px] text-muted-foreground">
          Confirmed &amp; active pass holders only (unpaid/failed bookings excluded)
        </p>
      </div>

      {data?.totals && (
        <div className="grid grid-cols-3 gap-4">
          <div className="rounded-lg border bg-white p-4">
            <p className="text-[12px] text-muted-foreground">Total Verified Attendees</p>
            <p className="text-[24px] font-bold tabular-nums">{data.totals.total_attendees}</p>
          </div>
          <div className="rounded-lg border bg-white p-4">
            <p className="text-[12px] text-muted-foreground">Paid Tickets</p>
            <p className="text-[24px] font-bold text-nocturne tabular-nums">{data.totals.paid_tickets}</p>
          </div>
          <div className="rounded-lg border bg-white p-4">
            <p className="text-[12px] text-muted-foreground">Complimentary Tickets</p>
            <p className="text-[24px] font-bold text-emerald tabular-nums">{data.totals.complimentary_tickets}</p>
          </div>
        </div>
      )}

      <form onSubmit={(e) => { e.preventDefault(); load(); }} className="flex gap-2 max-w-md">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search guest name, ref, mobile..." className="h-10 flex-1 rounded-md border bg-white px-3 text-[14px]" />
        <button type="submit" className="btn-primary h-10 px-4 text-[13.5px]">Search</button>
      </form>

      <div className="overflow-hidden rounded-lg border bg-white">
        <table className="w-full text-left text-[13.5px]">
          <thead className="border-b bg-paper text-[12px] uppercase text-muted-foreground">
            <tr>
              <th className="px-4 py-3">Booking Ref</th>
              <th className="px-3 py-3">Primary Guest</th>
              <th className="px-3 py-3">Event</th>
              <th className="px-3 py-3">Total / Paid / Free</th>
              <th className="px-4 py-3">Confirmed At (IST)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-hairline tabular-nums">
            {!data?.attendees?.length ? (
              <tr><td colSpan={5} className="py-8 text-center text-muted-foreground">No confirmed attendees yet.</td></tr>
            ) : (
              data.attendees.map((a: any) => (
                <tr key={a.id}>
                  <td className="px-4 py-3 font-mono font-bold">{a.booking_ref}</td>
                  <td className="px-3 py-3">
                    <p className="font-semibold">{a.customer_name}</p>
                    <p className="text-[12px] text-muted-foreground">+91 {a.mobile}</p>
                  </td>
                  <td className="px-3 py-3">{a.event_name}</td>
                  <td className="px-3 py-3 font-semibold">
                    {a.total_attendees} ({a.paid_tickets} paid + {a.complimentary_tickets} free)
                  </td>
                  <td className="px-4 py-3 text-[12px] text-muted-foreground">{formatIstDateTime(a.created_at)}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
