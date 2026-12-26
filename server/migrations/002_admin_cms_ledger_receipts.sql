-- Migration 002: ASCENT Phase 2.2 Admin Panel, RBAC, Financial Ledger, Receipts, Refunds, Reconciliation & Event CMS
PRAGMA foreign_keys = ON;

-- 1. Administrator Accounts & Role-Based Access Control
CREATE TABLE IF NOT EXISTS admin_users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('SUPER_ADMIN', 'EVENT_MANAGER', 'BOOKING_MANAGER', 'FINANCE_MANAGER')),
  password_hash TEXT NOT NULL,
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  failed_attempts INTEGER NOT NULL DEFAULT 0,
  locked_until TEXT DEFAULT NULL,
  last_login_at TEXT DEFAULT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS admin_sessions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  token_hash TEXT NOT NULL UNIQUE,
  csrf_token TEXT NOT NULL,
  user_id INTEGER NOT NULL REFERENCES admin_users(id) ON DELETE CASCADE,
  ip_address TEXT,
  user_agent TEXT,
  expires_at TEXT NOT NULL,
  revoked_at TEXT DEFAULT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_admin_sessions_user ON admin_sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_admin_sessions_expires ON admin_sessions(expires_at);

CREATE TABLE IF NOT EXISTS password_reset_tokens (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES admin_users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TEXT NOT NULL,
  used_at TEXT DEFAULT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS login_activity_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT NOT NULL,
  user_id INTEGER DEFAULT NULL REFERENCES admin_users(id) ON DELETE SET NULL,
  success INTEGER NOT NULL CHECK (success IN (0, 1)),
  reason TEXT NOT NULL,
  ip_address TEXT,
  user_agent TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_login_activity_created ON login_activity_logs(created_at);

-- 2. Immutable Administrative Activity & Audit Trail
CREATE TABLE IF NOT EXISTS admin_audit_logs_v2 (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  actor_id INTEGER DEFAULT NULL,
  actor_email TEXT NOT NULL,
  actor_role TEXT NOT NULL,
  action TEXT NOT NULL,
  resource_type TEXT NOT NULL,
  resource_id TEXT,
  before_json TEXT DEFAULT NULL,
  after_json TEXT DEFAULT NULL,
  correlation_id TEXT NOT NULL,
  ip_address TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_audit_v2_created ON admin_audit_logs_v2(created_at);
CREATE INDEX IF NOT EXISTS idx_audit_v2_action ON admin_audit_logs_v2(action);
CREATE INDEX IF NOT EXISTS idx_audit_v2_resource ON admin_audit_logs_v2(resource_type, resource_id);

CREATE TRIGGER IF NOT EXISTS trg_audit_v2_no_update
BEFORE UPDATE ON admin_audit_logs_v2
BEGIN
  SELECT RAISE(ABORT, 'Audit logs are immutable and cannot be modified.');
END;

CREATE TRIGGER IF NOT EXISTS trg_audit_v2_no_delete
BEFORE DELETE ON admin_audit_logs_v2
BEGIN
  SELECT RAISE(ABORT, 'Audit logs are immutable and cannot be deleted.');
END;

-- 3. Booking Activity Timeline & Internal Staff Notes
CREATE TABLE IF NOT EXISTS booking_timeline_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  booking_id INTEGER NOT NULL REFERENCES event_bookings(id) ON DELETE CASCADE,
  payment_id INTEGER DEFAULT NULL REFERENCES payments(id) ON DELETE SET NULL,
  event_type TEXT NOT NULL,
  actor_type TEXT NOT NULL CHECK (actor_type IN ('SYSTEM', 'GATEWAY', 'ADMIN', 'CUSTOMER')),
  actor_label TEXT NOT NULL,
  summary TEXT NOT NULL,
  metadata_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_timeline_booking ON booking_timeline_events(booking_id, created_at);
CREATE INDEX IF NOT EXISTS idx_timeline_payment ON booking_timeline_events(payment_id, created_at);

CREATE TABLE IF NOT EXISTS booking_notes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  booking_id INTEGER NOT NULL REFERENCES event_bookings(id) ON DELETE CASCADE,
  admin_user_id INTEGER NOT NULL REFERENCES admin_users(id) ON DELETE RESTRICT,
  admin_name TEXT NOT NULL,
  note TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_booking_notes_booking ON booking_notes(booking_id, created_at);

-- 4. Immutable Receipts & Sequential Numbering
CREATE TABLE IF NOT EXISTS receipt_sequences (
  seq_key TEXT PRIMARY KEY,
  last_number INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS receipts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  receipt_number TEXT NOT NULL UNIQUE,
  booking_id INTEGER NOT NULL REFERENCES event_bookings(id) ON DELETE RESTRICT,
  payment_id INTEGER NOT NULL REFERENCES payments(id) ON DELETE RESTRICT,
  receipt_type TEXT NOT NULL DEFAULT 'PAYMENT_RECEIPT' CHECK (receipt_type IN ('PAYMENT_RECEIPT', 'TAX_INVOICE', 'REPLACEMENT_RECEIPT')),
  status TEXT NOT NULL DEFAULT 'ISSUED' CHECK (status IN ('ISSUED', 'SUPERSEDED', 'VOIDED')),
  replaces_receipt_id INTEGER DEFAULT NULL REFERENCES receipts(id) ON DELETE RESTRICT,
  correction_reason TEXT DEFAULT NULL,
  amount_paise INTEGER NOT NULL CHECK (amount_paise > 0),
  currency TEXT NOT NULL DEFAULT 'INR' CHECK (currency = 'INR'),
  snapshot_json TEXT NOT NULL,
  issued_by TEXT NOT NULL DEFAULT 'SYSTEM',
  issued_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_receipts_unique_active_payment
  ON receipts(payment_id) WHERE status = 'ISSUED' AND replaces_receipt_id IS NULL;
CREATE INDEX IF NOT EXISTS idx_receipts_booking ON receipts(booking_id);

-- 5. Separate Refund Ledger & Refund Documentation
CREATE TABLE IF NOT EXISTS refunds (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  refund_ref TEXT NOT NULL UNIQUE,
  refund_doc_number TEXT NOT NULL UNIQUE,
  booking_id INTEGER NOT NULL REFERENCES event_bookings(id) ON DELETE RESTRICT,
  payment_id INTEGER NOT NULL REFERENCES payments(id) ON DELETE RESTRICT,
  receipt_id INTEGER DEFAULT NULL REFERENCES receipts(id) ON DELETE RESTRICT,
  cashfree_order_id TEXT NOT NULL,
  cashfree_refund_id TEXT NOT NULL UNIQUE,
  cf_refund_id TEXT DEFAULT NULL,
  amount_paise INTEGER NOT NULL CHECK (amount_paise > 0),
  currency TEXT NOT NULL DEFAULT 'INR' CHECK (currency = 'INR'),
  refund_type TEXT NOT NULL CHECK (refund_type IN ('FULL', 'PARTIAL')),
  status TEXT NOT NULL DEFAULT 'INITIATED' CHECK (status IN ('INITIATED', 'PENDING', 'SUCCESS', 'FAILED', 'CANCELLED')),
  reason TEXT NOT NULL,
  initiated_by_id INTEGER DEFAULT NULL REFERENCES admin_users(id) ON DELETE SET NULL,
  initiated_by_email TEXT NOT NULL,
  gateway_status TEXT DEFAULT NULL,
  gateway_response_json TEXT NOT NULL DEFAULT '{}',
  verified_at TEXT DEFAULT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_refunds_booking ON refunds(booking_id);
CREATE INDEX IF NOT EXISTS idx_refunds_payment ON refunds(payment_id);
CREATE INDEX IF NOT EXISTS idx_refunds_status ON refunds(status);

-- 6. Payment Reconciliation Runs & Discrepancy Items
CREATE TABLE IF NOT EXISTS reconciliation_runs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  run_ref TEXT NOT NULL UNIQUE,
  triggered_by_id INTEGER DEFAULT NULL REFERENCES admin_users(id) ON DELETE SET NULL,
  triggered_by_email TEXT NOT NULL,
  total_checked INTEGER NOT NULL DEFAULT 0,
  matched_count INTEGER NOT NULL DEFAULT 0,
  discrepancy_count INTEGER NOT NULL DEFAULT 0,
  pending_count INTEGER NOT NULL DEFAULT 0,
  failed_count INTEGER NOT NULL DEFAULT 0,
  summary_json TEXT NOT NULL DEFAULT '{}',
  started_at TEXT NOT NULL DEFAULT (datetime('now')),
  completed_at TEXT DEFAULT NULL
);

CREATE TABLE IF NOT EXISTS reconciliation_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  run_id INTEGER NOT NULL REFERENCES reconciliation_runs(id) ON DELETE CASCADE,
  booking_id INTEGER DEFAULT NULL REFERENCES event_bookings(id) ON DELETE SET NULL,
  payment_id INTEGER DEFAULT NULL REFERENCES payments(id) ON DELETE SET NULL,
  cashfree_order_id TEXT NOT NULL,
  internal_status TEXT,
  gateway_status TEXT,
  internal_amount_paise INTEGER,
  gateway_amount_paise INTEGER,
  category TEXT NOT NULL CHECK (category IN (
    'MATCHED',
    'MISSING_INTERNAL',
    'GATEWAY_DISCREPANCY',
    'PENDING_ORDER',
    'FAILED_ATTEMPT',
    'DUPLICATE_EVENT',
    'REFUND_DISCREPANCY',
    'AMOUNT_MISMATCH'
  )),
  resolution_status TEXT NOT NULL DEFAULT 'OPEN' CHECK (resolution_status IN ('OPEN', 'INVESTIGATING', 'RESOLVED', 'NOT_REQUIRED')),
  resolution_note TEXT DEFAULT NULL,
  resolved_by_email TEXT DEFAULT NULL,
  resolved_at TEXT DEFAULT NULL,
  details_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_recon_items_run ON reconciliation_items(run_id);
CREATE INDEX IF NOT EXISTS idx_recon_items_category ON reconciliation_items(category);

-- 7. Website & Event CMS Sections (DRAFT -> PREVIEW -> PUBLISH)
CREATE TABLE IF NOT EXISTS cms_sections (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  scope TEXT NOT NULL,
  section_key TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_enabled INTEGER NOT NULL DEFAULT 1 CHECK (is_enabled IN (0, 1)),
  draft_json TEXT NOT NULL DEFAULT '{}',
  published_json TEXT NOT NULL DEFAULT '{}',
  has_unpublished_changes INTEGER NOT NULL DEFAULT 0 CHECK (has_unpublished_changes IN (0, 1)),
  draft_updated_by TEXT DEFAULT NULL,
  published_by TEXT DEFAULT NULL,
  published_at TEXT DEFAULT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(scope, section_key)
);
CREATE INDEX IF NOT EXISTS idx_cms_scope_order ON cms_sections(scope, sort_order);

-- 8. Business, Receipt & Tax Configuration (Configurable, Never Fabricated)
CREATE TABLE IF NOT EXISTS site_settings (
  setting_key TEXT PRIMARY KEY,
  value_json TEXT NOT NULL,
  updated_by TEXT DEFAULT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
