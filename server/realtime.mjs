/**
 * Real-Time Event Hub (Server-Sent Events + Optional Firebase Firestore / RTDB Sync)
 *
 * Source of truth:
 * - Authoritative SQLite transactional ledger: bookings, payments, receipts, refunds, pricing history.
 * - Live broadcast to connected public microsite & admin browser tabs via SSE (/api/realtime/stream).
 * - Optional server-side sync to Cloud Firestore & Firebase Realtime Database when
 *   GOOGLE_APPLICATION_CREDENTIALS or FIREBASE_DATABASE_URL are configured in server/.env.
 */

const publicClients = new Set();
const adminClients = new Set();

function sendSse(res, eventName, payload) {
  try {
    res.write(`event: ${eventName}\n`);
    res.write(`data: ${JSON.stringify(payload)}\n\n`);
  } catch {
    publicClients.delete(res);
    adminClients.delete(res);
  }
}

export function registerPublicSseClient(req, res) {
  res.writeHead(200, {
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache, no-transform",
    Connection: "keep-alive",
    "X-Accel-Buffering": "no",
  });
  publicClients.add(res);
  sendSse(res, "connected", { ok: true, ts: new Date().toISOString(), channel: "public" });

  const heartbeat = setInterval(() => {
    try {
      res.write(": ping\n\n");
    } catch {
      clearInterval(heartbeat);
      publicClients.delete(res);
    }
  }, 25000);

  req.on("close", () => {
    clearInterval(heartbeat);
    publicClients.delete(res);
  });
}

export function registerAdminSseClient(req, res) {
  res.writeHead(200, {
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache, no-transform",
    Connection: "keep-alive",
    "X-Accel-Buffering": "no",
  });
  adminClients.add(res);
  sendSse(res, "connected", { ok: true, ts: new Date().toISOString(), channel: "admin" });

  const heartbeat = setInterval(() => {
    try {
      res.write(": ping\n\n");
    } catch {
      clearInterval(heartbeat);
      adminClients.delete(res);
    }
  }, 25000);

  req.on("close", () => {
    clearInterval(heartbeat);
    adminClients.delete(res);
  });
}

export function getFirebaseServerStatus() {
  const projectId = process.env.FIREBASE_PROJECT_ID || "ascent-admin";
  const databaseUrl = process.env.FIREBASE_DATABASE_URL || "";
  const hasServiceAccount = Boolean(process.env.GOOGLE_APPLICATION_CREDENTIALS);
  return {
    projectId,
    firestoreConfigured: hasServiceAccount,
    rtdbConfigured: Boolean(databaseUrl),
    databaseUrlConfigured: Boolean(databaseUrl),
    sseConnectedPublic: publicClients.size,
    sseConnectedAdmin: adminClients.size,
  };
}

/**
 * Publishes an update to all live public browsers (pricing, CMS content, availability)
 * and optionally mirrors to Firebase RTDB if FIREBASE_DATABASE_URL is configured.
 */
export async function broadcastPublicUpdate(eventName, payload) {
  const envelope = {
    ...payload,
    emittedAt: new Date().toISOString(),
  };
  for (const client of publicClients) {
    sendSse(client, eventName, envelope);
  }
  for (const client of adminClients) {
    sendSse(client, eventName, envelope);
  }

  // Optional RTDB live signal mirror (never contains secrets or PII)
  const dbUrl = (process.env.FIREBASE_DATABASE_URL || "").replace(/\/+$/, "");
  const slug = payload?.eventSlug || "new-year-eve-2027";
  if (dbUrl && /^https:\/\/.+/.test(dbUrl)) {
    const authSuffix = process.env.FIREBASE_DB_SECRET
      ? `?auth=${encodeURIComponent(process.env.FIREBASE_DB_SECRET)}`
      : "";
    try {
      await fetch(`${dbUrl}/live/${encodeURIComponent(slug)}/${eventName}.json${authSuffix}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(envelope),
      });
    } catch {
      // Never block authoritative backend operations if external RTDB sync is unreachable
    }
  }
}

/**
 * Broadcasts operational signals ONLY to authenticated admin sessions (never to public visitors).
 */
export function broadcastAdminSignal(eventName, payload) {
  const envelope = {
    ...payload,
    emittedAt: new Date().toISOString(),
  };
  for (const client of adminClients) {
    sendSse(client, eventName, envelope);
  }
}
