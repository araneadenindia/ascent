import ExcelJS from "exceljs";
import { formatIstDateTime, formatPaiseInr, generateReportPdfBuffer } from "./pdf.mjs";

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

/**
 * Converts a date preset or YYYY-MM-DD range in Asia/Kolkata into inclusive UTC ISO bounds.
 */
export function resolveIstDateRange({ preset = "all", from = "", to = "" } = {}) {
  const nowUtcMs = Date.now();
  const nowIst = new Date(nowUtcMs + IST_OFFSET_MS);
  const y = nowIst.getUTCFullYear();
  const m = nowIst.getUTCMonth();
  const d = nowIst.getUTCDate();

  const istMidnightToUtcIso = (year, month, day) =>
    new Date(Date.UTC(year, month, day, 0, 0, 0) - IST_OFFSET_MS).toISOString();

  if (preset === "today") {
    return {
      startUtc: istMidnightToUtcIso(y, m, d),
      endUtc: istMidnightToUtcIso(y, m, d + 1),
      label: "Today (Asia/Kolkata)",
    };
  }
  if (preset === "yesterday") {
    return {
      startUtc: istMidnightToUtcIso(y, m, d - 1),
      endUtc: istMidnightToUtcIso(y, m, d),
      label: "Yesterday (Asia/Kolkata)",
    };
  }
  if (preset === "7d") {
    return {
      startUtc: istMidnightToUtcIso(y, m, d - 6),
      endUtc: istMidnightToUtcIso(y, m, d + 1),
      label: "Last 7 Days (Asia/Kolkata)",
    };
  }
  if (preset === "30d") {
    return {
      startUtc: istMidnightToUtcIso(y, m, d - 29),
      endUtc: istMidnightToUtcIso(y, m, d + 1),
      label: "Last 30 Days (Asia/Kolkata)",
    };
  }
  if (preset === "custom" && from && to) {
    const [fy, fm, fd] = from.split("-").map(Number);
    const [ty, tm, td] = to.split("-").map(Number);
    if (fy && fm && fd && ty && tm && td) {
      return {
        startUtc: istMidnightToUtcIso(fy, fm - 1, fd),
        endUtc: istMidnightToUtcIso(ty, tm - 1, td + 1),
        label: `${from} to ${to} (Asia/Kolkata)`,
      };
    }
  }
  return {
    startUtc: "1970-01-01T00:00:00.000Z",
    endUtc: "2100-01-01T00:00:00.000Z",
    label: "All Time (Asia/Kolkata)",
  };
}

export function toIstDayKey(utcIso) {
  if (!utcIso) return "Unknown";
  const ms = new Date(utcIso).getTime();
  if (Number.isNaN(ms)) return "Unknown";
  const ist = new Date(ms + IST_OFFSET_MS);
  const yy = ist.getUTCFullYear();
  const mm = String(ist.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(ist.getUTCDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
}

/**
 * Builds verified report rows & totals directly from SQLite records (exact integer-paise math).
 */
export function buildReportData(db, { type = "revenue", preset = "all", from = "", to = "", eventId = null }) {
  const range = resolveIstDateRange({ preset, from, to });
  const eventClause = eventId ? "AND b.event_id = ?" : "";
  const baseParams = eventId ? [range.startUtc, range.endUtc, Number(eventId)] : [range.startUtc, range.endUtc];

  if (type === "bookings") {
    const rows = db
      .prepare(`
        SELECT b.booking_ref, e.name AS event_name, b.customer_name, b.mobile, b.email,
               b.total_attendees, b.paid_tickets, b.complimentary_tickets,
               b.total_payable, b.amount_paid_paise, b.refunded_amount_paise,
               b.booking_status, b.created_at
        FROM event_bookings b
        JOIN events e ON e.id = b.event_id
        WHERE b.created_at >= ? AND b.created_at < ? ${eventClause}
        ORDER BY b.created_at DESC
      `)
      .all(...baseParams);

    const confirmed = rows.filter((r) => ["CONFIRMED", "PARTIALLY_REFUNDED"].includes(r.booking_status)).length;
    const pending = rows.filter((r) => r.booking_status === "PENDING").length;
    const failed = rows.filter((r) => ["FAILED", "EXPIRED"].includes(r.booking_status)).length;

    return {
      title: "Booking Report",
      periodLabel: range.label,
      summary: {
        totalBookings: rows.length,
        confirmedBookings: confirmed,
        pendingBookings: pending,
        failedBookings: failed,
        totalTickets: rows.reduce((s, r) => s + r.total_attendees, 0),
      },
      summaryPairs: [
        ["Total Bookings", rows.length],
        ["Confirmed Bookings", confirmed],
        ["Pending Bookings", pending],
        ["Failed / Expired Bookings", failed],
      ],
      columns: [
        { header: "Booking Ref", key: "booking_ref" },
        { header: "Customer", key: "customer_name" },
        { header: "Mobile", key: "mobile" },
        { header: "Attendees", key: "total_attendees" },
        { header: "Payable", key: "payable_fmt" },
        { header: "Status", key: "booking_status" },
        { header: "Created (IST)", key: "created_ist" },
      ],
      rows: rows.map((r) => ({
        ...r,
        payable_fmt: formatPaiseInr(r.total_payable * 100),
        created_ist: formatIstDateTime(r.created_at),
      })),
    };
  }

  if (type === "payments") {
    const rows = db
      .prepare(`
        SELECT p.txn_ref, b.booking_ref, b.customer_name, p.cashfree_order_id,
               p.cashfree_payment_id, p.payment_method, p.amount_paise, p.payment_status,
               p.verified_at, p.created_at
        FROM payments p
        JOIN event_bookings b ON b.id = p.booking_id
        WHERE p.created_at >= ? AND p.created_at < ? ${eventClause}
        ORDER BY p.created_at DESC
      `)
      .all(...baseParams);

    const grossPaise = rows
      .filter((r) => ["SUCCESS", "PARTIALLY_REFUNDED", "REFUNDED"].includes(r.payment_status))
      .reduce((s, r) => s + r.amount_paise, 0);

    return {
      title: "Payment Transaction Report",
      periodLabel: range.label,
      summary: {
        totalAttempts: rows.length,
        successfulCount: rows.filter((r) => ["SUCCESS", "PARTIALLY_REFUNDED", "REFUNDED"].includes(r.payment_status)).length,
        failedCount: rows.filter((r) => ["FAILED", "CANCELLED", "USER_DROPPED"].includes(r.payment_status)).length,
        grossPaise,
      },
      summaryPairs: [
        ["Total Payment Attempts", rows.length],
        ["Gross Verified Collections", formatPaiseInr(grossPaise)],
      ],
      columns: [
        { header: "Txn Ref", key: "txn_ref" },
        { header: "Booking Ref", key: "booking_ref" },
        { header: "Cashfree Order", key: "cashfree_order_id" },
        { header: "Payment Ref", key: "cashfree_payment_id" },
        { header: "Method", key: "payment_method" },
        { header: "Amount", key: "amount_fmt" },
        { header: "Status", key: "payment_status" },
        { header: "Time (IST)", key: "created_ist" },
      ],
      rows: rows.map((r) => ({
        ...r,
        cashfree_payment_id: r.cashfree_payment_id || "—",
        payment_method: r.payment_method || "—",
        amount_fmt: formatPaiseInr(r.amount_paise),
        created_ist: formatIstDateTime(r.verified_at || r.created_at),
      })),
    };
  }

  if (type === "attendees") {
    const rows = db
      .prepare(`
        SELECT b.booking_ref, e.name AS event_name, b.customer_name, b.mobile, b.email,
               b.total_attendees, b.paid_tickets, b.complimentary_tickets, b.booking_status, b.created_at
        FROM event_bookings b
        JOIN events e ON e.id = b.event_id
        WHERE b.booking_status IN ('CONFIRMED', 'PARTIALLY_REFUNDED')
          AND b.created_at >= ? AND b.created_at < ? ${eventClause}
        ORDER BY b.created_at DESC
      `)
      .all(...baseParams);

    const totalAttendees = rows.reduce((s, r) => s + r.total_attendees, 0);
    const paidTickets = rows.reduce((s, r) => s + r.paid_tickets, 0);
    const freeTickets = rows.reduce((s, r) => s + r.complimentary_tickets, 0);

    return {
      title: "Verified Attendee Report",
      periodLabel: range.label,
      summary: { totalAttendees, paidTickets, complimentaryTickets: freeTickets },
      summaryPairs: [
        ["Total Verified Attendees", totalAttendees],
        ["Paid Tickets", paidTickets],
        ["Complimentary Tickets", freeTickets],
      ],
      columns: [
        { header: "Booking Ref", key: "booking_ref" },
        { header: "Guest Name", key: "customer_name" },
        { header: "Mobile", key: "mobile" },
        { header: "Email", key: "email" },
        { header: "Total", key: "total_attendees" },
        { header: "Paid", key: "paid_tickets" },
        { header: "Free", key: "complimentary_tickets" },
      ],
      rows,
    };
  }

  // Default: Revenue Report (daily & date-range totals separating Gross, Refunds, and Net)
  const paidRows = db
    .prepare(`
      SELECT p.amount_paise, p.verified_at, p.created_at
      FROM payments p
      JOIN event_bookings b ON b.id = p.booking_id
      WHERE p.payment_status IN ('SUCCESS', 'PARTIALLY_REFUNDED', 'REFUNDED')
        AND COALESCE(p.verified_at, p.created_at) >= ? AND COALESCE(p.verified_at, p.created_at) < ? ${eventClause}
    `)
    .all(...baseParams);

  const refundRows = db
    .prepare(`
      SELECT r.amount_paise, r.verified_at, r.created_at
      FROM refunds r
      JOIN event_bookings b ON b.id = r.booking_id
      WHERE r.status = 'SUCCESS'
        AND COALESCE(r.verified_at, r.created_at) >= ? AND COALESCE(r.verified_at, r.created_at) < ? ${eventClause}
    `)
    .all(...baseParams);

  const byDay = new Map();
  for (const p of paidRows) {
    const day = toIstDayKey(p.verified_at || p.created_at);
    const cur = byDay.get(day) || { date: day, grossPaise: 0, refundPaise: 0, paymentCount: 0, refundCount: 0 };
    cur.grossPaise += p.amount_paise;
    cur.paymentCount += 1;
    byDay.set(day, cur);
  }
  for (const rf of refundRows) {
    const day = toIstDayKey(rf.verified_at || rf.created_at);
    const cur = byDay.get(day) || { date: day, grossPaise: 0, refundPaise: 0, paymentCount: 0, refundCount: 0 };
    cur.refundPaise += rf.amount_paise;
    cur.refundCount += 1;
    byDay.set(day, cur);
  }

  const dailyRows = Array.from(byDay.values())
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((d) => ({
      date: d.date,
      paymentCount: d.paymentCount,
      refundCount: d.refundCount,
      grossPaise: d.grossPaise,
      refundPaise: d.refundPaise,
      netPaise: d.grossPaise - d.refundPaise,
      gross_fmt: formatPaiseInr(d.grossPaise),
      refund_fmt: formatPaiseInr(d.refundPaise),
      net_fmt: formatPaiseInr(d.grossPaise - d.refundPaise),
    }));

  const grossTotal = dailyRows.reduce((s, r) => s + r.grossPaise, 0);
  const refundTotal = dailyRows.reduce((s, r) => s + r.refundPaise, 0);
  const netTotal = grossTotal - refundTotal;

  return {
    title: "Revenue & Collections Report",
    periodLabel: range.label,
    summary: {
      grossPaise: grossTotal,
      refundPaise: refundTotal,
      netPaise: netTotal,
    },
    summaryPairs: [
      ["Gross Verified Collections", formatPaiseInr(grossTotal)],
      ["Verified Refunds", formatPaiseInr(refundTotal)],
      ["Net Collections", formatPaiseInr(netTotal)],
    ],
    columns: [
      { header: "Date (IST)", key: "date" },
      { header: "Payments", key: "paymentCount" },
      { header: "Gross Collected", key: "gross_fmt" },
      { header: "Refunds Count", key: "refundCount" },
      { header: "Refunded", key: "refund_fmt" },
      { header: "Net Collected", key: "net_fmt" },
    ],
    rows: dailyRows,
  };
}

export function serializeReportCsv(report) {
  const esc = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const lines = [
    `# ${report.title} | Period: ${report.periodLabel}`,
    report.columns.map((c) => esc(c.header)).join(","),
    ...report.rows.map((r) => report.columns.map((c) => esc(r[c.key])).join(",")),
  ];
  return lines.join("\n");
}

export async function serializeReportExcelBuffer(report) {
  const wb = new ExcelJS.Workbook();
  wb.creator = "ASCENT Eco Resorts & Conventions";
  wb.created = new Date();
  const ws = wb.addWorksheet(report.title.slice(0, 31));

  ws.addRow([`ASCENT ECO RESORTS & CONVENTIONS — ${report.title}`]);
  ws.addRow([`Reporting Period: ${report.periodLabel}`]);
  ws.addRow([]);

  const headerRow = ws.addRow(report.columns.map((c) => c.header));
  headerRow.font = { bold: true };

  for (const r of report.rows) {
    ws.addRow(report.columns.map((c) => r[c.key] ?? ""));
  }

  ws.columns.forEach((col) => {
    col.width = 22;
  });

  const arrayBuffer = await wb.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}

export async function serializeReportPdfBuffer(report) {
  return generateReportPdfBuffer(report);
}
