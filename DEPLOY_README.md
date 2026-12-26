# ASCENT Eco Resorts & Conventions — Deployment Package

This package contains the complete redesigned **ASCENT Eco Resorts & Conventions** multi-page website, the **Events platform**, the **ASCENT NEW YEAR EVE 2027** microsite, the **Cashfree PG (`2025-01-01`)** booking/payment backend, **Firebase** security rules (`ascent-admin`), and the **Admin Console (`/admin`)** with Dynamic Ticket Pricing, Website CMS, Bookings, Financial Ledger, PDF Receipts, Refunds, Reconciliation, and Reports.

> **Security Notice:** Local secrets (`server/.env`, `.env.local`, SQLite database files, and `node_modules/`) are intentionally excluded from this archive. Configure production environment variables securely on your deployment server before starting the backend.

---

## 1. Requirements
- **Node.js** `22+` (built-in `node:sqlite` supported; this package was built and tested on Node `26`)
- **HTTPS** domain (`https://ascentecoresorts.in`) — required by Cashfree Production for checkout domain whitelisting, `return_url`, and webhooks
- Process manager (`pm2` or `systemd`) and reverse proxy (`nginx` / `caddy`)

---

## 2. Install & Build

```bash
npm install
npm run build
```

This produces the static production frontend in `dist/`.

---

## 3. Configure Environment Variables

### Frontend (`.env.local` — public Firebase web identifiers only)
Copy `.env.example` to `.env.local` (before running `npm run build`):
- `VITE_FIREBASE_API_KEY`
- `VITE_FIREBASE_AUTH_DOMAIN=ascent-admin.firebaseapp.com`
- `VITE_FIREBASE_PROJECT_ID=ascent-admin`
- `VITE_FIREBASE_STORAGE_BUCKET=ascent-admin.firebasestorage.app`
- `VITE_FIREBASE_MESSAGING_SENDER_ID=468671979800`
- `VITE_FIREBASE_APP_ID`
- `VITE_FIREBASE_MEASUREMENT_ID`
- `VITE_FIREBASE_DATABASE_URL=https://ascent-admin-default-rtdb.firebaseio.com`

*(Never place Cashfree secrets, admin passwords, or Firebase service-account private keys in `VITE_*` variables.)*

### Backend (`server/.env` — server-only secrets)
Copy `server/.env.example` to `server/.env` and fill in:
```env
NODE_ENV=production
PORT=4000
FRONTEND_ORIGIN=https://ascentecoresorts.in
CASHFREE_RETURN_ORIGIN=https://ascentecoresorts.in
CASHFREE_NOTIFY_URL=https://ascentecoresorts.in/api/webhooks/cashfree

CASHFREE_ENV=production
CASHFREE_API_VERSION=2025-01-01
CASHFREE_CLIENT_ID=<production_client_id>
CASHFREE_CLIENT_SECRET=<production_client_secret>
CASHFREE_WEBHOOK_SECRET=<production_webhook_secret>

ADMIN_ACCESS_KEY=<strong_random_secret>
ENCRYPTION_MASTER_KEY=<64_char_hex_secret>

# Initial Super Admin account (created automatically when admin_users table is empty)
INITIAL_ADMIN_EMAIL=admin@ascentecoresorts.in
INITIAL_ADMIN_NAME=ASCENT Super Admin
INITIAL_ADMIN_PASSWORD=<strong_unique_password>

# Firebase project identifiers (optional Admin SDK service account for server-side Firestore sync)
FIREBASE_PROJECT_ID=ascent-admin
FIREBASE_DATABASE_URL=https://ascent-admin-default-rtdb.firebaseio.com
GOOGLE_APPLICATION_CREDENTIALS=

# Optional SMTP for automated confirmation emails
SMTP_HOST=
SMTP_PORT=587
SMTP_USER=
SMTP_PASS=
SMTP_FROM=ascentecoresorts@gmail.com
```

---

## 4. Provision Admin Account & Start Backend

SQLite database migrations in `server/migrations/` run automatically on startup and initialize `server/data/ascent_events.sqlite`.

```bash
# Start backend API server (port 4000)
npm run server

# Or create/update an admin account manually anytime:
npm run admin:provision -- --email admin@ascentecoresorts.in --name "ASCENT Super Admin" --role SUPER_ADMIN --password "<StrongPassword>"
```

Recommended with PM2:
```bash
pm2 start server/index.mjs --name ascent-api
pm2 save
```

---

## 5. Reverse Proxy (Nginx Example)

```nginx
server {
    listen 443 ssl http2;
    server_name ascentecoresorts.in www.ascentecoresorts.in;

    root /var/www/ascent/dist;
    index index.html;

    # Proxy API & real-time SSE stream to Node backend
    location /api/ {
        proxy_pass http://127.0.0.1:4000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_buffering off;          # Required for live SSE updates
        proxy_cache off;
        proxy_read_timeout 86400s;
    }

    # SPA fallback for all public & /admin routes
    location / {
        try_files $uri $uri/ /index.html;
    }
}
```

---

## 6. Cashfree Production Dashboard Checklist
1. **Domain Whitelisting:** Whitelist `https://ascentecoresorts.in` under **Developers → Whitelisting**.
2. **Webhook Registration:** Register `https://ascentecoresorts.in/api/webhooks/cashfree` (API `2025-01-01`) for:
   - `PAYMENT_SUCCESS_WEBHOOK`
   - `PAYMENT_FAILED_WEBHOOK`
   - `PAYMENT_USER_DROPPED_WEBHOOK`
   - `REFUND_STATUS_WEBHOOK`

---

## 7. Automated Verification (Before Going Live)

```bash
npm run test:payments   # Runs 22 pricing, validation, webhook, tampering & concurrency tests
npm run test:admin      # Runs RBAC, lockout, CSRF, CMS, receipt PDF, refund & reconciliation tests
```

---

## 8. Firebase Rules (Already Deployed to `ascent-admin`)
If rules are ever updated, redeploy with:
```bash
npx -y firebase-tools@latest deploy --only firestore:rules,database --project ascent-admin
```

---

## 9. Backups
Schedule daily WAL-safe backups of `server/data/ascent_events.sqlite` to encrypted off-host storage.
