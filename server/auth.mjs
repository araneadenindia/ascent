import crypto from "node:crypto";

export const ADMIN_ROLES = [
  "SUPER_ADMIN",
  "EVENT_MANAGER",
  "BOOKING_MANAGER",
  "FINANCE_MANAGER",
];

/**
 * Granular server-enforced RBAC permission matrix.
 * Every admin endpoint explicitly checks one or more of these capabilities.
 */
export const ROLE_PERMISSIONS = {
  SUPER_ADMIN: new Set([
    "dashboard:view",
    "events:read",
    "events:write",
    "pricing:read",
    "pricing:publish",
    "cms:read",
    "cms:write",
    "cms:publish",
    "bookings:read",
    "bookings:notes",
    "bookings:cancel",
    "bookings:resend",
    "bookings:download",
    "customers:read",
    "attendees:read",
    "transactions:read",
    "receipts:read",
    "receipts:correct",
    "refunds:read",
    "refunds:create",
    "reconciliation:read",
    "reconciliation:run",
    "reports:read",
    "reports:financial_export",
    "payment_settings:read",
    "payment_settings:write",
    "users:read",
    "users:write",
    "audit:read",
    "settings:read",
    "settings:write",
  ]),
  EVENT_MANAGER: new Set([
    "dashboard:view",
    "events:read",
    "events:write",
    "pricing:read",
    "pricing:publish",
    "cms:read",
    "cms:write",
    "cms:publish",
    "bookings:read",
    "bookings:notes",
    "customers:read",
    "attendees:read",
    "reports:read",
  ]),
  BOOKING_MANAGER: new Set([
    "dashboard:view",
    "events:read",
    "pricing:read",
    "bookings:read",
    "bookings:notes",
    "bookings:resend",
    "bookings:download",
    "customers:read",
    "attendees:read",
    "receipts:read",
  ]),
  FINANCE_MANAGER: new Set([
    "dashboard:view",
    "events:read",
    "pricing:read",
    "bookings:read",
    "bookings:download",
    "customers:read",
    "transactions:read",
    "receipts:read",
    "refunds:read",
    "refunds:create",
    "reconciliation:read",
    "reconciliation:run",
    "reports:read",
    "reports:financial_export",
  ]),
};

export function roleHasPermission(role, permission) {
  const perms = ROLE_PERMISSIONS[role];
  return Boolean(perms && perms.has(permission));
}

export function getPermissionsForRole(role) {
  return Array.from(ROLE_PERMISSIONS[role] || []);
}

/**
 * Password hashing using Node's built-in crypto.scryptSync with random 16-byte salt.
 */
export function hashPassword(password) {
  if (typeof password !== "string" || password.length < 8) {
    throw new Error("Password must be at least 8 characters long.");
  }
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `scrypt$${salt}$${derived}`;
}

export function verifyPassword(password, storedHash) {
  if (typeof password !== "string" || typeof storedHash !== "string") return false;
  const parts = storedHash.split("$");
  if (parts.length !== 3 || parts[0] !== "scrypt") return false;
  const [, salt, expectedHex] = parts;
  const actualBuf = crypto.scryptSync(password, salt, 64);
  const expectedBuf = Buffer.from(expectedHex, "hex");
  if (actualBuf.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(actualBuf, expectedBuf);
}

export function sha256Hex(value) {
  return crypto.createHash("sha256").update(String(value)).digest("hex");
}

function getSessionSigningSecret() {
  return (
    process.env.ENCRYPTION_MASTER_KEY ||
    process.env.ADMIN_ACCESS_KEY ||
    process.env.INITIAL_ADMIN_PASSWORD ||
    "ascent-local-session-fallback-key"
  );
}

function signSessionPayload(payload) {
  const body = Buffer.from(JSON.stringify(payload), "utf-8").toString("base64url");
  const sig = crypto
    .createHmac("sha256", getSessionSigningSecret())
    .update(body)
    .digest("base64url");
  return `v2.${body}.${sig}`;
}

function verifySignedSessionToken(rawToken) {
  if (typeof rawToken !== "string" || !rawToken.startsWith("v2.")) return null;
  const parts = rawToken.split(".");
  if (parts.length !== 3) return null;
  const [, body, sig] = parts;
  const expected = crypto
    .createHmac("sha256", getSessionSigningSecret())
    .update(body)
    .digest("base64url");
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const data = JSON.parse(Buffer.from(body, "base64url").toString("utf-8"));
    if (!data || typeof data.exp !== "number" || data.exp <= Date.now()) return null;
    if (!data.email || !data.role || !ADMIN_ROLES.includes(data.role)) return null;
    return data;
  } catch {
    return null;
  }
}

export function parseCookies(cookieHeader) {
  const map = {};
  if (!cookieHeader || typeof cookieHeader !== "string") return map;
  for (const part of cookieHeader.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    if (k) {
      try {
        map[k] = decodeURIComponent(v);
      } catch {
        map[k] = v;
      }
    }
  }
  return map;
}

export const SESSION_COOKIE_NAME = "ascent_admin_session";
const SESSION_TTL_HOURS = Number(process.env.ADMIN_SESSION_TTL_HOURS || 12);
const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_MINUTES = 15;

/**
 * In-memory sliding-window IP rate limiter for login and password reset endpoints.
 */
export function createRateLimiter({ maxAttempts = 12, windowMs = 15 * 60 * 1000 } = {}) {
  const hits = new Map();
  return function checkRateLimit(key) {
    const now = Date.now();
    const cutoff = now - windowMs;
    const list = (hits.get(key) || []).filter((ts) => ts > cutoff);
    if (list.length >= maxAttempts) {
      hits.set(key, list);
      const retryAfterSec = Math.max(1, Math.ceil((list[0] + windowMs - now) / 1000));
      return { allowed: false, retryAfterSec };
    }
    list.push(now);
    hits.set(key, list);
    return { allowed: true, retryAfterSec: 0 };
  };
}

export function getClientIp(req) {
  const forwarded = req.headers["x-forwarded-for"];
  if (typeof forwarded === "string" && forwarded.trim()) {
    return forwarded.split(",")[0].trim();
  }
  return req.socket?.remoteAddress || "unknown";
}

export function setSessionCookie(res, rawToken, req) {
  const maxAgeSec = SESSION_TTL_HOURS * 3600;
  const isSecure =
    process.env.NODE_ENV === "production" ||
    req.secure ||
    req.headers["x-forwarded-proto"] === "https";
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(rawToken)}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${maxAgeSec}`,
  ];
  if (isSecure) parts.push("Secure");
  res.setHeader("Set-Cookie", parts.join("; "));
}

export function clearSessionCookie(res, req) {
  const isSecure =
    process.env.NODE_ENV === "production" ||
    req.secure ||
    req.headers["x-forwarded-proto"] === "https";
  const parts = [
    `${SESSION_COOKIE_NAME}=`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    "Max-Age=0",
  ];
  if (isSecure) parts.push("Secure");
  res.setHeader("Set-Cookie", parts.join("; "));
}

/**
 * Strips any sensitive keys recursively before writing to immutable audit logs.
 */
export function sanitizeForAudit(obj) {
  if (obj === null || obj === undefined) return null;
  if (typeof obj !== "object") return obj;
  if (Array.isArray(obj)) return obj.map(sanitizeForAudit);
  const blocked = /password|secret|token|cookie|authorization|card|cvv|pin|key/i;
  const out = {};
  for (const [k, v] of Object.entries(obj)) {
    if (blocked.test(k)) {
      out[k] = "[REDACTED]";
    } else if (v && typeof v === "object") {
      out[k] = sanitizeForAudit(v);
    } else {
      out[k] = v;
    }
  }
  return out;
}

export function recordAuditLog(
  db,
  {
    actorId = null,
    actorEmail = "SYSTEM",
    actorRole = "SYSTEM",
    action,
    resourceType,
    resourceId = null,
    before = null,
    after = null,
    correlationId = crypto.randomUUID(),
    ipAddress = null,
  }
) {
  db.prepare(`
    INSERT INTO admin_audit_logs_v2 (
      actor_id, actor_email, actor_role, action, resource_type, resource_id,
      before_json, after_json, correlation_id, ip_address, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    actorId,
    actorEmail,
    actorRole,
    action,
    resourceType,
    resourceId !== null && resourceId !== undefined ? String(resourceId) : null,
    before !== null ? JSON.stringify(sanitizeForAudit(before)) : null,
    after !== null ? JSON.stringify(sanitizeForAudit(after)) : null,
    correlationId,
    ipAddress,
    new Date().toISOString()
  );
}

/**
 * Resolves the authenticated admin session from HTTP-only cookie OR legacy x-admin-key (for CLI/automated scripts).
 * Enforces CSRF verification on mutating cookie-authenticated requests.
 */
export function createAuthMiddleware(db) {
  function resolveSession(req) {
    const cookies = parseCookies(req.headers.cookie);
    const rawToken = cookies[SESSION_COOKIE_NAME];
    if (rawToken) {
      const tokenHash = sha256Hex(rawToken);
      const row = db
        .prepare(`
          SELECT s.id AS session_id, s.csrf_token, s.expires_at, s.revoked_at,
                 u.id AS user_id, u.email, u.name, u.role, u.is_active
          FROM admin_sessions s
          JOIN admin_users u ON u.id = s.user_id
          WHERE s.token_hash = ?
        `)
        .get(tokenHash);

      // Primary path: authoritative DB session row found
      if (row) {
        if (row.revoked_at || !row.is_active) {
          return { error: "Session expired or revoked. Please sign in again.", status: 401 };
        }
        if (new Date(row.expires_at).getTime() <= Date.now()) {
          db.prepare("UPDATE admin_sessions SET revoked_at = ? WHERE id = ?").run(
            new Date().toISOString(),
            row.session_id
          );
          return { error: "Session expired. Please sign in again.", status: 401 };
        }
        return {
          authType: "cookie",
          sessionId: row.session_id,
          csrfToken: row.csrf_token,
          user: {
            id: row.user_id,
            email: row.email,
            name: row.name,
            role: row.role,
            permissions: getPermissionsForRole(row.role),
          },
        };
      }

      // Serverless cross-container fallback (Vercel): verify HMAC-signed v2 token + expiry
      if (process.env.VERCEL) {
        const claims = verifySignedSessionToken(rawToken);
        if (claims) {
          const userRow = db
            .prepare("SELECT id, email, name, role, is_active FROM admin_users WHERE email = ?")
            .get(claims.email);
          if (userRow && !userRow.is_active) {
            return { error: "This administrator account is disabled.", status: 403 };
          }
          return {
            authType: "cookie",
            sessionId: null,
            csrfToken: claims.csrf,
            user: {
              id: userRow ? userRow.id : claims.uid,
              email: userRow ? userRow.email : claims.email,
              name: userRow ? userRow.name : claims.name,
              role: userRow ? userRow.role : claims.role,
              permissions: getPermissionsForRole(userRow ? userRow.role : claims.role),
            },
          };
        }
      }

      return { error: "Session expired or revoked. Please sign in again.", status: 401 };
    }

    // Backwards-compatible server-to-server x-admin-key (for CLI/automation; never exposed in browser)
    const configuredKey = process.env.ADMIN_ACCESS_KEY;
    const provided = req.headers["x-admin-key"];
    if (
      configuredKey &&
      typeof provided === "string" &&
      provided.length === configuredKey.length &&
      crypto.timingSafeEqual(Buffer.from(provided), Buffer.from(configuredKey))
    ) {
      return {
        authType: "api_key",
        sessionId: null,
        csrfToken: null,
        user: {
          id: null,
          email: "service-key@ascentecoresorts.in",
          name: "Authorized Automation Key",
          role: "SUPER_ADMIN",
          permissions: getPermissionsForRole("SUPER_ADMIN"),
        },
      };
    }

    return { error: "Authentication required. Please sign in.", status: 401 };
  }

  function requireAdmin(requiredPermission = null) {
    return (req, res, next) => {
      const resolved = resolveSession(req);
      if (resolved.error) {
        return res.status(resolved.status).json({ error: resolved.error });
      }

      // Enforce CSRF token on all state-changing cookie requests
      const mutating = ["POST", "PUT", "PATCH", "DELETE"].includes(req.method.toUpperCase());
      if (mutating && resolved.authType === "cookie") {
        const headerCsrf = req.headers["x-csrf-token"];
        if (
          typeof headerCsrf !== "string" ||
          headerCsrf.length !== resolved.csrfToken.length ||
          !crypto.timingSafeEqual(Buffer.from(headerCsrf), Buffer.from(resolved.csrfToken))
        ) {
          return res.status(403).json({
            error: "CSRF validation failed. Refresh the page and retry.",
          });
        }
      }

      if (requiredPermission && !roleHasPermission(resolved.user.role, requiredPermission)) {
        return res.status(403).json({
          error: `Forbidden. Role ${resolved.user.role} lacks permission '${requiredPermission}'.`,
        });
      }

      req.admin = resolved.user;
      req.adminAuth = resolved;
      req.correlationId =
        typeof req.headers["x-correlation-id"] === "string"
          ? req.headers["x-correlation-id"].slice(0, 64)
          : crypto.randomUUID();
      return next();
    };
  }

  return { resolveSession, requireAdmin };
}

export function createSessionForUser(db, user, req) {
  const csrfToken = crypto.randomBytes(24).toString("hex");
  const nowIso = new Date().toISOString();
  const expMs = Date.now() + SESSION_TTL_HOURS * 3600 * 1000;
  const expiresAt = new Date(expMs).toISOString();
  const rawToken = signSessionPayload({
    uid: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    csrf: csrfToken,
    jti: crypto.randomBytes(12).toString("hex"),
    exp: expMs,
  });
  const tokenHash = sha256Hex(rawToken);

  db.prepare(`
    INSERT INTO admin_sessions (token_hash, csrf_token, user_id, ip_address, user_agent, expires_at, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(
    tokenHash,
    csrfToken,
    user.id,
    getClientIp(req),
    String(req.headers["user-agent"] || "").slice(0, 240),
    expiresAt,
    nowIso
  );

  return { rawToken, csrfToken, expiresAt };
}

export function handleFailedPasswordAttempt(db, user) {
  const nextAttempts = (user.failed_attempts || 0) + 1;
  const nowIso = new Date().toISOString();
  const lockedUntil =
    nextAttempts >= MAX_FAILED_ATTEMPTS
      ? new Date(Date.now() + LOCKOUT_MINUTES * 60 * 1000).toISOString()
      : null;

  db.prepare(`
    UPDATE admin_users
    SET failed_attempts = ?, locked_until = ?, updated_at = ?
    WHERE id = ?
  `).run(nextAttempts, lockedUntil, nowIso, user.id);

  return { attempts: nextAttempts, lockedUntil };
}

export function resetFailedAttempts(db, userId) {
  const nowIso = new Date().toISOString();
  db.prepare(`
    UPDATE admin_users
    SET failed_attempts = 0, locked_until = NULL, last_login_at = ?, updated_at = ?
    WHERE id = ?
  `).run(nowIso, nowIso, userId);
}
