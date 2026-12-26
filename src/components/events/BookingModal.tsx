import { useEffect, useMemo, useRef, useState } from "react";
import { load } from "@cashfreepayments/cashfree-js";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Loader2,
  Lock,
  Minus,
  Plus,
  ShieldCheck,
  X,
} from "lucide-react";
import {
  calculateTicketPricing,
  DEFAULT_PRICING_CONFIG,
  formatInr,
  normalizeIndianMobile,
  validateEmailAddress,
  type DynamicPricingConfig,
} from "@/lib/eventPricing";
import { createEventBooking, type PublicEventItem } from "@/lib/eventsApi";
import { useRouter } from "@/lib/router";

interface BookingModalProps {
  open: boolean;
  onClose: () => void;
  event: PublicEventItem;
  initialAttendees: number;
}

interface FieldErrors {
  fullName?: string;
  mobile?: string;
  email?: string;
  attendees?: string;
}

function generateClientIdempotencyKey(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `idem_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

export function BookingModal({
  open,
  onClose,
  event,
  initialAttendees,
}: BookingModalProps) {
  const { navigate } = useRouter();
  const activePricing: DynamicPricingConfig = event.pricing || {
    ...DEFAULT_PRICING_CONFIG,
    unitPriceInr: event.ticketPriceInr,
    unitPricePaise: event.ticketPriceInr * 100,
    groupBuyCount: event.buyCount,
    groupFreeCount: event.freeCount,
    maxPerBooking: event.maxPerBooking,
  };
  const maxAllowed = useMemo(() => {
    const rem = event.inventory.remainingCapacity;
    if (rem !== null && rem >= 0) {
      return Math.min(activePricing.maxPerBooking, rem);
    }
    return activePricing.maxPerBooking;
  }, [activePricing.maxPerBooking, event.inventory.remainingCapacity]);

  const [step, setStep] = useState<"details" | "review">("details");
  const [fullName, setFullName] = useState("");
  const [mobile, setMobile] = useState("");
  const [email, setEmail] = useState("");
  const [attendees, setAttendees] = useState(initialAttendees);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const idempotencyKeyRef = useRef<string>(generateClientIdempotencyKey());

  // Sync attendee selection when modal opens
  useEffect(() => {
    if (open) {
      const clamped = Math.max(1, Math.min(initialAttendees, Math.max(1, maxAllowed)));
      setAttendees(clamped);
      setStep("details");
      setServerError(null);
      idempotencyKeyRef.current = generateClientIdempotencyKey();
    }
  }, [open, initialAttendees, maxAllowed]);

  // Body scroll lock & Escape handler
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !submitting) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [open, onClose, submitting]);

  // Rotate idempotency key if user changes form inputs
  useEffect(() => {
    idempotencyKeyRef.current = generateClientIdempotencyKey();
  }, [fullName, mobile, email, attendees]);

  if (!open) return null;

  const pricing = calculateTicketPricing(attendees, activePricing);

  function validateForm(): boolean {
    const next: FieldErrors = {};
    const trimmedName = fullName.trim();
    if (trimmedName.length < 2) {
      next.fullName = "Please enter your full name (at least 2 characters).";
    } else if (trimmedName.length > 100) {
      next.fullName = "Full name must be 100 characters or fewer.";
    }

    if (!normalizeIndianMobile(mobile)) {
      next.mobile = "Enter a valid 10-digit Indian mobile number starting with 6–9.";
    }

    if (!validateEmailAddress(email)) {
      next.email = "Enter a valid email address for your booking confirmation.";
    }

    if (!Number.isInteger(attendees) || attendees < 1) {
      next.attendees = "Select at least 1 attendee.";
    } else if (attendees > maxAllowed) {
      next.attendees = `Maximum ${maxAllowed} pass${maxAllowed === 1 ? "" : "es"} allowed per booking.`;
    }

    setErrors(next);
    return Object.keys(next).length === 0;
  }

  function handleContinueToReview(e: React.FormEvent) {
    e.preventDefault();
    setServerError(null);
    if (!validateForm()) return;
    setStep("review");
  }

  async function handleConfirmAndPay() {
    if (submitting) return;
    setServerError(null);
    setSubmitting(true);

    try {
      const normalizedMobile = normalizeIndianMobile(mobile)!;
      const normalizedEmail = validateEmailAddress(email)!;

      const orderRes = await createEventBooking(
        event.slug,
        {
          fullName: fullName.trim(),
          mobile: normalizedMobile,
          email: normalizedEmail,
          attendees,
        },
        idempotencyKeyRef.current
      );

      // Initialize official Cashfree JS Checkout SDK with server-controlled environment
      const cashfree = await load({ mode: orderRes.environment });
      if (!cashfree) {
        throw new Error("Unable to load Cashfree Checkout SDK. Please try again.");
      }

      const result = await cashfree.checkout({
        paymentSessionId: orderRes.paymentSessionId,
        redirectTarget: "_modal",
      });

      // Always navigate to confirmation page for mandatory server-side verification
      // Never mark confirmed from browser callback alone!
      if (result?.error) {
        onClose();
        navigate(
          `/events/${event.slug}/confirmation?booking=${encodeURIComponent(
            orderRes.bookingRef
          )}&order_id=${encodeURIComponent(orderRes.orderId)}`
        );
        return;
      }

      onClose();
      navigate(
        `/events/${event.slug}/confirmation?booking=${encodeURIComponent(
          orderRes.bookingRef
        )}&order_id=${encodeURIComponent(orderRes.orderId)}`
      );
    } catch (err) {
      setServerError(
        err instanceof Error
          ? err.message
          : "Unable to start payment checkout. Please try again."
      );
      setSubmitting(false);
    }
  }

  const presets = [1, 2, 5, 6, 11, 12].filter((n) => n <= Math.max(1, maxAllowed));

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="booking-modal-title"
      className="fixed inset-0 z-[70] flex items-end justify-center bg-nocturne/80 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) onClose();
      }}
    >
      <div className="relative flex max-h-[92dvh] w-full max-w-xl flex-col overflow-hidden rounded-t-xl border border-hairline bg-alabaster text-foreground shadow-2xl sm:rounded-lg">
        {/* Modal Header */}
        <div className="flex items-center justify-between border-b border-hairline bg-nocturne px-5 py-4 text-white sm:px-6">
          <div>
            <p className="text-[12.5px] font-semibold text-champagne">
              {event.name} • 31 December 2026
            </p>
            <h2
              id="booking-modal-title"
              className="mt-0.5 text-[20px] font-bold text-white"
            >
              {step === "details" ? "Book Your Passes" : "Review & Confirm Booking"}
            </h2>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label="Close booking dialog"
            className="grid size-9 place-items-center rounded-md border border-white/20 text-white/85 transition-colors hover:border-white hover:text-white disabled:opacity-40"
          >
            <X className="size-4" aria-hidden />
          </button>
        </div>

        {/* Step Indicator */}
        <div className="flex items-center gap-3 border-b border-hairline bg-paper px-5 py-2.5 text-[13px] font-medium sm:px-6">
          <span
            className={
              step === "details" ? "font-semibold text-nocturne" : "text-emerald"
            }
          >
            1. Guest Details
          </span>
          <span className="text-hairline">/</span>
          <span
            className={
              step === "review" ? "font-semibold text-nocturne" : "text-muted-foreground"
            }
          >
            2. Review &amp; Cashfree Payment
          </span>
        </div>

        {/* Scrollable Body */}
        <div className="overflow-y-auto px-5 py-5 sm:px-6 sm:py-6">
          {!event.canBook ? (
            <div className="rounded-md border border-destructive/30 bg-destructive/5 p-5 text-center">
              <AlertCircle className="mx-auto size-7 text-destructive" aria-hidden />
              <p className="mt-3 text-[16px] font-semibold text-nocturne">
                Online ticket bookings are currently unavailable
              </p>
              <p className="mt-1.5 text-[14.5px] text-muted-foreground">
                Please contact the ASCENT hospitality desk on +91 99661 30202 for assistance.
              </p>
            </div>
          ) : step === "details" ? (
            <form onSubmit={handleContinueToReview} noValidate className="space-y-5">
              {/* Attendees Selector */}
              <div className="rounded-md border border-hairline bg-paper p-4">
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <label
                      htmlFor="booking-attendees"
                      className="text-[14.5px] font-semibold text-nocturne"
                    >
                      Number of Attendees
                    </label>
                    <p className="text-[13px] text-emerald font-medium">
                      {activePricing.groupOfferEnabled && activePricing.groupFreeCount > 0
                        ? `${activePricing.groupOfferDescription} • `
                        : ""}
                      {formatInr(activePricing.unitPriceInr)}/person
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setAttendees((n) => Math.max(1, n - 1))}
                      disabled={attendees <= 1}
                      aria-label="Decrease attendees"
                      className="grid size-10 place-items-center rounded-md border border-input bg-white text-nocturne transition-colors hover:border-nocturne disabled:opacity-40"
                    >
                      <Minus className="size-4" aria-hidden />
                    </button>
                    <input
                      id="booking-attendees"
                      name="attendees"
                      type="number"
                      min={1}
                      max={maxAllowed}
                      value={attendees}
                      onChange={(e) => {
                        const parsed = parseInt(e.target.value, 10);
                        setAttendees(Number.isNaN(parsed) ? 0 : parsed);
                      }}
                      className="h-10 w-16 rounded-md border border-input bg-white text-center text-[16px] font-bold text-nocturne tabular-nums"
                    />
                    <button
                      type="button"
                      onClick={() => setAttendees((n) => Math.min(maxAllowed, n + 1))}
                      disabled={attendees >= maxAllowed}
                      aria-label="Increase attendees"
                      className="grid size-10 place-items-center rounded-md border border-input bg-white text-nocturne transition-colors hover:border-nocturne disabled:opacity-40"
                    >
                      <Plus className="size-4" aria-hidden />
                    </button>
                  </div>
                </div>

                {/* Quick Quantity Presets */}
                <div className="mt-3 flex flex-wrap gap-2">
                  {presets.map((qty) => {
                    const groupSize = activePricing.groupBuyCount + activePricing.groupFreeCount;
                    const free =
                      activePricing.groupOfferEnabled && activePricing.groupFreeCount > 0
                        ? Math.floor(qty / groupSize) * activePricing.groupFreeCount
                        : 0;
                    const active = attendees === qty;
                    return (
                      <button
                        key={qty}
                        type="button"
                        onClick={() => setAttendees(qty)}
                        className={`rounded-md border px-2.5 py-1 text-[13px] font-medium tabular-nums transition-colors ${
                          active
                            ? "border-nocturne bg-nocturne text-white"
                            : "border-hairline bg-white text-nocturne hover:border-nocturne"
                        }`}
                      >
                        {qty} {free > 0 ? `(+${free} Free)` : qty === 1 ? "Pass" : "Passes"}
                      </button>
                    );
                  })}
                </div>

                {errors.attendees && (
                  <p role="alert" className="mt-2 text-[13.5px] font-medium text-destructive">
                    {errors.attendees}
                  </p>
                )}

                {/* Instant Summary Bar */}
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-hairline pt-3 text-[14px]">
                  <span className="text-muted-foreground tabular-nums">
                    Paid: <strong className="text-nocturne">{pricing.paidTickets}</strong>
                    {" • "}
                    Complimentary:{" "}
                    <strong className="text-emerald">{pricing.complimentaryTickets}</strong>
                  </span>
                  <span className="text-[17px] font-bold text-nocturne tabular-nums">
                    Total: {formatInr(pricing.totalPayable)}
                  </span>
                </div>
              </div>

              {/* Customer Inputs */}
              <div className="space-y-4">
                <div>
                  <label
                    htmlFor="booking-fullname"
                    className="block text-[14px] font-semibold text-nocturne"
                  >
                    Full Name <span className="text-destructive">*</span>
                  </label>
                  <input
                    id="booking-fullname"
                    name="fullName"
                    type="text"
                    autoComplete="name"
                    required
                    value={fullName}
                    onChange={(e) => {
                      setFullName(e.target.value);
                      if (errors.fullName) setErrors((prev) => ({ ...prev, fullName: undefined }));
                    }}
                    placeholder="Enter attendee full name"
                    className="mt-1.5 h-11 w-full rounded-md border border-input bg-white px-3.5 text-[15px] text-nocturne placeholder:text-muted-foreground/65"
                  />
                  {errors.fullName && (
                    <p role="alert" className="mt-1 text-[13px] font-medium text-destructive">
                      {errors.fullName}
                    </p>
                  )}
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="booking-mobile"
                      className="block text-[14px] font-semibold text-nocturne"
                    >
                      Mobile Number (India) <span className="text-destructive">*</span>
                    </label>
                    <input
                      id="booking-mobile"
                      name="mobile"
                      type="tel"
                      autoComplete="tel"
                      inputMode="numeric"
                      required
                      value={mobile}
                      onChange={(e) => {
                        setMobile(e.target.value);
                        if (errors.mobile) setErrors((prev) => ({ ...prev, mobile: undefined }));
                      }}
                      placeholder="10-digit mobile number"
                      className="mt-1.5 h-11 w-full rounded-md border border-input bg-white px-3.5 text-[15px] text-nocturne tabular-nums placeholder:text-muted-foreground/65"
                    />
                    {errors.mobile && (
                      <p role="alert" className="mt-1 text-[13px] font-medium text-destructive">
                        {errors.mobile}
                      </p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="booking-email"
                      className="block text-[14px] font-semibold text-nocturne"
                    >
                      Email Address <span className="text-destructive">*</span>
                    </label>
                    <input
                      id="booking-email"
                      name="email"
                      type="email"
                      autoComplete="email"
                      required
                      value={email}
                      onChange={(e) => {
                        setEmail(e.target.value);
                        if (errors.email) setErrors((prev) => ({ ...prev, email: undefined }));
                      }}
                      placeholder="you@example.com"
                      className="mt-1.5 h-11 w-full rounded-md border border-input bg-white px-3.5 text-[15px] text-nocturne placeholder:text-muted-foreground/65"
                    />
                    {errors.email && (
                      <p role="alert" className="mt-1 text-[13px] font-medium text-destructive">
                        {errors.email}
                      </p>
                    )}
                  </div>
                </div>
              </div>

              <button type="submit" className="btn-primary h-12 w-full text-[15.5px]">
                Review Booking Summary
              </button>
            </form>
          ) : (
            /* Step 2: Explicit Booking Summary Review before Payment */
            <div className="space-y-5">
              <div className="rounded-md border border-hairline bg-paper p-4 sm:p-5">
                <p className="text-[13px] font-semibold uppercase tracking-wider text-emerald">
                  Booking Summary
                </p>
                <dl className="mt-3 space-y-2.5 text-[15px]">
                  <div className="flex justify-between gap-4">
                    <dt className="text-muted-foreground">Guest Name</dt>
                    <dd className="font-semibold text-nocturne text-right">{fullName.trim()}</dd>
                  </div>
                  <div className="flex justify-between gap-4">
                    <dt className="text-muted-foreground">Mobile</dt>
                    <dd className="font-semibold text-nocturne tabular-nums">
                      +91 {normalizeIndianMobile(mobile)}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-4">
                    <dt className="text-muted-foreground">Email</dt>
                    <dd className="font-semibold text-nocturne break-all text-right">
                      {validateEmailAddress(email)}
                    </dd>
                  </div>
                </dl>

                <div className="my-4 border-t border-hairline" />

                <dl className="space-y-2.5 text-[15px] tabular-nums">
                  <div className="flex justify-between">
                    <dt className="text-muted-foreground">Total Attendees</dt>
                    <dd className="font-semibold text-nocturne">{pricing.totalAttendees}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-muted-foreground">Paid Tickets</dt>
                    <dd className="font-semibold text-nocturne">{pricing.paidTickets}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-muted-foreground">Complimentary Tickets</dt>
                    <dd className="font-semibold text-emerald">
                      {pricing.complimentaryTickets}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-muted-foreground">Entry Price</dt>
                    <dd className="font-medium text-nocturne">
                      {formatInr(pricing.unitPrice)} / ticket
                    </dd>
                  </div>
                  {pricing.savingsAmount > 0 && (
                    <div className="flex justify-between text-emerald">
                      <dt className="font-medium">Group Offer Savings</dt>
                      <dd className="font-bold">−{formatInr(pricing.savingsAmount)}</dd>
                    </div>
                  )}
                  <div className="flex justify-between border-t border-hairline pt-3 text-[18px]">
                    <dt className="font-bold text-nocturne">Total Payable</dt>
                    <dd className="font-bold text-nocturne">
                      {formatInr(pricing.totalPayable)}
                    </dd>
                  </div>
                </dl>
              </div>

              <div className="rounded-md border border-bronze/30 bg-travertine/60 p-3.5 text-[13.5px] leading-relaxed text-nocturne">
                <strong>Entry Pass Terms:</strong> Entry passes cover admission to ASCENT NEW YEAR EVE 2027 on 31 December 2026. Food &amp; beverages (50% OFF) are billed separately at the venue and are not included in the entry ticket.
              </div>

              {serverError && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded-md border border-destructive/40 bg-destructive/10 p-3.5 text-[14px] font-medium text-destructive"
                >
                  <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden />
                  <span>{serverError}</span>
                </div>
              )}

              <div className="flex flex-col gap-3 sm:flex-row">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => {
                    setServerError(null);
                    setStep("details");
                  }}
                  className="inline-flex h-12 items-center justify-center gap-2 rounded-md border border-nocturne/30 px-4 text-[15px] font-semibold text-nocturne transition-colors hover:border-nocturne disabled:opacity-40 sm:w-auto"
                >
                  <ArrowLeft className="size-4" aria-hidden />
                  <span>Edit Details</span>
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleConfirmAndPay}
                  className="btn-primary h-12 flex-1 text-[15.5px] disabled:opacity-60"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="size-4 animate-spin" aria-hidden />
                      <span>Opening Cashfree Checkout...</span>
                    </>
                  ) : (
                    <>
                      <Lock className="size-4" aria-hidden />
                      <span>Pay {formatInr(pricing.totalPayable)} via Cashfree</span>
                    </>
                  )}
                </button>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-4 pt-1 text-[12.5px] text-muted-foreground">
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck className="size-3.5 text-emerald" aria-hidden />
                  Secured by Cashfree Payments
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="size-3.5 text-emerald" aria-hidden />
                  Server-verified booking confirmation
                </span>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
