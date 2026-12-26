import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import { DatabaseSync } from "node:sqlite";
import { hashPassword } from "./auth.mjs";
import { normalizePricingConfig } from "./pricing.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const defaultDbPath = process.env.VERCEL
  ? path.join("/tmp", "ascent_events.sqlite")
  : path.join(__dirname, "data", "ascent_events.sqlite");
const migrationsDir = path.join(__dirname, "migrations");

function hasColumn(db, tableName, colName) {
  const cols = db.prepare(`PRAGMA table_info(${tableName})`).all();
  return cols.some((c) => c.name === colName);
}

function addColumnIfMissing(db, tableName, colName, definition) {
  if (!hasColumn(db, tableName, colName)) {
    db.exec(`ALTER TABLE ${tableName} ADD COLUMN ${colName} ${definition};`);
  }
}

/**
 * Safely upgrades Phase 2.0 tables to support REFUNDED / PARTIALLY_REFUNDED statuses
 * and immutable historical snapshots without losing any existing rows.
 */
function upgradeLegacyTablesIfNeeded(db) {
  // 1. Events extensions
  addColumnIfMissing(db, "events", "is_published", "INTEGER NOT NULL DEFAULT 1");
  addColumnIfMissing(db, "events", "is_archived", "INTEGER NOT NULL DEFAULT 0");
  addColumnIfMissing(db, "events", "hero_image", "TEXT DEFAULT NULL");

  // 2. Widen event_bookings CHECK constraint if it predates REFUNDED / PARTIALLY_REFUNDED
  const bookingSqlRow = db
    .prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='event_bookings'")
    .get();
  if (bookingSqlRow && !bookingSqlRow.sql.includes("PARTIALLY_REFUNDED")) {
    db.exec("PRAGMA foreign_keys = OFF;");
    db.exec("BEGIN IMMEDIATE;");
    try {
      db.exec(`
        CREATE TABLE event_bookings_v2 (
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
          booking_status TEXT NOT NULL DEFAULT 'PENDING' CHECK (booking_status IN (
            'PENDING', 'CONFIRMED', 'FAILED', 'CANCELLED', 'EXPIRED', 'PARTIALLY_REFUNDED', 'REFUNDED'
          )),
          expires_at TEXT NOT NULL,
          idempotency_key TEXT UNIQUE,
          notification_status TEXT NOT NULL DEFAULT 'not_sent',
          event_name_snapshot TEXT DEFAULT NULL,
          event_date_snapshot TEXT DEFAULT NULL,
          amount_paid_paise INTEGER NOT NULL DEFAULT 0,
          refunded_amount_paise INTEGER NOT NULL DEFAULT 0,
          cancelled_reason TEXT DEFAULT NULL,
          cancelled_at TEXT DEFAULT NULL,
          created_at TEXT NOT NULL DEFAULT (datetime('now')),
          updated_at TEXT NOT NULL DEFAULT (datetime('now'))
        );
        INSERT INTO event_bookings_v2 (
          id, booking_ref, event_id, customer_name, mobile, email,
          total_attendees, paid_tickets, complimentary_tickets,
          ticket_unit_price, total_payable, savings_amount,
          booking_status, expires_at, idempotency_key, notification_status,
          amount_paid_paise, created_at, updated_at
        )
        SELECT
          id, booking_ref, event_id, customer_name, mobile, email,
          total_attendees, paid_tickets, complimentary_tickets,
          ticket_unit_price, total_payable, savings_amount,
          booking_status, expires_at, idempotency_key, notification_status,
          CASE WHEN booking_status = 'CONFIRMED' THEN total_payable * 100 ELSE 0 END,
          created_at, updated_at
        FROM event_bookings;
        DROP TABLE event_bookings;
        ALTER TABLE event_bookings_v2 RENAME TO event_bookings;
        CREATE INDEX IF NOT EXISTS idx_bookings_event_status ON event_bookings(event_id, booking_status);
        CREATE INDEX IF NOT EXISTS idx_bookings_mobile ON event_bookings(mobile);
        CREATE INDEX IF NOT EXISTS idx_bookings_name ON event_bookings(customer_name);
        CREATE INDEX IF NOT EXISTS idx_bookings_expires ON event_bookings(booking_status, expires_at);
      `);
      db.exec("COMMIT;");
    } catch (err) {
      db.exec("ROLLBACK;");
      throw err;
    } finally {
      db.exec("PRAGMA foreign_keys = ON;");
    }
  } else {
    addColumnIfMissing(db, "event_bookings", "event_name_snapshot", "TEXT DEFAULT NULL");
    addColumnIfMissing(db, "event_bookings", "event_date_snapshot", "TEXT DEFAULT NULL");
    addColumnIfMissing(db, "event_bookings", "amount_paid_paise", "INTEGER NOT NULL DEFAULT 0");
    addColumnIfMissing(db, "event_bookings", "refunded_amount_paise", "INTEGER NOT NULL DEFAULT 0");
    addColumnIfMissing(db, "event_bookings", "cancelled_reason", "TEXT DEFAULT NULL");
    addColumnIfMissing(db, "event_bookings", "cancelled_at", "TEXT DEFAULT NULL");
  }

  // 3. Widen payments CHECK constraint for PARTIALLY_REFUNDED & REFUNDED + ledger columns
  const paySqlRow = db
    .prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='payments'")
    .get();
  if (paySqlRow && !paySqlRow.sql.includes("PARTIALLY_REFUNDED")) {
    db.exec("PRAGMA foreign_keys = OFF;");
    db.exec("BEGIN IMMEDIATE;");
    try {
      db.exec(`
        CREATE TABLE payments_v2 (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          txn_ref TEXT UNIQUE,
          booking_id INTEGER NOT NULL REFERENCES event_bookings(id) ON DELETE CASCADE,
          cashfree_order_id TEXT NOT NULL UNIQUE,
          cf_order_id TEXT,
          cashfree_payment_id TEXT,
          payment_session_id TEXT,
          amount INTEGER NOT NULL CHECK (amount > 0),
          amount_paise INTEGER NOT NULL DEFAULT 0,
          currency TEXT NOT NULL DEFAULT 'INR' CHECK (currency = 'INR'),
          payment_status TEXT NOT NULL DEFAULT 'INITIATED' CHECK (payment_status IN (
            'INITIATED', 'PENDING', 'SUCCESS', 'FAILED', 'CANCELLED', 'USER_DROPPED', 'PARTIALLY_REFUNDED', 'REFUNDED'
          )),
          payment_method TEXT,
          environment TEXT NOT NULL CHECK (environment IN ('sandbox', 'production')),
          raw_status TEXT,
          gateway_event_time TEXT DEFAULT NULL,
          gateway_response_json TEXT NOT NULL DEFAULT '{}',
          verified_at TEXT,
          created_at TEXT NOT NULL DEFAULT (datetime('now')),
          updated_at TEXT NOT NULL DEFAULT (datetime('now'))
        );
        INSERT INTO payments_v2 (
          id, txn_ref, booking_id, cashfree_order_id, cf_order_id, cashfree_payment_id,
          payment_session_id, amount, amount_paise, currency, payment_status,
          payment_method, environment, raw_status, verified_at, created_at, updated_at
        )
        SELECT
          id, 'TXN-' || printf('%06d', id), booking_id, cashfree_order_id, cf_order_id,
          cashfree_payment_id, payment_session_id, amount, amount * 100, currency,
          payment_status, payment_method, environment, raw_status, verified_at, created_at, updated_at
        FROM payments;
        DROP TABLE payments;
        ALTER TABLE payments_v2 RENAME TO payments;
        CREATE INDEX IF NOT EXISTS idx_payments_booking ON payments(booking_id);
        CREATE INDEX IF NOT EXISTS idx_payments_status ON payments(payment_status);
      `);
      db.exec("COMMIT;");
    } catch (err) {
      db.exec("ROLLBACK;");
      throw err;
    } finally {
      db.exec("PRAGMA foreign_keys = ON;");
    }
  } else {
    addColumnIfMissing(db, "payments", "txn_ref", "TEXT");
    addColumnIfMissing(db, "payments", "amount_paise", "INTEGER NOT NULL DEFAULT 0");
    addColumnIfMissing(db, "payments", "gateway_event_time", "TEXT DEFAULT NULL");
    addColumnIfMissing(db, "payments", "gateway_response_json", "TEXT NOT NULL DEFAULT '{}'");
  }
}

export const DEFAULT_NYE_CMS_SECTIONS = [
  {
    scope: "event:new-year-eve-2027",
    section_key: "hero",
    title: "Hero Banner & Countdown",
    description: "Main headline, tagline, description, hero image, event date, and countdown target.",
    sort_order: 1,
    content: {
      heading: "ASCENT NEW YEAR EVE 2027",
      tagline: "Celebrate. Dance. Welcome 2027!",
      description:
        "Get ready for an unforgettable New Year's Eve celebration at ASCENT ECO RESORT! Celebrate the arrival of 2027 with an exciting night filled with music, dance, delicious food and unforgettable memories.",
      eventDateLabel: "31 December 2026",
      venueLabel: "ASCENT ECO RESORT, Rajahmundry",
      countdownTarget: "2027-01-01T00:00:00+05:30",
      primaryCtaLabel: "Book Tickets",
      secondaryCtaLabel: "Explore Event",
      secondaryCtaHref: "#highlights",
      heroImageUrl: "",
      heroImageAlt: "ASCENT Eco Resorts poolside grounds — venue for New Year Eve 2027",
      venueCaption:
        "Venue photography shown depicts ASCENT Eco Resorts & Conventions grounds. Group offer: Buy 5 Tickets & Get 1 Free.",
    },
  },
  {
    scope: "event:new-year-eve-2027",
    section_key: "highlights",
    title: "Event Highlights",
    description: "Featured celebration experiences on 31 December 2026.",
    sort_order: 2,
    content: {
      eyebrow: "The Celebration Programme",
      heading: "Five Signature Experiences Under One Night Sky",
      description:
        "From sunset beats across the open lawns to our rain-dance arena, ceremonial midnight cake cutting, and fireworks welcoming 2027.",
      items: [
        {
          index: "01",
          title: "Live DJ & Music",
          summary:
            "Curated high-energy sets across commercial hits, Telugu & Bollywood anthems, and late-night celebration grooves on the open-air lawn.",
        },
        {
          index: "02",
          title: "Grand New Year Cake Cutting",
          summary:
            "A ceremonial celebration cake cutting welcoming 2027 together with friends, families, and resort guests.",
        },
        {
          index: "03",
          title: "Exciting Rain Dance",
          summary:
            "Dance under dedicated rain-shower jets inside ASCENT's purpose-built outdoor rain dance arena with synchronized lighting and beats.",
        },
        {
          index: "04",
          title: "Midnight New Year Countdown",
          summary:
            "A synchronized resort-wide countdown culminating at 12:00 AM IST as we step into 2027 together.",
        },
        {
          index: "05",
          title: "Fireworks Celebration",
          summary:
            "A festive midnight sky illumination above ASCENT's five-acre landscaped resort grounds.",
        },
      ],
    },
  },
  {
    scope: "event:new-year-eve-2027",
    section_key: "food_beverages",
    title: "Food & Beverages",
    description: "Culinary counters, 50% OFF offer banner, and billing disclosure.",
    sort_order: 3,
    content: {
      eyebrow: "Food & Beverage Stalls",
      heading: "A FEAST TO REMEMBER",
      offerBanner: "50% OFF ON FOOD & BEVERAGES",
      offerSubtext:
        "Enjoy flat 50% off across all live food and beverage counters throughout the New Year's Eve celebration.",
      disclosureHeading: "Important Food & Beverage Information",
      disclosureBody:
        "The ₹999 entry pass covers event admission only and does not include food or beverages. Food and beverages are purchased separately at the resort stalls (with the 50% OFF celebration offer applied at the venue).",
      items: [
        { name: "Shawarma", detail: "Freshly carved live-grill rolls served hot through the night." },
        { name: "Special Biryani", detail: "Aromatic festive biryani prepared by the ASCENT culinary kitchen." },
        { name: "Chicken & Veg Starters", detail: "Crisp tandoori and pan-tossed small plates for sharing at your table." },
        { name: "Chinese Cuisine", detail: "Wok-tossed Indo-Chinese favourites cooked fresh to order." },
        { name: "Dessert Stall", detail: "Curated festive sweets and warm desserts to end the year." },
        { name: "Mocktails & Beer", detail: "Crafted non-alcoholic coolers and venue-licensed beverages (age verification applies)." },
      ],
    },
  },
  {
    scope: "event:new-year-eve-2027",
    section_key: "tickets_copy",
    title: "Tickets, Offers & Booking Instructions",
    description: "Editorial headings and booking notes (note: ticket pricing math is system-controlled).",
    sort_order: 4,
    content: {
      eyebrow: "Official Entry Passes & Group Offer",
      heading: "₹999 Per Person — Buy 5 Tickets & Get 1 Free",
      description:
        "For every 5 paid entry tickets, 1 additional complimentary ticket is automatically issued. Use the calculator below to preview your exact payable total before booking.",
      bookingInstructions:
        "Present your verified booking reference or downloadable PDF receipt at the ASCENT Eco Resort entry desk on 31 December 2026.",
      ctaLabel: "BOOK YOUR PASSES",
    },
  },
  {
    scope: "event:new-year-eve-2027",
    section_key: "faqs",
    title: "Event FAQs",
    description: "Frequently asked questions displayed on the event microsite.",
    sort_order: 5,
    content: {
      heading: "Event Questions & Practical Details",
      items: [
        {
          question: "Does the ₹999 entry pass include food and beverages?",
          answer:
            "No. The ₹999 entry pass covers event admission, Live DJ, Rain Dance, Midnight Countdown, Cake Cutting, and Fireworks. Food & beverages are billed separately at the resort stalls with 50% OFF.",
        },
        {
          question: "How does the Buy 5 Tickets & Get 1 Free offer work?",
          answer:
            "Select 6 attendees and you automatically pay for 5 tickets (₹4,995) with 1 complimentary pass included. For 12 attendees, you pay for 10 tickets (₹9,990) and receive 2 complimentary passes.",
        },
        {
          question: "How do I receive my official confirmation and receipt?",
          answer:
            "Immediately after Cashfree payment is verified server-side, your confirmation page displays your unique booking reference and downloadable PDF receipt.",
        },
      ],
    },
  },
  {
    scope: "event:new-year-eve-2027",
    section_key: "contact_footer",
    title: "Contact, Venue & Footer",
    description: "Event helpdesk phone, address, social links, and microsite footer copy.",
    sort_order: 6,
    content: {
      heading: "ASCENT Eco Resorts & Conventions",
      addressText:
        "Ascent Ecoresorts and Conventions, Kanavaram, Near Raki Avenues, Chakradwarabandam, Rajahmundry — just 15 km from the city centre with ample guest parking across five acres.",
      phone: "+91 99661 30202",
      whatsappNumber: "919966150303",
      footerSubtitle: "Hosted by ASCENT Eco Resorts & Conventions, Rajahmundry",
      instagramUrl:
        "https://www.instagram.com/ascent_ecoresorts_conventions?utm_source=ig_web_button_share_sheet&igsh=ZDNlZDc0MzIxNw%3D%3D",
      facebookUrl:
        "https://www.facebook.com/profile.php?id=61584011094797&ref=PROFILE_EDIT_xav_ig_profile_page_web",
      youtubeUrl: "https://www.youtube.com/@ascentecoresorts",
    },
  },
  {
    scope: "site:main",
    section_key: "events_listing_hero",
    title: "Main Site — Events Page Intro",
    description: "Editable heading and subtitle on /events listing page.",
    sort_order: 1,
    content: {
      eyebrow: "ASCENT Celebrations & Ticketed Experiences",
      heading: "Signature Events at Ascent Eco Resorts",
      description:
        "Discover curated seasonal nights, festive galas, and open-air celebrations hosted across our five-acre resort grounds near Rajahmundry.",
    },
  },
];

export const DEFAULT_SITE_SETTINGS = {
  business_profile: {
    legalName: "ASCENT ECO RESORTS & CONVENTIONS",
    address:
      "Kanavaram, Near Raki Avenues, Chakradwarabandam, Rajahmundry, Andhra Pradesh",
    phone: "+91 99661 30202",
    email: "ascentecoresorts@gmail.com",
    website: "https://ascentecoresorts.in",
    gstin: "",
    taxEnabled: false,
    taxLabel: "",
    taxRatePercent: 0,
  },
  receipt_config: {
    receiptPrefix: "ASC-RCP",
    refundPrefix: "ASC-RFN",
    footerNote:
      "This is a computer-generated payment receipt issued after server-side payment verification. Entry passes cover event admission only; food & beverages are billed separately at the venue.",
  },
  cancellation_policy: {
    allowAdminCancellation: true,
    note: "Authorized cancellations and refunds are processed via Cashfree and verified against gateway settlement before marking completed.",
  },
};

export function initDatabase(dbPath = process.env.DB_PATH || defaultDbPath) {
  if (dbPath !== ":memory:") {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }

  const db = new DatabaseSync(dbPath);
  db.exec("PRAGMA journal_mode = WAL;");
  db.exec("PRAGMA foreign_keys = ON;");
  db.exec("PRAGMA busy_timeout = 5000;");

  // Run SQL migrations in deterministic filename order
  const files = fs
    .readdirSync(migrationsDir)
    .filter((f) => f.endsWith(".sql"))
    .sort();

  for (const file of files) {
    const sql = fs.readFileSync(path.join(migrationsDir, file), "utf-8");
    db.exec(sql);
  }

  upgradeLegacyTablesIfNeeded(db);

  // Seed featured event: ASCENT NEW YEAR EVE 2027 (idempotent; capacity stays NULL/configurable)
  const existing = db
    .prepare("SELECT id FROM events WHERE slug = ?")
    .get("new-year-eve-2027");

  if (!existing) {
    db.prepare(`
      INSERT INTO events (
        slug, name, tagline, description, event_date, venue, status,
        ticket_price_inr, buy_count, free_count, total_capacity,
        max_per_booking, booking_enabled, is_published, is_archived,
        sales_close_at, pending_expiry_minutes, config_json
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 0, ?, ?, ?)
    `).run(
      "new-year-eve-2027",
      "ASCENT NEW YEAR EVE 2027",
      "Celebrate. Dance. Welcome 2027!",
      "Get ready for an unforgettable New Year's Eve celebration at ASCENT ECO RESORT! Celebrate the arrival of 2027 with an exciting night filled with music, dance, delicious food and unforgettable memories.",
      "2026-12-31T19:00:00+05:30",
      "ASCENT Eco Resorts & Conventions, Kanavaram, Near Raki Avenues, Chakradwarabandam, Rajahmundry",
      "UPCOMING",
      999,
      5,
      1,
      null,
      24,
      1,
      "2026-12-31T23:30:00+05:30",
      15,
      JSON.stringify({
        countdownTarget: "2027-01-01T00:00:00+05:30",
        timezone: "Asia/Kolkata",
        foodOffer: "50% OFF ON FOOD & BEVERAGES",
        foodNote:
          "Food & beverages are billed separately at the venue and are not included in the entry pass.",
      })
    );
  }

  // Seed default CMS sections idempotently
  const nowIso = new Date().toISOString();
  const insertCms = db.prepare(`
    INSERT OR IGNORE INTO cms_sections (
      scope, section_key, title, description, sort_order, is_enabled,
      draft_json, published_json, has_unpublished_changes, published_by, published_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, 1, ?, ?, 0, 'SYSTEM_SEED', ?, ?)
  `);
  for (const sec of DEFAULT_NYE_CMS_SECTIONS) {
    const serialized = JSON.stringify(sec.content);
    insertCms.run(
      sec.scope,
      sec.section_key,
      sec.title,
      sec.description,
      sec.sort_order,
      serialized,
      serialized,
      nowIso,
      nowIso
    );
  }

  // Seed default site settings idempotently
  const insertSetting = db.prepare(`
    INSERT OR IGNORE INTO site_settings (setting_key, value_json, updated_by, updated_at)
    VALUES (?, ?, 'SYSTEM_SEED', ?)
  `);
  for (const [k, v] of Object.entries(DEFAULT_SITE_SETTINGS)) {
    insertSetting.run(k, JSON.stringify(v), nowIso);
  }

  // Seed default dynamic pricing configuration for featured event idempotently
  const nyeEventRow = db.prepare("SELECT * FROM events WHERE slug = ?").get("new-year-eve-2027");
  if (nyeEventRow) {
    const existingPricing = db
      .prepare("SELECT id FROM event_pricing_configs WHERE event_id = ?")
      .get(nyeEventRow.id);
    if (!existingPricing) {
      const initialConfig = normalizePricingConfig({
        version: 1,
        unitPricePaise: (nyeEventRow.ticket_price_inr || 999) * 100,
        groupOfferEnabled: true,
        groupBuyCount: nyeEventRow.buy_count || 5,
        groupFreeCount: nyeEventRow.free_count ?? 1,
        groupOfferDescription: `Buy ${nyeEventRow.buy_count || 5} tickets, Get ${nyeEventRow.free_count ?? 1} Free`,
        foodOfferEnabled: true,
        foodDiscountPercent: 50,
        foodOfferDescription: "50% off on food and beverages at the venue (billed separately from entry ticket).",
        minPerBooking: 1,
        maxPerBooking: nyeEventRow.max_per_booking || 24,
        maxInventory: nyeEventRow.total_capacity ?? null,
        salesOpenAt: null,
        salesCloseAt: nyeEventRow.sales_close_at ?? null,
        status: "ACTIVE",
        effectiveAt: nowIso,
      });

      db.prepare(`
        INSERT INTO event_pricing_configs (
          event_id, active_version, unit_price_paise, currency,
          group_offer_enabled, group_buy_count, group_free_count, group_offer_description,
          food_offer_enabled, food_discount_percent, food_offer_description,
          min_per_booking, max_per_booking, max_inventory, sales_open_at, sales_close_at,
          status, effective_at, updated_by, published_at, updated_at
        ) VALUES (?, 1, ?, 'INR', 1, ?, ?, ?, 1, 50, ?, ?, ?, ?, NULL, ?, 'ACTIVE', ?, 'SYSTEM_SEED', ?, ?)
      `).run(
        nyeEventRow.id,
        initialConfig.unitPricePaise,
        initialConfig.groupBuyCount,
        initialConfig.groupFreeCount,
        initialConfig.groupOfferDescription,
        initialConfig.foodOfferDescription,
        initialConfig.minPerBooking,
        initialConfig.maxPerBooking,
        initialConfig.maxInventory,
        initialConfig.salesCloseAt,
        nowIso,
        nowIso,
        nowIso
      );

      db.prepare(`
        INSERT OR IGNORE INTO event_pricing_history (
          event_id, version, action, previous_config_json, new_config_json,
          reason, changed_by_email, effective_at, published_at
        ) VALUES (?, 1, 'INITIAL_SEED', NULL, ?, 'Initial event launch pricing', 'SYSTEM_SEED', ?, ?)
      `).run(nyeEventRow.id, JSON.stringify(initialConfig), nowIso, nowIso);
    }
  }

  // Provision initial SUPER_ADMIN ONLY from server environment variables when zero admins exist
  const adminCount = db.prepare("SELECT COUNT(*) AS cnt FROM admin_users").get().cnt;
  if (
    adminCount === 0 &&
    process.env.INITIAL_ADMIN_EMAIL &&
    process.env.INITIAL_ADMIN_PASSWORD
  ) {
    const email = process.env.INITIAL_ADMIN_EMAIL.trim().toLowerCase();
    const name = (process.env.INITIAL_ADMIN_NAME || "ASCENT Super Admin").trim();
    const passwordHash = hashPassword(process.env.INITIAL_ADMIN_PASSWORD);
    db.prepare(`
      INSERT INTO admin_users (email, name, role, password_hash, is_active, created_at, updated_at)
      VALUES (?, ?, 'SUPER_ADMIN', ?, 1, ?, ?)
    `).run(email, name, passwordHash, nowIso, nowIso);
  }

  return db;
}

export function getSiteSetting(db, key) {
  const row = db.prepare("SELECT value_json FROM site_settings WHERE setting_key = ?").get(key);
  if (!row) return DEFAULT_SITE_SETTINGS[key] || null;
  try {
    return JSON.parse(row.value_json);
  } catch {
    return DEFAULT_SITE_SETTINGS[key] || null;
  }
}

export function appendBookingTimeline(
  db,
  {
    bookingId,
    paymentId = null,
    eventType,
    actorType = "SYSTEM",
    actorLabel = "SYSTEM",
    summary,
    metadata = {},
    createdAt = new Date().toISOString(),
  }
) {
  db.prepare(`
    INSERT INTO booking_timeline_events (
      booking_id, payment_id, event_type, actor_type, actor_label, summary, metadata_json, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    bookingId,
    paymentId,
    eventType,
    actorType,
    actorLabel,
    summary,
    JSON.stringify(metadata),
    createdAt
  );
}

/**
 * Generates a collision-proof sequential document number inside an active transaction or atomic update.
 * Receipt numbers are never reused even after void/replacement.
 */
export function getNextSequenceNumber(db, prefix) {
  const year = new Date().getUTCFullYear();
  const seqKey = `${prefix}-${year}`;
  db.prepare("INSERT OR IGNORE INTO receipt_sequences (seq_key, last_number) VALUES (?, 0)").run(
    seqKey
  );
  db.prepare("UPDATE receipt_sequences SET last_number = last_number + 1 WHERE seq_key = ?").run(
    seqKey
  );
  const next = db
    .prepare("SELECT last_number FROM receipt_sequences WHERE seq_key = ?")
    .get(seqKey).last_number;
  return `${prefix}-${year}-${String(next).padStart(5, "0")}`;
}

/**
 * Issues an immutable payment receipt strictly for a server-verified SUCCESS payment.
 * Idempotent: returns existing active receipt for the payment if already issued.
 */
export function issueImmutableReceipt(db, { bookingId, paymentId, issuedBy = "SYSTEM" }) {
  const existing = db
    .prepare(
      "SELECT * FROM receipts WHERE payment_id = ? AND status = 'ISSUED' AND replaces_receipt_id IS NULL"
    )
    .get(paymentId);
  if (existing) return { receipt: existing, created: false };

  const payment = db.prepare("SELECT * FROM payments WHERE id = ?").get(paymentId);
  if (!payment || !["SUCCESS", "PARTIALLY_REFUNDED", "REFUNDED"].includes(payment.payment_status)) {
    throw new Error("Receipts can only be generated for server-verified successful payments.");
  }

  const booking = db
    .prepare(`
      SELECT b.*, e.name AS current_event_name, e.event_date AS current_event_date, e.venue AS current_venue
      FROM event_bookings b
      JOIN events e ON e.id = b.event_id
      WHERE b.id = ?
    `)
    .get(bookingId);
  if (!booking) throw new Error("Booking not found for receipt generation.");

  const business = getSiteSetting(db, "business_profile");
  const receiptCfg = getSiteSetting(db, "receipt_config");
  const receiptNumber = getNextSequenceNumber(db, receiptCfg.receiptPrefix || "ASC-RCP");
  const amountPaise = payment.amount_paise || payment.amount * 100;

  const isTaxInvoice = Boolean(
    business.taxEnabled && business.gstin && Number(business.taxRatePercent) > 0
  );
  const receiptType = isTaxInvoice ? "TAX_INVOICE" : "PAYMENT_RECEIPT";

  // Exact integer-paise math for subtotal/discount/tax
  const grossPaise = booking.total_attendees * booking.ticket_unit_price * 100;
  const discountPaise = booking.savings_amount * 100;
  let taxablePaise = amountPaise;
  let taxAmountPaise = 0;
  if (isTaxInvoice) {
    const rate = Number(business.taxRatePercent);
    taxablePaise = Math.round((amountPaise * 100) / (100 + rate));
    taxAmountPaise = amountPaise - taxablePaise;
  }

  const nowIso = new Date().toISOString();
  const snapshot = {
    receiptNumber,
    receiptType,
    issuedAtUtc: nowIso,
    business: {
      legalName: business.legalName,
      address: business.address,
      phone: business.phone,
      email: business.email,
      gstin: business.gstin || null,
    },
    booking: {
      bookingRef: booking.booking_ref,
      customerName: booking.customer_name,
      mobile: booking.mobile,
      email: booking.email,
      eventName: booking.event_name_snapshot || booking.current_event_name,
      eventDate: booking.event_date_snapshot || booking.current_event_date,
      venue: booking.current_venue,
      totalAttendees: booking.total_attendees,
      paidTickets: booking.paid_tickets,
      complimentaryTickets: booking.complimentary_tickets,
      unitPriceInr: booking.ticket_unit_price,
    },
    payment: {
      txnRef: payment.txn_ref || `TXN-${String(payment.id).padStart(6, "0")}`,
      cashfreeOrderId: payment.cashfree_order_id,
      cashfreePaymentId: payment.cashfree_payment_id,
      paymentMethod: payment.payment_method,
      paymentStatus: "SUCCESS",
      verifiedAtUtc: payment.verified_at || nowIso,
      environment: payment.environment,
    },
    financials: {
      currency: "INR",
      grossPaise,
      discountPaise,
      taxEnabled: isTaxInvoice,
      taxLabel: isTaxInvoice ? business.taxLabel || "GST" : null,
      taxRatePercent: isTaxInvoice ? Number(business.taxRatePercent) : 0,
      taxablePaise,
      taxAmountPaise,
      totalPaidPaise: amountPaise,
    },
    footerNote: receiptCfg.footerNote,
  };

  const inserted = db
    .prepare(`
      INSERT INTO receipts (
        receipt_number, booking_id, payment_id, receipt_type, status,
        amount_paise, currency, snapshot_json, issued_by, issued_at
      ) VALUES (?, ?, ?, ?, 'ISSUED', ?, 'INR', ?, ?, ?)
    `)
    .run(
      receiptNumber,
      bookingId,
      paymentId,
      receiptType,
      amountPaise,
      JSON.stringify(snapshot),
      issuedBy,
      nowIso
    );

  appendBookingTimeline(db, {
    bookingId,
    paymentId,
    eventType: "RECEIPT_GENERATED",
    actorType: "SYSTEM",
    actorLabel: issuedBy,
    summary: `Immutable receipt ${receiptNumber} issued`,
    metadata: { receiptNumber, receiptType, amountPaise },
    createdAt: nowIso,
  });

  const receipt = db.prepare("SELECT * FROM receipts WHERE id = ?").get(inserted.lastInsertRowid);
  return { receipt, created: true };
}

/**
 * Releases expired PENDING bookings so their temporarily reserved inventory becomes available again.
 */
export function releaseExpiredPendingBookings(db) {
  const nowIso = new Date().toISOString();
  const expiredRows = db
    .prepare(`
      SELECT id FROM event_bookings
      WHERE booking_status = 'PENDING' AND expires_at <= ?
    `)
    .all(nowIso);

  if (expiredRows.length === 0) return 0;

  db.prepare(`
    UPDATE event_bookings
    SET booking_status = 'EXPIRED', updated_at = ?
    WHERE booking_status = 'PENDING' AND expires_at <= ?
  `).run(nowIso, nowIso);

  db.prepare(`
    UPDATE payments
    SET payment_status = 'CANCELLED', updated_at = ?
    WHERE payment_status IN ('INITIATED', 'PENDING')
      AND booking_id IN (SELECT id FROM event_bookings WHERE booking_status = 'EXPIRED')
  `).run(nowIso);

  for (const row of expiredRows) {
    appendBookingTimeline(db, {
      bookingId: row.id,
      eventType: "BOOKING_EXPIRED",
      actorType: "SYSTEM",
      actorLabel: "SYSTEM",
      summary: "Pending booking expired and held passes were released",
      createdAt: nowIso,
    });
  }

  return expiredRows.length;
}

export function getEventInventorySnapshot(db, event) {
  releaseExpiredPendingBookings(db);
  const counts = db
    .prepare(`
      SELECT
        COALESCE(SUM(CASE WHEN booking_status IN ('CONFIRMED', 'PARTIALLY_REFUNDED') THEN total_attendees ELSE 0 END), 0) AS confirmed_attendees,
        COALESCE(SUM(CASE WHEN booking_status IN ('CONFIRMED', 'PARTIALLY_REFUNDED') THEN paid_tickets ELSE 0 END), 0) AS confirmed_paid_tickets,
        COALESCE(SUM(CASE WHEN booking_status IN ('CONFIRMED', 'PARTIALLY_REFUNDED') THEN complimentary_tickets ELSE 0 END), 0) AS confirmed_free_tickets,
        COALESCE(SUM(CASE WHEN booking_status IN ('CONFIRMED', 'PARTIALLY_REFUNDED', 'REFUNDED') THEN amount_paid_paise ELSE 0 END), 0) AS gross_revenue_paise,
        COALESCE(SUM(CASE WHEN booking_status IN ('CONFIRMED', 'PARTIALLY_REFUNDED', 'REFUNDED') THEN refunded_amount_paise ELSE 0 END), 0) AS refunded_paise,
        COALESCE(SUM(CASE WHEN booking_status = 'PENDING' THEN total_attendees ELSE 0 END), 0) AS pending_attendees
      FROM event_bookings
      WHERE event_id = ?
    `)
    .get(event.id);

  const totalCapacity = event.total_capacity;
  const remainingCapacity =
    totalCapacity === null
      ? null
      : Math.max(0, totalCapacity - counts.confirmed_attendees - counts.pending_attendees);

  return {
    totalCapacity,
    confirmedAttendees: counts.confirmed_attendees,
    paidTickets: counts.confirmed_paid_tickets,
    complimentaryTickets: counts.confirmed_free_tickets,
    confirmedPaidTickets: counts.confirmed_paid_tickets,
    confirmedFreeTickets: counts.confirmed_free_tickets,
    confirmedRevenueInr: Math.round(counts.gross_revenue_paise / 100),
    confirmedRevenue: Math.round(counts.gross_revenue_paise / 100),
    grossRevenuePaise: counts.gross_revenue_paise,
    refundedPaise: counts.refunded_paise,
    netRevenuePaise: counts.gross_revenue_paise - counts.refunded_paise,
    pendingAttendees: counts.pending_attendees,
    remainingCapacity,
  };
}

export function getActivePricingConfig(db, eventRow) {
  if (!eventRow) return null;
  let row = db
    .prepare("SELECT * FROM event_pricing_configs WHERE event_id = ?")
    .get(eventRow.id);

  // Auto-promote scheduled pricing if its effective time has arrived
  if (row && row.scheduled_json && row.scheduled_effective_at) {
    if (new Date(row.scheduled_effective_at).getTime() <= Date.now()) {
      const nextCfg = normalizePricingConfig(JSON.parse(row.scheduled_json));
      const nextVersion = (row.active_version || 1) + 1;
      const nowIso = new Date().toISOString();
      const prevCfg = normalizePricingConfig(row);

      db.exec("BEGIN IMMEDIATE");
      try {
        db.prepare(`
          UPDATE event_pricing_configs
          SET active_version = ?, unit_price_paise = ?, group_offer_enabled = ?,
              group_buy_count = ?, group_free_count = ?, group_offer_description = ?,
              food_offer_enabled = ?, food_discount_percent = ?, food_offer_description = ?,
              min_per_booking = ?, max_per_booking = ?, max_inventory = ?,
              sales_open_at = ?, sales_close_at = ?, status = 'ACTIVE',
              effective_at = ?, scheduled_json = NULL, scheduled_effective_at = NULL,
              published_at = ?, updated_at = ?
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
          row.scheduled_effective_at,
          nowIso,
          nowIso,
          eventRow.id
        );
        db.prepare(`
          UPDATE events
          SET ticket_price_inr = ?, buy_count = ?, free_count = ?, max_per_booking = ?,
              total_capacity = ?, sales_close_at = ?, updated_at = ?
          WHERE id = ?
        `).run(
          nextCfg.unitPriceInr,
          nextCfg.groupBuyCount,
          nextCfg.groupFreeCount,
          nextCfg.maxPerBooking,
          nextCfg.maxInventory,
          nextCfg.salesCloseAt,
          nowIso,
          eventRow.id
        );
        db.prepare(`
          INSERT INTO event_pricing_history (
            event_id, version, action, previous_config_json, new_config_json,
            reason, changed_by_email, effective_at, published_at
          ) VALUES (?, ?, 'PUBLISHED', ?, ?, 'Scheduled pricing activated automatically', 'SYSTEM_SCHEDULER', ?, ?)
        `).run(
          eventRow.id,
          nextVersion,
          JSON.stringify(prevCfg),
          JSON.stringify({ ...nextCfg, version: nextVersion }),
          row.scheduled_effective_at,
          nowIso
        );
        db.exec("COMMIT");
      } catch {
        db.exec("ROLLBACK");
      }
      row = db.prepare("SELECT * FROM event_pricing_configs WHERE event_id = ?").get(eventRow.id);
    }
  }

  if (!row) {
    return normalizePricingConfig({
      version: 1,
      unitPriceInr: eventRow.ticket_price_inr,
      groupBuyCount: eventRow.buy_count,
      groupFreeCount: eventRow.free_count,
      minPerBooking: 1,
      maxPerBooking: eventRow.max_per_booking,
      maxInventory: eventRow.total_capacity,
      salesCloseAt: eventRow.sales_close_at,
      status: "ACTIVE",
    });
  }

  return normalizePricingConfig(row);
}

export function generateTxnRef() {
  const stamp = Date.now().toString(36).toUpperCase();
  const rand = crypto.randomBytes(3).toString("hex").toUpperCase();
  return `TXN-${stamp}-${rand}`;
}
