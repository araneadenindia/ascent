import assert from "node:assert/strict";
import crypto from "node:crypto";
import http from "node:http";
import { createApp } from "./index.mjs";

const TEST_CLIENT_ID = "TEST_MOCK_CLIENT_ID";
const TEST_CLIENT_SECRET = "TEST_MOCK_WEBHOOK_AND_API_SECRET";
const TEST_ADMIN_KEY = "TEST_ADMIN_KEY_99999";

/**
 * Local Mock Cashfree PG API (2025-01-01) so we run all 22 scenarios
 * exhaustively without touching Cashfree Production or charging real money.
 */
function startMockCashfreeServer() {
  const orders = new Map();

  const server = http.createServer((req, res) => {
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => {
      const raw = Buffer.concat(chunks).toString("utf-8");
      const url = new URL(req.url, "http://127.0.0.1");

      // Verify auth headers like real Cashfree PG API
      if (
        req.headers["x-client-id"] !== TEST_CLIENT_ID ||
        req.headers["x-client-secret"] !== TEST_CLIENT_SECRET ||
        req.headers["x-api-version"] !== "2025-01-01"
      ) {
        res.writeHead(401, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ message: "Authentication failed" }));
        return;
      }

      // POST /orders
      if (req.method === "POST" && url.pathname === "/orders") {
        const body = JSON.parse(raw);
        const record = {
          cf_order_id: `cf_${Math.random().toString(36).slice(2, 10)}`,
          order_id: body.order_id,
          order_amount: body.order_amount,
          order_currency: body.order_currency,
          order_status: "ACTIVE",
          payment_session_id: `session_${body.order_id}`,
          payments: [],
        };
        orders.set(body.order_id, record);
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify(record));
        return;
      }

      // GET /orders/:orderId/payments
      const payMatch = url.pathname.match(/^\/orders\/([^/]+)\/payments$/);
      if (req.method === "GET" && payMatch) {
        const rec = orders.get(decodeURIComponent(payMatch[1]));
        if (!rec) {
          res.writeHead(404, { "Content-Type": "application/json" });
          res.end(JSON.stringify({ message: "Order not found" }));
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
          res.end(JSON.stringify({ message: "Order not found" }));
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
      const addr = server.address();
      resolve({
        server,
        orders,
        baseUrl: `http://127.0.0.1:${addr.port}`,
      });
    });
  });
}

function signWebhook(timestamp, rawBody) {
  return crypto
    .createHmac("sha256", TEST_CLIENT_SECRET)
    .update(`${timestamp}${rawBody}`)
    .digest("base64");
}

async function runAllTests() {
  const mockCf = await startMockCashfreeServer();

  // Configure isolated sandbox test environment variables
  process.env.CASHFREE_ENV = "sandbox";
  process.env.CASHFREE_BASE_URL = mockCf.baseUrl;
  process.env.CASHFREE_CLIENT_ID = TEST_CLIENT_ID;
  process.env.CASHFREE_CLIENT_SECRET = TEST_CLIENT_SECRET;
  process.env.CASHFREE_WEBHOOK_SECRET = TEST_CLIENT_SECRET;
  process.env.ADMIN_ACCESS_KEY = TEST_ADMIN_KEY;
  process.env.FRONTEND_ORIGIN = "http://localhost:5174";

  const { app, db } = createApp({ dbPath: ":memory:" });
  const apiServer = await new Promise((resolve) => {
    const s = app.listen(0, "127.0.0.1", () => resolve(s));
  });
  const baseUrl = `http://127.0.0.1:${apiServer.address().port}`;

  const results = [];
  async function scenario(num, name, fn) {
    try {
      await fn();
      results.push({ num, name, passed: true });
      console.log(`PASS [${String(num).padStart(2, "0")}/22] ${name}`);
    } catch (err) {
      results.push({ num, name, passed: false, error: err.message });
      console.error(`FAIL [${String(num).padStart(2, "0")}/22] ${name}: ${err.message}`);
      throw err;
    }
  }

  async function postBooking(body, idemKey = crypto.randomUUID()) {
    const res = await fetch(`${baseUrl}/api/events/new-year-eve-2027/bookings`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Idempotency-Key": idemKey,
      },
      body: JSON.stringify(body),
    });
    return { status: res.status, data: await res.json() };
  }

  try {
    // 1–5: Pricing matrix (1, 5, 6, 11, 12)
    await scenario(1, "Single ticket booking (1 -> 1 paid, 0 free, ₹999)", async () => {
      const r = await postBooking({
        fullName: "Ravi Kumar",
        mobile: "9876543210",
        email: "ravi@example.com",
        attendees: 1,
      });
      assert.equal(r.status, 201);
      assert.equal(r.data.pricing.paidTickets, 1);
      assert.equal(r.data.pricing.complimentaryTickets, 0);
      assert.equal(r.data.pricing.totalPayable, 999);
    });

    await scenario(2, "Five tickets booking (5 -> 5 paid, 0 free, ₹4,995)", async () => {
      const r = await postBooking({
        fullName: "Ananya Reddy",
        mobile: "9123456789",
        email: "ananya@example.com",
        attendees: 5,
      });
      assert.equal(r.status, 201);
      assert.equal(r.data.pricing.paidTickets, 5);
      assert.equal(r.data.pricing.complimentaryTickets, 0);
      assert.equal(r.data.pricing.totalPayable, 4995);
    });

    await scenario(3, "Six tickets Buy 5 Get 1 Free (6 -> 5 paid, 1 free, ₹4,995)", async () => {
      const r = await postBooking({
        fullName: "Karthik Rao",
        mobile: "+91 99887 76655",
        email: "karthik@example.com",
        attendees: 6,
      });
      assert.equal(r.status, 201);
      assert.equal(r.data.pricing.paidTickets, 5);
      assert.equal(r.data.pricing.complimentaryTickets, 1);
      assert.equal(r.data.pricing.totalPayable, 4995);
      assert.equal(r.data.pricing.savingsAmount, 999);
    });

    await scenario(4, "Eleven tickets booking (11 -> 10 paid, 1 free, ₹9,990)", async () => {
      const r = await postBooking({
        fullName: "Priya Devi",
        mobile: "8877665544",
        email: "priya@example.com",
        attendees: 11,
      });
      assert.equal(r.status, 201);
      assert.equal(r.data.pricing.paidTickets, 10);
      assert.equal(r.data.pricing.complimentaryTickets, 1);
      assert.equal(r.data.pricing.totalPayable, 9990);
    });

    await scenario(5, "Twelve tickets booking (12 -> 10 paid, 2 free, ₹9,990)", async () => {
      const r = await postBooking({
        fullName: "Suresh Babu",
        mobile: "7766554433",
        email: "suresh@example.com",
        attendees: 12,
      });
      assert.equal(r.status, 201);
      assert.equal(r.data.pricing.paidTickets, 10);
      assert.equal(r.data.pricing.complimentaryTickets, 2);
      assert.equal(r.data.pricing.totalPayable, 9990);
      assert.equal(r.data.pricing.savingsAmount, 1998);
    });

    // 6–9: Validation rejections
    await scenario(6, "Invalid Indian mobile number rejected (400)", async () => {
      const r = await postBooking({
        fullName: "Test User",
        mobile: "12345",
        email: "valid@example.com",
        attendees: 2,
      });
      assert.equal(r.status, 400);
    });

    await scenario(7, "Invalid email address rejected (400)", async () => {
      const r = await postBooking({
        fullName: "Test User",
        mobile: "9876543210",
        email: "not-an-email",
        attendees: 2,
      });
      assert.equal(r.status, 400);
    });

    await scenario(8, "Zero and negative attendee quantities rejected (400)", async () => {
      const rZero = await postBooking({
        fullName: "Test User",
        mobile: "9876543210",
        email: "zero@example.com",
        attendees: 0,
      });
      const rNeg = await postBooking({
        fullName: "Test User",
        mobile: "9876543210",
        email: "neg@example.com",
        attendees: -3,
      });
      assert.equal(rZero.status, 400);
      assert.equal(rNeg.status, 400);
    });

    await scenario(9, "Over maximum booking quantity rejected (400)", async () => {
      const r = await postBooking({
        fullName: "Bulk Guest",
        mobile: "9876543210",
        email: "bulk@example.com",
        attendees: 25,
      });
      assert.equal(r.status, 400);
    });

    // 10–14: Payment verification states & retry flow
    let confirmedBookingRef;
    await scenario(10, "Verified SUCCESS payment produces CONFIRMED booking", async () => {
      const r = await postBooking({
        fullName: "Lakshmi Narayana",
        mobile: "9848012345",
        email: "lakshmi@example.com",
        attendees: 6,
      });
      assert.equal(r.status, 201);
      confirmedBookingRef = r.data.bookingRef;

      // Simulate Cashfree marking order PAID
      const rec = mockCf.orders.get(r.data.orderId);
      rec.order_status = "PAID";
      rec.payments = [
        {
          cf_payment_id: "CFPAY_SUCCESS_1001",
          payment_status: "SUCCESS",
          payment_group: "upi",
        },
      ];

      const vRes = await fetch(`${baseUrl}/api/bookings/${confirmedBookingRef}/verify`);
      const vData = await vRes.json();
      assert.equal(vRes.status, 200);
      assert.equal(vData.booking.bookingStatus, "CONFIRMED");
      assert.equal(vData.booking.paymentStatus, "SUCCESS");
      assert.equal(vData.booking.paymentReference, "CFPAY_SUCCESS_1001");
      assert.equal(vData.booking.totalPayable, 4995);
    });

    let failedBookingRef;
    await scenario(11, "FAILED payment marks booking FAILED (never CONFIRMED)", async () => {
      const r = await postBooking({
        fullName: "Failed Case",
        mobile: "9848099991",
        email: "fail@example.com",
        attendees: 2,
      });
      failedBookingRef = r.data.bookingRef;
      const rec = mockCf.orders.get(r.data.orderId);
      rec.payments = [{ cf_payment_id: "CFPAY_FAIL_1", payment_status: "FAILED" }];

      const vRes = await fetch(`${baseUrl}/api/bookings/${failedBookingRef}/verify`);
      const vData = await vRes.json();
      assert.equal(vRes.status, 200);
      assert.equal(vData.booking.bookingStatus, "FAILED");
      assert.equal(vData.booking.paymentStatus, "FAILED");
    });

    await scenario(12, "PENDING payment stays PENDING until gateway settles", async () => {
      const r = await postBooking({
        fullName: "Pending Case",
        mobile: "9848099992",
        email: "pending@example.com",
        attendees: 1,
      });
      const vRes = await fetch(`${baseUrl}/api/bookings/${r.data.bookingRef}/verify`);
      const vData = await vRes.json();
      assert.equal(vRes.status, 200);
      assert.equal(vData.booking.bookingStatus, "PENDING");
    });

    await scenario(13, "CANCELLED / USER_DROPPED payment marks booking CANCELLED", async () => {
      const r = await postBooking({
        fullName: "Dropped Case",
        mobile: "9848099993",
        email: "drop@example.com",
        attendees: 2,
      });
      const rec = mockCf.orders.get(r.data.orderId);
      rec.payments = [{ cf_payment_id: "CFPAY_DROP_1", payment_status: "USER_DROPPED" }];

      const vRes = await fetch(`${baseUrl}/api/bookings/${r.data.bookingRef}/verify`);
      const vData = await vRes.json();
      assert.equal(vRes.status, 200);
      assert.equal(vData.booking.bookingStatus, "CANCELLED");
    });

    await scenario(14, "Retry flow on FAILED booking issues new order and confirms on success", async () => {
      const retryRes = await fetch(`${baseUrl}/api/bookings/${failedBookingRef}/retry`, {
        method: "POST",
      });
      const retryData = await retryRes.json();
      assert.equal(retryRes.status, 200);
      assert.ok(retryData.orderId);
      assert.ok(retryData.paymentSessionId);

      const rec = mockCf.orders.get(retryData.orderId);
      rec.order_status = "PAID";
      rec.payments = [{ cf_payment_id: "CFPAY_RETRY_OK", payment_status: "SUCCESS" }];

      const vRes = await fetch(`${baseUrl}/api/bookings/${failedBookingRef}/verify`);
      const vData = await vRes.json();
      assert.equal(vData.booking.bookingStatus, "CONFIRMED");
      assert.equal(vData.booking.paymentReference, "CFPAY_RETRY_OK");
    });

    // 15–17: Idempotency & Webhook Security
    await scenario(15, "Duplicate checkout submission with same Idempotency-Key returns same order", async () => {
      const idem = "idem-duplicate-test-key-001";
      const r1 = await postBooking(
        {
          fullName: "Idem Guest",
          mobile: "9848099994",
          email: "idem@example.com",
          attendees: 3,
        },
        idem
      );
      const r2 = await postBooking(
        {
          fullName: "Idem Guest",
          mobile: "9848099994",
          email: "idem@example.com",
          attendees: 3,
        },
        idem
      );
      assert.equal(r1.status, 201);
      assert.equal(r2.status, 200);
      assert.equal(r1.data.bookingRef, r2.data.bookingRef);
      assert.equal(r1.data.orderId, r2.data.orderId);
    });

    await scenario(16, "Duplicate signed webhook is processed idempotently once", async () => {
      const r = await postBooking({
        fullName: "Webhook Guest",
        mobile: "9848099995",
        email: "wh@example.com",
        attendees: 6,
      });
      const payload = JSON.stringify({
        type: "PAYMENT_SUCCESS_WEBHOOK",
        data: {
          order: {
            order_id: r.data.orderId,
            order_amount: 4995,
            order_currency: "INR",
            order_status: "PAID",
          },
          payment: {
            cf_payment_id: "CF_WH_PAY_9001",
            payment_status: "SUCCESS",
            payment_amount: 4995,
            payment_currency: "INR",
            payment_group: "upi",
          },
        },
      });
      const ts = String(Date.now());
      const sig = signWebhook(ts, payload);

      const wh1 = await fetch(`${baseUrl}/api/webhooks/cashfree`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-webhook-timestamp": ts,
          "x-webhook-signature": sig,
          "x-idempotency-key": "wh-evt-unique-001",
        },
        body: payload,
      });
      const d1 = await wh1.json();
      assert.equal(wh1.status, 200);
      assert.equal(d1.processed, true);

      const wh2 = await fetch(`${baseUrl}/api/webhooks/cashfree`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-webhook-timestamp": ts,
          "x-webhook-signature": sig,
          "x-idempotency-key": "wh-evt-unique-001",
        },
        body: payload,
      });
      const d2 = await wh2.json();
      assert.equal(wh2.status, 200);
      assert.equal(d2.duplicate, true);
    });

    await scenario(17, "Invalid webhook signature rejected with 401", async () => {
      const payload = JSON.stringify({
        type: "PAYMENT_SUCCESS_WEBHOOK",
        data: { order: { order_id: "CF_FAKE" } },
      });
      const res = await fetch(`${baseUrl}/api/webhooks/cashfree`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-webhook-timestamp": String(Date.now()),
          "x-webhook-signature": "forged_signature_value",
        },
        body: payload,
      });
      assert.equal(res.status, 401);
    });

    // 18–20: Tampering & Refresh Safety
    await scenario(18, "Altered frontend amount ignored AND gateway amount mismatch rejected (422)", async () => {
      const r = await postBooking({
        fullName: "Tamper Test",
        mobile: "9848099996",
        email: "tamper@example.com",
        attendees: 6,
        totalPayable: 1, // Attempted browser amount tampering
        unitPrice: 1,
      });
      assert.equal(r.status, 201);
      // Backend ignored tampered amount and created Cashfree order for ₹4,995
      const rec = mockCf.orders.get(r.data.orderId);
      assert.equal(rec.order_amount, 4995);

      // Now simulate mismatched gateway order_amount during verify
      rec.order_amount = 1;
      const vRes = await fetch(`${baseUrl}/api/bookings/${r.data.bookingRef}/verify`);
      assert.equal(vRes.status, 422);
    });

    await scenario(19, "Incorrect currency (USD) rejected with 400", async () => {
      const r = await postBooking({
        fullName: "Currency Test",
        mobile: "9848099997",
        email: "usd@example.com",
        attendees: 2,
        currency: "USD",
      });
      assert.equal(r.status, 400);
    });

    await scenario(20, "Repeated refresh/verify on CONFIRMED booking stays safe & consistent", async () => {
      const v1 = await (await fetch(`${baseUrl}/api/bookings/${confirmedBookingRef}/verify`)).json();
      const v2 = await (await fetch(`${baseUrl}/api/bookings/${confirmedBookingRef}/verify`)).json();
      assert.equal(v1.booking.bookingStatus, "CONFIRMED");
      assert.equal(v2.booking.bookingStatus, "CONFIRMED");
      assert.equal(v1.booking.paymentReference, v2.booking.paymentReference);
    });

    // 21–22: Concurrency near capacity & Pending-order expiry release
    await scenario(21, "Concurrent bookings near capacity prevent overselling atomically", async () => {
      // Clear previous in-memory test rows so capacity math is crystal clear
      db.exec("DELETE FROM refunds; DELETE FROM receipts; DELETE FROM booking_timeline_events; DELETE FROM payments; DELETE FROM event_bookings;");

      // Unauthorized admin call must fail 401
      const unauth = await fetch(`${baseUrl}/api/admin/events/new-year-eve-2027/config`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ totalCapacity: 7 }),
      });
      assert.equal(unauth.status, 401);

      // Set totalCapacity = 7 via authenticated Admin API
      const cfgRes = await fetch(`${baseUrl}/api/admin/events/new-year-eve-2027/config`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          "x-admin-key": TEST_ADMIN_KEY,
        },
        body: JSON.stringify({ totalCapacity: 7 }),
      });
      assert.equal(cfgRes.status, 200);

      // Fire two concurrent bookings of 5 attendees each (total 10 > 7 capacity)
      const [a, b] = await Promise.all([
        postBooking({
          fullName: "Concurrent A",
          mobile: "9848000001",
          email: "a@example.com",
          attendees: 5,
        }),
        postBooking({
          fullName: "Concurrent B",
          mobile: "9848000002",
          email: "b@example.com",
          attendees: 5,
        }),
      ]);
      const statuses = [a.status, b.status].sort();
      assert.deepEqual(statuses, [201, 409]);
    });

    await scenario(22, "Expired pending booking releases inventory automatically", async () => {
      // Expire the 5-seat pending booking from scenario 21
      db.prepare(
        "UPDATE event_bookings SET expires_at = ? WHERE booking_status = 'PENDING'"
      ).run(new Date(Date.now() - 60_000).toISOString());

      // Now a new booking for 6 attendees (within capacity 7) must succeed
      const r = await postBooking({
        fullName: "Post Expiry Guest",
        mobile: "9848000003",
        email: "expiry@example.com",
        attendees: 6,
      });
      assert.equal(r.status, 201);
      assert.equal(r.data.pricing.totalPayable, 4995);

      // Verify Admin CSV export & summary work and contain ZERO secrets
      const csvRes = await fetch(`${baseUrl}/api/admin/events/new-year-eve-2027/bookings/export`, {
        headers: { "x-admin-key": TEST_ADMIN_KEY },
      });
      assert.equal(csvRes.status, 200);
      const csvText = await csvRes.text();
      assert.ok(csvText.includes("Post Expiry Guest"));
      assert.ok(!csvText.includes(TEST_CLIENT_SECRET));
    });

    console.log(`\nALL ${results.length}/22 PAYMENT, SECURITY & INVENTORY SCENARIOS PASSED.`);
  } finally {
    apiServer.close();
    mockCf.server.close();
  }
}

runAllTests().catch((err) => {
  console.error(err);
  process.exit(1);
});
