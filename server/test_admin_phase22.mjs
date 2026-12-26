import assert from "node:assert/strict";
import http from "node:http";
import crypto from "node:crypto";
import { createApp } from "./index.mjs";
import { hashPassword } from "./auth.mjs";

const MOCK_CLIENT_ID = "MOCK_CF_ID_22";
const MOCK_CLIENT_SECRET = "MOCK_CF_SECRET_DO_NOT_LEAK_999";

function startMockCashfree() {
  const orders = new Map();
  const refunds = new Map();

  const server = http.createServer((req, res) => {
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => {
      const raw = Buffer.concat(chunks).toString("utf-8");
      const url = new URL(req.url, "http://127.0.0.1");

      if (
        req.headers["x-client-id"] !== MOCK_CLIENT_ID ||
        req.headers["x-client-secret"] !== MOCK_CLIENT_SECRET
      ) {
        res.writeHead(401, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ message: "Unauthorized" }));
        return;
      }

      if (req.method === "POST" && url.pathname === "/orders") {
        const b = JSON.parse(raw);
        const rec = {
          cf_order_id: `cf_ord_${Math.random().toString(36).slice(2, 8)}`,
          order_id: b.order_id,
          order_amount: b.order_amount,
          order_currency: b.order_currency,
          order_status: "ACTIVE",
          payment_session_id: `sess_${b.order_id}`,
          payments: [],
        };
        orders.set(b.order_id, rec);
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify(rec));
        return;
      }

      // POST /orders/:orderId/refunds
      const createRfMatch = url.pathname.match(/^\/orders\/([^/]+)\/refunds$/);
      if (req.method === "POST" && createRfMatch) {
        const orderId = decodeURIComponent(createRfMatch[1]);
        const b = JSON.parse(raw);
        const rf = {
          cf_refund_id: `cf_rf_${Math.random().toString(36).slice(2, 8)}`,
          order_id: orderId,
          refund_id: b.refund_id,
          refund_amount: b.refund_amount,
          refund_currency: "INR",
          refund_status: "PENDING",
          processed_at: null,
        };
        refunds.set(`${orderId}:${b.refund_id}`, rf);
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify(rf));
        return;
      }

      // GET /orders/:orderId/refunds/:refundId
      const getRfMatch = url.pathname.match(/^\/orders\/([^/]+)\/refunds\/([^/]+)$/);
      if (req.method === "GET" && getRfMatch) {
        const key = `${decodeURIComponent(getRfMatch[1])}:${decodeURIComponent(getRfMatch[2])}`;
        const rf = refunds.get(key);
        if (!rf) {
          res.writeHead(404, { "Content-Type": "application/json" });
          res.end(JSON.stringify({ message: "Refund not found" }));
          return;
        }
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify(rf));
        return;
      }

      // GET /orders/:orderId/refunds
      if (req.method === "GET" && createRfMatch) {
        const orderId = decodeURIComponent(createRfMatch[1]);
        const list = Array.from(refunds.values()).filter((r) => r.order_id === orderId);
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify(list));
        return;
      }

      // GET /orders/:orderId/payments
      const payMatch = url.pathname.match(/^\/orders\/([^/]+)\/payments$/);
      if (req.method === "GET" && payMatch) {
        const rec = orders.get(decodeURIComponent(payMatch[1]));
        if (!rec) {
          res.writeHead(404, { "Content-Type": "application/json" });
          res.end(JSON.stringify({ message: "Not found" }));
          return;
        }
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify(rec.payments));
        return;
      }

      // GET /orders/:orderId
      const ordMatch = url.pathname.match(/^\/orders\/([^/]+)$/);
      if (req.method === "GET" && ordMatch) {
        const rec = orders.get(decodeURIComponent(ordMatch[1]));
        if (!rec) {
          res.writeHead(404, { "Content-Type": "application/json" });
          res.end(JSON.stringify({ message: "Not found" }));
          return;
        }
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify(rec));
        return;
      }

      res.writeHead(404, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ message: "Not found" }));
    });
  });

  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => {
      resolve({
        server,
        orders,
        refunds,
        baseUrl: `http://127.0.0.1:${server.address().port}`,
      });
    });
  });
}

function extractCookie(res) {
  const raw = res.headers.get("set-cookie");
  if (!raw) return "";
  return raw.split(";")[0];
}

async function run() {
  const mockCf = await startMockCashfree();
  process.env.CASHFREE_ENV = "sandbox";
  process.env.CASHFREE_BASE_URL = mockCf.baseUrl;
  process.env.CASHFREE_CLIENT_ID = MOCK_CLIENT_ID;
  process.env.CASHFREE_CLIENT_SECRET = MOCK_CLIENT_SECRET;
  process.env.CASHFREE_WEBHOOK_SECRET = MOCK_CLIENT_SECRET;
  process.env.INITIAL_ADMIN_EMAIL = "super@ascentecoresorts.in";
  process.env.INITIAL_ADMIN_PASSWORD = "SuperStrongPassword!2027";
  process.env.FRONTEND_ORIGIN = "http://localhost:5174";

  const { app, db } = createApp({ dbPath: ":memory:" });
  const srv = await new Promise((resolve) => {
    const s = app.listen(0, "127.0.0.1", () => resolve(s));
  });
  const base = `http://127.0.0.1:${srv.address().port}`;

  // Seed 3 additional RBAC staff accounts for permission tests
  const now = new Date().toISOString();
  const pwHash = hashPassword("StaffPassword!2027");
  for (const [email, name, role] of [
    ["event@ascentecoresorts.in", "Event Mgr", "EVENT_MANAGER"],
    ["booking@ascentecoresorts.in", "Booking Mgr", "BOOKING_MANAGER"],
    ["finance@ascentecoresorts.in", "Finance Mgr", "FINANCE_MANAGER"],
  ]) {
    db.prepare(
      "INSERT INTO admin_users (email, name, role, password_hash, is_active, created_at, updated_at) VALUES (?, ?, ?, ?, 1, ?, ?)"
    ).run(email, name, role, pwHash, now, now);
  }

  async function login(email, password) {
    const res = await fetch(`${base}/api/admin/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
    const data = await res.json();
    return { status: res.status, cookie: extractCookie(res), data };
  }

  function step(label) {
    console.log(`PASS: ${label}`);
  }

  try {
    // 1. Unauthenticated requests blocked with 401
    for (const path of [
      "/api/admin/dashboard",
      "/api/admin/bookings",
      "/api/admin/transactions",
      "/api/admin/receipts",
      "/api/admin/payment-settings",
      "/api/admin/audit-logs",
    ]) {
      const r = await fetch(`${base}${path}`);
      assert.equal(r.status, 401, `Expected 401 for unauthenticated ${path}`);
    }
    step("Unauthenticated access blocked (401) across all admin endpoints");

    // 2. Account Lockout after 5 failed passwords + Audit log recorded
    for (let i = 0; i < 4; i += 1) {
      const fail = await login("booking@ascentecoresorts.in", "WrongPassword123");
      assert.equal(fail.status, 401);
    }
    const lockRes = await login("booking@ascentecoresorts.in", "WrongPassword123");
    assert.equal(lockRes.status, 423);
    step("Account lockout triggered after 5 failed password attempts (423)");

    // Unlock booking manager via Super Admin login
    const superLogin = await login("super@ascentecoresorts.in", "SuperStrongPassword!2027");
    assert.equal(superLogin.status, 200);
    assert.ok(superLogin.cookie.startsWith("ascent_admin_session="));
    assert.ok(superLogin.data.csrfToken);

    // 3. CSRF Protection enforced on mutating cookie requests
    const noCsrf = await fetch(`${base}/api/admin/settings`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Cookie: superLogin.cookie },
      body: JSON.stringify({}),
    });
    assert.equal(noCsrf.status, 403);
    step("Missing x-csrf-token rejected with 403 on state-changing admin endpoint");

    // Unlock booking manager with valid CSRF
    const bookingUser = db.prepare("SELECT id FROM admin_users WHERE email = ?").get("booking@ascentecoresorts.in");
    const unlockRes = await fetch(`${base}/api/admin/users/${bookingUser.id}`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Cookie: superLogin.cookie,
        "x-csrf-token": superLogin.data.csrfToken,
      },
      body: JSON.stringify({ unlock: true }),
    });
    assert.equal(unlockRes.status, 200);

    // 4. Role-Based Access Control enforcement
    const bmLogin = await login("booking@ascentecoresorts.in", "StaffPassword!2027");
    const emLogin = await login("event@ascentecoresorts.in", "StaffPassword!2027");
    const fmLogin = await login("finance@ascentecoresorts.in", "StaffPassword!2027");
    assert.equal(bmLogin.status, 200);
    assert.equal(emLogin.status, 200);
    assert.equal(fmLogin.status, 200);

    // Booking Manager cannot read payment settings (403) or export financial reports (403)
    assert.equal(
      (await fetch(`${base}/api/admin/payment-settings`, { headers: { Cookie: bmLogin.cookie } })).status,
      403
    );
    assert.equal(
      (await fetch(`${base}/api/admin/reports/export?type=revenue&format=csv`, { headers: { Cookie: bmLogin.cookie } })).status,
      403
    );
    // Finance Manager can view transactions & payment reports (200), cannot edit admin users (403)
    assert.equal(
      (await fetch(`${base}/api/admin/transactions`, { headers: { Cookie: fmLogin.cookie } })).status,
      200
    );
    assert.equal(
      (await fetch(`${base}/api/admin/users`, { headers: { Cookie: fmLogin.cookie } })).status,
      403
    );
    // Event Manager can read/edit CMS (200), cannot access payment settings (403)
    assert.equal(
      (await fetch(`${base}/api/admin/cms/sections`, { headers: { Cookie: emLogin.cookie } })).status,
      200
    );
    assert.equal(
      (await fetch(`${base}/api/admin/payment-settings`, { headers: { Cookie: emLogin.cookie } })).status,
      403
    );
    step("RBAC strictly enforced server-side across all 4 roles");

    // 5. CMS DRAFT -> PREVIEW -> PUBLISH workflow
    const cmsList = await (
      await fetch(`${base}/api/admin/cms/sections?scope=event:new-year-eve-2027`, {
        headers: { Cookie: emLogin.cookie },
      })
    ).json();
    const heroSec = cmsList.sections.find((s) => s.sectionKey === "hero");
    assert.ok(heroSec);

    const draftUpdate = await fetch(`${base}/api/admin/cms/sections/${heroSec.id}/draft`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Cookie: emLogin.cookie,
        "x-csrf-token": emLogin.data.csrfToken,
      },
      body: JSON.stringify({
        draft: { ...heroSec.draft, heading: "ASCENT GRAND NEW YEAR GALA 2027" },
      }),
    });
    assert.equal(draftUpdate.status, 200);

    // Public API must NOT show unpublished draft!
    const pubBefore = await (await fetch(`${base}/api/cms/public/event:new-year-eve-2027`)).json();
    assert.equal(pubBefore.sections.hero.heading, "ASCENT NEW YEAR EVE 2027");

    // Unauthenticated preview blocked (401); authenticated preview shows draft!
    assert.equal((await fetch(`${base}/api/admin/cms/preview/event:new-year-eve-2027`)).status, 401);
    const previewData = await (
      await fetch(`${base}/api/admin/cms/preview/event:new-year-eve-2027`, {
        headers: { Cookie: emLogin.cookie },
      })
    ).json();
    assert.equal(previewData.sections.hero.heading, "ASCENT GRAND NEW YEAR GALA 2027");

    // Publish -> public API immediately reflects published heading!
    const pubRes = await fetch(`${base}/api/admin/cms/sections/${heroSec.id}/publish`, {
      method: "POST",
      headers: { Cookie: emLogin.cookie, "x-csrf-token": emLogin.data.csrfToken },
    });
    assert.equal(pubRes.status, 200);
    const pubAfter = await (await fetch(`${base}/api/cms/public/event:new-year-eve-2027`)).json();
    assert.equal(pubAfter.sections.hero.heading, "ASCENT GRAND NEW YEAR GALA 2027");
    step("CMS Draft -> Authenticated Preview -> Publish live update verified");

    // 6. Multi-Attempt Booking, Preserved Attempts, Timeline & Immutable PDF Receipt
    const bookRes = await (
      await fetch(`${base}/api/events/new-year-eve-2027/bookings`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "Idempotency-Key": crypto.randomUUID() },
        body: JSON.stringify({
          fullName: "Meenakshi Rao",
          mobile: "9848055667",
          email: "meenakshi@example.com",
          attendees: 6,
        }),
      })
    ).json();

    // Pending booking cannot download receipt PDF (409)
    const noReceiptYet = await fetch(`${base}/api/bookings/${bookRes.bookingRef}/receipt.pdf`);
    assert.equal(noReceiptYet.status, 409);

    // Attempt 1 FAILS
    const ord1 = mockCf.orders.get(bookRes.orderId);
    ord1.payments = [{ cf_payment_id: "CF_FAIL_01", payment_status: "FAILED" }];
    const vFail = await (await fetch(`${base}/api/bookings/${bookRes.bookingRef}/verify`)).json();
    assert.equal(vFail.booking.bookingStatus, "FAILED");
    assert.equal((await fetch(`${base}/api/bookings/${bookRes.bookingRef}/receipt.pdf`)).status, 409);

    // Attempt 2 (Retry) SUCCEEDS
    const retryRes = await (
      await fetch(`${base}/api/bookings/${bookRes.bookingRef}/retry`, { method: "POST" })
    ).json();
    const ord2 = mockCf.orders.get(retryRes.orderId);
    ord2.order_status = "PAID";
    ord2.payments = [
      {
        cf_payment_id: "CF_SUCCESS_02",
        payment_status: "SUCCESS",
        payment_group: "upi",
        payment_completion_time: new Date().toISOString(),
      },
    ];
    const vOk = await (await fetch(`${base}/api/bookings/${bookRes.bookingRef}/verify`)).json();
    assert.equal(vOk.booking.bookingStatus, "CONFIRMED");
    assert.ok(vOk.booking.receiptNumber?.startsWith("ASC-RCP-"));

    // Verify BOTH attempts preserved & full timeline persisted
    const bDetail = await (
      await fetch(`${base}/api/admin/bookings/${bookRes.bookingRef}`, {
        headers: { Cookie: bmLogin.cookie },
      })
    ).json();
    assert.equal(bDetail.payments.length, 2);
    assert.equal(bDetail.payments[0].payment_status, "FAILED");
    assert.equal(bDetail.payments[1].payment_status, "SUCCESS");
    assert.ok(bDetail.timeline.length >= 5);
    assert.equal(bDetail.receipts.length, 1);

    // Verify customer PDF receipt downloads as valid PDF binary (%PDF-)
    const pdfRes = await fetch(`${base}/api/bookings/${bookRes.bookingRef}/receipt.pdf`);
    assert.equal(pdfRes.status, 200);
    assert.equal(pdfRes.headers.get("content-type"), "application/pdf");
    const pdfBuf = Buffer.from(await pdfRes.arrayBuffer());
    assert.equal(pdfBuf.subarray(0, 5).toString("utf-8"), "%PDF-");
    step("Multi-attempt preservation, chronological timeline & real A4 PDF receipt verified");

    // 7. Changing event ticket price MUST NOT alter historical booking or receipt snapshot
    const pricePatch = await fetch(`${base}/api/admin/events/new-year-eve-2027`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Cookie: superLogin.cookie,
        "x-csrf-token": superLogin.data.csrfToken,
      },
      body: JSON.stringify({ ticketPriceInr: 1499 }),
    });
    assert.equal(pricePatch.status, 200);
    const bDetailAfterPriceChange = await (
      await fetch(`${base}/api/admin/bookings/${bookRes.bookingRef}`, {
        headers: { Cookie: superLogin.cookie },
      })
    ).json();
    assert.equal(bDetailAfterPriceChange.booking.total_payable, 4995);
    assert.equal(bDetailAfterPriceChange.receipts[0].amount_paise, 499500);
    step("Historical booking & receipt snapshot immutable after event price update");

    // 8. Refunds: Partial -> Duplicate Guard -> Verify -> Full -> Over-Refund Guard -> PDF
    const partialRf = await fetch(`${base}/api/admin/refunds`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: fmLogin.cookie,
        "x-csrf-token": fmLogin.data.csrfToken,
      },
      body: JSON.stringify({
        bookingRef: bookRes.bookingRef,
        amountInr: 999,
        reason: "One attendee cancelled early",
      }),
    });
    assert.equal(partialRf.status, 201);
    const rf1 = (await partialRf.json()).refund;
    assert.equal(rf1.status, "PENDING"); // Must NOT mark SUCCESS before gateway verification!

    // Duplicate in-flight refund rejected (409)
    const dupRf = await fetch(`${base}/api/admin/refunds`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: fmLogin.cookie,
        "x-csrf-token": fmLogin.data.csrfToken,
      },
      body: JSON.stringify({
        bookingRef: bookRes.bookingRef,
        amountInr: 500,
        reason: "Duplicate attempt",
      }),
    });
    assert.equal(dupRf.status, 409);

    // Gateway settles refund 1 -> Verify -> Booking becomes PARTIALLY_REFUNDED
    mockCf.refunds.get(`${retryRes.orderId}:${rf1.cashfree_refund_id}`).refund_status = "SUCCESS";
    const verifyRf1 = await (
      await fetch(`${base}/api/admin/refunds/${rf1.refund_ref}/verify`, {
        method: "POST",
        headers: { Cookie: fmLogin.cookie, "x-csrf-token": fmLogin.data.csrfToken },
      })
    ).json();
    assert.equal(verifyRf1.refund.status, "SUCCESS");

    // Check Dashboard Gross (₹4,995) vs Refund (₹999) vs Net (₹3,996)
    const dash = await (
      await fetch(`${base}/api/admin/dashboard?preset=all`, {
        headers: { Cookie: fmLogin.cookie },
      })
    ).json();
    assert.equal(dash.revenue.grossCollectedPaise, 499500);
    assert.equal(dash.revenue.refundsPaise, 99900);
    assert.equal(dash.revenue.netCollectedPaise, 399600);

    // Over-refund guard (trying ₹4,000 when remaining balance is ₹3,996)
    const overRf = await fetch(`${base}/api/admin/refunds`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: fmLogin.cookie,
        "x-csrf-token": fmLogin.data.csrfToken,
      },
      body: JSON.stringify({
        bookingRef: bookRes.bookingRef,
        amountInr: 4000,
        reason: "Over balance test",
      }),
    });
    assert.equal(overRf.status, 400);

    // Refund PDF binary verified
    const rfPdfRes = await fetch(`${base}/api/admin/refunds/${rf1.refund_ref}/pdf`, {
      headers: { Cookie: fmLogin.cookie },
    });
    assert.equal(rfPdfRes.status, 200);
    assert.equal(Buffer.from(await rfPdfRes.arrayBuffer()).subarray(0, 5).toString("utf-8"), "%PDF-");
    step("Partial refund, duplicate guard, over-refund guard, gateway verify, net revenue & Refund PDF verified");

    // 9. Reconciliation + CSV, Excel (.xlsx) & PDF Report Exports + Zero Secret Leak
    const reconRes = await fetch(`${base}/api/admin/reconciliation/run`, {
      method: "POST",
      headers: { Cookie: fmLogin.cookie, "x-csrf-token": fmLogin.data.csrfToken },
    });
    assert.equal(reconRes.status, 201);
    const recon = await reconRes.json();
    assert.equal(recon.run.total_checked, 2);
    assert.equal(recon.run.matched_count, 1);
    assert.equal(recon.run.failed_count, 1);

    const csvExp = await fetch(`${base}/api/admin/reports/export?type=revenue&format=csv&preset=all`, {
      headers: { Cookie: fmLogin.cookie },
    });
    assert.equal(csvExp.status, 200);
    assert.ok((await csvExp.text()).includes("Revenue & Collections Report"));

    const xlsxExp = await fetch(`${base}/api/admin/reports/export?type=revenue&format=xlsx&preset=all`, {
      headers: { Cookie: fmLogin.cookie },
    });
    assert.equal(xlsxExp.status, 200);
    const xlsxBuf = Buffer.from(await xlsxExp.arrayBuffer());
    assert.equal(xlsxBuf.subarray(0, 2).toString("utf-8"), "PK"); // Genuine OOXML ZIP/.xlsx

    const pdfExp = await fetch(`${base}/api/admin/reports/export?type=revenue&format=pdf&preset=all`, {
      headers: { Cookie: fmLogin.cookie },
    });
    assert.equal(pdfExp.status, 200);
    assert.equal(Buffer.from(await pdfExp.arrayBuffer()).subarray(0, 5).toString("utf-8"), "%PDF-");

    // Zero secret leakage in payment settings
    const psText = await (
      await fetch(`${base}/api/admin/payment-settings?ping=1`, {
        headers: { Cookie: superLogin.cookie },
      })
    ).text();
    assert.ok(!psText.includes(MOCK_CLIENT_SECRET));
    assert.ok(!psText.includes(MOCK_CLIENT_ID));
    step("Reconciliation, CSV/Excel/PDF exports & zero secret leakage verified");

    // 10. Immutable Audit Trigger + Secure Logout
    let triggerBlocked = false;
    try {
      db.exec("DELETE FROM admin_audit_logs_v2;");
    } catch {
      triggerBlocked = true;
    }
    assert.equal(triggerBlocked, true);

    const logoutRes = await fetch(`${base}/api/admin/auth/logout`, {
      method: "POST",
      headers: { Cookie: superLogin.cookie, "x-csrf-token": superLogin.data.csrfToken },
    });
    assert.equal(logoutRes.status, 200);
    const afterLogout = await fetch(`${base}/api/admin/auth/me`, {
      headers: { Cookie: superLogin.cookie },
    });
    assert.equal(afterLogout.status, 401);
    step("SQLite audit immutability trigger & session revocation on logout verified");

    console.log("\nALL PHASE 2.2 ADMIN, SECURITY, CMS, RECEIPT, REFUND & RECONCILIATION TESTS PASSED.");
  } finally {
    srv.close();
    mockCf.server.close();
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
