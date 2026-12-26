/**
 * Single trusted backend pricing & configurable group offer calculation engine.
 * All monetary arithmetic uses EXACT integer paise (1 INR = 100 paise).
 * Zero hardcoded ticket prices or offer ratios — always reads stored pricing config.
 */

export function normalizePricingConfig(rowOrObj = {}) {
  const unitPricePaise = Number.isInteger(rowOrObj.unit_price_paise)
    ? rowOrObj.unit_price_paise
    : Number.isInteger(rowOrObj.unitPricePaise)
    ? rowOrObj.unitPricePaise
    : Math.round(Number(rowOrObj.unitPriceInr ?? rowOrObj.ticket_price_inr ?? 999) * 100);

  const groupOfferEnabled =
    rowOrObj.group_offer_enabled !== undefined
      ? Boolean(rowOrObj.group_offer_enabled)
      : rowOrObj.groupOfferEnabled !== undefined
      ? Boolean(rowOrObj.groupOfferEnabled)
      : true;

  const groupBuyCount = Math.max(
    1,
    Math.floor(Number(rowOrObj.group_buy_count ?? rowOrObj.groupBuyCount ?? rowOrObj.buy_count ?? 5))
  );
  const groupFreeCount = Math.max(
    0,
    Math.floor(Number(rowOrObj.group_free_count ?? rowOrObj.groupFreeCount ?? rowOrObj.free_count ?? 1))
  );

  const foodOfferEnabled =
    rowOrObj.food_offer_enabled !== undefined
      ? Boolean(rowOrObj.food_offer_enabled)
      : rowOrObj.foodOfferEnabled !== undefined
      ? Boolean(rowOrObj.foodOfferEnabled)
      : true;

  const foodDiscountPercent = Math.min(
    100,
    Math.max(0, Math.floor(Number(rowOrObj.food_discount_percent ?? rowOrObj.foodDiscountPercent ?? 50)))
  );

  const minPerBooking = Math.max(
    1,
    Math.floor(Number(rowOrObj.min_per_booking ?? rowOrObj.minPerBooking ?? 1))
  );
  const maxPerBooking = Math.max(
    minPerBooking,
    Math.min(100, Math.floor(Number(rowOrObj.max_per_booking ?? rowOrObj.maxPerBooking ?? 24)))
  );

  const maxInventoryRaw =
    rowOrObj.max_inventory !== undefined
      ? rowOrObj.max_inventory
      : rowOrObj.maxInventory !== undefined
      ? rowOrObj.maxInventory
      : rowOrObj.total_capacity ?? null;
  const maxInventory =
    maxInventoryRaw === null || maxInventoryRaw === "" || maxInventoryRaw === undefined
      ? null
      : Math.max(0, Math.floor(Number(maxInventoryRaw)));

  return {
    version: Number(rowOrObj.active_version ?? rowOrObj.version ?? 1),
    unitPricePaise,
    unitPriceInr: Math.round(unitPricePaise / 100),
    currency: "INR",
    groupOfferEnabled,
    groupBuyCount,
    groupFreeCount,
    groupOfferDescription:
      String(
        rowOrObj.group_offer_description ??
          rowOrObj.groupOfferDescription ??
          `Buy ${groupBuyCount} tickets, Get ${groupFreeCount} Free`
      ).trim() || `Buy ${groupBuyCount} tickets, Get ${groupFreeCount} Free`,
    foodOfferEnabled,
    foodDiscountPercent,
    foodOfferDescription: String(
      rowOrObj.food_offer_description ??
        rowOrObj.foodOfferDescription ??
        `${foodDiscountPercent}% off on food and beverages at the venue (billed separately from entry ticket).`
    ).trim(),
    minPerBooking,
    maxPerBooking,
    maxInventory,
    salesOpenAt: rowOrObj.sales_open_at ?? rowOrObj.salesOpenAt ?? null,
    salesCloseAt: rowOrObj.sales_close_at ?? rowOrObj.salesCloseAt ?? null,
    status: String(rowOrObj.status || "ACTIVE").toUpperCase(),
    effectiveAt: rowOrObj.effective_at ?? rowOrObj.effectiveAt ?? null,
  };
}

/**
 * Calculates exact ticket pricing breakdown in integer paise from a dynamic pricing config.
 * Supports either:
 *   calculateTicketPricing(attendees, configObject)
 * or legacy compatibility:
 *   calculateTicketPricing(attendees, numericUnitPriceInr, maxPerBooking)
 */
export function calculateTicketPricing(totalAttendees, configOrUnitPrice, legacyMaxPerBooking) {
  const n = Number(totalAttendees);
  const cfg =
    typeof configOrUnitPrice === "object" && configOrUnitPrice !== null
      ? normalizePricingConfig(configOrUnitPrice)
      : normalizePricingConfig({
          unitPriceInr: configOrUnitPrice ?? 999,
          maxPerBooking: legacyMaxPerBooking ?? 24,
        });

  if (!Number.isInteger(n) || n < 1) {
    throw new Error("Total attendees must be a whole number of at least 1.");
  }
  if (n < cfg.minPerBooking) {
    throw new Error(`Minimum ${cfg.minPerBooking} attendee${cfg.minPerBooking === 1 ? "" : "s"} required per booking.`);
  }
  if (n > cfg.maxPerBooking) {
    throw new Error(`Maximum ${cfg.maxPerBooking} attendees allowed per booking.`);
  }

  let complimentaryTickets = 0;
  if (cfg.groupOfferEnabled && cfg.groupBuyCount > 0 && cfg.groupFreeCount > 0) {
    const groupSize = cfg.groupBuyCount + cfg.groupFreeCount;
    complimentaryTickets = Math.floor(n / groupSize) * cfg.groupFreeCount;
  }

  const paidTickets = n - complimentaryTickets;
  const totalPayablePaise = paidTickets * cfg.unitPricePaise;
  const savingsAmountPaise = complimentaryTickets * cfg.unitPricePaise;
  const grossAmountPaise = n * cfg.unitPricePaise;

  return {
    totalAttendees: n,
    paidTickets,
    complimentaryTickets,
    unitPricePaise: cfg.unitPricePaise,
    unitPrice: Math.round(cfg.unitPricePaise / 100),
    grossAmountPaise,
    totalPayablePaise,
    totalPayable: Math.round(totalPayablePaise / 100),
    savingsAmountPaise,
    savingsAmount: Math.round(savingsAmountPaise / 100),
    currency: "INR",
    pricingVersion: cfg.version,
    groupOfferApplied: complimentaryTickets > 0,
    groupOfferEnabled: cfg.groupOfferEnabled,
    groupBuyCount: cfg.groupBuyCount,
    groupFreeCount: cfg.groupFreeCount,
    groupOfferDescription: cfg.groupOfferDescription,
  };
}

export function validatePricingInput(body = {}) {
  const unitPriceInr = Number(body.unitPriceInr);
  if (!Number.isFinite(unitPriceInr) || unitPriceInr < 1 || unitPriceInr > 1000000) {
    throw new Error("Base ticket price must be between ₹1 and ₹10,00,000.");
  }
  const unitPricePaise = Math.round(unitPriceInr * 100);

  const groupOfferEnabled = Boolean(body.groupOfferEnabled);
  const groupBuyCount = Math.floor(Number(body.groupBuyCount ?? 5));
  const groupFreeCount = Math.floor(Number(body.groupFreeCount ?? 1));
  if (groupOfferEnabled) {
    if (!Number.isInteger(groupBuyCount) || groupBuyCount < 1 || groupBuyCount > 50) {
      throw new Error("Paid tickets required for group offer must be between 1 and 50.");
    }
    if (!Number.isInteger(groupFreeCount) || groupFreeCount < 1 || groupFreeCount > 20) {
      throw new Error("Complimentary tickets awarded must be between 1 and 20.");
    }
  }

  const foodOfferEnabled = Boolean(body.foodOfferEnabled);
  const foodDiscountPercent = Math.floor(Number(body.foodDiscountPercent ?? 0));
  if (!Number.isInteger(foodDiscountPercent) || foodDiscountPercent < 0 || foodDiscountPercent > 100) {
    throw new Error("Food & beverage discount percentage must be between 0 and 100.");
  }

  const minPerBooking = Math.floor(Number(body.minPerBooking ?? 1));
  const maxPerBooking = Math.floor(Number(body.maxPerBooking ?? 24));
  if (!Number.isInteger(minPerBooking) || minPerBooking < 1) {
    throw new Error("Minimum attendees per booking must be at least 1.");
  }
  if (!Number.isInteger(maxPerBooking) || maxPerBooking < minPerBooking || maxPerBooking > 100) {
    throw new Error("Maximum attendees per booking must be between minimum and 100.");
  }

  const maxInventory =
    body.maxInventory === null || body.maxInventory === "" || body.maxInventory === undefined
      ? null
      : Math.floor(Number(body.maxInventory));
  if (maxInventory !== null && (!Number.isInteger(maxInventory) || maxInventory < 0)) {
    throw new Error("Maximum ticket inventory must be a whole number of 0 or more, or left blank.");
  }

  return normalizePricingConfig({
    unitPricePaise,
    groupOfferEnabled,
    groupBuyCount: groupBuyCount || 5,
    groupFreeCount: groupFreeCount || 0,
    groupOfferDescription:
      typeof body.groupOfferDescription === "string" && body.groupOfferDescription.trim()
        ? body.groupOfferDescription.trim()
        : `Buy ${groupBuyCount} tickets, Get ${groupFreeCount} Free`,
    foodOfferEnabled,
    foodDiscountPercent,
    foodOfferDescription:
      typeof body.foodOfferDescription === "string" && body.foodOfferDescription.trim()
        ? body.foodOfferDescription.trim()
        : `${foodDiscountPercent}% off on food and beverages at the venue (billed separately from entry ticket).`,
    minPerBooking,
    maxPerBooking,
    maxInventory,
    salesOpenAt: body.salesOpenAt ? String(body.salesOpenAt).trim() : null,
    salesCloseAt: body.salesCloseAt ? String(body.salesCloseAt).trim() : null,
    status: ["ACTIVE", "SCHEDULED", "DRAFT", "DISABLED"].includes(String(body.status || "").toUpperCase())
      ? String(body.status).toUpperCase()
      : "ACTIVE",
  });
}

export function normalizeIndianMobile(raw) {
  if (typeof raw !== "string") return null;
  let digits = raw.replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("91")) {
    digits = digits.slice(2);
  } else if (digits.length === 11 && digits.startsWith("0")) {
    digits = digits.slice(1);
  }
  if (!/^[6-9]\d{9}$/.test(digits)) return null;
  return digits;
}

export function validateEmail(raw) {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim().toLowerCase();
  if (trimmed.length < 5 || trimmed.length > 160) return null;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(trimmed)) return null;
  return trimmed;
}
