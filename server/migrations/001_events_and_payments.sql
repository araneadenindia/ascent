-- Migration 001: ASCENT Events Platform, Bookings, Cashfree Payments & Webhooks
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  tagline TEXT NOT NULL,
  description TEXT NOT NULL,
  event_date TEXT NOT NULL,
  venue TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'UPCOMING' CHECK (status IN ('UPCOMING', 'LIVE', 'SOLD_OUT', 'CLOSED', 'COMPLETED')),
  ticket_price_inr INTEGER NOT NULL CHECK (ticket_price_inr > 0),
  buy_count INTEGER NOT NULL DEFAULT 5 CHECK (buy_count >= 1),
  free_count INTEGER NOT NULL DEFAULT 1 CHECK (free_count >= 0),
  total_capacity INTEGER DEFAULT NULL CHECK (total_capacity IS NULL OR total_capacity >= 0),
  max_per_booking INTEGER NOT NULL DEFAULT 24 CHECK (max_per_booking >= 1),
  booking_enabled INTEGER NOT NULL DEFAULT 1 CHECK (booking_enabled IN (0, 1)),
  sales_close_at TEXT DEFAULT NULL,
  pending_expiry_minutes INTEGER NOT NULL DEFAULT 15 CHECK (pending_expiry_minutes >= 1),
  config_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS event_bookings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  booking_ref TEXT NOT NULL UNIQUE,
  event_id INTEGER NOT NULL REFERENCES events(id) ON DELETE RESTRICT,
  customer_name TEXT NOT NULL,
  mobile TEXT NOT NULL,
  email TEXT NOT NULL,
  total_attendees INTEGER NOT NULL CHECK (total_attendees >= 1),
  paid_tickets INTEGER NOT NULL CHECK (paid_tickets >= 1),
  complimentary_tickets INTEGER NOT NULL CHECK (complimentary_tickets >= 0),
  ticket_unit_price INTEGER NOT NULL CHECK (ticket_unit_price > 0),
  total_payable INTEGER NOT NULL CHECK (total_payable > 0),
  savings_amount INTEGER NOT NULL DEFAULT 0 CHECK (savings_amount >= 0),
  booking_status TEXT NOT NULL DEFAULT 'PENDING' CHECK (booking_status IN ('PENDING', 'CONFIRMED', 'FAILED', 'CANCELLED', 'EXPIRED')),
  expires_at TEXT NOT NULL,
  idempotency_key TEXT UNIQUE,
  notification_status TEXT NOT NULL DEFAULT 'not_sent',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_bookings_event_status ON event_bookings(event_id, booking_status);
CREATE INDEX IF NOT EXISTS idx_bookings_mobile ON event_bookings(mobile);
CREATE INDEX IF NOT EXISTS idx_bookings_name ON event_bookings(customer_name);
CREATE INDEX IF NOT EXISTS idx_bookings_expires ON event_bookings(booking_status, expires_at);

CREATE TABLE IF NOT EXISTS payments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  booking_id INTEGER NOT NULL REFERENCES event_bookings(id) ON DELETE CASCADE,
  cashfree_order_id TEXT NOT NULL UNIQUE,
  cf_order_id TEXT,
  cashfree_payment_id TEXT,
  payment_session_id TEXT,
  amount INTEGER NOT NULL CHECK (amount > 0),
  currency TEXT NOT NULL DEFAULT 'INR' CHECK (currency = 'INR'),
  payment_status TEXT NOT NULL DEFAULT 'INITIATED' CHECK (payment_status IN ('INITIATED', 'PENDING', 'SUCCESS', 'FAILED', 'CANCELLED', 'USER_DROPPED')),
  payment_method TEXT,
  environment TEXT NOT NULL CHECK (environment IN ('sandbox', 'production')),
  raw_status TEXT,
  verified_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_payments_booking ON payments(booking_id);
CREATE INDEX IF NOT EXISTS idx_payments_status ON payments(payment_status);

CREATE TABLE IF NOT EXISTS payment_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  cashfree_event_id TEXT NOT NULL UNIQUE,
  cashfree_order_id TEXT,
  event_type TEXT NOT NULL,
  signature_valid INTEGER NOT NULL CHECK (signature_valid IN (0, 1)),
  processing_status TEXT NOT NULL DEFAULT 'RECEIVED' CHECK (processing_status IN ('RECEIVED', 'PROCESSED', 'IGNORED', 'REJECTED', 'ERROR')),
  payload_hash TEXT NOT NULL,
  received_at TEXT NOT NULL DEFAULT (datetime('now')),
  processed_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_payment_events_order ON payment_events(cashfree_order_id);

CREATE TABLE IF NOT EXISTS admin_audit_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  actor_role TEXT NOT NULL,
  action TEXT NOT NULL,
  target_id TEXT,
  details_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
