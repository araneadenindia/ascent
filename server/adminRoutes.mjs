import crypto from "node:crypto";
import {
  ADMIN_ROLES,
  clearSessionCookie,
  createRateLimiter,
  createSessionForUser,
  getClientIp,
  handleFailedPasswordAttempt,
  hashPassword,
  recordAuditLog,
  resetFailedAttempts,
  setSessionCookie,
  sha256Hex,
  verifyPassword,
} from "./auth.mjs";
import {
  appendBookingTimeline,
  getActivePricingConfig,
  getEventInventorySnapshot,
  getNextSequenceNumber,
  getSiteSetting,
  issueImmutableReceipt,
  releaseExpiredPendingBookings,
} from "./db.mjs";
import {
  broadcastAdminSignal,
  broadcastPublicUpdate,
  getFirebaseServerStatus,
  registerAdminSseClient,
} from "./realtime.mjs";
import {
  createCashfreeRefund,
  fetchCashfreeOrderAndPayments,
  fetchCashfreeOrderRefunds,
  fetchCashfreeRefund,
  getCashfreeConfig,
  mapCashfreeRefundStatus,
  mapCashfreeStatus,
  pingCashfreeGateway,
  sanitizeGatewayPayload,
} from "./cashfree.mjs";
import { generateReceiptPdfBuffer, generateRefundPdfBuffer } from "./pdf.mjs";
import {
  isSmtpConfigured,
  sendAdminPasswordResetEmail,
  sendBookingConfirmationEmail,
} from "./mailer.mjs";
import {
  buildReportData,
  resolveIstDateRange,
  serializeReportCsv,
  serializeReportExcelBuffer,
  serializeReportPdfBuffer,
  toIstDayKey,
} from "./reports.mjs";
import {
  calculateTicketPricing,
  validateEmail,
  validatePricingInput,
} from "./pricing.mjs";

export const WEBSITE_CONTENT_INVENTORY = [
  { area: "NYE 2027 Hero, Countdown & CTA", classification: "CMS_EDITABLE", scope: "event:new-year-eve-2027", sectionKey: "hero" },
  { area: "NYE 2027 Event Highlights", classification: "CMS_EDITABLE", scope: "event:new-year-eve-2027", sectionKey: "highlights" },
  { area: "NYE 2027 Food & Beverages (50% OFF)", classification: "CMS_EDITABLE", scope: "event:new-year-eve-2027", sectionKey: "food_beverages" },
  { area: "NYE 2027 Tickets Copy & Instructions", classification: "CMS_EDITABLE", scope: "event:new-year-eve-2027", sectionKey: "tickets_copy" },
  { area: "NYE 2027 Event FAQs", classification: "CMS_EDITABLE", scope: "event:new-year-eve-2027", sectionKey: "faqs" },
  { area: "NYE 2027 Contact, Socials & Footer", classification: "CMS_EDITABLE", scope: "event:new-year-eve-2027", sectionKey: "contact_footer" },
  { area: "Main Site /events Listing Intro", classification: "CMS_EDITABLE", scope: "site:main", sectionKey: "events_listing_hero" },
  { area: "Ticket Pricing Formula & Buy-5-Get-1 Math", classification: "SYSTEM_CONTROLLED", scope: "system:pricing", sectionKey: null },
  { area: "Cashfree Checkout, Verification & Webhooks", classification: "SYSTEM_CONTROLLED", scope: "system:payments", sectionKey: null },
  { area: "Receipt Numbering & Immutable Financial Ledger", classification: "SYSTEM_CONTROLLED", scope: "system:ledger", sectionKey: null },
  { area: "Main Resort Core Editorial Pages (Home, About, Weddings, Amenities, Tourism, Gallery)", classification: "STATIC_APPLICATION", scope: "site:core", sectionKey: null },
];

export function registerAdminRoutes(app, db, auth, { formatEventPublic }) {
  const { requireAdmin, resolveSession } = auth;
  const loginRateLimit = createRateLimiter({ maxAttempts: 12, windowMs: 15 * 60 * 1000 });
  const resetRateLimit = createRateLimiter({ maxAttempts: 6, windowMs: 15 * 60 * 1000 });

  // ==========================================================
  // 1. AUTHENTICATION, SESSIONS & PASSWORD RESET
  // ==========================================================
  app.post("/api/admin/auth/login", (req, res) => {
    const ip = getClientIp(req);
    const limit = loginRateLimit(ip);
    if (!limit.allowed) {
      return res.status(429).json({
        error: `Too many login attempts. Try again in ${limit.retryAfterSec} seconds.`,
      });
    }

    const email = validateEmail(req.body?.email);
    const password = typeof req.body?.password === "string" ? req.body.password : "";
    const ua = String(req.headers["user-agent"] || "").slice(0, 240);
    const nowIso = new Date().toISOString();

    if (!email || !password) {
      return res.status(400).json({ error: "Email and password are required." });
    }

    const user = db.prepare("SELECT * FROM admin_users WHERE email = ?").get(email);
    if (!user) {
      db.prepare(`
        INSERT INTO login_activity_logs (email, user_id, success, reason, ip_address, user_agent, created_at)
        VALUES (?, NULL, 0, 'INVALID_CREDENTIALS', ?, ?, ?)
      `).run(email, ip, ua, nowIso);
      recordAuditLog(db, {
        actorEmail: email,
        actorRole: "UNAUTHENTICATED",
        action: "ADMIN_LOGIN_FAILED",
        resourceType: "admin_session",
        after: { reason: "INVALID_CREDENTIALS" },
        ipAddress: ip,
      });
      return res.status(401).json({ error: "Invalid email or password." });
    }

    if (!user.is_active) {
      db.prepare(`
        INSERT INTO login_activity_logs (email, user_id, success, reason, ip_address, user_agent, created_at)
        VALUES (?, ?, 0, 'ACCOUNT_DISABLED', ?, ?, ?)
      `).run(email, user.id, ip, ua, nowIso);
      return res.status(403).json({ error: "This administrator account is disabled." });
    }

    if (user.locked_until && new Date(user.locked_until).getTime() > Date.now()) {
      db.prepare(`
        INSERT INTO login_activity_logs (email, user_id, success, reason, ip_address, user_agent, created_at)
        VALUES (?, ?, 0, 'ACCOUNT_LOCKED', ?, ?, ?)
      `).run(email, user.id, ip, ua, nowIso);
      return res.status(423).json({
        error: "Account temporarily locked after repeated failed login attempts. Try again later or contact Super Admin.",
      });
    }

    if (!verifyPassword(password, user.password_hash)) {
      const lockState = handleFailedPasswordAttempt(db, user);
      db.prepare(`
        INSERT INTO login_activity_logs (email, user_id, success, reason, ip_address, user_agent, created_at)
        VALUES (?, ?, 0, ?, ?, ?, ?)
      `).run(email, user.id, lockState.lockedUntil ? "ACCOUNT_LOCKED" : "INVALID_PASSWORD", ip, ua, nowIso);
      recordAuditLog(db, {
        actorId: user.id,
        actorEmail: user.email,
        actorRole: user.role,
        action: "ADMIN_LOGIN_FAILED",
        resourceType: "admin_session",
        after: { attempts: lockState.attempts, locked: Boolean(lockState.lockedUntil) },
        ipAddress: ip,
      });
      return res.status(lockState.lockedUntil ? 423 : 401).json({
        error: lockState.lockedUntil
          ? "Too many failed password attempts. Account locked for 15 minutes."
          : "Invalid email or password.",
      });
    }

    resetFailedAttempts(db, user.id);
    const session = createSessionForUser(db, user, req);
    setSessionCookie(res, session.rawToken, req);

    db.prepare(`
      INSERT INTO login_activity_logs (email, user_id, success, reason, ip_address, user_agent, created_at)
      VALUES (?, ?, 1, 'SUCCESS', ?, ?, ?)
    `).run(user.email, user.id, ip, ua, nowIso);

    recordAuditLog(db, {
      actorId: user.id,
      actorEmail: user.email,
      actorRole: user.role,
      action: "ADMIN_LOGIN_SUCCESS",
      resourceType: "admin_session",
      ipAddress: ip,
    });

    const resolved = resolveSession({
      headers: { cookie: `ascent_admin_session=${encodeURIComponent(session.rawToken)}` },
    });

    return res.json({
      user: resolved.user,
      csrfToken: session.csrfToken,
      expiresAt: session.expiresAt,
    });
  });

  app.get("/api/admin/auth/me", (req, res) => {
    const resolved = resolveSession(req);
    if (resolved.error) {
      return res.status(401).json({ error: resolved.error });
    }
    return res.json({
      user: resolved.user,
      csrfToken: resolved.csrfToken,
    });
  });

  app.post("/api/admin/auth/logout", requireAdmin(), (req, res) => {
    if (req.adminAuth.sessionId) {
      db.prepare("UPDATE admin_sessions SET revoked_at = ? WHERE id = ?").run(
        new Date().toISOString(),
        req.adminAuth.sessionId
      );
    }
    clearSessionCookie(res, req);
    recordAuditLog(db, {
      actorId: req.admin.id,
      actorEmail: req.admin.email,
      actorRole: req.admin.role,
      action: "ADMIN_LOGOUT",
      resourceType: "admin_session",
      correlationId: req.correlationId,
      ipAddress: getClientIp(req),
    });
    return res.json({ ok: true });
  });

  app.post("/api/admin/auth/forgot-password", async (req, res) => {
    const ip = getClientIp(req);
    const limit = resetRateLimit(ip);
    if (!limit.allowed) {
      return res.status(429).json({ error: "Too many password reset requests. Try again later." });
    }
    const email = validateEmail(req.body?.email);
    if (!email) {
      return res.status(400).json({ error: "Please provide a valid email address." });
    }
    const user = db.prepare("SELECT id, email, role FROM admin_users WHERE email = ? AND is_active = 1").get(email);
    const smtpConfigured = isSmtpConfigured();
    if (user) {
      const rawToken = crypto.randomBytes(24).toString("hex");
      const tokenHash = sha256Hex(rawToken);
      const expiresAt = new Date(Date.now() + 30 * 60 * 1000).toISOString();
      db.prepare(`
        INSERT INTO password_reset_tokens (user_id, token_hash, expires_at, created_at)
        VALUES (?, ?, ?, ?)
      `).run(user.id, tokenHash, expiresAt, new Date().toISOString());

      if (smtpConfigured) {
        await sendAdminPasswordResetEmail({ email: user.email, resetToken: rawToken });
      }

      recordAuditLog(db, {
        actorId: user.id,
        actorEmail: user.email,
        actorRole: user.role,
        action: "PASSWORD_RESET_REQUESTED",
        resourceType: "admin_user",
        resourceId: user.id,
        after: { smtpConfigured },
        ipAddress: ip,
      });
    }

    // Never reveal whether email exists or expose raw token in HTTP response
    return res.json({
      ok: true,
      smtpConfigured,
      message: smtpConfigured
        ? "If an active administrator account matches that email, a password reset link has been sent."
        : "Password reset request recorded. SMTP email delivery is not configured on this server; contact your Super Admin or run the server CLI provisioner.",
    });
  });

  app.post("/api/admin/auth/reset-password", (req, res) => {
    const token = typeof req.body?.token === "string" ? req.body.token.trim() : "";
    const newPassword = typeof req.body?.newPassword === "string" ? req.body.newPassword : "";
    if (!token || newPassword.length < 8) {
      return res.status(400).json({
        error: "Valid reset token and new password (minimum 8 characters) are required.",
      });
    }
    const tokenHash = sha256Hex(token);
    const row = db
      .prepare(`
        SELECT prt.*, u.email, u.role
        FROM password_reset_tokens prt
        JOIN admin_users u ON u.id = prt.user_id
        WHERE prt.token_hash = ? AND prt.used_at IS NULL
      `)
      .get(tokenHash);
    if (!row || new Date(row.expires_at).getTime() <= Date.now()) {
      return res.status(400).json({ error: "Invalid or expired password reset token." });
    }
    const nowIso = new Date().toISOString();
    const newHash = hashPassword(newPassword);
    db.exec("BEGIN IMMEDIATE");
    try {
      db.prepare(
        "UPDATE admin_users SET password_hash = ?, failed_attempts = 0, locked_until = NULL, updated_at = ? WHERE id = ?"
      ).run(newHash, nowIso, row.user_id);
      db.prepare("UPDATE password_reset_tokens SET used_at = ? WHERE id = ?").run(nowIso, row.id);
      db.prepare("UPDATE admin_sessions SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL").run(
        nowIso,
        row.user_id
      );
      db.exec("COMMIT");
    } catch (err) {
      db.exec("ROLLBACK");
      throw err;
    }
    recordAuditLog(db, {
      actorId: row.user_id,
      actorEmail: row.email,
      actorRole: row.role,
      action: "PASSWORD_RESET_COMPLETED",
      resourceType: "admin_user",
      resourceId: row.user_id,
      ipAddress: getClientIp(req),
    });
    return res.json({ ok: true, message: "Password updated successfully. Please sign in." });
  });

  // ==========================================================
  // 2. REAL-TIME DASHBOARD OVERVIEW (Asia/Kolkata)
  // ==========================================================
  app.get("/api/admin/dashboard", requireAdmin("dashboard:view"), (req, res) => {
    releaseExpiredPendingBookings(db);
    const range = resolveIstDateRange({
      preset: String(req.query.preset || "30d"),
      from: String(req.query.from || ""),
      to: String(req.query.to || ""),
    });
    const todayRange = resolveIstDateRange({ preset: "today" });
    const weekRange = resolveIstDateRange({ preset: "7d" });

    const bookingStats = db
      .prepare(`
        SELECT
          COUNT(*) AS total,
          SUM(CASE WHEN booking_status IN ('CONFIRMED', 'PARTIALLY_REFUNDED') THEN 1 ELSE 0 END) AS confirmed,
          SUM(CASE WHEN booking_status = 'PENDING' THEN 1 ELSE 0 END) AS pending,
          SUM(CASE WHEN booking_status IN ('FAILED', 'EXPIRED') THEN 1 ELSE 0 END) AS failed,
          SUM(CASE WHEN booking_status IN ('CANCELLED', 'REFUNDED') THEN 1 ELSE 0 END) AS cancelled,
          COALESCE(SUM(CASE WHEN booking_status IN ('CONFIRMED', 'PARTIALLY_REFUNDED') THEN total_attendees ELSE 0 END), 0) AS attendees,
          COALESCE(SUM(CASE WHEN booking_status IN ('CONFIRMED', 'PARTIALLY_REFUNDED') THEN paid_tickets ELSE 0 END), 0) AS paid_tickets,
          COALESCE(SUM(CASE WHEN booking_status IN ('CONFIRMED', 'PARTIALLY_REFUNDED') THEN complimentary_tickets ELSE 0 END), 0) AS free_tickets
        FROM event_bookings
        WHERE created_at >= ? AND created_at < ?
      `)
      .get(range.startUtc, range.endUtc);

    // Financial figures strictly distinguish Gross Verified Collections, Verified Refunds, Net Collected, Pending, and Failed
    const revStats = db
      .prepare(`
        SELECT
          COALESCE(SUM(CASE WHEN payment_status IN ('SUCCESS', 'PARTIALLY_REFUNDED', 'REFUNDED') THEN amount_paise ELSE 0 END), 0) AS gross_paise,
          COALESCE(SUM(CASE WHEN payment_status IN ('INITIATED', 'PENDING') THEN amount_paise ELSE 0 END), 0) AS pending_paise,
          COALESCE(SUM(CASE WHEN payment_status IN ('FAILED', 'CANCELLED', 'USER_DROPPED') THEN amount_paise ELSE 0 END), 0) AS failed_paise,
          SUM(CASE WHEN payment_status IN ('FAILED', 'CANCELLED', 'USER_DROPPED') THEN 1 ELSE 0 END) AS failed_attempts
        FROM payments
        WHERE created_at >= ? AND created_at < ?
      `)
      .get(range.startUtc, range.endUtc);

    const refundTotalPaise = db
      .prepare(`
        SELECT COALESCE(SUM(amount_paise), 0) AS total
        FROM refunds
        WHERE status = 'SUCCESS' AND COALESCE(verified_at, created_at) >= ? AND COALESCE(verified_at, created_at) < ?
      `)
      .get(range.startUtc, range.endUtc).total;

    const paymentsToday = db
      .prepare(`
        SELECT COUNT(*) AS cnt, COALESCE(SUM(amount_paise), 0) AS paise
        FROM payments
        WHERE payment_status IN ('SUCCESS', 'PARTIALLY_REFUNDED', 'REFUNDED')
          AND COALESCE(verified_at, created_at) >= ? AND COALESCE(verified_at, created_at) < ?
      `)
      .get(todayRange.startUtc, todayRange.endUtc);

    const paymentsWeek = db
      .prepare(`
        SELECT COUNT(*) AS cnt, COALESCE(SUM(amount_paise), 0) AS paise
        FROM payments
        WHERE payment_status IN ('SUCCESS', 'PARTIALLY_REFUNDED', 'REFUNDED')
          AND COALESCE(verified_at, created_at) >= ? AND COALESCE(verified_at, created_at) < ?
      `)
      .get(weekRange.startUtc, weekRange.endUtc);

    // Remaining inventory across active events
    const events = db.prepare("SELECT * FROM events WHERE is_archived = 0").all();
    let remainingInventory = null;
    for (const ev of events) {
      const snap = getEventInventorySnapshot(db, ev);
      if (snap.remainingCapacity !== null) {
        remainingInventory = (remainingInventory || 0) + snap.remainingCapacity;
      }
    }

    // Time-series charts (real DB records grouped by Asia/Kolkata day)
    const bookingRows = db
      .prepare(`
        SELECT created_at, booking_status, total_attendees, paid_tickets, complimentary_tickets
        FROM event_bookings
        WHERE created_at >= ? AND created_at < ?
        ORDER BY created_at ASC
      `)
      .all(range.startUtc, range.endUtc);

    const paymentRows = db
      .prepare(`
        SELECT created_at, verified_at, payment_status, amount_paise
        FROM payments
        WHERE created_at >= ? AND created_at < ?
        ORDER BY created_at ASC
      `)
      .all(range.startUtc, range.endUtc);

    const dayMap = new Map();
    const ensureDay = (day) => {
      if (!dayMap.has(day)) {
        dayMap.set(day, {
          date: day,
          bookings: 0,
          confirmedBookings: 0,
          ticketsSold: 0,
          paidTickets: 0,
          freeTickets: 0,
          grossRevenueInr: 0,
          successPayments: 0,
          failedPayments: 0,
        });
      }
      return dayMap.get(day);
    };

    for (const b of bookingRows) {
      const entry = ensureDay(toIstDayKey(b.created_at));
      entry.bookings += 1;
      if (["CONFIRMED", "PARTIALLY_REFUNDED"].includes(b.booking_status)) {
        entry.confirmedBookings += 1;
        entry.ticketsSold += b.total_attendees;
        entry.paidTickets += b.paid_tickets;
        entry.freeTickets += b.complimentary_tickets;
      }
    }

    for (const p of paymentRows) {
      const entry = ensureDay(toIstDayKey(p.verified_at || p.created_at));
      if (["SUCCESS", "PARTIALLY_REFUNDED", "REFUNDED"].includes(p.payment_status)) {
        entry.successPayments += 1;
        entry.grossRevenueInr += Math.round(p.amount_paise / 100);
      } else if (["FAILED", "CANCELLED", "USER_DROPPED"].includes(p.payment_status)) {
        entry.failedPayments += 1;
      }
    }

    const recentTransactions = db
      .prepare(`
        SELECT p.id, p.txn_ref, p.cashfree_order_id, p.cashfree_payment_id, p.amount_paise,
               p.payment_status, p.payment_method, p.verified_at, p.created_at,
               b.booking_ref, b.customer_name, b.mobile
        FROM payments p
        JOIN event_bookings b ON b.id = p.booking_id
        ORDER BY p.created_at DESC
        LIMIT 8
      `)
      .all();

    const recentRefunds = db
      .prepare(`
        SELECT r.id, r.refund_ref, r.refund_doc_number, r.amount_paise, r.status,
               r.refund_type, r.reason, r.created_at, r.verified_at,
               b.booking_ref, b.customer_name
        FROM refunds r
        JOIN event_bookings b ON b.id = r.booking_id
        ORDER BY r.created_at DESC
        LIMIT 6
      `)
      .all();

    return res.json({
      timezone: "Asia/Kolkata",
      periodLabel: range.label,
      bookings: {
        total: bookingStats.total || 0,
        confirmed: bookingStats.confirmed || 0,
        pending: bookingStats.pending || 0,
        failed: bookingStats.failed || 0,
        cancelled: bookingStats.cancelled || 0,
      },
      attendees: {
        total: bookingStats.attendees || 0,
        paidTickets: bookingStats.paid_tickets || 0,
        complimentaryTickets: bookingStats.free_tickets || 0,
        remainingInventory,
      },
      revenue: {
        grossCollectedPaise: revStats.gross_paise || 0,
        refundsPaise: refundTotalPaise || 0,
        netCollectedPaise: (revStats.gross_paise || 0) - (refundTotalPaise || 0),
        pendingPaise: revStats.pending_paise || 0,
        failedPaise: revStats.failed_paise || 0,
        failedAttempts: revStats.failed_attempts || 0,
      },
      transactions: {
        successfulTodayCount: paymentsToday.cnt || 0,
        successfulTodayPaise: paymentsToday.paise || 0,
        successfulWeekCount: paymentsWeek.cnt || 0,
        successfulWeekPaise: paymentsWeek.paise || 0,
      },
      series: Array.from(dayMap.values()).sort((a, b) => a.date.localeCompare(b.date)),
      recentTransactions,
      recentRefunds,
    });
  });

  // ==========================================================
  // 3. EVENT MANAGEMENT (CREATE, EDIT, PUBLISH, UNPUBLISH, ARCHIVE)
  // ==========================================================
  app.get("/api/admin/events", requireAdmin("events:read"), (_req, res) => {
    const rows = db.prepare("SELECT * FROM events ORDER BY is_archived ASC, event_date ASC").all();
    return res.json({
      events: rows.map((r) => ({
        ...formatEventPublic(db, r),
        isPublished: Boolean(r.is_published),
        isArchived: Boolean(r.is_archived),
        heroImage: r.hero_image || null,
      })),
    });
  });

  app.post("/api/admin/events", requireAdmin("events:write"), (req, res) => {
    const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";
    const rawSlug = typeof req.body?.slug === "string" ? req.body.slug.trim().toLowerCase() : "";
    const slug = rawSlug.replace(/[^a-z0-9-]+/g, "-").replace(/^-+|-+$/g, "");
    const tagline = typeof req.body?.tagline === "string" ? req.body.tagline.trim() : "";
    const description = typeof req.body?.description === "string" ? req.body.description.trim() : "";
    const eventDate = typeof req.body?.eventDate === "string" ? req.body.eventDate.trim() : "";
    const venue =
      typeof req.body?.venue === "string" && req.body.venue.trim()
        ? req.body.venue.trim()
        : "ASCENT Eco Resorts & Conventions, Rajahmundry";
    const ticketPriceInr = Number(req.body?.ticketPriceInr || 999);
    const buyCount = Number(req.body?.buyCount || 5);
    const freeCount = Number(req.body?.freeCount ?? 1);
    const maxPerBooking = Number(req.body?.maxPerBooking || 24);
    const totalCapacity =
      req.body?.totalCapacity === null || req.body?.totalCapacity === "" || req.body?.totalCapacity === undefined
        ? null
        : Number(req.body.totalCapacity);

    if (!name || !slug || !eventDate || !Number.isInteger(ticketPriceInr) || ticketPriceInr <= 0) {
      return res.status(400).json({
        error: "Valid event name, URL slug, date, and positive integer INR ticket price are required.",
      });
    }

    const exists = db.prepare("SELECT id FROM events WHERE slug = ?").get(slug);
    if (exists) {
      return res.status(409).json({ error: `An event with slug '${slug}' already exists.` });
    }

    const nowIso = new Date().toISOString();
    const inserted = db
      .prepare(`
        INSERT INTO events (
          slug, name, tagline, description, event_date, venue, status,
          ticket_price_inr, buy_count, free_count, total_capacity,
          max_per_booking, booking_enabled, is_published, is_archived,
          hero_image, sales_close_at, pending_expiry_minutes, config_json, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, 15, '{}', ?, ?)
      `)
      .run(
        slug,
        name,
        tagline || name,
        description || name,
        eventDate,
        venue,
        req.body?.status || "UPCOMING",
        ticketPriceInr,
        buyCount,
        freeCount,
        totalCapacity,
        maxPerBooking,
        req.body?.bookingEnabled === false ? 0 : 1,
        req.body?.isPublished === false ? 0 : 1,
        req.body?.heroImage || null,
        req.body?.salesCloseAt || null,
        nowIso,
        nowIso
      );

    const created = db.prepare("SELECT * FROM events WHERE id = ?").get(inserted.lastInsertRowid);
    recordAuditLog(db, {
      actorId: req.admin.id,
      actorEmail: req.admin.email,
      actorRole: req.admin.role,
      action: "EVENT_CREATED",
      resourceType: "event",
      resourceId: slug,
      after: { name, slug, ticketPriceInr, totalCapacity },
      correlationId: req.correlationId,
      ipAddress: getClientIp(req),
    });

    return res.status(201).json({
      event: {
        ...formatEventPublic(db, created),
        isPublished: Boolean(created.is_published),
        isArchived: Boolean(created.is_archived),
      },
    });
  });

  app.patch("/api/admin/events/:slug", requireAdmin("events:write"), (req, res) => {
    const ev = db.prepare("SELECT * FROM events WHERE slug = ?").get(req.params.slug);
    if (!ev) return res.status(404).json({ error: "Event not found." });

    const before = {
      name: ev.name,
      eventDate: ev.event_date,
      ticketPriceInr: ev.ticket_price_inr,
      totalCapacity: ev.total_capacity,
      maxPerBooking: ev.max_per_booking,
      bookingEnabled: Boolean(ev.booking_enabled),
      isPublished: Boolean(ev.is_published),
      isArchived: Boolean(ev.is_archived),
      status: ev.status,
    };

    const name = typeof req.body?.name === "string" && req.body.name.trim() ? req.body.name.trim() : ev.name;
    const tagline = typeof req.body?.tagline === "string" ? req.body.tagline.trim() : ev.tagline;
    const description =
      typeof req.body?.description === "string" ? req.body.description.trim() : ev.description;
    const eventDate =
      typeof req.body?.eventDate === "string" && req.body.eventDate.trim()
        ? req.body.eventDate.trim()
        : ev.event_date;
    const venue = typeof req.body?.venue === "string" && req.body.venue.trim() ? req.body.venue.trim() : ev.venue;
    const heroImage = req.body?.heroImage !== undefined ? req.body.heroImage || null : ev.hero_image;

    const ticketPriceInr =
      req.body?.ticketPriceInr !== undefined ? Number(req.body.ticketPriceInr) : ev.ticket_price_inr;
    if (!Number.isInteger(ticketPriceInr) || ticketPriceInr <= 0) {
      return res.status(400).json({ error: "Ticket price must be a positive integer in INR." });
    }
    const buyCount = req.body?.buyCount !== undefined ? Number(req.body.buyCount) : ev.buy_count;
    const freeCount = req.body?.freeCount !== undefined ? Number(req.body.freeCount) : ev.free_count;
    const totalCapacity =
      req.body?.totalCapacity === null || req.body?.totalCapacity === ""
        ? null
        : req.body?.totalCapacity !== undefined
        ? Number(req.body.totalCapacity)
        : ev.total_capacity;
    if (totalCapacity !== null && (!Number.isInteger(totalCapacity) || totalCapacity < 0)) {
      return res.status(400).json({ error: "Total capacity must be a non-negative integer or blank." });
    }
    const maxPerBooking =
      req.body?.maxPerBooking !== undefined ? Number(req.body.maxPerBooking) : ev.max_per_booking;
    if (!Number.isInteger(maxPerBooking) || maxPerBooking < 1 || maxPerBooking > 100) {
      return res.status(400).json({ error: "Max per booking must be between 1 and 100." });
    }
    const bookingEnabled =
      req.body?.bookingEnabled !== undefined ? (req.body.bookingEnabled ? 1 : 0) : ev.booking_enabled;
    const isPublished =
      req.body?.isPublished !== undefined ? (req.body.isPublished ? 1 : 0) : ev.is_published;
    const isArchived =
      req.body?.isArchived !== undefined ? (req.body.isArchived ? 1 : 0) : ev.is_archived;
    const salesCloseAt =
      req.body?.salesCloseAt !== undefined ? req.body.salesCloseAt || null : ev.sales_close_at;
    const status =
      typeof req.body?.status === "string" &&
      ["UPCOMING", "LIVE", "SOLD_OUT", "CLOSED", "COMPLETED"].includes(req.body.status)
        ? req.body.status
        : ev.status;

    const nowIso = new Date().toISOString();
    // Updating event price/date NEVER rewrites existing booking snapshots or receipts!
    db.prepare(`
      UPDATE events
      SET name = ?, tagline = ?, description = ?, event_date = ?, venue = ?, hero_image = ?,
          ticket_price_inr = ?, buy_count = ?, free_count = ?, total_capacity = ?,
          max_per_booking = ?, booking_enabled = ?, is_published = ?, is_archived = ?,
          sales_close_at = ?, status = ?, updated_at = ?
      WHERE id = ?
    `).run(
      name,
      tagline,
      description,
      eventDate,
      venue,
      heroImage,
      ticketPriceInr,
      buyCount,
      freeCount,
      totalCapacity,
      maxPerBooking,
      bookingEnabled,
      isPublished,
      isArchived,
      salesCloseAt,
      status,
      nowIso,
      ev.id
    );

    const updated = db.prepare("SELECT * FROM events WHERE id = ?").get(ev.id);
    recordAuditLog(db, {
      actorId: req.admin.id,
      actorEmail: req.admin.email,
      actorRole: req.admin.role,
      action: "EVENT_UPDATED",
      resourceType: "event",
      resourceId: ev.slug,
      before,
      after: {
        name,
        eventDate,
        ticketPriceInr,
        totalCapacity,
        maxPerBooking,
        bookingEnabled: Boolean(bookingEnabled),
        isPublished: Boolean(isPublished),
        isArchived: Boolean(isArchived),
        status,
      },
      correlationId: req.correlationId,
      ipAddress: getClientIp(req),
    });

    return res.json({
      event: {
        ...formatEventPublic(db, updated),
        isPublished: Boolean(updated.is_published),
        isArchived: Boolean(updated.is_archived),
        heroImage: updated.hero_image || null,
      },
    });
  });

  // ==========================================================
  // 4. COMPLETE WEBSITE & EVENT CMS (DRAFT -> PREVIEW -> PUBLISH)
  // ==========================================================
  app.get("/api/cms/public/:scope", (req, res) => {
    const scope = String(req.params.scope || "");
    const rows = db
      .prepare(`
        SELECT section_key, title, sort_order, is_enabled, published_json, published_at
        FROM cms_sections
        WHERE scope = ? AND is_enabled = 1
        ORDER BY sort_order ASC, id ASC
      `)
      .all(scope);

    const sections = {};
    const orderedKeys = [];
    for (const r of rows) {
      orderedKeys.push(r.section_key);
      sections[r.section_key] = JSON.parse(r.published_json || "{}");
    }

    res.setHeader("Cache-Control", "no-store");
    return res.json({ scope, orderedKeys, sections });
  });

  app.get("/api/admin/cms/preview/:scope", requireAdmin("cms:read"), (req, res) => {
    const scope = String(req.params.scope || "");
    const rows = db
      .prepare(`
        SELECT section_key, title, sort_order, is_enabled, draft_json, updated_at
        FROM cms_sections
        WHERE scope = ? AND is_enabled = 1
        ORDER BY sort_order ASC, id ASC
      `)
      .all(scope);

    const sections = {};
    const orderedKeys = [];
    for (const r of rows) {
      orderedKeys.push(r.section_key);
      sections[r.section_key] = JSON.parse(r.draft_json || "{}");
    }

    return res.json({ scope, preview: true, orderedKeys, sections });
  });

  app.get("/api/admin/cms/sections", requireAdmin("cms:read"), (req, res) => {
    const scope = typeof req.query.scope === "string" && req.query.scope.trim() ? req.query.scope.trim() : null;
    const rows = scope
      ? db
          .prepare("SELECT * FROM cms_sections WHERE scope = ? ORDER BY sort_order ASC, id ASC")
          .all(scope)
      : db.prepare("SELECT * FROM cms_sections ORDER BY scope ASC, sort_order ASC, id ASC").all();

    return res.json({
      sections: rows.map((r) => ({
        id: r.id,
        scope: r.scope,
        sectionKey: r.section_key,
        title: r.title,
        description: r.description,
        sortOrder: r.sort_order,
        isEnabled: Boolean(r.is_enabled),
        draft: JSON.parse(r.draft_json || "{}"),
        published: JSON.parse(r.published_json || "{}"),
        hasUnpublishedChanges: Boolean(r.has_unpublished_changes),
        draftUpdatedBy: r.draft_updated_by,
        publishedBy: r.published_by,
        publishedAt: r.published_at,
        updatedAt: r.updated_at,
      })),
      inventory: WEBSITE_CONTENT_INVENTORY,
    });
  });

  app.patch("/api/admin/cms/sections/:id/draft", requireAdmin("cms:write"), (req, res) => {
    const sec = db.prepare("SELECT * FROM cms_sections WHERE id = ?").get(Number(req.params.id));
    if (!sec) return res.status(404).json({ error: "CMS section not found." });

    const nextDraft = req.body?.draft !== undefined ? req.body.draft : JSON.parse(sec.draft_json || "{}");
    if (typeof nextDraft !== "object" || nextDraft === null) {
      return res.status(400).json({ error: "Draft content must be a JSON object." });
    }
    const isEnabled =
      req.body?.isEnabled !== undefined ? (req.body.isEnabled ? 1 : 0) : sec.is_enabled;
    const sortOrder =
      req.body?.sortOrder !== undefined ? Number(req.body.sortOrder) : sec.sort_order;
    const nowIso = new Date().toISOString();
    const serialized = JSON.stringify(nextDraft);
    const hasDiff = serialized !== sec.published_json ? 1 : 0;

    db.prepare(`
      UPDATE cms_sections
      SET draft_json = ?, is_enabled = ?, sort_order = ?, has_unpublished_changes = ?,
          draft_updated_by = ?, updated_at = ?
      WHERE id = ?
    `).run(serialized, isEnabled, sortOrder, hasDiff, req.admin.email, nowIso, sec.id);

    recordAuditLog(db, {
      actorId: req.admin.id,
      actorEmail: req.admin.email,
      actorRole: req.admin.role,
      action: "CMS_DRAFT_SAVED",
      resourceType: "cms_section",
      resourceId: `${sec.scope}:${sec.section_key}`,
      after: { isEnabled: Boolean(isEnabled), sortOrder, hasUnpublishedChanges: Boolean(hasDiff) },
      correlationId: req.correlationId,
      ipAddress: getClientIp(req),
    });

    const updated = db.prepare("SELECT * FROM cms_sections WHERE id = ?").get(sec.id);
    return res.json({
      section: {
        id: updated.id,
        scope: updated.scope,
        sectionKey: updated.section_key,
        title: updated.title,
        sortOrder: updated.sort_order,
        isEnabled: Boolean(updated.is_enabled),
        draft: JSON.parse(updated.draft_json),
        published: JSON.parse(updated.published_json),
        hasUnpublishedChanges: Boolean(updated.has_unpublished_changes),
        publishedAt: updated.published_at,
        updatedAt: updated.updated_at,
      },
    });
  });

  app.post("/api/admin/cms/sections/:id/publish", requireAdmin("cms:publish"), async (req, res) => {
    const sec = db.prepare("SELECT * FROM cms_sections WHERE id = ?").get(Number(req.params.id));
    if (!sec) return res.status(404).json({ error: "CMS section not found." });

    const nowIso = new Date().toISOString();
    const beforePub = JSON.parse(sec.published_json || "{}");
    const nextPub = JSON.parse(sec.draft_json || "{}");

    db.prepare(`
      UPDATE cms_sections
      SET published_json = draft_json, has_unpublished_changes = 0,
          published_by = ?, published_at = ?, updated_at = ?
      WHERE id = ?
    `).run(req.admin.email, nowIso, nowIso, sec.id);

    recordAuditLog(db, {
      actorId: req.admin.id,
      actorEmail: req.admin.email,
      actorRole: req.admin.role,
      action: "CMS_SECTION_PUBLISHED",
      resourceType: "cms_section",
      resourceId: `${sec.scope}:${sec.section_key}`,
      before: beforePub,
      after: nextPub,
      correlationId: req.correlationId,
      ipAddress: getClientIp(req),
    });

    const updated = db.prepare("SELECT * FROM cms_sections WHERE id = ?").get(sec.id);
    await broadcastPublicUpdate("cms_updated", {
      scope: updated.scope,
      sectionKey: updated.section_key,
      publishedAt: updated.published_at,
    });
    return res.json({
      section: {
        id: updated.id,
        scope: updated.scope,
        sectionKey: updated.section_key,
        title: updated.title,
        draft: JSON.parse(updated.draft_json),
        published: JSON.parse(updated.published_json),
        hasUnpublishedChanges: false,
        publishedBy: updated.published_by,
        publishedAt: updated.published_at,
      },
    });
  });

  app.post("/api/admin/cms/sections/:id/discard", requireAdmin("cms:write"), (req, res) => {
    const sec = db.prepare("SELECT * FROM cms_sections WHERE id = ?").get(Number(req.params.id));
    if (!sec) return res.status(404).json({ error: "CMS section not found." });

    const nowIso = new Date().toISOString();
    db.prepare(`
      UPDATE cms_sections
      SET draft_json = published_json, has_unpublished_changes = 0, updated_at = ?
      WHERE id = ?
    `).run(nowIso, sec.id);

    return res.json({ ok: true });
  });

  // ==========================================================
  // 5. COMPLETE BOOKING MANAGEMENT (SEARCH, FILTER, TIMELINE, NOTES)
  // ==========================================================
  app.get("/api/admin/bookings", requireAdmin("bookings:read"), (req, res) => {
    releaseExpiredPendingBookings(db);
    const page = Math.max(1, Number(req.query.page || 1));
    const pageSize = Math.min(100, Math.max(5, Number(req.query.pageSize || 20)));
    const offset = (page - 1) * pageSize;

    const q = typeof req.query.q === "string" ? req.query.q.trim() : "";
    const status = typeof req.query.status === "string" ? req.query.status.trim().toUpperCase() : "";
    const eventSlug = typeof req.query.eventSlug === "string" ? req.query.eventSlug.trim() : "";
    const range = resolveIstDateRange({
      preset: String(req.query.preset || "all"),
      from: String(req.query.from || ""),
      to: String(req.query.to || ""),
    });

    const where = ["b.created_at >= ?", "b.created_at < ?"];
    const params = [range.startUtc, range.endUtc];

    if (status && status !== "ALL") {
      where.push("b.booking_status = ?");
      params.push(status);
    }
    if (eventSlug && eventSlug !== "ALL") {
      where.push("e.slug = ?");
      params.push(eventSlug);
    }
    if (q) {
      where.push(`(
        CAST(b.id AS TEXT) = ?
        OR b.booking_ref LIKE ?
        OR b.customer_name LIKE ?
        OR b.mobile LIKE ?
        OR b.email LIKE ?
        OR EXISTS (SELECT 1 FROM payments px WHERE px.booking_id = b.id AND px.cashfree_order_id LIKE ?)
      )`);
      const like = `%${q}%`;
      params.push(q, like, like, like, like, like);
    }

    const whereSql = where.join(" AND ");
    const total = db
      .prepare(`
        SELECT COUNT(*) AS cnt
        FROM event_bookings b
        JOIN events e ON e.id = b.event_id
        WHERE ${whereSql}
      `)
      .get(...params).cnt;

    const rows = db
      .prepare(`
        SELECT b.*,
               COALESCE(b.event_name_snapshot, e.name) AS event_name,
               e.slug AS event_slug,
               p.cashfree_order_id, p.cashfree_payment_id, p.payment_status,
               p.payment_method, p.verified_at,
               (SELECT receipt_number FROM receipts r WHERE r.booking_id = b.id AND r.status = 'ISSUED' ORDER BY r.id DESC LIMIT 1) AS receipt_number
        FROM event_bookings b
        JOIN events e ON e.id = b.event_id
        LEFT JOIN payments p ON p.id = (
          SELECT id FROM payments WHERE booking_id = b.id ORDER BY id DESC LIMIT 1
        )
        WHERE ${whereSql}
        ORDER BY b.created_at DESC
        LIMIT ? OFFSET ?
      `)
      .all(...params, pageSize, offset);

    return res.json({
      page,
      pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
      bookings: rows,
    });
  });

  app.get("/api/admin/bookings/:bookingRef", requireAdmin("bookings:read"), (req, res) => {
    releaseExpiredPendingBookings(db);
    const booking = db
      .prepare(`
        SELECT b.*,
               COALESCE(b.event_name_snapshot, e.name) AS event_name,
               COALESCE(b.event_date_snapshot, e.event_date) AS event_date,
               e.slug AS event_slug, e.venue
        FROM event_bookings b
        JOIN events e ON e.id = b.event_id
        WHERE b.booking_ref = ? OR CAST(b.id AS TEXT) = ?
      `)
      .get(req.params.bookingRef, req.params.bookingRef);

    if (!booking) return res.status(404).json({ error: "Booking not found." });

    const payments = db
      .prepare("SELECT * FROM payments WHERE booking_id = ? ORDER BY created_at ASC, id ASC")
      .all(booking.id);
    const receipts = db
      .prepare("SELECT * FROM receipts WHERE booking_id = ? ORDER BY issued_at ASC, id ASC")
      .all(booking.id);
    const refunds = db
      .prepare("SELECT * FROM refunds WHERE booking_id = ? ORDER BY created_at ASC, id ASC")
      .all(booking.id);
    const notes = db
      .prepare("SELECT * FROM booking_notes WHERE booking_id = ? ORDER BY created_at DESC")
      .all(booking.id);
    const timeline = db
      .prepare("SELECT * FROM booking_timeline_events WHERE booking_id = ? ORDER BY created_at ASC, id ASC")
      .all(booking.id);

    const refundableBalancePaise = Math.max(
      0,
      (booking.amount_paid_paise || 0) - (booking.refunded_amount_paise || 0)
    );

    return res.json({
      booking: {
        ...booking,
        refundableBalancePaise,
      },
      payments: payments.map((p) => ({
        ...p,
        gatewayResponse: JSON.parse(p.gateway_response_json || "{}"),
      })),
      receipts: receipts.map((r) => ({
        ...r,
        snapshot: JSON.parse(r.snapshot_json || "{}"),
      })),
      refunds,
      notes,
      timeline: timeline.map((t) => ({
        ...t,
        metadata: JSON.parse(t.metadata_json || "{}"),
      })),
    });
  });

  app.post("/api/admin/bookings/:bookingRef/notes", requireAdmin("bookings:notes"), (req, res) => {
    const booking = db
      .prepare("SELECT id, booking_ref FROM event_bookings WHERE booking_ref = ?")
      .get(req.params.bookingRef);
    if (!booking) return res.status(404).json({ error: "Booking not found." });

    const note = typeof req.body?.note === "string" ? req.body.note.trim() : "";
    if (!note || note.length > 1000) {
      return res.status(400).json({ error: "Note must be between 1 and 1000 characters." });
    }
    const nowIso = new Date().toISOString();
    const adminId = req.admin.id || db.prepare("SELECT id FROM admin_users LIMIT 1").get()?.id;
    if (!adminId) return res.status(400).json({ error: "No admin user record linked to session." });

    db.prepare(`
      INSERT INTO booking_notes (booking_id, admin_user_id, admin_name, note, created_at)
      VALUES (?, ?, ?, ?, ?)
    `).run(booking.id, adminId, req.admin.name, note, nowIso);

    appendBookingTimeline(db, {
      bookingId: booking.id,
      eventType: "ADMIN_NOTE_ADDED",
      actorType: "ADMIN",
      actorLabel: req.admin.email,
      summary: `Internal note added by ${req.admin.name}`,
      metadata: { notePreview: note.slice(0, 120) },
      createdAt: nowIso,
    });

    recordAuditLog(db, {
      actorId: req.admin.id,
      actorEmail: req.admin.email,
      actorRole: req.admin.role,
      action: "BOOKING_NOTE_ADDED",
      resourceType: "booking",
      resourceId: booking.booking_ref,
      correlationId: req.correlationId,
      ipAddress: getClientIp(req),
    });

    return res.status(201).json({ ok: true });
  });

  app.post(
    "/api/admin/bookings/:bookingRef/resend-confirmation",
    requireAdmin("bookings:resend"),
    async (req, res) => {
      const booking = db
        .prepare("SELECT * FROM event_bookings WHERE booking_ref = ?")
        .get(req.params.bookingRef);
      if (!booking) return res.status(404).json({ error: "Booking not found." });
      if (!["CONFIRMED", "PARTIALLY_REFUNDED"].includes(booking.booking_status)) {
        return res.status(409).json({
          error: "Confirmation can only be resent for server-verified confirmed bookings.",
        });
      }

      const smtpConfigured = isSmtpConfigured();
      let mailResult = { sent: false, status: "smtp_not_configured" };
      if (smtpConfigured) {
        const receipt = db
          .prepare("SELECT * FROM receipts WHERE booking_id = ? AND status = 'ISSUED' ORDER BY id DESC LIMIT 1")
          .get(booking.id);
        mailResult = await sendBookingConfirmationEmail({ booking, receipt });
      }
      const nextStatus = mailResult.sent ? "resent_sent" : mailResult.status;
      const nowIso = new Date().toISOString();

      db.prepare("UPDATE event_bookings SET notification_status = ?, updated_at = ? WHERE id = ?").run(
        nextStatus,
        nowIso,
        booking.id
      );

      appendBookingTimeline(db, {
        bookingId: booking.id,
        eventType: "EMAIL_NOTIFICATION_TRIGGERED",
        actorType: "ADMIN",
        actorLabel: req.admin.email,
        summary: mailResult.sent
          ? `Confirmation email & PDF receipt sent to ${booking.email}`
          : smtpConfigured
          ? `Email delivery failed for ${booking.email}: ${mailResult.error || "SMTP error"}`
          : `Resend requested for ${booking.email} (SMTP password not configured yet)`,
        createdAt: nowIso,
      });

      recordAuditLog(db, {
        actorId: req.admin.id,
        actorEmail: req.admin.email,
        actorRole: req.admin.role,
        action: "BOOKING_CONFIRMATION_RESEND",
        resourceType: "booking",
        resourceId: booking.booking_ref,
        after: { email: booking.email, notificationStatus: nextStatus },
        correlationId: req.correlationId,
        ipAddress: getClientIp(req),
      });

      return res.json({
        ok: true,
        smtpConfigured,
        sent: mailResult.sent,
        notificationStatus: nextStatus,
        message: mailResult.sent
          ? `Confirmation email and PDF receipt sent to ${booking.email}.`
          : smtpConfigured
          ? `Email send failed: ${mailResult.error || "Check Gmail App Password in SMTP_PASS."}`
          : "SMTP password (Google App Password) is not configured yet. Add SMTP_PASS to server/.env and Vercel env vars.",
      });
    }
  );

  app.post("/api/admin/bookings/:bookingRef/cancel", requireAdmin("bookings:cancel"), (req, res) => {
    const booking = db
      .prepare("SELECT * FROM event_bookings WHERE booking_ref = ?")
      .get(req.params.bookingRef);
    if (!booking) return res.status(404).json({ error: "Booking not found." });

    const reason = typeof req.body?.reason === "string" ? req.body.reason.trim() : "";
    if (reason.length < 4) {
      return res.status(400).json({ error: "Cancellation reason (minimum 4 characters) is required." });
    }
    if (booking.booking_status === "CANCELLED" || booking.booking_status === "REFUNDED") {
      return res.status(409).json({ error: `Booking is already ${booking.booking_status}.` });
    }
    if (booking.booking_status === "CONFIRMED" && booking.amount_paid_paise > booking.refunded_amount_paise) {
      return res.status(409).json({
        error:
          "This booking has verified collected payment. Initiate and verify a Cashfree refund instead of cancelling without refund reconciliation.",
      });
    }

    const nowIso = new Date().toISOString();
    const prevStatus = booking.booking_status;
    db.prepare(`
      UPDATE event_bookings
      SET booking_status = 'CANCELLED', cancelled_reason = ?, cancelled_at = ?, updated_at = ?
      WHERE id = ?
    `).run(reason, nowIso, nowIso, booking.id);

    appendBookingTimeline(db, {
      bookingId: booking.id,
      eventType: "BOOKING_CANCELLED_BY_ADMIN",
      actorType: "ADMIN",
      actorLabel: req.admin.email,
      summary: `Booking cancelled (${reason})`,
      createdAt: nowIso,
    });

    recordAuditLog(db, {
      actorId: req.admin.id,
      actorEmail: req.admin.email,
      actorRole: req.admin.role,
      action: "BOOKING_CANCELLED",
      resourceType: "booking",
      resourceId: booking.booking_ref,
      before: { bookingStatus: prevStatus },
      after: { bookingStatus: "CANCELLED", reason },
      correlationId: req.correlationId,
      ipAddress: getClientIp(req),
    });

    return res.json({ ok: true, bookingStatus: "CANCELLED" });
  });

  // ==========================================================
  // 6. COMPLETE TRANSACTION LEDGER
  // ==========================================================
  app.get("/api/admin/transactions", requireAdmin("transactions:read"), (req, res) => {
    const page = Math.max(1, Number(req.query.page || 1));
    const pageSize = Math.min(100, Math.max(5, Number(req.query.pageSize || 20)));
    const offset = (page - 1) * pageSize;

    const q = typeof req.query.q === "string" ? req.query.q.trim() : "";
    const status = typeof req.query.status === "string" ? req.query.status.trim().toUpperCase() : "";
    const range = resolveIstDateRange({
      preset: String(req.query.preset || "all"),
      from: String(req.query.from || ""),
      to: String(req.query.to || ""),
    });

    const where = ["p.created_at >= ?", "p.created_at < ?"];
    const params = [range.startUtc, range.endUtc];

    if (status && status !== "ALL") {
      where.push("p.payment_status = ?");
      params.push(status);
    }
    if (q) {
      where.push(`(
        p.txn_ref LIKE ? OR p.cashfree_order_id LIKE ? OR p.cashfree_payment_id LIKE ?
        OR b.booking_ref LIKE ? OR b.customer_name LIKE ? OR b.mobile LIKE ?
      )`);
      const like = `%${q}%`;
      params.push(like, like, like, like, like, like);
    }

    const whereSql = where.join(" AND ");
    const total = db
      .prepare(`
        SELECT COUNT(*) AS cnt
        FROM payments p
        JOIN event_bookings b ON b.id = p.booking_id
        WHERE ${whereSql}
      `)
      .get(...params).cnt;

    const rows = db
      .prepare(`
        SELECT p.*, b.booking_ref, b.customer_name, b.mobile, b.email, b.booking_status,
               (SELECT receipt_number FROM receipts r WHERE r.payment_id = p.id AND r.status = 'ISSUED' ORDER BY r.id DESC LIMIT 1) AS receipt_number
        FROM payments p
        JOIN event_bookings b ON b.id = p.booking_id
        WHERE ${whereSql}
        ORDER BY p.created_at DESC, p.id DESC
        LIMIT ? OFFSET ?
      `)
      .all(...params, pageSize, offset);

    return res.json({
      page,
      pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
      transactions: rows,
    });
  });

  app.get("/api/admin/transactions/:id", requireAdmin("transactions:read"), (req, res) => {
    const idParam = req.params.id;
    const payment = db
      .prepare(`
        SELECT p.*, b.booking_ref, b.customer_name, b.mobile, b.email, b.booking_status,
               b.total_attendees, b.paid_tickets, b.complimentary_tickets, b.total_payable
        FROM payments p
        JOIN event_bookings b ON b.id = p.booking_id
        WHERE CAST(p.id AS TEXT) = ? OR p.txn_ref = ? OR p.cashfree_order_id = ?
      `)
      .get(idParam, idParam, idParam);

    if (!payment) return res.status(404).json({ error: "Transaction not found." });

    const webhooks = db
      .prepare("SELECT * FROM payment_events WHERE cashfree_order_id = ? ORDER BY received_at ASC")
      .all(payment.cashfree_order_id);
    const refunds = db
      .prepare("SELECT * FROM refunds WHERE payment_id = ? ORDER BY created_at ASC")
      .all(payment.id);
    const receipt = db
      .prepare("SELECT * FROM receipts WHERE payment_id = ? ORDER BY id DESC LIMIT 1")
      .get(payment.id);
    const timeline = db
      .prepare(`
        SELECT * FROM booking_timeline_events
        WHERE booking_id = ? AND (payment_id IS NULL OR payment_id = ?)
        ORDER BY created_at ASC, id ASC
      `)
      .all(payment.booking_id, payment.id);

    return res.json({
      transaction: {
        ...payment,
        gatewayResponse: JSON.parse(payment.gateway_response_json || "{}"),
      },
      webhooks,
      refunds,
      receipt: receipt
        ? { ...receipt, snapshot: JSON.parse(receipt.snapshot_json || "{}") }
        : null,
      timeline: timeline.map((t) => ({
        ...t,
        metadata: JSON.parse(t.metadata_json || "{}"),
      })),
    });
  });

  // ==========================================================
  // 7. IMMUTABLE RECEIPTS & PDF GENERATION
  // ==========================================================
  app.get("/api/admin/receipts", requireAdmin("receipts:read"), (req, res) => {
    const page = Math.max(1, Number(req.query.page || 1));
    const pageSize = Math.min(100, Math.max(5, Number(req.query.pageSize || 20)));
    const offset = (page - 1) * pageSize;
    const q = typeof req.query.q === "string" ? req.query.q.trim() : "";

    const where = ["1=1"];
    const params = [];
    if (q) {
      where.push("(r.receipt_number LIKE ? OR b.booking_ref LIKE ? OR b.customer_name LIKE ? OR b.mobile LIKE ?)");
      const like = `%${q}%`;
      params.push(like, like, like, like);
    }

    const whereSql = where.join(" AND ");
    const total = db
      .prepare(`
        SELECT COUNT(*) AS cnt
        FROM receipts r
        JOIN event_bookings b ON b.id = r.booking_id
        WHERE ${whereSql}
      `)
      .get(...params).cnt;

    const rows = db
      .prepare(`
        SELECT r.*, b.booking_ref, b.customer_name, b.mobile, b.email,
               p.cashfree_order_id, p.cashfree_payment_id, p.payment_method
        FROM receipts r
        JOIN event_bookings b ON b.id = r.booking_id
        JOIN payments p ON p.id = r.payment_id
        WHERE ${whereSql}
        ORDER BY r.issued_at DESC, r.id DESC
        LIMIT ? OFFSET ?
      `)
      .all(...params, pageSize, offset);

    return res.json({
      page,
      pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
      receipts: rows,
    });
  });

  app.get("/api/admin/receipts/:receiptNumber/pdf", requireAdmin("receipts:read"), async (req, res) => {
    const receipt = db
      .prepare("SELECT * FROM receipts WHERE receipt_number = ?")
      .get(req.params.receiptNumber);
    if (!receipt) return res.status(404).json({ error: "Receipt not found." });

    const pdfBuf = await generateReceiptPdfBuffer(receipt);
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${receipt.receipt_number}.pdf"`
    );
    return res.send(pdfBuf);
  });

  // Documented replacement receipt (never silently overwrites an issued receipt!)
  app.post("/api/admin/receipts/:receiptNumber/replace", requireAdmin("receipts:correct"), (req, res) => {
    const orig = db
      .prepare("SELECT * FROM receipts WHERE receipt_number = ?")
      .get(req.params.receiptNumber);
    if (!orig) return res.status(404).json({ error: "Original receipt not found." });
    if (orig.status !== "ISSUED") {
      return res.status(409).json({ error: `Receipt is already ${orig.status}.` });
    }
    const reason = typeof req.body?.reason === "string" ? req.body.reason.trim() : "";
    if (reason.length < 5) {
      return res.status(400).json({ error: "Documented correction reason (min 5 chars) is required." });
    }

    const receiptCfg = getSiteSetting(db, "receipt_config");
    const business = getSiteSetting(db, "business_profile");
    const nowIso = new Date().toISOString();
    const origSnap = JSON.parse(orig.snapshot_json);

    let newReceipt;
    db.exec("BEGIN IMMEDIATE");
    try {
      const nextNum = getNextSequenceNumber(db, receiptCfg.receiptPrefix || "ASC-RCP");
      const newSnap = {
        ...origSnap,
        receiptNumber: nextNum,
        receiptType: "REPLACEMENT_RECEIPT",
        replacesReceiptNumber: orig.receipt_number,
        correctionReason: reason,
        issuedAtUtc: nowIso,
        business: {
          ...origSnap.business,
          legalName: business.legalName,
          address: business.address,
          gstin: business.gstin || null,
        },
      };

      db.prepare("UPDATE receipts SET status = 'SUPERSEDED' WHERE id = ?").run(orig.id);
      const inserted = db
        .prepare(`
          INSERT INTO receipts (
            receipt_number, booking_id, payment_id, receipt_type, status,
            replaces_receipt_id, correction_reason, amount_paise, currency,
            snapshot_json, issued_by, issued_at
          ) VALUES (?, ?, ?, 'REPLACEMENT_RECEIPT', 'ISSUED', ?, ?, ?, 'INR', ?, ?, ?)
        `)
        .run(
          nextNum,
          orig.booking_id,
          orig.payment_id,
          orig.id,
          reason,
          orig.amount_paise,
          JSON.stringify(newSnap),
          req.admin.email,
          nowIso
        );

      newReceipt = db.prepare("SELECT * FROM receipts WHERE id = ?").get(inserted.lastInsertRowid);
      appendBookingTimeline(db, {
        bookingId: orig.booking_id,
        paymentId: orig.payment_id,
        eventType: "RECEIPT_REPLACED",
        actorType: "ADMIN",
        actorLabel: req.admin.email,
        summary: `Replacement receipt ${nextNum} issued superseding ${orig.receipt_number} (${reason})`,
        createdAt: nowIso,
      });
      db.exec("COMMIT");
    } catch (err) {
      db.exec("ROLLBACK");
      throw err;
    }

    recordAuditLog(db, {
      actorId: req.admin.id,
      actorEmail: req.admin.email,
      actorRole: req.admin.role,
      action: "RECEIPT_REPLACED",
      resourceType: "receipt",
      resourceId: newReceipt.receipt_number,
      before: { receiptNumber: orig.receipt_number, status: "ISSUED" },
      after: { receiptNumber: newReceipt.receipt_number, replaces: orig.receipt_number, reason },
      correlationId: req.correlationId,
      ipAddress: getClientIp(req),
    });

    return res.status(201).json({ receipt: newReceipt });
  });

  // Public customer PDF receipt download (strictly for verified successful payments only!)
  app.get("/api/bookings/:bookingRef/receipt.pdf", async (req, res) => {
    const booking = db
      .prepare("SELECT id, booking_ref, booking_status FROM event_bookings WHERE booking_ref = ?")
      .get(req.params.bookingRef);
    if (!booking) return res.status(404).json({ error: "Booking not found." });
    if (!["CONFIRMED", "PARTIALLY_REFUNDED", "REFUNDED"].includes(booking.booking_status)) {
      return res.status(409).json({
        error: "Receipt is only available after server-side payment verification succeeds.",
      });
    }

    let receipt = db
      .prepare("SELECT * FROM receipts WHERE booking_id = ? AND status = 'ISSUED' ORDER BY id DESC LIMIT 1")
      .get(booking.id);

    if (!receipt) {
      const paid = db
        .prepare(
          "SELECT id FROM payments WHERE booking_id = ? AND payment_status IN ('SUCCESS', 'PARTIALLY_REFUNDED', 'REFUNDED') ORDER BY id DESC LIMIT 1"
        )
        .get(booking.id);
      if (!paid) return res.status(409).json({ error: "No verified payment found for this booking." });
      receipt = issueImmutableReceipt(db, {
        bookingId: booking.id,
        paymentId: paid.id,
        issuedBy: "SYSTEM",
      }).receipt;
    }

    const pdfBuf = await generateReceiptPdfBuffer(receipt);
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${receipt.receipt_number}.pdf"`
    );
    return res.send(pdfBuf);
  });

  // ==========================================================
  // 8. CASHFREE REFUND LEDGER & VERIFICATION
  // ==========================================================
  app.get("/api/admin/refunds", requireAdmin("refunds:read"), (req, res) => {
    const page = Math.max(1, Number(req.query.page || 1));
    const pageSize = Math.min(100, Math.max(5, Number(req.query.pageSize || 20)));
    const offset = (page - 1) * pageSize;

    const total = db.prepare("SELECT COUNT(*) AS cnt FROM refunds").get().cnt;
    const rows = db
      .prepare(`
        SELECT r.*, b.booking_ref, b.customer_name, b.mobile,
               rec.receipt_number AS original_receipt_number
        FROM refunds r
        JOIN event_bookings b ON b.id = r.booking_id
        LEFT JOIN receipts rec ON rec.id = r.receipt_id
        ORDER BY r.created_at DESC, r.id DESC
        LIMIT ? OFFSET ?
      `)
      .all(pageSize, offset);

    return res.json({
      page,
      pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
      refunds: rows,
    });
  });

  app.post("/api/admin/refunds", requireAdmin("refunds:create"), async (req, res) => {
    try {
      const bookingRef = typeof req.body?.bookingRef === "string" ? req.body.bookingRef.trim() : "";
      const reason = typeof req.body?.reason === "string" ? req.body.reason.trim() : "";
      const amountInr = Number(req.body?.amountInr);

      if (!bookingRef || reason.length < 5) {
        return res.status(400).json({
          error: "Booking reference and a refund reason (minimum 5 characters) are required.",
        });
      }
      if (!Number.isFinite(amountInr) || amountInr <= 0) {
        return res.status(400).json({ error: "Refund amount must be greater than ₹0." });
      }
      const requestedPaise = Math.round(amountInr * 100);

      const booking = db
        .prepare("SELECT * FROM event_bookings WHERE booking_ref = ?")
        .get(bookingRef);
      if (!booking) return res.status(404).json({ error: "Booking not found." });

      const payment = db
        .prepare(
          "SELECT * FROM payments WHERE booking_id = ? AND payment_status IN ('SUCCESS', 'PARTIALLY_REFUNDED') ORDER BY id DESC LIMIT 1"
        )
        .get(booking.id);
      if (!payment) {
        return res.status(409).json({
          error: "No verified refundable payment found for this booking.",
        });
      }

      // Guard against duplicate in-flight refund & over-refunding using integer paise
      const existingRefunds = db
        .prepare("SELECT status, amount_paise FROM refunds WHERE payment_id = ?")
        .all(payment.id);
      const hasInFlight = existingRefunds.some((r) => ["INITIATED", "PENDING"].includes(r.status));
      if (hasInFlight) {
        return res.status(409).json({
          error: "A refund request is already pending verification for this payment. Verify it before creating another.",
        });
      }

      const alreadyRefundedPaise = existingRefunds
        .filter((r) => r.status === "SUCCESS")
        .reduce((s, r) => s + r.amount_paise, 0);
      const refundableBalancePaise = payment.amount_paise - alreadyRefundedPaise;

      if (requestedPaise > refundableBalancePaise) {
        return res.status(400).json({
          error: `Requested refund exceeds remaining refundable balance of ₹${(
            refundableBalancePaise / 100
          ).toFixed(2)}.`,
        });
      }

      const refundType = requestedPaise === payment.amount_paise ? "FULL" : "PARTIAL";
      const receiptCfg = getSiteSetting(db, "receipt_config");
      const refundDocNumber = getNextSequenceNumber(db, receiptCfg.refundPrefix || "ASC-RFN");
      const refundRef = `RFN-${Date.now().toString(36).toUpperCase()}-${crypto
        .randomBytes(2)
        .toString("hex")
        .toUpperCase()}`;
      const cashfreeRefundId = `CF_${refundRef}`;

      const linkedReceipt = db
        .prepare("SELECT id FROM receipts WHERE payment_id = ? AND status = 'ISSUED' ORDER BY id DESC LIMIT 1")
        .get(payment.id);

      // Submit refund to Cashfree PG 2025-01-01 from backend
      const cfRes = await createCashfreeRefund({
        orderId: payment.cashfree_order_id,
        refundId: cashfreeRefundId,
        refundAmountPaise: requestedPaise,
        refundNote: reason,
      });

      // Do NOT mark SUCCESS merely because refund API accepted the request — record PENDING/INITIATED until verified!
      const initialStatus = cfRes.refundStatus === "FAILED" ? "FAILED" : "PENDING";
      const nowIso = new Date().toISOString();

      const inserted = db
        .prepare(`
          INSERT INTO refunds (
            refund_ref, refund_doc_number, booking_id, payment_id, receipt_id,
            cashfree_order_id, cashfree_refund_id, cf_refund_id,
            amount_paise, currency, refund_type, status, reason,
            initiated_by_id, initiated_by_email, gateway_status, gateway_response_json,
            created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'INR', ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `)
        .run(
          refundRef,
          refundDocNumber,
          booking.id,
          payment.id,
          linkedReceipt?.id || null,
          payment.cashfree_order_id,
          cfRes.refundId,
          cfRes.cfRefundId,
          requestedPaise,
          refundType,
          initialStatus,
          reason,
          req.admin.id,
          req.admin.email,
          cfRes.refundStatus,
          JSON.stringify(cfRes.raw),
          nowIso,
          nowIso
        );

      appendBookingTimeline(db, {
        bookingId: booking.id,
        paymentId: payment.id,
        eventType: "REFUND_INITIATED",
        actorType: "ADMIN",
        actorLabel: req.admin.email,
        summary: `${refundType} refund ${refundDocNumber} of ₹${(requestedPaise / 100).toFixed(2)} initiated via Cashfree (awaiting gateway verification)`,
        metadata: { refundRef, cashfreeRefundId: cfRes.refundId, reason },
        createdAt: nowIso,
      });

      recordAuditLog(db, {
        actorId: req.admin.id,
        actorEmail: req.admin.email,
        actorRole: req.admin.role,
        action: "REFUND_INITIATED",
        resourceType: "refund",
        resourceId: refundRef,
        after: {
          bookingRef: booking.booking_ref,
          amountPaise: requestedPaise,
          refundType,
          status: initialStatus,
          reason,
        },
        correlationId: req.correlationId,
        ipAddress: getClientIp(req),
      });

      const refundRow = db.prepare("SELECT * FROM refunds WHERE id = ?").get(inserted.lastInsertRowid);
      return res.status(201).json({ refund: refundRow });
    } catch (err) {
      return res.status(err.statusCode || 502).json({ error: err.message || "Refund initiation failed." });
    }
  });

  app.post("/api/admin/refunds/:refundRef/verify", requireAdmin("refunds:read"), async (req, res) => {
    try {
      const refund = db
        .prepare("SELECT * FROM refunds WHERE refund_ref = ? OR cashfree_refund_id = ?")
        .get(req.params.refundRef, req.params.refundRef);
      if (!refund) return res.status(404).json({ error: "Refund record not found." });

      const cfRefund = await fetchCashfreeRefund({
        orderId: refund.cashfree_order_id,
        refundId: refund.cashfree_refund_id,
      });
      const mappedStatus = mapCashfreeRefundStatus(cfRefund.refundStatus);
      const nowIso = new Date().toISOString();

      db.exec("BEGIN IMMEDIATE");
      try {
        db.prepare(`
          UPDATE refunds
          SET status = ?, cf_refund_id = COALESCE(?, cf_refund_id),
              gateway_status = ?, gateway_response_json = ?,
              verified_at = CASE WHEN ? = 'SUCCESS' THEN COALESCE(verified_at, ?) ELSE verified_at END,
              updated_at = ?
          WHERE id = ?
        `).run(
          mappedStatus,
          cfRefund.cfRefundId,
          cfRefund.refundStatus,
          JSON.stringify(cfRefund.raw),
          mappedStatus,
          nowIso,
          nowIso,
          refund.id
        );

        if (mappedStatus === "SUCCESS") {
          const payment = db.prepare("SELECT * FROM payments WHERE id = ?").get(refund.payment_id);
          const totalRefundedPaise = db
            .prepare("SELECT COALESCE(SUM(amount_paise), 0) AS s FROM refunds WHERE payment_id = ? AND status = 'SUCCESS'")
            .get(refund.payment_id).s;

          const isFull = totalRefundedPaise >= payment.amount_paise;
          const nextPayStatus = isFull ? "REFUNDED" : "PARTIALLY_REFUNDED";
          const nextBookingStatus = isFull ? "REFUNDED" : "PARTIALLY_REFUNDED";

          db.prepare("UPDATE payments SET payment_status = ?, updated_at = ? WHERE id = ?").run(
            nextPayStatus,
            nowIso,
            payment.id
          );
          db.prepare(`
            UPDATE event_bookings
            SET booking_status = ?, refunded_amount_paise = ?, updated_at = ?
            WHERE id = ?
          `).run(nextBookingStatus, totalRefundedPaise, nowIso, refund.booking_id);

          if (refund.status !== "SUCCESS") {
            appendBookingTimeline(db, {
              bookingId: refund.booking_id,
              paymentId: refund.payment_id,
              eventType: "REFUND_VERIFIED_SUCCESS",
              actorType: "GATEWAY",
              actorLabel: "Cashfree",
              summary: `Refund ${refund.refund_doc_number} verified as SUCCESS (₹${(
                refund.amount_paise / 100
              ).toFixed(2)})`,
              createdAt: nowIso,
            });
          }
        }
        db.exec("COMMIT");
      } catch (txErr) {
        db.exec("ROLLBACK");
        throw txErr;
      }

      recordAuditLog(db, {
        actorId: req.admin.id,
        actorEmail: req.admin.email,
        actorRole: req.admin.role,
        action: "REFUND_VERIFIED",
        resourceType: "refund",
        resourceId: refund.refund_ref,
        before: { status: refund.status },
        after: { status: mappedStatus, gatewayStatus: cfRefund.refundStatus },
        correlationId: req.correlationId,
        ipAddress: getClientIp(req),
      });

      const updated = db.prepare("SELECT * FROM refunds WHERE id = ?").get(refund.id);
      return res.json({ refund: updated });
    } catch (err) {
      return res.status(err.statusCode || 502).json({ error: err.message || "Refund verification failed." });
    }
  });

  app.get("/api/admin/refunds/:refundRef/pdf", requireAdmin("refunds:read"), async (req, res) => {
    const refund = db
      .prepare("SELECT * FROM refunds WHERE refund_ref = ?")
      .get(req.params.refundRef);
    if (!refund) return res.status(404).json({ error: "Refund record not found." });

    const booking = db.prepare("SELECT * FROM event_bookings WHERE id = ?").get(refund.booking_id);
    const receipt = refund.receipt_id
      ? db.prepare("SELECT * FROM receipts WHERE id = ?").get(refund.receipt_id)
      : null;
    const business = getSiteSetting(db, "business_profile");

    const pdfBuf = await generateRefundPdfBuffer({ refund, booking, receipt, business });
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${refund.refund_doc_number}.pdf"`
    );
    return res.send(pdfBuf);
  });

  // ==========================================================
  // 9. PAYMENT RECONCILIATION ENGINE
  // ==========================================================
  app.get("/api/admin/reconciliation", requireAdmin("reconciliation:read"), (_req, res) => {
    const runs = db
      .prepare("SELECT * FROM reconciliation_runs ORDER BY started_at DESC LIMIT 20")
      .all();
    const latestRun = runs[0] || null;
    const items = latestRun
      ? db
          .prepare(`
            SELECT ri.*, b.booking_ref, b.customer_name
            FROM reconciliation_items ri
            LEFT JOIN event_bookings b ON b.id = ri.booking_id
            WHERE ri.run_id = ?
            ORDER BY CASE WHEN ri.category = 'MATCHED' THEN 1 ELSE 0 END, ri.id DESC
          `)
          .all(latestRun.id)
      : [];

    return res.json({ runs, latestRun, items });
  });

  app.post("/api/admin/reconciliation/run", requireAdmin("reconciliation:run"), async (req, res) => {
    const runRef = `REC-${Date.now().toString(36).toUpperCase()}`;
    const startedAt = new Date().toISOString();

    const insertedRun = db
      .prepare(`
        INSERT INTO reconciliation_runs (run_ref, triggered_by_id, triggered_by_email, started_at)
        VALUES (?, ?, ?, ?)
      `)
      .run(runRef, req.admin.id, req.admin.email, startedAt);
    const runId = Number(insertedRun.lastInsertRowid);

    const payments = db
      .prepare("SELECT * FROM payments ORDER BY created_at DESC LIMIT 100")
      .all();

    let matched = 0;
    let discrepancies = 0;
    let pending = 0;
    let failed = 0;

    const insertItem = db.prepare(`
      INSERT INTO reconciliation_items (
        run_id, booking_id, payment_id, cashfree_order_id, internal_status, gateway_status,
        internal_amount_paise, gateway_amount_paise, category, resolution_status, details_json, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    for (const p of payments) {
      try {
        const cf = await fetchCashfreeOrderAndPayments(p.cashfree_order_id);
        const mapped = mapCashfreeStatus(cf.order.order_status, cf.payments);
        const gwAmountPaise = Math.round(Number(cf.order.order_amount || 0) * 100);
        const gwRefunds = await fetchCashfreeOrderRefunds(p.cashfree_order_id);
        const internalRefunds = db.prepare("SELECT * FROM refunds WHERE payment_id = ?").all(p.id);

        let category = "MATCHED";
        let resolutionStatus = "NOT_REQUIRED";
        const notes = [];

        if (gwAmountPaise !== p.amount_paise) {
          category = "AMOUNT_MISMATCH";
          resolutionStatus = "OPEN";
          notes.push(`Internal ${p.amount_paise} paise vs Gateway ${gwAmountPaise} paise`);
        } else if (mapped.paymentStatus === "SUCCESS" && !["SUCCESS", "PARTIALLY_REFUNDED", "REFUNDED"].includes(p.payment_status)) {
          category = "MISSING_INTERNAL";
          resolutionStatus = "OPEN";
          notes.push("Gateway reports SUCCESS but internal ledger is not marked successful");
        } else if (["SUCCESS", "PARTIALLY_REFUNDED", "REFUNDED"].includes(p.payment_status) && mapped.paymentStatus !== "SUCCESS") {
          category = "GATEWAY_DISCREPANCY";
          resolutionStatus = "OPEN";
          notes.push(`Internal ${p.payment_status} vs Gateway ${mapped.paymentStatus}`);
        } else if (gwRefunds.length !== internalRefunds.length) {
          category = "REFUND_DISCREPANCY";
          resolutionStatus = "OPEN";
          notes.push(`Internal refunds (${internalRefunds.length}) vs Gateway refunds (${gwRefunds.length})`);
        } else if (mapped.paymentStatus === "PENDING") {
          category = "PENDING_ORDER";
          resolutionStatus = "OPEN";
          pending += 1;
        } else if (["FAILED", "CANCELLED", "USER_DROPPED"].includes(mapped.paymentStatus)) {
          category = "FAILED_ATTEMPT";
          resolutionStatus = "NOT_REQUIRED";
          failed += 1;
        } else {
          matched += 1;
        }

        if (["AMOUNT_MISMATCH", "MISSING_INTERNAL", "GATEWAY_DISCREPANCY", "REFUND_DISCREPANCY"].includes(category)) {
          discrepancies += 1;
        }

        insertItem.run(
          runId,
          p.booking_id,
          p.id,
          p.cashfree_order_id,
          p.payment_status,
          mapped.rawStatus,
          p.amount_paise,
          gwAmountPaise,
          category,
          resolutionStatus,
          JSON.stringify({ notes, gatewayRefundCount: gwRefunds.length }),
          new Date().toISOString()
        );
      } catch (err) {
        discrepancies += 1;
        insertItem.run(
          runId,
          p.booking_id,
          p.id,
          p.cashfree_order_id,
          p.payment_status,
          "GATEWAY_LOOKUP_ERROR",
          p.amount_paise,
          null,
          "GATEWAY_DISCREPANCY",
          "OPEN",
          JSON.stringify({ error: err.message }),
          new Date().toISOString()
        );
      }
    }

    const completedAt = new Date().toISOString();
    db.prepare(`
      UPDATE reconciliation_runs
      SET total_checked = ?, matched_count = ?, discrepancy_count = ?,
          pending_count = ?, failed_count = ?, completed_at = ?
      WHERE id = ?
    `).run(payments.length, matched, discrepancies, pending, failed, completedAt, runId);

    recordAuditLog(db, {
      actorId: req.admin.id,
      actorEmail: req.admin.email,
      actorRole: req.admin.role,
      action: "RECONCILIATION_RUN",
      resourceType: "reconciliation",
      resourceId: runRef,
      after: { totalChecked: payments.length, matched, discrepancies, pending, failed },
      correlationId: req.correlationId,
      ipAddress: getClientIp(req),
    });

    const run = db.prepare("SELECT * FROM reconciliation_runs WHERE id = ?").get(runId);
    const items = db
      .prepare(`
        SELECT ri.*, b.booking_ref, b.customer_name
        FROM reconciliation_items ri
        LEFT JOIN event_bookings b ON b.id = ri.booking_id
        WHERE ri.run_id = ?
      `)
      .all(runId);

    return res.status(201).json({ run, items });
  });

  app.patch("/api/admin/reconciliation/items/:id", requireAdmin("reconciliation:run"), (req, res) => {
    const item = db.prepare("SELECT * FROM reconciliation_items WHERE id = ?").get(Number(req.params.id));
    if (!item) return res.status(404).json({ error: "Reconciliation item not found." });

    const resolutionStatus = String(req.body?.resolutionStatus || "").toUpperCase();
    if (!["OPEN", "INVESTIGATING", "RESOLVED"].includes(resolutionStatus)) {
      return res.status(400).json({ error: "Invalid resolution status." });
    }
    const note = typeof req.body?.note === "string" ? req.body.note.trim() : "";
    const nowIso = new Date().toISOString();

    db.prepare(`
      UPDATE reconciliation_items
      SET resolution_status = ?, resolution_note = ?, resolved_by_email = ?, resolved_at = ?
      WHERE id = ?
    `).run(resolutionStatus, note, req.admin.email, nowIso, item.id);

    recordAuditLog(db, {
      actorId: req.admin.id,
      actorEmail: req.admin.email,
      actorRole: req.admin.role,
      action: "RECONCILIATION_ITEM_UPDATED",
      resourceType: "reconciliation_item",
      resourceId: item.id,
      before: { resolutionStatus: item.resolution_status },
      after: { resolutionStatus, note },
      correlationId: req.correlationId,
      ipAddress: getClientIp(req),
    });

    return res.json({ ok: true });
  });

  // ==========================================================
  // 10. CUSTOMERS & ATTENDEES
  // ==========================================================
  app.get("/api/admin/customers", requireAdmin("customers:read"), (req, res) => {
    const q = typeof req.query.q === "string" ? req.query.q.trim() : "";
    const page = Math.max(1, Number(req.query.page || 1));
    const pageSize = Math.min(100, Math.max(5, Number(req.query.pageSize || 20)));
    const offset = (page - 1) * pageSize;

    const where = q ? "WHERE customer_name LIKE ? OR mobile LIKE ? OR email LIKE ?" : "";
    const params = q ? [`%${q}%`, `%${q}%`, `%${q}%`] : [];

    const total = db
      .prepare(`SELECT COUNT(DISTINCT mobile) AS cnt FROM event_bookings ${where}`)
      .get(...params).cnt;

    const rows = db
      .prepare(`
        SELECT
          mobile,
          MAX(customer_name) AS customer_name,
          MAX(email) AS email,
          COUNT(*) AS total_bookings,
          COALESCE(SUM(CASE WHEN booking_status IN ('CONFIRMED', 'PARTIALLY_REFUNDED') THEN total_attendees ELSE 0 END), 0) AS total_attendees,
          COALESCE(SUM(amount_paid_paise), 0) AS total_paid_paise,
          COALESCE(SUM(refunded_amount_paise), 0) AS total_refunded_paise,
          MAX(created_at) AS last_booking_at
        FROM event_bookings
        ${where}
        GROUP BY mobile
        ORDER BY last_booking_at DESC
        LIMIT ? OFFSET ?
      `)
      .all(...params, pageSize, offset);

    return res.json({
      page,
      pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
      customers: rows,
    });
  });

  app.get("/api/admin/customers/:mobile", requireAdmin("customers:read"), (req, res) => {
    const bookings = db
      .prepare(`
        SELECT b.*, COALESCE(b.event_name_snapshot, e.name) AS event_name
        FROM event_bookings b
        JOIN events e ON e.id = b.event_id
        WHERE b.mobile = ?
        ORDER BY b.created_at DESC
      `)
      .all(req.params.mobile);
    return res.json({ mobile: req.params.mobile, bookings });
  });

  app.get("/api/admin/attendees", requireAdmin("attendees:read"), (req, res) => {
    const q = typeof req.query.q === "string" ? req.query.q.trim() : "";
    const page = Math.max(1, Number(req.query.page || 1));
    const pageSize = Math.min(100, Math.max(5, Number(req.query.pageSize || 25)));
    const offset = (page - 1) * pageSize;

    const where = ["b.booking_status IN ('CONFIRMED', 'PARTIALLY_REFUNDED')"];
    const params = [];
    if (q) {
      where.push("(b.booking_ref LIKE ? OR b.customer_name LIKE ? OR b.mobile LIKE ?)");
      const like = `%${q}%`;
      params.push(like, like, like);
    }

    const whereSql = where.join(" AND ");
    const totals = db
      .prepare(`
        SELECT COUNT(*) AS booking_count,
               COALESCE(SUM(total_attendees), 0) AS total_attendees,
               COALESCE(SUM(paid_tickets), 0) AS paid_tickets,
               COALESCE(SUM(complimentary_tickets), 0) AS complimentary_tickets
        FROM event_bookings b
        WHERE ${whereSql}
      `)
      .get(...params);

    const rows = db
      .prepare(`
        SELECT b.id, b.booking_ref, b.customer_name, b.mobile, b.email,
               b.total_attendees, b.paid_tickets, b.complimentary_tickets,
               b.booking_status, b.created_at,
               COALESCE(b.event_name_snapshot, e.name) AS event_name
        FROM event_bookings b
        JOIN events e ON e.id = b.event_id
        WHERE ${whereSql}
        ORDER BY b.created_at DESC
        LIMIT ? OFFSET ?
      `)
      .all(...params, pageSize, offset);

    return res.json({
      page,
      pageSize,
      total: totals.booking_count,
      totalPages: Math.max(1, Math.ceil(totals.booking_count / pageSize)),
      totals,
      attendees: rows,
    });
  });

  // ==========================================================
  // 11. REPORTS & EXPORTS (CSV, EXCEL .XLSX, PDF)
  // ==========================================================
  app.get("/api/admin/reports", requireAdmin("reports:read"), (req, res) => {
    const report = buildReportData(db, {
      type: String(req.query.type || "revenue"),
      preset: String(req.query.preset || "30d"),
      from: String(req.query.from || ""),
      to: String(req.query.to || ""),
      eventId: req.query.eventId ? Number(req.query.eventId) : null,
    });
    return res.json({ timezone: "Asia/Kolkata", report });
  });

  app.get("/api/admin/reports/export", requireAdmin("reports:financial_export"), async (req, res) => {
    const type = String(req.query.type || "revenue");
    const format = String(req.query.format || "csv").toLowerCase();
    const report = buildReportData(db, {
      type,
      preset: String(req.query.preset || "30d"),
      from: String(req.query.from || ""),
      to: String(req.query.to || ""),
      eventId: req.query.eventId ? Number(req.query.eventId) : null,
    });

    recordAuditLog(db, {
      actorId: req.admin.id,
      actorEmail: req.admin.email,
      actorRole: req.admin.role,
      action: "REPORT_EXPORTED",
      resourceType: "report",
      resourceId: `${type}.${format}`,
      after: { period: report.periodLabel, rowCount: report.rows.length },
      correlationId: req.correlationId,
      ipAddress: getClientIp(req),
    });

    const filenameBase = `ascent-${type}-report`;
    if (format === "xlsx" || format === "excel") {
      const buf = await serializeReportExcelBuffer(report);
      res.setHeader(
        "Content-Type",
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
      );
      res.setHeader("Content-Disposition", `attachment; filename="${filenameBase}.xlsx"`);
      return res.send(buf);
    }
    if (format === "pdf") {
      const buf = await serializeReportPdfBuffer(report);
      res.setHeader("Content-Type", "application/pdf");
      res.setHeader("Content-Disposition", `attachment; filename="${filenameBase}.pdf"`);
      return res.send(buf);
    }

    const csv = serializeReportCsv(report);
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="${filenameBase}.csv"`);
    return res.send(csv);
  });

  // ==========================================================
  // 12. PAYMENT SETTINGS, USERS, AUDIT LOGS & GENERAL SETTINGS
  // ==========================================================
  app.get("/api/admin/payment-settings", requireAdmin("payment_settings:read"), async (req, res) => {
    const cfg = getCashfreeConfig();
    const doPing = req.query.ping === "1";
    const gatewayStatus = doPing
      ? await pingCashfreeGateway()
      : {
          reachable: Boolean(cfg.clientId && cfg.clientSecret),
          authenticated: Boolean(cfg.clientId && cfg.clientSecret),
          status: cfg.clientId && cfg.clientSecret ? "CONFIGURED" : "NOT_CONFIGURED",
          environment: cfg.env,
        };

    const lastVerified = db
      .prepare("SELECT MAX(verified_at) AS ts FROM payments WHERE verified_at IS NOT NULL")
      .get().ts;
    const lastWebhook = db
      .prepare("SELECT MAX(received_at) AS ts, COUNT(*) AS cnt FROM payment_events")
      .get();
    const lastRecon = db
      .prepare("SELECT MAX(completed_at) AS ts FROM reconciliation_runs")
      .get().ts;

    // Strictly NON-SECRET summary — NEVER returns client_id, client_secret, or webhook_secret!
    return res.json({
      environment: cfg.env,
      apiVersion: cfg.apiVersion,
      merchantConfigured: Boolean(cfg.clientId && cfg.clientSecret),
      webhookConfigured: Boolean(cfg.webhookSecret),
      webhookEndpointUrl: `${process.env.FRONTEND_ORIGIN || "https://ascentecoresorts.in"}/api/webhooks/cashfree`,
      gatewayStatus,
      lastVerifiedPaymentAt: lastVerified,
      lastWebhookReceivedAt: lastWebhook.ts,
      totalWebhooksLogged: lastWebhook.cnt || 0,
      lastReconciliationAt: lastRecon,
      secretStorageNote:
        "Cashfree API keys and webhook secrets are stored strictly in server deployment environment variables and are never exposed to browser clients.",
    });
  });

  app.get("/api/admin/users", requireAdmin("users:read"), (_req, res) => {
    const users = db
      .prepare(`
        SELECT id, email, name, role, is_active, failed_attempts, locked_until,
               last_login_at, created_at, updated_at
        FROM admin_users
        ORDER BY id ASC
      `)
      .all();
    return res.json({ users, roles: ADMIN_ROLES });
  });

  app.post("/api/admin/users", requireAdmin("users:write"), (req, res) => {
    const email = validateEmail(req.body?.email);
    const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";
    const role = String(req.body?.role || "").toUpperCase();
    const password = typeof req.body?.password === "string" ? req.body.password : "";

    if (!email || name.length < 2 || !ADMIN_ROLES.includes(role) || password.length < 8) {
      return res.status(400).json({
        error: "Valid email, name, allowed role, and password (minimum 8 chars) are required.",
      });
    }
    const exists = db.prepare("SELECT id FROM admin_users WHERE email = ?").get(email);
    if (exists) return res.status(409).json({ error: "An administrator with that email already exists." });

    const nowIso = new Date().toISOString();
    const passwordHash = hashPassword(password);
    const inserted = db
      .prepare(`
        INSERT INTO admin_users (email, name, role, password_hash, is_active, created_at, updated_at)
        VALUES (?, ?, ?, ?, 1, ?, ?)
      `)
      .run(email, name, role, passwordHash, nowIso, nowIso);

    recordAuditLog(db, {
      actorId: req.admin.id,
      actorEmail: req.admin.email,
      actorRole: req.admin.role,
      action: "ADMIN_USER_CREATED",
      resourceType: "admin_user",
      resourceId: inserted.lastInsertRowid,
      after: { email, name, role },
      correlationId: req.correlationId,
      ipAddress: getClientIp(req),
    });

    const user = db
      .prepare("SELECT id, email, name, role, is_active, created_at FROM admin_users WHERE id = ?")
      .get(inserted.lastInsertRowid);
    return res.status(201).json({ user });
  });

  app.patch("/api/admin/users/:id", requireAdmin("users:write"), (req, res) => {
    const target = db.prepare("SELECT * FROM admin_users WHERE id = ?").get(Number(req.params.id));
    if (!target) return res.status(404).json({ error: "Administrator account not found." });

    const role =
      req.body?.role !== undefined && ADMIN_ROLES.includes(String(req.body.role).toUpperCase())
        ? String(req.body.role).toUpperCase()
        : target.role;
    const isActive =
      req.body?.isActive !== undefined ? (req.body.isActive ? 1 : 0) : target.is_active;
    const unlock = Boolean(req.body?.unlock);
    const nowIso = new Date().toISOString();

    db.prepare(`
      UPDATE admin_users
      SET role = ?, is_active = ?,
          failed_attempts = CASE WHEN ? = 1 THEN 0 ELSE failed_attempts END,
          locked_until = CASE WHEN ? = 1 THEN NULL ELSE locked_until END,
          updated_at = ?
      WHERE id = ?
    `).run(role, isActive, unlock ? 1 : 0, unlock ? 1 : 0, nowIso, target.id);

    if (!isActive) {
      db.prepare("UPDATE admin_sessions SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL").run(
        nowIso,
        target.id
      );
    }

    recordAuditLog(db, {
      actorId: req.admin.id,
      actorEmail: req.admin.email,
      actorRole: req.admin.role,
      action: "ADMIN_USER_UPDATED",
      resourceType: "admin_user",
      resourceId: target.id,
      before: { role: target.role, isActive: Boolean(target.is_active) },
      after: { role, isActive: Boolean(isActive), unlock },
      correlationId: req.correlationId,
      ipAddress: getClientIp(req),
    });

    return res.json({ ok: true });
  });

  app.get("/api/admin/audit-logs", requireAdmin("audit:read"), (req, res) => {
    const page = Math.max(1, Number(req.query.page || 1));
    const pageSize = Math.min(100, Math.max(10, Number(req.query.pageSize || 30)));
    const offset = (page - 1) * pageSize;
    const action = typeof req.query.action === "string" ? req.query.action.trim() : "";

    const where = action ? "WHERE action LIKE ?" : "";
    const params = action ? [`%${action}%`] : [];
    const total = db.prepare(`SELECT COUNT(*) AS cnt FROM admin_audit_logs_v2 ${where}`).get(...params).cnt;
    const logs = db
      .prepare(`SELECT * FROM admin_audit_logs_v2 ${where} ORDER BY id DESC LIMIT ? OFFSET ?`)
      .all(...params, pageSize, offset);
    const logins = db
      .prepare("SELECT * FROM login_activity_logs ORDER BY id DESC LIMIT 25")
      .all();

    return res.json({
      page,
      pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
      logs,
      recentLogins: logins,
    });
  });

  app.get("/api/admin/settings", requireAdmin("settings:read"), (_req, res) => {
    return res.json({
      businessProfile: getSiteSetting(db, "business_profile"),
      receiptConfig: getSiteSetting(db, "receipt_config"),
      cancellationPolicy: getSiteSetting(db, "cancellation_policy"),
    });
  });

  app.patch("/api/admin/settings", requireAdmin("settings:write"), (req, res) => {
    const nowIso = new Date().toISOString();
    const updates = [
      ["business_profile", req.body?.businessProfile],
      ["receipt_config", req.body?.receiptConfig],
      ["cancellation_policy", req.body?.cancellationPolicy],
    ];
    for (const [key, val] of updates) {
      if (val && typeof val === "object") {
        const before = getSiteSetting(db, key);
        db.prepare(`
          INSERT INTO site_settings (setting_key, value_json, updated_by, updated_at)
          VALUES (?, ?, ?, ?)
          ON CONFLICT(setting_key) DO UPDATE SET value_json = excluded.value_json, updated_by = excluded.updated_by, updated_at = excluded.updated_at
        `).run(key, JSON.stringify(val), req.admin.email, nowIso);
        recordAuditLog(db, {
          actorId: req.admin.id,
          actorEmail: req.admin.email,
          actorRole: req.admin.role,
          action: "SETTINGS_UPDATED",
          resourceType: "site_setting",
          resourceId: key,
          before,
          after: val,
          correlationId: req.correlationId,
          ipAddress: getClientIp(req),
        });
      }
    }
    return res.json({
      businessProfile: getSiteSetting(db, "business_profile"),
      receiptConfig: getSiteSetting(db, "receipt_config"),
      cancellationPolicy: getSiteSetting(db, "cancellation_policy"),
    });
  });

  // ==========================================================
  // 13. REALTIME ADMIN STREAM & DYNAMIC TICKET PRICING MODULE
  // ==========================================================
  app.get("/api/admin/realtime/stream", requireAdmin("dashboard:view"), (req, res) => {
    registerAdminSseClient(req, res);
  });

  app.get("/api/admin/pricing/:slug", requireAdmin("pricing:read"), (req, res) => {
    const event = db.prepare("SELECT * FROM events WHERE slug = ?").get(req.params.slug);
    if (!event) return res.status(404).json({ error: "Event not found." });

    const active = getActivePricingConfig(db, event);
    const row = db
      .prepare("SELECT * FROM event_pricing_configs WHERE event_id = ?")
      .get(event.id);
    const history = db
      .prepare("SELECT * FROM event_pricing_history WHERE event_id = ? ORDER BY version DESC LIMIT 30")
      .all(event.id);

    const previewExamples = [1, 5, 6, 11, 12].map((qty) => {
      try {
        return calculateTicketPricing(qty, active);
      } catch {
        return null;
      }
    }).filter(Boolean);

    return res.json({
      eventSlug: event.slug,
      eventName: event.name,
      active,
      draft: row?.draft_json ? JSON.parse(row.draft_json) : null,
      scheduled: row?.scheduled_json ? JSON.parse(row.scheduled_json) : null,
      scheduledEffectiveAt: row?.scheduled_effective_at || null,
      updatedBy: row?.updated_by || null,
      publishedAt: row?.published_at || null,
      previewExamples,
      history: history.map((h) => ({
        id: h.id,
        version: h.version,
        action: h.action,
        previousConfig: h.previous_config_json ? JSON.parse(h.previous_config_json) : null,
        newConfig: JSON.parse(h.new_config_json),
        reason: h.reason,
        changedByEmail: h.changed_by_email,
        effectiveAt: h.effective_at,
        publishedAt: h.published_at,
      })),
      realtime: getFirebaseServerStatus(),
    });
  });

  app.patch("/api/admin/pricing/:slug/draft", requireAdmin("pricing:publish"), (req, res) => {
    const event = db.prepare("SELECT * FROM events WHERE slug = ?").get(req.params.slug);
    if (!event) return res.status(404).json({ error: "Event not found." });

    let draftCfg;
    try {
      draftCfg = validatePricingInput(req.body);
    } catch (err) {
      return res.status(400).json({ error: err.message });
    }
    draftCfg.status = "DRAFT";
    const nowIso = new Date().toISOString();

    db.prepare(`
      UPDATE event_pricing_configs
      SET draft_json = ?, updated_by = ?, updated_at = ?
      WHERE event_id = ?
    `).run(JSON.stringify(draftCfg), req.admin.email, nowIso, event.id);

    recordAuditLog(db, {
      actorId: req.admin.id,
      actorEmail: req.admin.email,
      actorRole: req.admin.role,
      action: "PRICING_DRAFT_SAVED",
      resourceType: "event_pricing",
      resourceId: event.slug,
      after: { unitPriceInr: draftCfg.unitPriceInr, groupOfferEnabled: draftCfg.groupOfferEnabled },
      correlationId: req.correlationId,
      ipAddress: getClientIp(req),
    });

    return res.json({ ok: true, draft: draftCfg });
  });

  app.post("/api/admin/pricing/:slug/publish", requireAdmin("pricing:publish"), async (req, res) => {
    const event = db.prepare("SELECT * FROM events WHERE slug = ?").get(req.params.slug);
    if (!event) return res.status(404).json({ error: "Event not found." });

    let nextCfg;
    try {
      nextCfg = validatePricingInput(req.body);
    } catch (err) {
      return res.status(400).json({ error: err.message });
    }
    const reason =
      typeof req.body?.reason === "string" && req.body.reason.trim().length >= 3
        ? req.body.reason.trim()
        : "Updated pricing published by administrator";

    const currentRow = db
      .prepare("SELECT * FROM event_pricing_configs WHERE event_id = ?")
      .get(event.id);
    const prevCfg = getActivePricingConfig(db, event);
    const nextVersion = (currentRow?.active_version || 1) + 1;
    const nowIso = new Date().toISOString();
    const finalStatus = nextCfg.status === "DISABLED" ? "DISABLED" : "ACTIVE";
    nextCfg.version = nextVersion;
    nextCfg.status = finalStatus;
    nextCfg.effectiveAt = nowIso;

    db.exec("BEGIN IMMEDIATE");
    try {
      db.prepare(`
        UPDATE event_pricing_configs
        SET active_version = ?, unit_price_paise = ?, group_offer_enabled = ?,
            group_buy_count = ?, group_free_count = ?, group_offer_description = ?,
            food_offer_enabled = ?, food_discount_percent = ?, food_offer_description = ?,
            min_per_booking = ?, max_per_booking = ?, max_inventory = ?,
            sales_open_at = ?, sales_close_at = ?, status = ?,
            effective_at = ?, draft_json = NULL, scheduled_json = NULL, scheduled_effective_at = NULL,
            updated_by = ?, published_at = ?, updated_at = ?
        WHERE event_id = ?
      `).run(
        nextVersion,
        nextCfg.unitPricePaise,
        nextCfg.groupOfferEnabled ? 1 : 0,
        nextCfg.groupBuyCount,
        nextCfg.groupFreeCount,
        nextCfg.groupOfferDescription,
        nextCfg.foodOfferEnabled ? 1 : 0,
        nextCfg.foodDiscountPercent,
        nextCfg.foodOfferDescription,
        nextCfg.minPerBooking,
        nextCfg.maxPerBooking,
        nextCfg.maxInventory,
        nextCfg.salesOpenAt,
        nextCfg.salesCloseAt,
        finalStatus,
        nowIso,
        req.admin.email,
        nowIso,
        nowIso,
        event.id
      );

      // Keep events row in sync for future bookings only — historical bookings/receipts keep their snapshot!
      db.prepare(`
        UPDATE events
        SET ticket_price_inr = ?, buy_count = ?, free_count = ?, max_per_booking = ?,
            total_capacity = ?, sales_close_at = ?,
            booking_enabled = CASE WHEN ? = 'DISABLED' THEN 0 ELSE booking_enabled END,
            updated_at = ?
        WHERE id = ?
      `).run(
        nextCfg.unitPriceInr,
        nextCfg.groupBuyCount,
        nextCfg.groupFreeCount,
        nextCfg.maxPerBooking,
        nextCfg.maxInventory,
        nextCfg.salesCloseAt,
        finalStatus,
        nowIso,
        event.id
      );

      db.prepare(`
        INSERT INTO event_pricing_history (
          event_id, version, action, previous_config_json, new_config_json,
          reason, changed_by_id, changed_by_email, effective_at, published_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        event.id,
        nextVersion,
        finalStatus === "DISABLED" ? "DISABLED" : "PUBLISHED",
        JSON.stringify(prevCfg),
        JSON.stringify(nextCfg),
        reason,
        req.admin.id,
        req.admin.email,
        nowIso,
        nowIso
      );

      db.exec("COMMIT");
    } catch (err) {
      db.exec("ROLLBACK");
      throw err;
    }

    recordAuditLog(db, {
      actorId: req.admin.id,
      actorEmail: req.admin.email,
      actorRole: req.admin.role,
      action: "PRICING_PUBLISHED",
      resourceType: "event_pricing",
      resourceId: `${event.slug}:v${nextVersion}`,
      before: { unitPriceInr: prevCfg.unitPriceInr, groupBuyCount: prevCfg.groupBuyCount, groupFreeCount: prevCfg.groupFreeCount },
      after: { unitPriceInr: nextCfg.unitPriceInr, groupBuyCount: nextCfg.groupBuyCount, groupFreeCount: nextCfg.groupFreeCount, reason },
      correlationId: req.correlationId,
      ipAddress: getClientIp(req),
    });

    await broadcastPublicUpdate("pricing_updated", {
      eventSlug: event.slug,
      version: nextVersion,
      pricing: nextCfg,
    });

    return res.json({ ok: true, active: nextCfg, version: nextVersion });
  });

  app.post("/api/admin/pricing/:slug/schedule", requireAdmin("pricing:publish"), (req, res) => {
    const event = db.prepare("SELECT * FROM events WHERE slug = ?").get(req.params.slug);
    if (!event) return res.status(404).json({ error: "Event not found." });

    const effectiveAt = typeof req.body?.effectiveAt === "string" ? req.body.effectiveAt.trim() : "";
    if (!effectiveAt || Number.isNaN(new Date(effectiveAt).getTime())) {
      return res.status(400).json({ error: "Please provide a valid future effective date/time." });
    }
    if (new Date(effectiveAt).getTime() <= Date.now()) {
      return res.status(400).json({ error: "Scheduled effective time must be in the future." });
    }

    let nextCfg;
    try {
      nextCfg = validatePricingInput(req.body);
    } catch (err) {
      return res.status(400).json({ error: err.message });
    }
    nextCfg.status = "SCHEDULED";
    nextCfg.effectiveAt = effectiveAt;
    const nowIso = new Date().toISOString();

    db.prepare(`
      UPDATE event_pricing_configs
      SET scheduled_json = ?, scheduled_effective_at = ?, updated_by = ?, updated_at = ?
      WHERE event_id = ?
    `).run(JSON.stringify(nextCfg), effectiveAt, req.admin.email, nowIso, event.id);

    recordAuditLog(db, {
      actorId: req.admin.id,
      actorEmail: req.admin.email,
      actorRole: req.admin.role,
      action: "PRICING_SCHEDULED",
      resourceType: "event_pricing",
      resourceId: event.slug,
      after: { unitPriceInr: nextCfg.unitPriceInr, effectiveAt },
      correlationId: req.correlationId,
      ipAddress: getClientIp(req),
    });

    return res.json({ ok: true, scheduled: nextCfg, scheduledEffectiveAt: effectiveAt });
  });

  app.post("/api/admin/pricing/:slug/rollback", requireAdmin("pricing:publish"), async (req, res) => {
    const event = db.prepare("SELECT * FROM events WHERE slug = ?").get(req.params.slug);
    if (!event) return res.status(404).json({ error: "Event not found." });

    const targetVersion = Number(req.body?.version);
    const histRow = db
      .prepare("SELECT * FROM event_pricing_history WHERE event_id = ? AND version = ?")
      .get(event.id, targetVersion);
    if (!histRow) {
      return res.status(404).json({ error: `Pricing version ${targetVersion} not found.` });
    }

    const reason =
      typeof req.body?.reason === "string" && req.body.reason.trim()
        ? req.body.reason.trim()
        : `Rolled back to version ${targetVersion}`;
    const prevCfg = getActivePricingConfig(db, event);
    const restoredCfg = JSON.parse(histRow.new_config_json);
    const currentRow = db
      .prepare("SELECT active_version FROM event_pricing_configs WHERE event_id = ?")
      .get(event.id);
    const nextVersion = (currentRow?.active_version || 1) + 1;
    const nowIso = new Date().toISOString();

    restoredCfg.version = nextVersion;
    restoredCfg.status = "ACTIVE";
    restoredCfg.effectiveAt = nowIso;

    db.exec("BEGIN IMMEDIATE");
    try {
      db.prepare(`
        UPDATE event_pricing_configs
        SET active_version = ?, unit_price_paise = ?, group_offer_enabled = ?,
            group_buy_count = ?, group_free_count = ?, group_offer_description = ?,
            food_offer_enabled = ?, food_discount_percent = ?, food_offer_description = ?,
            min_per_booking = ?, max_per_booking = ?, max_inventory = ?,
            sales_open_at = ?, sales_close_at = ?, status = 'ACTIVE',
            effective_at = ?, draft_json = NULL, updated_by = ?, published_at = ?, updated_at = ?
        WHERE event_id = ?
      `).run(
        nextVersion,
        restoredCfg.unitPricePaise,
        restoredCfg.groupOfferEnabled ? 1 : 0,
        restoredCfg.groupBuyCount,
        restoredCfg.groupFreeCount,
        restoredCfg.groupOfferDescription,
        restoredCfg.foodOfferEnabled ? 1 : 0,
        restoredCfg.foodDiscountPercent,
        restoredCfg.foodOfferDescription,
        restoredCfg.minPerBooking,
        restoredCfg.maxPerBooking,
        restoredCfg.maxInventory,
        restoredCfg.salesOpenAt,
        restoredCfg.salesCloseAt,
        nowIso,
        req.admin.email,
        nowIso,
        nowIso,
        event.id
      );

      db.prepare(`
        UPDATE events
        SET ticket_price_inr = ?, buy_count = ?, free_count = ?, max_per_booking = ?,
            total_capacity = ?, sales_close_at = ?, updated_at = ?
        WHERE id = ?
      `).run(
        restoredCfg.unitPriceInr,
        restoredCfg.groupBuyCount,
        restoredCfg.groupFreeCount,
        restoredCfg.maxPerBooking,
        restoredCfg.maxInventory,
        restoredCfg.salesCloseAt,
        nowIso,
        event.id
      );

      db.prepare(`
        INSERT INTO event_pricing_history (
          event_id, version, action, previous_config_json, new_config_json,
          reason, changed_by_id, changed_by_email, effective_at, published_at
        ) VALUES (?, ?, 'ROLLBACK', ?, ?, ?, ?, ?, ?, ?)
      `).run(
        event.id,
        nextVersion,
        JSON.stringify(prevCfg),
        JSON.stringify(restoredCfg),
        reason,
        req.admin.id,
        req.admin.email,
        nowIso,
        nowIso
      );
      db.exec("COMMIT");
    } catch (err) {
      db.exec("ROLLBACK");
      throw err;
    }

    await broadcastPublicUpdate("pricing_updated", {
      eventSlug: event.slug,
      version: nextVersion,
      pricing: restoredCfg,
    });

    broadcastAdminSignal("dashboard_updated", { reason: "pricing_rollback", version: nextVersion });

    return res.json({ ok: true, active: restoredCfg, version: nextVersion });
  });
}
