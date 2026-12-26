export interface DynamicPricingConfig {
  version: number;
  unitPricePaise: number;
  unitPriceInr: number;
  currency: "INR";
  groupOfferEnabled: boolean;
  groupBuyCount: number;
  groupFreeCount: number;
  groupOfferDescription: string;
  foodOfferEnabled: boolean;
  foodDiscountPercent: number;
  foodOfferDescription: string;
  minPerBooking: number;
  maxPerBooking: number;
  maxInventory: number | null;
  salesOpenAt: string | null;
  salesCloseAt: string | null;
  status: "ACTIVE" | "SCHEDULED" | "DRAFT" | "DISABLED";
  effectiveAt: string | null;
}

export const DEFAULT_PRICING_CONFIG: DynamicPricingConfig = {
  version: 1,
  unitPricePaise: 99900,
  unitPriceInr: 999,
  currency: "INR",
  groupOfferEnabled: true,
  groupBuyCount: 5,
  groupFreeCount: 1,
  groupOfferDescription: "Buy 5 tickets, Get 1 Free",
  foodOfferEnabled: true,
  foodDiscountPercent: 50,
  foodOfferDescription:
    "50% off on food and beverages at the venue (billed separately from entry ticket).",
  minPerBooking: 1,
  maxPerBooking: 24,
  maxInventory: null,
  salesOpenAt: null,
  salesCloseAt: null,
  status: "ACTIVE",
  effectiveAt: null,
};

export interface TicketPricingBreakdown {
  totalAttendees: number;
  paidTickets: number;
  complimentaryTickets: number;
  unitPricePaise: number;
  unitPrice: number;
  grossAmountPaise: number;
  totalPayablePaise: number;
  totalPayable: number;
  savingsAmountPaise: number;
  savingsAmount: number;
  currency: "INR";
  pricingVersion: number;
  groupOfferEnabled: boolean;
  groupBuyCount: number;
  groupFreeCount: number;
  groupOfferDescription: string;
}

/**
 * Mirrors server/pricing.mjs deterministically using integer paise.
 * Reads live server pricing config — never hardcodes ticket prices or offer ratios.
 * Backend independently recomputes and enforces every amount at checkout.
 */
export function calculateTicketPricing(
  attendees: number,
  configOrUnitPrice: DynamicPricingConfig | number = DEFAULT_PRICING_CONFIG
): TicketPricingBreakdown {
  const cfg: DynamicPricingConfig =
    typeof configOrUnitPrice === "number"
      ? {
          ...DEFAULT_PRICING_CONFIG,
          unitPriceInr: configOrUnitPrice,
          unitPricePaise: Math.round(configOrUnitPrice * 100),
        }
      : configOrUnitPrice;

  const safeN = Math.max(
    cfg.minPerBooking || 1,
    Math.floor(Number.isFinite(attendees) ? attendees : 1)
  );

  let complimentaryTickets = 0;
  if (cfg.groupOfferEnabled && cfg.groupBuyCount > 0 && cfg.groupFreeCount > 0) {
    const groupSize = cfg.groupBuyCount + cfg.groupFreeCount;
    complimentaryTickets = Math.floor(safeN / groupSize) * cfg.groupFreeCount;
  }

  const paidTickets = safeN - complimentaryTickets;
  const grossAmountPaise = safeN * cfg.unitPricePaise;
  const totalPayablePaise = paidTickets * cfg.unitPricePaise;
  const savingsAmountPaise = complimentaryTickets * cfg.unitPricePaise;

  return {
    totalAttendees: safeN,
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
    groupOfferEnabled: cfg.groupOfferEnabled,
    groupBuyCount: cfg.groupBuyCount,
    groupFreeCount: cfg.groupFreeCount,
    groupOfferDescription: cfg.groupOfferDescription,
  };
}

export function formatInr(amount: number): string {
  return `₹${new Intl.NumberFormat("en-IN", {
    maximumFractionDigits: 0,
  }).format(amount)}`;
}

export function normalizeIndianMobile(raw: string): string | null {
  const digits = raw.replace(/\D/g, "");
  const normalized =
    digits.length === 12 && digits.startsWith("91")
      ? digits.slice(2)
      : digits.length === 11 && digits.startsWith("0")
      ? digits.slice(1)
      : digits;
  return /^[6-9]\d{9}$/.test(normalized) ? normalized : null;
}

export function validateEmailAddress(raw: string): string | null {
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed || trimmed.length > 254) return null;
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(trimmed) ? trimmed : null;
}
