import PDFDocument from "pdfkit";

const FOREST_DARK = "#071a14";
const EMERALD = "#015440";
const GOLD = "#9a741c";
const INK = "#141c19";
const MUTED = "#46504b";
const HAIRLINE = "#dfd9cd";
const PAPER = "#f8f7f4";

export function formatPaiseInr(paise) {
  const rupees = Number(paise || 0) / 100;
  return `INR ${new Intl.NumberFormat("en-IN", {
    minimumFractionDigits: rupees % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(rupees)}`;
}

export function formatIstDateTime(iso) {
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
      second: "2-digit",
      hour12: true,
    }).format(d) + " IST"
  );
}

function collectPdfBuffer(buildFn) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: "A4", margin: 48, bufferPages: true });
    const chunks = [];
    doc.on("data", (c) => chunks.push(c));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
    buildFn(doc);
    doc.end();
  });
}

function drawAscentHeader(doc, { documentLabel, documentNumber, legalName, address, phone, email, gstin }) {
  // Deep forest top brand banner
  doc.rect(0, 0, doc.page.width, 108).fill(FOREST_DARK);

  doc
    .fillColor("#ffffff")
    .font("Helvetica-Bold")
    .fontSize(18)
    .text(legalName || "ASCENT ECO RESORTS & CONVENTIONS", 48, 28, { width: 340 });

  doc
    .fillColor("#e3c474")
    .font("Helvetica")
    .fontSize(9.5)
    .text(address || "Kanavaram, Near Raki Avenues, Chakradwarabandam, Rajahmundry", 48, 54, {
      width: 340,
    });

  const contactLine = [phone, email, gstin ? `GSTIN: ${gstin}` : null].filter(Boolean).join("  |  ");
  doc.fillColor("#d4ded8").fontSize(8.5).text(contactLine, 48, 82, { width: 360 });

  // Right document pill
  doc
    .fillColor("#e3c474")
    .font("Helvetica-Bold")
    .fontSize(10)
    .text(documentLabel, 390, 30, { width: 155, align: "right" });

  doc
    .fillColor("#ffffff")
    .font("Helvetica-Bold")
    .fontSize(12)
    .text(documentNumber, 370, 48, { width: 175, align: "right" });

  doc.y = 128;
}

function drawKeyValueRow(doc, label, value, y, opts = {}) {
  doc
    .fillColor(MUTED)
    .font("Helvetica")
    .fontSize(9.5)
    .text(label, 56, y, { width: 190 });
  doc
    .fillColor(opts.bold ? FOREST_DARK : INK)
    .font(opts.bold ? "Helvetica-Bold" : "Helvetica")
    .fontSize(opts.size || 9.5)
    .text(String(value ?? "—"), 255, y, { width: 285, align: "right" });
}

/**
 * Generates an official A4 Payment Receipt (or Tax Invoice only if taxEnabled + GSTIN configured).
 */
export function generateReceiptPdfBuffer(receiptRow) {
  const snap =
    typeof receiptRow.snapshot_json === "string"
      ? JSON.parse(receiptRow.snapshot_json)
      : receiptRow.snapshot_json;

  return collectPdfBuffer((doc) => {
    const isTaxInvoice = receiptRow.receipt_type === "TAX_INVOICE";
    const label =
      receiptRow.receipt_type === "REPLACEMENT_RECEIPT"
        ? "REPLACEMENT RECEIPT"
        : isTaxInvoice
        ? "TAX INVOICE"
        : "PAYMENT RECEIPT";

    drawAscentHeader(doc, {
      documentLabel: label,
      documentNumber: receiptRow.receipt_number,
      legalName: snap.business?.legalName,
      address: snap.business?.address,
      phone: snap.business?.phone,
      email: snap.business?.email,
      gstin: snap.business?.gstin,
    });

    if (receiptRow.status !== "ISSUED") {
      doc
        .rect(48, doc.y, 499, 26)
        .fill("#fde8e8")
        .fillColor("#9e2a2b")
        .font("Helvetica-Bold")
        .fontSize(10)
        .text(`STATUS: ${receiptRow.status} — Historical Document Record`, 60, doc.y + 8);
      doc.y += 38;
    }

    // Two-column metadata block: Receipt/Event vs Customer
    const topY = doc.y;
    doc.rect(48, topY, 499, 96).fill(PAPER).stroke(HAIRLINE);

    doc.fillColor(EMERALD).font("Helvetica-Bold").fontSize(9).text("CUSTOMER DETAILS", 60, topY + 12);
    doc.fillColor(INK).font("Helvetica-Bold").fontSize(10.5).text(snap.booking.customerName, 60, topY + 27);
    doc.fillColor(MUTED).font("Helvetica").fontSize(9.5).text(`Mobile: +91 ${snap.booking.mobile}`, 60, topY + 44);
    doc.text(`Email: ${snap.booking.email}`, 60, topY + 59);
    doc.text(`Booking Ref: ${snap.booking.bookingRef}`, 60, topY + 74);

    doc.fillColor(EMERALD).font("Helvetica-Bold").fontSize(9).text("RECEIPT & EVENT INFO", 315, topY + 12);
    doc.fillColor(INK).font("Helvetica-Bold").fontSize(10).text(snap.booking.eventName, 315, topY + 27, { width: 220 });
    doc.fillColor(MUTED).font("Helvetica").fontSize(9).text(`Event Date: 31 December 2026`, 315, topY + 45);
    doc.text(`Issued: ${formatIstDateTime(receiptRow.issued_at)}`, 315, topY + 60, { width: 225 });
    doc.text(`Currency: ${snap.financials.currency}`, 315, topY + 75);

    doc.y = topY + 114;

    // Ticket & Financial Breakdown Table
    doc.fillColor(FOREST_DARK).font("Helvetica-Bold").fontSize(11).text("Ticket & Financial Summary", 48, doc.y);
    doc.y += 18;

    const tblY = doc.y;
    doc.rect(48, tblY, 499, 24).fill(FOREST_DARK);
    doc.fillColor("#ffffff").font("Helvetica-Bold").fontSize(9);
    doc.text("Description", 56, tblY + 7);
    doc.text("Qty", 310, tblY + 7, { width: 40, align: "right" });
    doc.text("Unit Price", 360, tblY + 7, { width: 85, align: "right" });
    doc.text("Amount", 455, tblY + 7, { width: 84, align: "right" });

    let rowY = tblY + 32;
    doc.fillColor(INK).font("Helvetica").fontSize(9.5);
    doc.text(`${snap.booking.eventName} — Entry Pass (Paid)`, 56, rowY, { width: 245 });
    doc.text(String(snap.booking.paidTickets), 310, rowY, { width: 40, align: "right" });
    doc.text(formatPaiseInr(snap.booking.unitPriceInr * 100), 360, rowY, { width: 85, align: "right" });
    doc.text(formatPaiseInr(snap.booking.paidTickets * snap.booking.unitPriceInr * 100), 455, rowY, {
      width: 84,
      align: "right",
    });

    if (snap.booking.complimentaryTickets > 0) {
      rowY += 22;
      doc.fillColor(EMERALD).text("Complimentary Entry Pass (Buy 5 Get 1 Free Offer)", 56, rowY, { width: 245 });
      doc.text(String(snap.booking.complimentaryTickets), 310, rowY, { width: 40, align: "right" });
      doc.text("INR 0", 360, rowY, { width: 85, align: "right" });
      doc.text("INR 0", 455, rowY, { width: 84, align: "right" });
    }

    rowY += 26;
    doc.moveTo(48, rowY).lineTo(547, rowY).stroke(HAIRLINE);
    rowY += 12;

    drawKeyValueRow(doc, "Total Attendees Admitted", `${snap.booking.totalAttendees} (${snap.booking.paidTickets} Paid + ${snap.booking.complimentaryTickets} Complimentary)`, rowY);
    rowY += 18;
    drawKeyValueRow(doc, "Gross Value", formatPaiseInr(snap.financials.grossPaise), rowY);
    rowY += 18;
    drawKeyValueRow(doc, "Group Offer Discount", `- ${formatPaiseInr(snap.financials.discountPaise)}`, rowY);
    rowY += 18;

    if (snap.financials.taxEnabled) {
      drawKeyValueRow(doc, "Taxable Subtotal", formatPaiseInr(snap.financials.taxablePaise), rowY);
      rowY += 18;
      drawKeyValueRow(
        doc,
        `${snap.financials.taxLabel || "GST"} (${snap.financials.taxRatePercent}%)`,
        formatPaiseInr(snap.financials.taxAmountPaise),
        rowY
      );
      rowY += 18;
    }

    rowY += 6;
    doc.rect(48, rowY, 499, 30).fill(PAPER).stroke(GOLD);
    drawKeyValueRow(doc, "TOTAL AMOUNT PAID (VERIFIED)", formatPaiseInr(snap.financials.totalPaidPaise), rowY + 9, {
      bold: true,
      size: 11,
    });

    // Payment Gateway Verification Block
    rowY += 48;
    doc.fillColor(FOREST_DARK).font("Helvetica-Bold").fontSize(11).text("Verified Payment Details", 48, rowY);
    rowY += 18;
    drawKeyValueRow(doc, "Internal Transaction Reference", snap.payment.txnRef, rowY);
    rowY += 17;
    drawKeyValueRow(doc, "Cashfree Order ID", snap.payment.cashfreeOrderId, rowY);
    rowY += 17;
    drawKeyValueRow(doc, "Cashfree Payment Reference", snap.payment.cashfreePaymentId || "Verified", rowY);
    rowY += 17;
    drawKeyValueRow(doc, "Payment Method", (snap.payment.paymentMethod || "Online").toUpperCase(), rowY);
    rowY += 17;
    drawKeyValueRow(doc, "Payment Status", "VERIFIED SUCCESS", rowY, { bold: true });
    rowY += 17;
    drawKeyValueRow(doc, "Verified Timestamp", formatIstDateTime(snap.payment.verifiedAtUtc), rowY);

    // Footer Note
    doc.moveTo(48, 735).lineTo(547, 735).stroke(HAIRLINE);
    doc
      .fillColor(MUTED)
      .font("Helvetica")
      .fontSize(8.5)
      .text(
        snap.footerNote ||
          "Computer-generated receipt issued after server-side payment verification. Food & beverages (50% OFF) are billed separately at the venue.",
        48,
        745,
        { width: 499, align: "center" }
      );
  });
}

/**
 * Generates a linked Refund Credit Note / Refund Documentation PDF without altering the original receipt.
 */
export function generateRefundPdfBuffer({ refund, booking, receipt, business }) {
  return collectPdfBuffer((doc) => {
    drawAscentHeader(doc, {
      documentLabel: "REFUND RECEIPT",
      documentNumber: refund.refund_doc_number,
      legalName: business?.legalName,
      address: business?.address,
      phone: business?.phone,
      email: business?.email,
      gstin: business?.gstin,
    });

    let y = doc.y + 8;
    doc.fillColor(FOREST_DARK).font("Helvetica-Bold").fontSize(12).text("Refund Documentation Summary", 48, y);
    y += 24;

    const rows = [
      ["Refund Document Number", refund.refund_doc_number],
      ["Internal Refund Reference", refund.refund_ref],
      ["Original Receipt Number", receipt?.receipt_number || "N/A"],
      ["Booking Reference", booking.booking_ref],
      ["Customer Name", booking.customer_name],
      ["Customer Mobile", `+91 ${booking.mobile}`],
      ["Customer Email", booking.email],
      ["Cashfree Order ID", refund.cashfree_order_id],
      ["Cashfree Refund ID", refund.cashfree_refund_id],
      ["Gateway CF Refund Ref", refund.cf_refund_id || "Pending Gateway Reference"],
      ["Refund Type", refund.refund_type],
      ["Refund Amount", formatPaiseInr(refund.amount_paise)],
      ["Refund Status", refund.status],
      ["Reason", refund.reason],
      ["Initiated By", refund.initiated_by_email],
      ["Initiated Timestamp", formatIstDateTime(refund.created_at)],
      ["Verified Timestamp", formatIstDateTime(refund.verified_at)],
    ];

    for (const [k, v] of rows) {
      drawKeyValueRow(doc, k, v, y, { bold: k === "Refund Amount" || k === "Refund Status" });
      y += 20;
    }

    doc.moveTo(48, 735).lineTo(547, 735).stroke(HAIRLINE);
    doc
      .fillColor(MUTED)
      .font("Helvetica")
      .fontSize(8.5)
      .text(
        "This refund record is linked to the original immutable receipt. Original payment receipts are preserved for audit compliance.",
        48,
        745,
        { width: 499, align: "center" }
      );
  });
}

/**
 * Generates a PDF Financial/Operations Report for /admin/reports.
 */
export function generateReportPdfBuffer({ title, periodLabel, summaryPairs, columns, rows }) {
  return collectPdfBuffer((doc) => {
    drawAscentHeader(doc, {
      documentLabel: "FINANCIAL REPORT",
      documentNumber: "Asia/Kolkata (IST)",
      legalName: "ASCENT ECO RESORTS & CONVENTIONS",
      address: `${title}  |  Period: ${periodLabel}`,
      phone: `Generated: ${formatIstDateTime(new Date().toISOString())}`,
      email: "",
      gstin: "",
    });

    let y = doc.y + 4;
    if (summaryPairs?.length) {
      doc.fillColor(FOREST_DARK).font("Helvetica-Bold").fontSize(11).text("Verified Summary Totals", 48, y);
      y += 18;
      for (const [label, value] of summaryPairs) {
        drawKeyValueRow(doc, label, value, y, { bold: true });
        y += 17;
      }
      y += 12;
    }

    doc.fillColor(FOREST_DARK).font("Helvetica-Bold").fontSize(11).text("Detailed Records", 48, y);
    y += 18;

    const colWidth = Math.floor(499 / columns.length);
    doc.rect(48, y, 499, 20).fill(FOREST_DARK);
    doc.fillColor("#ffffff").font("Helvetica-Bold").fontSize(8);
    columns.forEach((c, idx) => {
      doc.text(c.header, 52 + idx * colWidth, y + 6, { width: colWidth - 6 });
    });
    y += 25;

    doc.font("Helvetica").fontSize(8);
    for (const row of rows.slice(0, 120)) {
      if (y > 760) {
        doc.addPage();
        y = 48;
      }
      doc.fillColor(INK);
      columns.forEach((c, idx) => {
        doc.text(String(row[c.key] ?? ""), 52 + idx * colWidth, y, {
          width: colWidth - 6,
          ellipsis: true,
        });
      });
      y += 16;
    }
  });
}
