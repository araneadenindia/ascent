import crypto from "node:crypto";

export function getCashfreeConfig() {
  const env =
    (process.env.CASHFREE_ENV || "sandbox").toLowerCase() === "production"
      ? "production"
      : "sandbox";
  const baseUrl =
    process.env.CASHFREE_BASE_URL ||
    (env === "production"
      ? "https://api.cashfree.com/pg"
      : "https://sandbox.cashfree.com/pg");

  return {
    env,
    baseUrl,
    apiVersion: process.env.CASHFREE_API_VERSION || "2025-01-01",
    clientId: process.env.CASHFREE_CLIENT_ID || "",
    clientSecret: process.env.CASHFREE_CLIENT_SECRET || "",
    webhookSecret:
      process.env.CASHFREE_WEBHOOK_SECRET || process.env.CASHFREE_CLIENT_SECRET || "",
  };
}

function cashfreeHeaders(cfg) {
  if (!cfg.clientId || !cfg.clientSecret) {
    throw new Error("Cashfree server credentials are not configured.");
  }
  return {
    "Content-Type": "application/json",
    "x-api-version": cfg.apiVersion,
    "x-client-id": cfg.clientId,
    "x-client-secret": cfg.clientSecret,
  };
}

/**
 * Strips any sensitive fields before storing gateway responses in ledger tables.
 */
export function sanitizeGatewayPayload(payload) {
  if (!payload || typeof payload !== "object") return {};
  const clone = JSON.parse(JSON.stringify(payload));
  const dropKeys = [
    "payment_session_id",
    "x-client-secret",
    "client_secret",
    "card_number",
    "cvv",
  ];
  function walk(node) {
    if (!node || typeof node !== "object") return;
    if (Array.isArray(node)) {
      node.forEach(walk);
      return;
    }
    for (const k of Object.keys(node)) {
      if (dropKeys.includes(k.toLowerCase())) {
        delete node[k];
      } else {
        walk(node[k]);
      }
    }
  }
  walk(clone);
  return clone;
}

export async function createCashfreeOrder({
  orderId,
  orderAmount,
  customerId,
  customerName,
  customerPhone,
  customerEmail,
  returnUrl,
  notifyUrl,
  orderNote,
}) {
  const cfg = getCashfreeConfig();

  // Cashfree Production strictly requires https:// for order_meta.return_url & notify_url
  let safeReturnUrl = returnUrl;
  if (cfg.env === "production" && typeof safeReturnUrl === "string" && safeReturnUrl.startsWith("http://")) {
    const httpsBase = (process.env.CASHFREE_RETURN_ORIGIN || "https://ascentecoresorts.in").replace(/\/+$/, "");
    const parsed = new URL(safeReturnUrl);
    safeReturnUrl = `${httpsBase}${parsed.pathname}${parsed.search}`;
  }

  const safeNotifyUrl =
    notifyUrl && (cfg.env !== "production" || String(notifyUrl).startsWith("https://"))
      ? notifyUrl
      : undefined;

  const payload = {
    order_id: orderId,
    order_amount: Number(orderAmount),
    order_currency: "INR",
    customer_details: {
      customer_id: customerId,
      customer_name: customerName,
      customer_phone: customerPhone,
      customer_email: customerEmail,
    },
    order_meta: {
      ...(safeReturnUrl ? { return_url: safeReturnUrl } : {}),
      ...(safeNotifyUrl ? { notify_url: safeNotifyUrl } : {}),
    },
    order_note: orderNote,
  };

  const response = await fetch(`${cfg.baseUrl}/orders`, {
    method: "POST",
    headers: cashfreeHeaders(cfg),
    body: JSON.stringify(payload),
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok || !data.payment_session_id) {
    const errMsg = data?.message || `Cashfree order creation failed (HTTP ${response.status})`;
    const err = new Error(errMsg);
    err.statusCode = response.status;
    throw err;
  }

  return {
    cfOrderId: String(data.cf_order_id || ""),
    orderId: String(data.order_id || orderId),
    orderStatus: String(data.order_status || "ACTIVE"),
    paymentSessionId: String(data.payment_session_id),
    environment: cfg.env,
    raw: sanitizeGatewayPayload(data),
  };
}

export async function fetchCashfreeOrderAndPayments(orderId) {
  const cfg = getCashfreeConfig();
  const headers = cashfreeHeaders(cfg);

  const [orderRes, paymentsRes] = await Promise.all([
    fetch(`${cfg.baseUrl}/orders/${encodeURIComponent(orderId)}`, {
      method: "GET",
      headers,
    }),
    fetch(`${cfg.baseUrl}/orders/${encodeURIComponent(orderId)}/payments`, {
      method: "GET",
      headers,
    }),
  ]);

  const orderData = await orderRes.json().catch(() => ({}));
  if (!orderRes.ok) {
    const err = new Error(
      orderData?.message || `Failed to verify Cashfree order (${orderRes.status})`
    );
    err.statusCode = orderRes.status;
    throw err;
  }

  const paymentsData = paymentsRes.ok ? await paymentsRes.json().catch(() => []) : [];
  const paymentsList = Array.isArray(paymentsData) ? paymentsData : [];

  return {
    order: orderData,
    payments: paymentsList,
    environment: cfg.env,
  };
}

/**
 * Cashfree PG 2025-01-01 Refund Creation: POST /orders/{order_id}/refunds
 */
export async function createCashfreeRefund({
  orderId,
  refundId,
  refundAmountPaise,
  refundNote,
}) {
  const cfg = getCashfreeConfig();
  const amountRupees = Number((refundAmountPaise / 100).toFixed(2));
  const payload = {
    refund_amount: amountRupees,
    refund_id: refundId,
    refund_note: String(refundNote || "Authorized admin refund").slice(0, 100),
  };

  const response = await fetch(
    `${cfg.baseUrl}/orders/${encodeURIComponent(orderId)}/refunds`,
    {
      method: "POST",
      headers: cashfreeHeaders(cfg),
      body: JSON.stringify(payload),
    }
  );

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const err = new Error(data?.message || `Cashfree refund initiation failed (HTTP ${response.status})`);
    err.statusCode = response.status;
    throw err;
  }

  return {
    cfRefundId: data.cf_refund_id ? String(data.cf_refund_id) : null,
    refundId: String(data.refund_id || refundId),
    refundStatus: String(data.refund_status || "PENDING").toUpperCase(),
    raw: sanitizeGatewayPayload(data),
  };
}

/**
 * Cashfree PG 2025-01-01 Refund Status Verification: GET /orders/{order_id}/refunds/{refund_id}
 */
export async function fetchCashfreeRefund({ orderId, refundId }) {
  const cfg = getCashfreeConfig();
  const response = await fetch(
    `${cfg.baseUrl}/orders/${encodeURIComponent(orderId)}/refunds/${encodeURIComponent(refundId)}`,
    {
      method: "GET",
      headers: cashfreeHeaders(cfg),
    }
  );

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const err = new Error(data?.message || `Cashfree refund lookup failed (HTTP ${response.status})`);
    err.statusCode = response.status;
    throw err;
  }

  return {
    cfRefundId: data.cf_refund_id ? String(data.cf_refund_id) : null,
    refundId: String(data.refund_id || refundId),
    refundStatus: String(data.refund_status || "PENDING").toUpperCase(),
    refundAmountPaise: Math.round(Number(data.refund_amount || 0) * 100),
    processedAt: data.processed_at || null,
    raw: sanitizeGatewayPayload(data),
  };
}

export async function fetchCashfreeOrderRefunds(orderId) {
  const cfg = getCashfreeConfig();
  const response = await fetch(
    `${cfg.baseUrl}/orders/${encodeURIComponent(orderId)}/refunds`,
    {
      method: "GET",
      headers: cashfreeHeaders(cfg),
    }
  );
  if (!response.ok) return [];
  const data = await response.json().catch(() => []);
  return Array.isArray(data) ? data : [];
}

/**
 * Non-destructive gateway health check (probes a nonexistent order ID; 404 = authenticated OK, 401 = bad creds).
 */
export async function pingCashfreeGateway() {
  const cfg = getCashfreeConfig();
  if (!cfg.clientId || !cfg.clientSecret) {
    return { reachable: false, authenticated: false, status: "NOT_CONFIGURED", environment: cfg.env };
  }
  try {
    const res = await fetch(`${cfg.baseUrl}/orders/ascent_health_probe_nonexistent`, {
      method: "GET",
      headers: cashfreeHeaders(cfg),
    });
    if (res.status === 404 || res.status === 200) {
      return { reachable: true, authenticated: true, status: "CONNECTED", environment: cfg.env };
    }
    if (res.status === 401 || res.status === 403) {
      return { reachable: true, authenticated: false, status: "AUTH_FAILED", environment: cfg.env };
    }
    return { reachable: true, authenticated: false, status: `HTTP_${res.status}`, environment: cfg.env };
  } catch (err) {
    return { reachable: false, authenticated: false, status: "UNREACHABLE", environment: cfg.env };
  }
}

export function mapCashfreeRefundStatus(gatewayStatus) {
  const norm = String(gatewayStatus || "").toUpperCase();
  if (norm === "SUCCESS") return "SUCCESS";
  if (norm === "CANCELLED") return "CANCELLED";
  if (norm === "FAILED" || norm === "ONHOLD") return "FAILED";
  return "PENDING";
}

/**
 * Maps official Cashfree order & payment statuses to internal booking/payment states.
 */
export function mapCashfreeStatus(orderStatus, paymentsList = []) {
  const normalizedOrder = String(orderStatus || "").toUpperCase();
  const latestPayment =
    paymentsList.find((p) => String(p.payment_status).toUpperCase() === "SUCCESS") ||
    paymentsList[0] ||
    null;

  const payStatus = latestPayment
    ? String(latestPayment.payment_status || "").toUpperCase()
    : "";
  const gatewayEventTime =
    latestPayment?.payment_completion_time || latestPayment?.payment_time || null;

  if (normalizedOrder === "PAID" || payStatus === "SUCCESS") {
    return {
      paymentStatus: "SUCCESS",
      bookingStatus: "CONFIRMED",
      cashfreePaymentId: latestPayment?.cf_payment_id ? String(latestPayment.cf_payment_id) : null,
      paymentMethod: latestPayment?.payment_group || null,
      gatewayEventTime,
      rawStatus: payStatus || normalizedOrder,
    };
  }

  if (payStatus === "FAILED" || payStatus === "VOID") {
    return {
      paymentStatus: "FAILED",
      bookingStatus: "FAILED",
      cashfreePaymentId: latestPayment?.cf_payment_id ? String(latestPayment.cf_payment_id) : null,
      paymentMethod: latestPayment?.payment_group || null,
      gatewayEventTime,
      rawStatus: payStatus,
    };
  }

  if (payStatus === "USER_DROPPED" || payStatus === "CANCELLED" || normalizedOrder === "TERMINATED") {
    return {
      paymentStatus: payStatus === "USER_DROPPED" ? "USER_DROPPED" : "CANCELLED",
      bookingStatus: "CANCELLED",
      cashfreePaymentId: latestPayment?.cf_payment_id ? String(latestPayment.cf_payment_id) : null,
      paymentMethod: latestPayment?.payment_group || null,
      gatewayEventTime,
      rawStatus: payStatus || normalizedOrder,
    };
  }

  if (normalizedOrder === "EXPIRED") {
    return {
      paymentStatus: "CANCELLED",
      bookingStatus: "EXPIRED",
      cashfreePaymentId: latestPayment?.cf_payment_id ? String(latestPayment.cf_payment_id) : null,
      paymentMethod: latestPayment?.payment_group || null,
      gatewayEventTime,
      rawStatus: normalizedOrder,
    };
  }

  return {
    paymentStatus: "PENDING",
    bookingStatus: "PENDING",
    cashfreePaymentId: latestPayment?.cf_payment_id ? String(latestPayment.cf_payment_id) : null,
    paymentMethod: latestPayment?.payment_group || null,
    gatewayEventTime,
    rawStatus: payStatus || normalizedOrder || "ACTIVE",
  };
}

/**
 * Verifies Cashfree webhook HMAC-SHA256 signature over (timestamp + rawBody) with replay-window check.
 */
export function verifyCashfreeWebhookSignature({
  signature,
  timestamp,
  rawBody,
  maxAgeSeconds = 300,
}) {
  if (!signature || !timestamp || typeof rawBody !== "string" || !rawBody.length) {
    return { valid: false, reason: "Missing webhook signature, timestamp, or raw body" };
  }

  const cfg = getCashfreeConfig();
  if (!cfg.webhookSecret) {
    return { valid: false, reason: "Webhook secret is not configured on server" };
  }

  const numericTs = Number(timestamp);
  if (Number.isFinite(numericTs) && numericTs > 0) {
    const tsMs = numericTs > 1e12 ? numericTs : numericTs * 1000;
    const ageSec = Math.abs(Date.now() - tsMs) / 1000;
    if (ageSec > maxAgeSeconds) {
      return { valid: false, reason: "Webhook timestamp outside allowed replay window" };
    }
  }

  const signedPayload = `${timestamp}${rawBody}`;
  const computed = crypto
    .createHmac("sha256", cfg.webhookSecret)
    .update(signedPayload)
    .digest("base64");

  const sigBuf = Buffer.from(String(signature));
  const compBuf = Buffer.from(computed);
  if (sigBuf.length !== compBuf.length) {
    return { valid: false, reason: "Invalid webhook signature" };
  }

  const match = crypto.timingSafeEqual(sigBuf, compBuf);
  return match
    ? { valid: true, reason: "Verified" }
    : { valid: false, reason: "Invalid webhook signature" };
}
