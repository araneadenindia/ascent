import type { DynamicPricingConfig, TicketPricingBreakdown } from "@/lib/eventPricing";

export interface PublicEventItem {
  id: number;
  slug: string;
  name: string;
  tagline: string;
  description: string;
  eventDate: string;
  venue: string;
  status: "UPCOMING" | "LIVE" | "SOLD_OUT" | "CLOSED" | "COMPLETED";
  ticketPriceInr: number;
  buyCount: number;
  freeCount: number;
  maxPerBooking: number;
  bookingEnabled: boolean;
  canBook: boolean;
  salesCloseAt: string | null;
  pendingExpiryMinutes: number;
  config: {
    countdownTarget?: string;
    timezone?: string;
    foodOffer?: string;
    foodNote?: string;
  };
  pricing?: DynamicPricingConfig;
  inventory: {
    totalCapacity: number | null;
    remainingCapacity: number | null;
    confirmedAttendees: number;
  };
}

export interface CreateBookingPayload {
  fullName: string;
  mobile: string;
  email: string;
  attendees: number;
}

export interface CreateBookingResponse {
  bookingRef: string;
  bookingStatus: string;
  orderId: string;
  paymentSessionId: string;
  environment: "sandbox" | "production";
  expiresAt: string;
  pricing: TicketPricingBreakdown;
}

export interface VerifiedBookingDetails {
  bookingRef: string;
  eventName: string;
  eventSlug: string;
  eventDate: string;
  venue: string;
  customerName: string;
  mobile: string;
  email: string;
  totalAttendees: number;
  paidTickets: number;
  complimentaryTickets: number;
  unitPrice: number;
  totalPayable: number;
  savingsAmount: number;
  currency: "INR";
  bookingStatus: "PENDING" | "CONFIRMED" | "FAILED" | "CANCELLED" | "EXPIRED";
  paymentStatus: "INITIATED" | "PENDING" | "SUCCESS" | "FAILED" | "CANCELLED" | "USER_DROPPED";
  orderId: string;
  paymentReference: string | null;
  paymentMethod: string | null;
  verifiedAt: string | null;
  receiptNumber?: string | null;
  environment: "sandbox" | "production";
}

export interface AdminSummaryResponse {
  event: PublicEventItem;
  inventory: {
    totalCapacity: number | null;
    confirmedAttendees: number;
    paidTickets: number;
    complimentaryTickets: number;
    confirmedRevenueInr: number;
    pendingAttendees: number;
    remainingCapacity: number | null;
  };
  statusBreakdown: Array<{ booking_status: string; count: number }>;
  paymentEnvironment: "sandbox" | "production";
}

export interface AdminBookingRow {
  id: number;
  booking_ref: string;
  customer_name: string;
  mobile: string;
  email: string;
  total_attendees: number;
  paid_tickets: number;
  complimentary_tickets: number;
  total_payable: number;
  savings_amount: number;
  booking_status: string;
  cashfree_order_id: string | null;
  cashfree_payment_id: string | null;
  payment_status: string | null;
  payment_method: string | null;
  environment: string | null;
  verified_at: string | null;
  created_at: string;
}

export const FALLBACK_NYE_EVENT: PublicEventItem = {
  id: 1,
  slug: "new-year-eve-2027",
  name: "ASCENT NEW YEAR EVE 2027",
  tagline: "Celebrate. Dance. Welcome 2027!",
  description:
    "Get ready for an unforgettable New Year's Eve celebration at ASCENT ECO RESORT! Celebrate the arrival of 2027 with an exciting night filled with music, dance, delicious food and unforgettable memories.",
  eventDate: "2026-12-31T19:00:00+05:30",
  venue:
    "ASCENT Eco Resorts & Conventions, Kanavaram, Near Raki Avenues, Chakradwarabandam, Rajahmundry",
  status: "UPCOMING",
  ticketPriceInr: 999,
  buyCount: 5,
  freeCount: 1,
  maxPerBooking: 24,
  bookingEnabled: true,
  canBook: true,
  salesCloseAt: "2026-12-31T23:30:00+05:30",
  pendingExpiryMinutes: 15,
  config: {
    countdownTarget: "2027-01-01T00:00:00+05:30",
    timezone: "Asia/Kolkata",
    foodOffer: "50% OFF ON FOOD & BEVERAGES",
    foodNote:
      "Food & beverages are billed separately at the venue and are not included in the entry pass.",
  },
  inventory: {
    totalCapacity: null,
    remainingCapacity: null,
    confirmedAttendees: 0,
  },
};

async function parseJsonResponse<T>(res: Response): Promise<T> {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(
      typeof data?.error === "string"
        ? data.error
        : `Request failed with status ${res.status}`
    );
  }
  return data as T;
}

export async function fetchPublicCmsScope(
  scope: string,
  preview = false
): Promise<{
  scope: string;
  preview?: boolean;
  orderedKeys: string[];
  sections: Record<string, Record<string, unknown>>;
}> {
  const endpoint = preview
    ? `/api/admin/cms/preview/${encodeURIComponent(scope)}`
    : `/api/cms/public/${encodeURIComponent(scope)}`;
  const res = await fetch(endpoint, { credentials: "include" });
  return parseJsonResponse(res);
}

export async function fetchEvents(): Promise<PublicEventItem[]> {
  const res = await fetch("/api/events");
  const data = await parseJsonResponse<{ events: PublicEventItem[] }>(res);
  return data.events;
}

export async function fetchEventBySlug(slug: string): Promise<PublicEventItem> {
  const res = await fetch(`/api/events/${encodeURIComponent(slug)}`);
  const data = await parseJsonResponse<{ event: PublicEventItem }>(res);
  return data.event;
}

export async function createEventBooking(
  slug: string,
  payload: CreateBookingPayload,
  idempotencyKey: string
): Promise<CreateBookingResponse> {
  const res = await fetch(`/api/events/${encodeURIComponent(slug)}/bookings`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Idempotency-Key": idempotencyKey,
    },
    body: JSON.stringify(payload),
  });
  return parseJsonResponse<CreateBookingResponse>(res);
}

export async function verifyBookingPayment(
  bookingRef: string
): Promise<VerifiedBookingDetails> {
  const res = await fetch(`/api/bookings/${encodeURIComponent(bookingRef)}/verify`);
  const data = await parseJsonResponse<{ booking: VerifiedBookingDetails }>(res);
  return data.booking;
}

export async function retryBookingPayment(bookingRef: string): Promise<{
  bookingRef: string;
  orderId: string;
  paymentSessionId: string;
  environment: "sandbox" | "production";
  expiresAt: string;
}> {
  const res = await fetch(`/api/bookings/${encodeURIComponent(bookingRef)}/retry`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
  });
  return parseJsonResponse(res);
}

export async function fetchAdminSummary(
  slug: string,
  adminKey: string
): Promise<AdminSummaryResponse> {
  const res = await fetch(`/api/admin/events/${encodeURIComponent(slug)}/summary`, {
    headers: { "x-admin-key": adminKey },
  });
  return parseJsonResponse<AdminSummaryResponse>(res);
}

export async function fetchAdminBookings(
  slug: string,
  adminKey: string,
  params?: { q?: string; status?: string }
): Promise<AdminBookingRow[]> {
  const qs = new URLSearchParams();
  if (params?.q) qs.set("q", params.q);
  if (params?.status && params.status !== "ALL") qs.set("status", params.status);
  const query = qs.toString() ? `?${qs.toString()}` : "";
  const res = await fetch(
    `/api/admin/events/${encodeURIComponent(slug)}/bookings${query}`,
    {
      headers: { "x-admin-key": adminKey },
    }
  );
  const data = await parseJsonResponse<{ bookings: AdminBookingRow[] }>(res);
  return data.bookings;
}

export async function updateAdminEventConfig(
  slug: string,
  adminKey: string,
  configPatch: {
    totalCapacity?: number | null;
    maxPerBooking?: number;
    bookingEnabled?: boolean;
    salesCloseAt?: string | null;
    status?: string;
  }
): Promise<PublicEventItem> {
  const res = await fetch(`/api/admin/events/${encodeURIComponent(slug)}/config`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      "x-admin-key": adminKey,
    },
    body: JSON.stringify(configPatch),
  });
  const data = await parseJsonResponse<{ event: PublicEventItem }>(res);
  return data.event;
}

export async function downloadAdminBookingsCsv(
  slug: string,
  adminKey: string
): Promise<string> {
  const res = await fetch(
    `/api/admin/events/${encodeURIComponent(slug)}/bookings/export`,
    {
      headers: { "x-admin-key": adminKey },
    }
  );
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err?.error || `CSV export failed (${res.status})`);
  }
  return res.text();
}
