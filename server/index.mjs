import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import express from "express";
import {
  appendBookingTimeline,
  generateTxnRef,
  getActivePricingConfig,
  getEventInventorySnapshot,
  initDatabase,
  issueImmutableReceipt,
  releaseExpiredPendingBookings,
} from "./db.mjs";
import {
  broadcastAdminSignal,
  broadcastPublicUpdate,
  registerPublicSseClient,
} from "./realtime.mjs";
import {
  calculateTicketPricing,
  normalizeIndianMobile,
  validateEmail,
} from "./pricing.mjs";
import {
  createCashfreeOrder,
  fetchCashfreeOrderAndPayments,
  getCashfreeConfig,
  mapCashfreeRefundStatus,
  mapCashfreeStatus,
  sanitizeGatewayPayload,
  verifyCashfreeWebhookSignature,
} from "./cashfree.mjs";
import { createAuthMiddleware, recordAuditLog } from "./auth.mjs";
import { registerAdminRoutes } from "./adminRoutes.mjs";
import { isSmtpConfigured, sendBookingConfirmationEmail } from "./mailer.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/**
 * Loads server/.env into process.env without overwriting explicitly provided env vars.
 */
export function loadServerEnv(envPath = path.join(__dirname, ".env")) {
  if (!fs.existsSync(envPath)) return;
  const content = fs.readFileSync(envPath, "utf-8");
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#") || !line.includes("=")) continue;
    const idx = line.indexOf("=");
    const key = line.slice(0, idx).trim();
    const value = line.slice(idx + 1).trim();
    if (key && !(key in process.env)) {
      process.env[key] = value;
    }
  }
}

function generateBookingRef() {
  const random = crypto.randomBytes(3).toString("hex").toUpperCase();
  return `ASC-NYE27-${random}`;
}

function generateOrderId() {
  const stamp = Date.now().toString(36).toUpperCase();
  const rand = crypto.randomBytes(4).toString("hex").toUpperCase();
  return `CF_ASC_${stamp}_${rand}`;
}

function formatEventPublic(db, row) {
  const inventory = getEventInventorySnapshot(db, row);
  const pricing = getActivePricingConfig(db, row);
  const now = new Date();
  const salesNotOpen = pricing.salesOpenAt ? now < new Date(pricing.salesOpenAt) : false;
  const salesClosed =
    (pricing.salesCloseAt || row.sales_close_at)
      ? now > new Date(pricing.salesCloseAt || row.sales_close_at)
      : false;
  const soldOut = inventory.remainingCapacity !== null && inventory.remainingCapacity <= 0;
  const pricingDisabled = pricing.status === "DISABLED";
  const canBook =
    Boolean(row.booking_enabled) &&
    Boolean(row.is_published ?? 1) &&
    !Boolean(row.is_archived ?? 0) &&
    !pricingDisabled &&
    !salesNotOpen &&
    !salesClosed &&
    !soldOut &&
    row.status !== "CLOSED" &&
    row.status !== "COMPLETED";

  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    tagline: row.tagline,
    description: row.description,
    eventDate: row.event_date,
    venue: row.venue,
    status: soldOut ? "SOLD_OUT" : salesClosed || pricingDisabled ? "CLOSED" : row.status,
    ticketPriceInr: pricing.unitPriceInr,
    buyCount: pricing.groupBuyCount,
    freeCount: pricing.groupFreeCount,
    maxPerBooking: pricing.maxPerBooking,
    bookingEnabled: Boolean(row.booking_enabled) && !pricingDisabled,
    canBook,
    salesCloseAt: pricing.salesCloseAt || row.sales_close_at,
    pendingExpiryMinutes: row.pending_expiry_minutes,
    config: JSON.parse(row.config_json || "{}"),
    pricing,
    inventory: {
      totalCapacity: inventory.totalCapacity,
      remainingCapacity: inventory.remainingCapacity,
      confirmedAttendees: inventory.confirmedAttendees,
    },
  };
}

export function createApp({ dbPath } = {}) {
  loadServerEnv();
  const db = initDatabase(dbPath);
  const app = express();
  const auth = createAuthMiddleware(db);

  app.disable("x-powered-by");

  // Capture raw body buffer specifically for Cashfree webhook signature verification
  app.use(
    express.json({
      limit: "512kb",
      verify: (req, _res, buf) => {
        req.rawBody = buf.toString("utf-8");
      },
    })
  );

  // Health & non-secret runtime info
  app.get("/api/health", (_req, res) => {
    const cfg = getCashfreeConfig();
    res.json({
      ok: true,
      cashfreeEnvironment: cfg.env,
      cashfreeConfigured: Boolean(cfg.clientId && cfg.clientSecret),
      smtpConfigured: Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS),
    });
  });

  // Public Events listing (only published & non-archived events)
  app.get("/api/events", (_req, res) => {
    const rows = db
      .prepare(
        "SELECT * FROM events WHERE COALESCE(is_published, 1) = 1 AND COALESCE(is_archived, 0) = 0 ORDER BY event_date ASC"
      )
      .all();
    res.json({ events: rows.map((r) => formatEventPublic(db, r)) });
  });

  // Public real-time stream (SSE) for instant pricing/CMS/availability updates
  app.get("/api/realtime/stream", (req, res) => {
    registerPublicSseClient(req, res);
  });

  // Public active dynamic pricing endpoint
  app.get("/api/events/:slug/pricing", (req, res) => {
    const row = db
      .prepare("SELECT * FROM events WHERE slug = ? AND COALESCE(is_archived, 0) = 0")
      .get(req.params.slug);
    if (!row) return res.status(404).json({ error: "Event not found." });
    const pricing = getActivePricingConfig(db, row);
    res.setHeader("Cache-Control", "no-store");
    return res.json({ eventSlug: row.slug, pricing });
  });

  // Public Single Event detail
  app.get("/api/events/:slug", (req, res) => {
    const row = db
      .prepare("SELECT * FROM events WHERE slug = ? AND COALESCE(is_archived, 0) = 0")
      .get(req.params.slug);
    if (!row) {
      return res.status(404).json({ error: "Event not found." });
    }
    return res.json({ event: formatEventPublic(db, row) });
  });

  // Create Booking + Cashfree Order (Strict server-side pricing + transactional inventory reservation)
  app.post("/api/events/:slug/bookings", async (req, res) => {
    try {
      const event = db.prepare("SELECT * FROM events WHERE slug = ?").get(req.params.slug);
      if (!event) {
        return res.status(404).json({ error: "Event not found." });
      }

      const idempotencyKey =
        typeof req.headers["idempotency-key"] === "string"
          ? req.headers["idempotency-key"].trim().slice(0, 100)
          : null;

      if (idempotencyKey) {
        const existingBooking = db
          .prepare("SELECT * FROM event_bookings WHERE idempotency_key = ?")
          .get(idempotencyKey);
        if (existingBooking) {
          const existingPayment = db
            .prepare("SELECT * FROM payments WHERE booking_id = ? ORDER BY id DESC LIMIT 1")
            .get(existingBooking.id);
          return res.status(200).json({
            bookingRef: existingBooking.booking_ref,
            bookingStatus: existingBooking.booking_status,
            orderId: existingPayment?.cashfree_order_id,
            paymentSessionId: existingPayment?.payment_session_id,
            environment: existingPayment?.environment || getCashfreeConfig().env,
            expiresAt: existingBooking.expires_at,
            pricing: {
              totalAttendees: existingBooking.total_attendees,
              paidTickets: existingBooking.paid_tickets,
              complimentaryTickets: existingBooking.complimentary_tickets,
              unitPrice: existingBooking.ticket_unit_price,
              totalPayable: existingBooking.total_payable,
              savingsAmount: existingBooking.savings_amount,
              currency: "INR",
            },
          });
        }
      }

      const customerName =
        typeof req.body?.fullName === "string" ? req.body.fullName.trim() : "";
      if (customerName.length < 2 || customerName.length > 100) {
        return res.status(400).json({ error: "Please enter a valid full name (2–100 characters)." });
      }

      const mobile = normalizeIndianMobile(req.body?.mobile);
      if (!mobile) {
        return res.status(400).json({
          error: "Please enter a valid 10-digit Indian mobile number starting with 6–9.",
        });
      }

      const email = validateEmail(req.body?.email);
      if (!email) {
        return res.status(400).json({ error: "Please enter a valid email address." });
      }

      const activePricing = getActivePricingConfig(db, event);
      if (activePricing.status === "DISABLED") {
        return res.status(409).json({ error: "Ticket bookings are temporarily disabled for this event." });
      }
      if (activePricing.salesOpenAt && new Date() < new Date(activePricing.salesOpenAt)) {
        return res.status(409).json({ error: "Ticket sales have not opened yet for this event." });
      }

      let pricing;
      try {
        pricing = calculateTicketPricing(req.body?.attendees, activePricing);
      } catch (err) {
        return res.status(400).json({ error: err.message });
      }

      if (req.body?.currency && String(req.body.currency).toUpperCase() !== "INR") {
        return res.status(400).json({ error: "Only INR currency is supported." });
      }

      const bookingRef = generateBookingRef();
      const orderId = generateOrderId();
      const nowIso = new Date().toISOString();
      const expiresAt = new Date(
        Date.now() + event.pending_expiry_minutes * 60 * 1000
      ).toISOString();

      let bookingId;
      db.exec("BEGIN IMMEDIATE");
      try {
        releaseExpiredPendingBookings(db);
        const freshEvent = db.prepare("SELECT * FROM events WHERE id = ?").get(event.id);
        if (!freshEvent.booking_enabled || freshEvent.status === "CLOSED" || freshEvent.status === "COMPLETED") {
          throw Object.assign(new Error("Ticket bookings are currently closed for this event."), {
            httpStatus: 409,
          });
        }
        if (freshEvent.sales_close_at && new Date() > new Date(freshEvent.sales_close_at)) {
          throw Object.assign(new Error("Online ticket sales have closed for this event."), {
            httpStatus: 409,
          });
        }

        if (freshEvent.total_capacity !== null) {
          const used = db
            .prepare(`
              SELECT COALESCE(SUM(total_attendees), 0) AS reserved
              FROM event_bookings
              WHERE event_id = ? AND booking_status IN ('CONFIRMED', 'PARTIALLY_REFUNDED', 'PENDING')
            `)
            .get(freshEvent.id).reserved;
          const remaining = freshEvent.total_capacity - used;
          if (pricing.totalAttendees > remaining) {
            throw Object.assign(
              new Error(
                remaining <= 0
                  ? "This event is currently sold out."
                  : `Only ${remaining} pass${remaining === 1 ? "" : "es"} remaining.`
              ),
              { httpStatus: 409 }
            );
          }
        }

        const inserted = db
          .prepare(`
            INSERT INTO event_bookings (
              booking_ref, event_id, customer_name, mobile, email,
              total_attendees, paid_tickets, complimentary_tickets,
              ticket_unit_price, total_payable, savings_amount,
              booking_status, expires_at, idempotency_key,
              event_name_snapshot, event_date_snapshot, amount_paid_paise, refunded_amount_paise,
              created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'PENDING', ?, ?, ?, ?, 0, 0, ?, ?)
          `)
          .run(
            bookingRef,
            freshEvent.id,
            customerName,
            mobile,
            email,
            pricing.totalAttendees,
            pricing.paidTickets,
            pricing.complimentaryTickets,
            pricing.unitPrice,
            pricing.totalPayable,
            pricing.savingsAmount,
            expiresAt,
            idempotencyKey,
            freshEvent.name,
            freshEvent.event_date,
            nowIso,
            nowIso
          );

        bookingId = Number(inserted.lastInsertRowid);
        appendBookingTimeline(db, {
          bookingId,
          eventType: "BOOKING_CREATED",
          actorType: "CUSTOMER",
          actorLabel: customerName,
          summary: `Booking ${bookingRef} created for ${pricing.totalAttendees} attendees (${pricing.paidTickets} paid + ${pricing.complimentaryTickets} free)`,
          metadata: { totalPayableInr: pricing.totalPayable },
          createdAt: nowIso,
        });
        db.exec("COMMIT");
      } catch (txErr) {
        db.exec("ROLLBACK");
        return res.status(txErr.httpStatus || 500).json({ error: txErr.message });
      }

      const origin = process.env.FRONTEND_ORIGIN || "http://localhost:5174";
      const returnUrl = `${origin}/events/${event.slug}/confirmation?booking=${encodeURIComponent(
        bookingRef
      )}&order_id={order_id}`;

      let cfOrder;
      try {
        cfOrder = await createCashfreeOrder({
          orderId,
          orderAmount: pricing.totalPayable,
          customerId: `cust_${mobile}`,
          customerName,
          customerPhone: mobile,
          customerEmail: email,
          returnUrl,
          notifyUrl: process.env.CASHFREE_NOTIFY_URL || undefined,
          orderNote: `${event.name} - ${pricing.totalAttendees} Attendees (${pricing.paidTickets} Paid + ${pricing.complimentaryTickets} Free)`,
        });
      } catch (cfErr) {
        const errIso = new Date().toISOString();
        db.prepare(
          "UPDATE event_bookings SET booking_status = 'FAILED', updated_at = ? WHERE id = ?"
        ).run(errIso, bookingId);
        appendBookingTimeline(db, {
          bookingId,
          eventType: "ORDER_CREATION_FAILED",
          actorType: "GATEWAY",
          actorLabel: "Cashfree",
          summary: `Cashfree order creation failed: ${cfErr.message}`,
          createdAt: errIso,
        });
        return res
          .status(502)
          .json({ error: `Unable to initialize payment gateway: ${cfErr.message}` });
      }

      const txnRef = generateTxnRef();
      const payNowIso = new Date().toISOString();
      const payIns = db
        .prepare(`
          INSERT INTO payments (
            txn_ref, booking_id, cashfree_order_id, cf_order_id, payment_session_id,
            amount, amount_paise, currency, payment_status, environment, raw_status,
            gateway_response_json, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, 'INR', 'INITIATED', ?, ?, ?, ?, ?)
        `)
        .run(
          txnRef,
          bookingId,
          cfOrder.orderId,
          cfOrder.cfOrderId,
          cfOrder.paymentSessionId,
          pricing.totalPayable,
          pricing.totalPayable * 100,
          cfOrder.environment,
          cfOrder.orderStatus,
          JSON.stringify(cfOrder.raw || {}),
          payNowIso,
          payNowIso
        );

      appendBookingTimeline(db, {
        bookingId,
        paymentId: Number(payIns.lastInsertRowid),
        eventType: "CASHFREE_ORDER_CREATED",
        actorType: "GATEWAY",
        actorLabel: "Cashfree",
        summary: `Cashfree order ${cfOrder.orderId} initiated (${txnRef})`,
        metadata: { orderId: cfOrder.orderId, txnRef, amountInr: pricing.totalPayable },
        createdAt: payNowIso,
      });

      broadcastAdminSignal("booking_updated", {
        bookingRef,
        bookingStatus: "PENDING",
        reason: "booking_created",
      });

      return res.status(201).json({
        bookingRef,
        bookingStatus: "PENDING",
        orderId: cfOrder.orderId,
        paymentSessionId: cfOrder.paymentSessionId,
        environment: cfOrder.environment,
        expiresAt,
        pricing,
      });
    } catch (err) {
      return res.status(500).json({ error: err.message || "Unexpected booking error." });
    }
  });

  // Server-side Payment Verification (NEVER trusts browser query params alone!)
  app.get("/api/bookings/:bookingRef/verify", async (req, res) => {
    try {
      releaseExpiredPendingBookings(db);
      const booking = db
        .prepare(`
          SELECT b.*,
                 COALESCE(b.event_name_snapshot, e.name) AS event_name,
                 e.slug AS event_slug,
                 COALESCE(b.event_date_snapshot, e.event_date) AS event_date,
                 e.venue
          FROM event_bookings b
          JOIN events e ON e.id = b.event_id
          WHERE b.booking_ref = ?
        `)
        .get(req.params.bookingRef);

      if (!booking) {
        return res.status(404).json({ error: "Booking reference not found." });
      }

      const payment = db
        .prepare("SELECT * FROM payments WHERE booking_id = ? ORDER BY id DESC LIMIT 1")
        .get(booking.id);

      if (!payment) {
        return res.status(404).json({ error: "Payment record not found for this booking." });
      }

      let finalBookingStatus = booking.booking_status;
      let finalPaymentStatus = payment.payment_status;
      let paymentRef = payment.cashfree_payment_id;
      let paymentMethod = payment.payment_method;
      let verifiedAt = payment.verified_at;
      let receiptNumber =
        db
          .prepare("SELECT receipt_number FROM receipts WHERE booking_id = ? AND status = 'ISSUED' ORDER BY id DESC LIMIT 1")
          .get(booking.id)?.receipt_number || null;

      if (!["CONFIRMED", "PARTIALLY_REFUNDED", "REFUNDED"].includes(booking.booking_status)) {
        const cfResult = await fetchCashfreeOrderAndPayments(payment.cashfree_order_id);
        const cfOrder = cfResult.order;

        const cfAmount = Math.round(Number(cfOrder.order_amount));
        const cfCurrency = String(cfOrder.order_currency || "").toUpperCase();
        if (cfAmount !== booking.total_payable || cfCurrency !== "INR") {
          return res.status(422).json({
            error: "Payment amount or currency mismatch detected during verification.",
          });
        }

        const mapped = mapCashfreeStatus(cfOrder.order_status, cfResult.payments);
        const nowIso = new Date().toISOString();
        const sanitizedResp = JSON.stringify(
          sanitizeGatewayPayload({ order: cfOrder, payments: cfResult.payments })
        );

        db.exec("BEGIN IMMEDIATE");
        try {
          db.prepare(`
            UPDATE payments
            SET payment_status = ?, cashfree_payment_id = COALESCE(?, cashfree_payment_id),
                payment_method = COALESCE(?, payment_method), raw_status = ?,
                gateway_event_time = COALESCE(?, gateway_event_time),
                gateway_response_json = ?,
                verified_at = CASE WHEN ? = 'SUCCESS' THEN COALESCE(verified_at, ?) ELSE verified_at END,
                updated_at = ?
            WHERE id = ?
          `).run(
            mapped.paymentStatus,
            mapped.cashfreePaymentId,
            mapped.paymentMethod,
            mapped.rawStatus,
            mapped.gatewayEventTime,
            sanitizedResp,
            mapped.paymentStatus,
            nowIso,
            nowIso,
            payment.id
          );

          const smtpConfigured = Boolean(
            process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS
          );
          const nextNotif =
            mapped.bookingStatus === "CONFIRMED"
              ? smtpConfigured
                ? "queued"
                : "smtp_not_configured"
              : booking.notification_status;

          const paidPaise = mapped.bookingStatus === "CONFIRMED" ? booking.total_payable * 100 : 0;

          db.prepare(`
            UPDATE event_bookings
            SET booking_status = ?, notification_status = ?,
                amount_paid_paise = CASE WHEN ? > 0 THEN ? ELSE amount_paid_paise END,
                updated_at = ?
            WHERE id = ?
          `).run(mapped.bookingStatus, nextNotif, paidPaise, paidPaise, nowIso, booking.id);

          if (mapped.paymentStatus !== payment.payment_status) {
            appendBookingTimeline(db, {
              bookingId: booking.id,
              paymentId: payment.id,
              eventType: `PAYMENT_${mapped.paymentStatus}`,
              actorType: "GATEWAY",
              actorLabel: "Cashfree Verify API",
              summary: `Server-side verification completed: payment ${mapped.paymentStatus}, booking ${mapped.bookingStatus}`,
              metadata: {
                orderId: payment.cashfree_order_id,
                cashfreePaymentId: mapped.cashfreePaymentId,
                paymentMethod: mapped.paymentMethod,
              },
              createdAt: nowIso,
            });
          }

          if (mapped.bookingStatus === "CONFIRMED") {
            const { receipt } = issueImmutableReceipt(db, {
              bookingId: booking.id,
              paymentId: payment.id,
              issuedBy: "SYSTEM",
            });
            receiptNumber = receipt.receipt_number;
            if (isSmtpConfigured()) {
              sendBookingConfirmationEmail({
                booking: { ...booking, amount_paid_paise: paidPaise },
                receipt,
              })
                .then((mailRes) => {
                  db.prepare("UPDATE event_bookings SET notification_status = ? WHERE id = ?").run(
                    mailRes.status,
                    booking.id
                  );
                })
                .catch(() => {});
            }
          }

          db.exec("COMMIT");

          broadcastAdminSignal("booking_updated", {
            bookingRef: booking.booking_ref,
            bookingStatus: mapped.bookingStatus,
            paymentStatus: mapped.paymentStatus,
            reason: "payment_verified",
          });
          if (mapped.bookingStatus === "CONFIRMED") {
            broadcastPublicUpdate("availability_updated", {
              eventSlug: booking.event_slug,
            });
          }

          finalBookingStatus = mapped.bookingStatus;
          finalPaymentStatus = mapped.paymentStatus;
          paymentRef = mapped.cashfreePaymentId || paymentRef;
          paymentMethod = mapped.paymentMethod || paymentMethod;
          if (mapped.paymentStatus === "SUCCESS") verifiedAt = verifiedAt || nowIso;
        } catch (txErr) {
          db.exec("ROLLBACK");
          throw txErr;
        }
      }

      return res.json({
        booking: {
          bookingRef: booking.booking_ref,
          eventName: booking.event_name,
          eventSlug: booking.event_slug,
          eventDate: booking.event_date,
          venue: booking.venue,
          customerName: booking.customer_name,
          mobile: booking.mobile,
          email: booking.email,
          totalAttendees: booking.total_attendees,
          paidTickets: booking.paid_tickets,
          complimentaryTickets: booking.complimentary_tickets,
          unitPrice: booking.ticket_unit_price,
          totalPayable: booking.total_payable,
          savingsAmount: booking.savings_amount,
          currency: "INR",
          bookingStatus: finalBookingStatus,
          paymentStatus: finalPaymentStatus,
          orderId: payment.cashfree_order_id,
          paymentReference: paymentRef,
          paymentMethod,
          verifiedAt,
          receiptNumber,
          environment: payment.environment,
        },
      });
    } catch (err) {
      return res
        .status(err.statusCode || 502)
        .json({ error: err.message || "Payment verification failed." });
    }
  });

  // Secure Payment Retry for FAILED / CANCELLED / EXPIRED bookings (preserves ALL prior payment attempts!)
  app.post("/api/bookings/:bookingRef/retry", async (req, res) => {
    try {
      releaseExpiredPendingBookings(db);
      const booking = db
        .prepare(`
          SELECT b.*, e.name AS event_name, e.slug AS event_slug, e.total_capacity,
                 e.booking_enabled, e.status AS event_status, e.sales_close_at, e.pending_expiry_minutes
          FROM event_bookings b
          JOIN events e ON e.id = b.event_id
          WHERE b.booking_ref = ?
        `)
        .get(req.params.bookingRef);

      if (!booking) {
        return res.status(404).json({ error: "Booking not found." });
      }
      if (["CONFIRMED", "PARTIALLY_REFUNDED", "REFUNDED"].includes(booking.booking_status)) {
        return res.status(409).json({ error: "This booking already has a verified payment." });
      }

      const newOrderId = generateOrderId();
      const nowIso = new Date().toISOString();
      const newExpiresAt = new Date(
        Date.now() + booking.pending_expiry_minutes * 60 * 1000
      ).toISOString();

      db.exec("BEGIN IMMEDIATE");
      try {
        if (!booking.booking_enabled || booking.event_status === "CLOSED") {
          throw Object.assign(new Error("Bookings are closed for this event."), { httpStatus: 409 });
        }
        if (booking.total_capacity !== null) {
          const used = db
            .prepare(`
              SELECT COALESCE(SUM(total_attendees), 0) AS reserved
              FROM event_bookings
              WHERE event_id = ? AND id != ? AND booking_status IN ('CONFIRMED', 'PARTIALLY_REFUNDED', 'PENDING')
            `)
            .get(booking.event_id, booking.id).reserved;
          if (booking.total_attendees > booking.total_capacity - used) {
            throw Object.assign(new Error("Not enough remaining passes to retry this booking."), {
              httpStatus: 409,
            });
          }
        }
        db.prepare(
          "UPDATE event_bookings SET booking_status = 'PENDING', expires_at = ?, updated_at = ? WHERE id = ?"
        ).run(newExpiresAt, nowIso, booking.id);
        db.exec("COMMIT");
      } catch (txErr) {
        db.exec("ROLLBACK");
        return res.status(txErr.httpStatus || 500).json({ error: txErr.message });
      }

      const origin = process.env.FRONTEND_ORIGIN || "http://localhost:5174";
      const cfOrder = await createCashfreeOrder({
        orderId: newOrderId,
        orderAmount: booking.total_payable,
        customerId: `cust_${booking.mobile}`,
        customerName: booking.customer_name,
        customerPhone: booking.mobile,
        customerEmail: booking.email,
        returnUrl: `${origin}/events/${booking.event_slug}/confirmation?booking=${encodeURIComponent(
          booking.booking_ref
        )}&order_id={order_id}`,
        notifyUrl: process.env.CASHFREE_NOTIFY_URL || undefined,
        orderNote: `Retry: ${booking.event_name} - ${booking.booking_ref}`,
      });

      const txnRef = generateTxnRef();
      const payNowIso = new Date().toISOString();
      const payIns = db
        .prepare(`
          INSERT INTO payments (
            txn_ref, booking_id, cashfree_order_id, cf_order_id, payment_session_id,
            amount, amount_paise, currency, payment_status, environment, raw_status,
            gateway_response_json, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, 'INR', 'INITIATED', ?, ?, ?, ?, ?)
        `)
        .run(
          txnRef,
          booking.id,
          cfOrder.orderId,
          cfOrder.cfOrderId,
          cfOrder.paymentSessionId,
          booking.total_payable,
          booking.total_payable * 100,
          cfOrder.environment,
          cfOrder.orderStatus,
          JSON.stringify(cfOrder.raw || {}),
          payNowIso,
          payNowIso
        );

      appendBookingTimeline(db, {
        bookingId: booking.id,
        paymentId: Number(payIns.lastInsertRowid),
        eventType: "PAYMENT_RETRY_INITIATED",
        actorType: "CUSTOMER",
        actorLabel: booking.customer_name,
        summary: `New checkout attempt ${cfOrder.orderId} (${txnRef}) initiated`,
        createdAt: payNowIso,
      });

      return res.json({
        bookingRef: booking.booking_ref,
        orderId: cfOrder.orderId,
        paymentSessionId: cfOrder.paymentSessionId,
        environment: cfOrder.environment,
        expiresAt: newExpiresAt,
      });
    } catch (err) {
      return res.status(502).json({ error: err.message || "Unable to retry payment." });
    }
  });

  // Dedicated Cashfree Webhook Endpoint (Raw body + HMAC-SHA256 + Payment & Refund Reconciliation)
  app.post("/api/webhooks/cashfree", (req, res) => {
    const signature = req.headers["x-webhook-signature"];
    const timestamp = req.headers["x-webhook-timestamp"];
    const rawBody = req.rawBody || "";
    const payloadHash = crypto.createHash("sha256").update(rawBody).digest("hex");

    const verification = verifyCashfreeWebhookSignature({
      signature,
      timestamp,
      rawBody,
    });

    const eventType = String(req.body?.type || "UNKNOWN");
    const orderId =
      req.body?.data?.order?.order_id || req.body?.data?.refund?.order_id
        ? String(req.body?.data?.order?.order_id || req.body?.data?.refund?.order_id)
        : null;
    const cfPaymentId = req.body?.data?.payment?.cf_payment_id
      ? String(req.body.data.payment.cf_payment_id)
      : null;
    const cfRefundId = req.body?.data?.refund?.refund_id
      ? String(req.body.data.refund.refund_id)
      : null;
    const eventId =
      req.headers["x-idempotency-key"] ||
      `${eventType}:${orderId || "none"}:${cfPaymentId || cfRefundId || payloadHash.slice(0, 16)}`;

    if (!verification.valid) {
      db.prepare(`
        INSERT OR IGNORE INTO payment_events (
          cashfree_event_id, cashfree_order_id, event_type,
          signature_valid, processing_status, payload_hash
        ) VALUES (?, ?, ?, 0, 'REJECTED', ?)
      `).run(`rejected:${payloadHash.slice(0, 24)}`, orderId, eventType, payloadHash);
      return res.status(401).json({ error: verification.reason });
    }

    const alreadyProcessed = db
      .prepare("SELECT id, processing_status FROM payment_events WHERE cashfree_event_id = ?")
      .get(eventId);
    if (alreadyProcessed) {
      return res.status(200).json({ received: true, duplicate: true });
    }

    const nowIso = new Date().toISOString();
    db.exec("BEGIN IMMEDIATE");
    try {
      db.prepare(`
        INSERT INTO payment_events (
          cashfree_event_id, cashfree_order_id, event_type,
          signature_valid, processing_status, payload_hash, received_at
        ) VALUES (?, ?, ?, 1, 'RECEIVED', ?, ?)
      `).run(eventId, orderId, eventType, payloadHash, nowIso);

      // Handle Refund Status Webhook
      if (eventType === "REFUND_STATUS_WEBHOOK" && req.body?.data?.refund) {
        const rfData = req.body.data.refund;
        const refundRow = db
          .prepare("SELECT * FROM refunds WHERE cashfree_refund_id = ?")
          .get(String(rfData.refund_id || ""));
        if (refundRow) {
          const mappedRf = mapCashfreeRefundStatus(rfData.refund_status);
          db.prepare(`
            UPDATE refunds
            SET status = ?, cf_refund_id = COALESCE(?, cf_refund_id),
                gateway_status = ?, gateway_response_json = ?,
                verified_at = CASE WHEN ? = 'SUCCESS' THEN COALESCE(verified_at, ?) ELSE verified_at END,
                updated_at = ?
            WHERE id = ?
          `).run(
            mappedRf,
            rfData.cf_refund_id ? String(rfData.cf_refund_id) : null,
            String(rfData.refund_status || ""),
            JSON.stringify(sanitizeGatewayPayload(rfData)),
            mappedRf,
            nowIso,
            nowIso,
            refundRow.id
          );

          if (mappedRf === "SUCCESS") {
            const payment = db.prepare("SELECT * FROM payments WHERE id = ?").get(refundRow.payment_id);
            const totalRf = db
              .prepare("SELECT COALESCE(SUM(amount_paise), 0) AS s FROM refunds WHERE payment_id = ? AND status = 'SUCCESS'")
              .get(refundRow.payment_id).s;
            const isFull = totalRf >= payment.amount_paise;
            db.prepare("UPDATE payments SET payment_status = ?, updated_at = ? WHERE id = ?").run(
              isFull ? "REFUNDED" : "PARTIALLY_REFUNDED",
              nowIso,
              payment.id
            );
            db.prepare(
              "UPDATE event_bookings SET booking_status = ?, refunded_amount_paise = ?, updated_at = ? WHERE id = ?"
            ).run(isFull ? "REFUNDED" : "PARTIALLY_REFUNDED", totalRf, nowIso, refundRow.booking_id);
            appendBookingTimeline(db, {
              bookingId: refundRow.booking_id,
              paymentId: refundRow.payment_id,
              eventType: "REFUND_WEBHOOK_SUCCESS",
              actorType: "GATEWAY",
              actorLabel: "Cashfree Webhook",
              summary: `Webhook verified refund ${refundRow.refund_doc_number} as SUCCESS`,
              createdAt: nowIso,
            });
          }
        }
      } else if (orderId) {
        const payment = db
          .prepare("SELECT * FROM payments WHERE cashfree_order_id = ?")
          .get(orderId);
        if (payment) {
          const booking = db
            .prepare("SELECT * FROM event_bookings WHERE id = ?")
            .get(payment.booking_id);

          const webhookAmount = Math.round(
            Number(req.body?.data?.payment?.payment_amount || req.body?.data?.order?.order_amount || 0)
          );
          const webhookCurrency = String(
            req.body?.data?.payment?.payment_currency ||
              req.body?.data?.order?.order_currency ||
              "INR"
          ).toUpperCase();

          if (webhookAmount > 0 && (webhookAmount !== booking.total_payable || webhookCurrency !== "INR")) {
            db.prepare(
              "UPDATE payment_events SET processing_status = 'ERROR', processed_at = ? WHERE cashfree_event_id = ?"
            ).run(nowIso, eventId);
            db.exec("COMMIT");
            return res.status(422).json({ error: "Webhook amount/currency mismatch." });
          }

          const payObj = req.body?.data?.payment || null;
          const mapped = mapCashfreeStatus(
            eventType === "PAYMENT_SUCCESS_WEBHOOK" ? "PAID" : req.body?.data?.order?.order_status,
            payObj ? [payObj] : []
          );

          if (!["CONFIRMED", "PARTIALLY_REFUNDED", "REFUNDED"].includes(booking.booking_status)) {
            db.prepare(`
              UPDATE payments
              SET payment_status = ?, cashfree_payment_id = COALESCE(?, cashfree_payment_id),
                  payment_method = COALESCE(?, payment_method), raw_status = ?,
                  gateway_event_time = COALESCE(?, gateway_event_time),
                  gateway_response_json = ?,
                  verified_at = CASE WHEN ? = 'SUCCESS' THEN COALESCE(verified_at, ?) ELSE verified_at END,
                  updated_at = ?
              WHERE id = ?
            `).run(
              mapped.paymentStatus,
              mapped.cashfreePaymentId,
              mapped.paymentMethod,
              mapped.rawStatus,
              mapped.gatewayEventTime,
              JSON.stringify(sanitizeGatewayPayload(req.body?.data || {})),
              mapped.paymentStatus,
              nowIso,
              nowIso,
              payment.id
            );

            const paidPaise = mapped.bookingStatus === "CONFIRMED" ? booking.total_payable * 100 : 0;
            db.prepare(`
              UPDATE event_bookings
              SET booking_status = ?,
                  amount_paid_paise = CASE WHEN ? > 0 THEN ? ELSE amount_paid_paise END,
                  updated_at = ?
              WHERE id = ?
            `).run(mapped.bookingStatus, paidPaise, paidPaise, nowIso, booking.id);

            appendBookingTimeline(db, {
              bookingId: booking.id,
              paymentId: payment.id,
              eventType: `WEBHOOK_${eventType}`,
              actorType: "GATEWAY",
              actorLabel: "Cashfree Webhook",
              summary: `Signed webhook ${eventType} updated booking to ${mapped.bookingStatus}`,
              createdAt: nowIso,
            });

            if (mapped.bookingStatus === "CONFIRMED") {
              issueImmutableReceipt(db, {
                bookingId: booking.id,
                paymentId: payment.id,
                issuedBy: "CASHFREE_WEBHOOK",
              });
            }
          }
        }
      }

      db.prepare(
        "UPDATE payment_events SET processing_status = 'PROCESSED', processed_at = ? WHERE cashfree_event_id = ?"
      ).run(nowIso, eventId);
      db.exec("COMMIT");
      return res.status(200).json({ received: true, processed: true });
    } catch (err) {
      db.exec("ROLLBACK");
      return res.status(500).json({ error: "Webhook processing error." });
    }
  });

  // Register full Phase 2.2 Admin routes (Auth, Dashboard, Events, CMS, Bookings, Ledger, Receipts, Refunds, Reconciliation, Customers, Reports, Settings, Audit)
  registerAdminRoutes(app, db, auth, { formatEventPublic });

  // Legacy Phase 2 single-event endpoints preserved for backward compatibility (now protected by requireAdmin)
  app.get("/api/admin/events/:slug/summary", auth.requireAdmin("events:read"), (req, res) => {
    const event = db.prepare("SELECT * FROM events WHERE slug = ?").get(req.params.slug);
    if (!event) return res.status(404).json({ error: "Event not found." });

    const inventory = getEventInventorySnapshot(db, event);
    const statusBreakdown = db
      .prepare(`
        SELECT booking_status, COUNT(*) AS count
        FROM event_bookings
        WHERE event_id = ?
        GROUP BY booking_status
      `)
      .all(event.id);

    return res.json({
      event: formatEventPublic(db, event),
      inventory,
      statusBreakdown,
      paymentEnvironment: getCashfreeConfig().env,
    });
  });

  app.get("/api/admin/events/:slug/bookings", auth.requireAdmin("bookings:read"), (req, res) => {
    const event = db.prepare("SELECT * FROM events WHERE slug = ?").get(req.params.slug);
    if (!event) return res.status(404).json({ error: "Event not found." });

    releaseExpiredPendingBookings(db);
    const q = typeof req.query.q === "string" ? req.query.q.trim() : "";
    const status = typeof req.query.status === "string" ? req.query.status.trim().toUpperCase() : "";

    const where = ["b.event_id = ?"];
    const params = [event.id];
    if (status && status !== "ALL") {
      where.push("b.booking_status = ?");
      params.push(status);
    }
    if (q) {
      where.push("(b.booking_ref LIKE ? OR b.customer_name LIKE ? OR b.mobile LIKE ?)");
      const like = `%${q}%`;
      params.push(like, like, like);
    }

    const rows = db
      .prepare(`
        SELECT b.*,
               p.cashfree_order_id, p.cashfree_payment_id, p.payment_status,
               p.payment_method, p.environment, p.verified_at
        FROM event_bookings b
        LEFT JOIN payments p ON p.id = (
          SELECT id FROM payments WHERE booking_id = b.id ORDER BY id DESC LIMIT 1
        )
        WHERE ${where.join(" AND ")}
        ORDER BY b.created_at DESC
        LIMIT 500
      `)
      .all(...params);

    return res.json({ bookings: rows });
  });

  app.get(
    "/api/admin/events/:slug/bookings/export",
    auth.requireAdmin("reports:financial_export"),
    (req, res) => {
      const event = db.prepare("SELECT * FROM events WHERE slug = ?").get(req.params.slug);
      if (!event) return res.status(404).json({ error: "Event not found." });

      releaseExpiredPendingBookings(db);
      const rows = db
        .prepare(`
          SELECT b.booking_ref, b.customer_name, b.mobile, b.email,
                 b.total_attendees, b.paid_tickets, b.complimentary_tickets,
                 b.total_payable, b.booking_status, p.cashfree_order_id,
                 p.cashfree_payment_id, p.payment_status, b.created_at
          FROM event_bookings b
          LEFT JOIN payments p ON p.id = (
            SELECT id FROM payments WHERE booking_id = b.id ORDER BY id DESC LIMIT 1
          )
          WHERE b.event_id = ?
          ORDER BY b.created_at DESC
        `)
        .all(event.id);

      const headers = [
        "Booking Ref",
        "Customer Name",
        "Mobile",
        "Email",
        "Total Attendees",
        "Paid Tickets",
        "Free Tickets",
        "Amount INR",
        "Booking Status",
        "Cashfree Order ID",
        "Payment Ref",
        "Payment Status",
        "Created At",
      ];
      const esc = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
      const csv = [
        headers.join(","),
        ...rows.map((r) =>
          [
            r.booking_ref,
            r.customer_name,
            r.mobile,
            r.email,
            r.total_attendees,
            r.paid_tickets,
            r.complimentary_tickets,
            r.total_payable,
            r.booking_status,
            r.cashfree_order_id,
            r.cashfree_payment_id,
            r.payment_status,
            r.created_at,
          ]
            .map(esc)
            .join(",")
        ),
      ].join("\n");

      res.setHeader("Content-Type", "text/csv; charset=utf-8");
      res.setHeader("Content-Disposition", `attachment; filename="${event.slug}-bookings.csv"`);
      return res.send(csv);
    }
  );

  app.patch("/api/admin/events/:slug/config", auth.requireAdmin("events:write"), (req, res) => {
    const event = db.prepare("SELECT * FROM events WHERE slug = ?").get(req.params.slug);
    if (!event) return res.status(404).json({ error: "Event not found." });

    const totalCapacity =
      req.body.totalCapacity === null || req.body.totalCapacity === ""
        ? null
        : req.body.totalCapacity !== undefined
        ? Number(req.body.totalCapacity)
        : event.total_capacity;

    if (totalCapacity !== null && (!Number.isInteger(totalCapacity) || totalCapacity < 0)) {
      return res.status(400).json({ error: "Total capacity must be a non-negative integer or blank." });
    }

    const maxPerBooking =
      req.body.maxPerBooking !== undefined ? Number(req.body.maxPerBooking) : event.max_per_booking;
    if (!Number.isInteger(maxPerBooking) || maxPerBooking < 1 || maxPerBooking > 100) {
      return res.status(400).json({ error: "Max per booking must be between 1 and 100." });
    }

    const bookingEnabled =
      req.body.bookingEnabled !== undefined
        ? req.body.bookingEnabled
          ? 1
          : 0
        : event.booking_enabled;

    const salesCloseAt =
      req.body.salesCloseAt !== undefined ? req.body.salesCloseAt || null : event.sales_close_at;

    const status =
      typeof req.body.status === "string" &&
      ["UPCOMING", "LIVE", "SOLD_OUT", "CLOSED", "COMPLETED"].includes(req.body.status)
        ? req.body.status
        : event.status;

    const nowIso = new Date().toISOString();
    db.prepare(`
      UPDATE events
      SET total_capacity = ?, max_per_booking = ?, booking_enabled = ?,
          sales_close_at = ?, status = ?, updated_at = ?
      WHERE id = ?
    `).run(totalCapacity, maxPerBooking, bookingEnabled, salesCloseAt, status, nowIso, event.id);

    recordAuditLog(db, {
      actorId: req.admin.id,
      actorEmail: req.admin.email,
      actorRole: req.admin.role,
      action: "UPDATE_EVENT_CONFIG",
      resourceType: "event",
      resourceId: event.slug,
      after: { totalCapacity, maxPerBooking, bookingEnabled, salesCloseAt, status },
      correlationId: req.correlationId,
    });

    const updated = db.prepare("SELECT * FROM events WHERE id = ?").get(event.id);
    return res.json({ event: formatEventPublic(db, updated) });
  });

  return { app, db };
}

// Start server when run directly
const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  loadServerEnv();
  const port = Number(process.env.PORT || 4000);
  const { app } = createApp();
  app.listen(port, () => {
    const cfg = getCashfreeConfig();
    console.log(`[ascent-api] listening on http://localhost:${port} (cashfree=${cfg.env})`);
  });
}
