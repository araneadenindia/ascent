-- Migration 003: ASCENT Phase 2.3 Dynamic Ticket Pricing Engine, Version History & Realtime Event Log
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS event_pricing_configs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  event_id INTEGER NOT NULL UNIQUE REFERENCES events(id) ON DELETE CASCADE,
  active_version INTEGER NOT NULL DEFAULT 1,
  -- Base ticket price stored in exact integer paise (99900 = ₹999.00)
  unit_price_paise INTEGER NOT NULL CHECK (unit_price_paise > 0),
  currency TEXT NOT NULL DEFAULT 'INR' CHECK (currency = 'INR'),
  -- Configurable Group Offer
  group_offer_enabled INTEGER NOT NULL DEFAULT 1 CHECK (group_offer_enabled IN (0, 1)),
  group_buy_count INTEGER NOT NULL DEFAULT 5 CHECK (group_buy_count >= 1),
  group_free_count INTEGER NOT NULL DEFAULT 1 CHECK (group_free_count >= 0),
  group_offer_description TEXT NOT NULL DEFAULT 'Buy 5 tickets, Get 1 Free',
  -- Configurable Food & Beverage Offer (separate from entry ticket payment)
  food_offer_enabled INTEGER NOT NULL DEFAULT 1 CHECK (food_offer_enabled IN (0, 1)),
  food_discount_percent INTEGER NOT NULL DEFAULT 50 CHECK (food_discount_percent >= 0 AND food_discount_percent <= 100),
  food_offer_description TEXT NOT NULL DEFAULT '50% off on food and beverages at the venue (billed separately from entry ticket).',
  -- Booking limits & schedule
  min_per_booking INTEGER NOT NULL DEFAULT 1 CHECK (min_per_booking >= 1),
  max_per_booking INTEGER NOT NULL DEFAULT 24 CHECK (max_per_booking >= 1),
  max_inventory INTEGER DEFAULT NULL CHECK (max_inventory IS NULL OR max_inventory >= 0),
  sales_open_at TEXT DEFAULT NULL,
  sales_close_at TEXT DEFAULT NULL,
  -- Pricing Status
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'SCHEDULED', 'DRAFT', 'DISABLED')),
  effective_at TEXT NOT NULL DEFAULT (datetime('now')),
  -- Optional unpublished draft / scheduled next pricing JSON
  draft_json TEXT DEFAULT NULL,
  scheduled_json TEXT DEFAULT NULL,
  scheduled_effective_at TEXT DEFAULT NULL,
  updated_by TEXT DEFAULT 'SYSTEM_SEED',
  published_at TEXT DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS event_pricing_history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  event_id INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  version INTEGER NOT NULL,
  action TEXT NOT NULL CHECK (action IN ('INITIAL_SEED', 'PUBLISHED', 'SCHEDULED', 'ROLLBACK', 'DISABLED')),
  previous_config_json TEXT DEFAULT NULL,
  new_config_json TEXT NOT NULL,
  reason TEXT NOT NULL DEFAULT 'Pricing update',
  changed_by_id INTEGER DEFAULT NULL,
  changed_by_email TEXT NOT NULL,
  effective_at TEXT NOT NULL,
  published_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(event_id, version)
);
CREATE INDEX IF NOT EXISTS idx_pricing_history_event ON event_pricing_history(event_id, version DESC);

CREATE TRIGGER IF NOT EXISTS trg_pricing_history_no_update
BEFORE UPDATE ON event_pricing_history
BEGIN
  SELECT RAISE(ABORT, 'Pricing history is immutable and cannot be modified.');
END;

CREATE TRIGGER IF NOT EXISTS trg_pricing_history_no_delete
BEFORE DELETE ON event_pricing_history
BEGIN
  SELECT RAISE(ABORT, 'Pricing history is immutable and cannot be deleted.');
END;
