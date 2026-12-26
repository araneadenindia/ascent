import { useCallback, useEffect, useState } from "react";
import { load } from "@cashfreepayments/cashfree-js";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  Download,
  Loader2,
  Phone,
  Printer,
  RefreshCw,
  Share2,
  XCircle,
} from "lucide-react";
import { config } from "@/config/config";
import { Link } from "@/components/site/Link";
import { formatInr } from "@/lib/eventPricing";
import {
  retryBookingPayment,
  verifyBookingPayment,
  type VerifiedBookingDetails,
} from "@/lib/eventsApi";
import { useRouter } from "@/lib/router";

export function EventConfirmation() {
  const { search, navigate } = useRouter();
  const params = new URLSearchParams(search);
  const initialRef = params.get("booking")?.trim() || "";

  const [lookupRef, setLookupRef] = useState(initialRef);
  const [booking, setBooking] = useState<VerifiedBookingDetails | null>(null);
  const [loading, setLoading] = useState(Boolean(initialRef));
  const [error, setError] = useState<string | null>(null);
  const [retrying, setRetrying] = useState(false);
  const [shareFeedback, setShareFeedback] = useState<string | null>(null);

  const runVerification = useCallback(async (refCode: string) => {
    const clean = refCode.trim();
    if (!clean) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const verified = await verifyBookingPayment(clean);
      setBooking(verified);
    } catch (err) {
      setBooking(null);
      setError(
        err instanceof Error
          ? err.message
          : "Unable to verify booking status right now."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (initialRef) {
      runVerification(initialRef);
    }
  }, [initialRef, runVerification]);

  async function handleRetryPayment() {
    if (!booking || retrying) return;
    setRetrying(true);
    setError(null);
    try {
      const retryData = await retryBookingPayment(booking.bookingRef);
      const cashfree = await load({ mode: retryData.environment });
      if (!cashfree) {
        throw new Error("Unable to initialize Cashfree Checkout SDK.");
      }
      await cashfree.checkout({
        paymentSessionId: retryData.paymentSessionId,
        redirectTarget: "_modal",
      });
      await runVerification(booking.bookingRef);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to restart payment checkout."
      );
    } finally {
      setRetrying(false);
    }
  }

  function handleDownloadConfirmation() {
    if (!booking || booking.bookingStatus !== "CONFIRMED") return;
    const text = [
      "========================================================",
      "ASCENT NEW YEAR EVE 2027 — BOOKING CONFIRMED",
      "========================================================",
      `Booking Reference   : ${booking.bookingRef}`,
      `Guest Name          : ${booking.customerName}`,
      `Mobile              : +91 ${booking.mobile}`,
      `Email               : ${booking.email}`,
      `Event Date          : 31 December 2026`,
      `Venue               : ${booking.venue}`,
      "--------------------------------------------------------",
      `Total Attendees     : ${booking.totalAttendees}`,
      `Paid Tickets        : ${booking.paidTickets}`,
      `Complimentary Passes: ${booking.complimentaryTickets}`,
      `Amount Paid         : ${formatInr(booking.totalPayable)} INR`,
      `Payment Reference   : ${booking.paymentReference || booking.orderId}`,
      `Cashfree Order ID   : ${booking.orderId}`,
      `Verified Timestamp  : ${booking.verifiedAt || "Verified"}`,
      "--------------------------------------------------------",
      "Important: Entry pass covers event admission only.",
      "Food & beverages (50% OFF) are billed separately at venue.",
      `Helpdesk: ${config.phone} | ${config.email}`,
      "========================================================",
    ].join("\n");

    const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${booking.bookingRef}-confirmation.txt`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  async function handleShareBooking() {
    if (!booking || booking.bookingStatus !== "CONFIRMED") return;
    const summary = `ASCENT NEW YEAR EVE 2027 — Booking Confirmed! Ref: ${booking.bookingRef} | ${booking.totalAttendees} Attendees (${booking.paidTickets} Paid + ${booking.complimentaryTickets} Free) | 31 December 2026 at ASCENT Eco Resort, Rajahmundry.`;
    try {
      if (navigator.share) {
        await navigator.share({
          title: "ASCENT NEW YEAR EVE 2027 Booking Confirmation",
          text: summary,
          url: window.location.href,
        });
        setShareFeedback("Booking details shared.");
      } else if (navigator.clipboard) {
        await navigator.clipboard.writeText(summary);
        setShareFeedback("Booking confirmation copied to clipboard.");
      }
    } catch {
      // Ignore cancelled share sheet
    }
    window.setTimeout(() => setShareFeedback(null), 3500);
  }

  function handleLookupSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!lookupRef.trim()) return;
    navigate(
      `/events/new-year-eve-2027/confirmation?booking=${encodeURIComponent(
        lookupRef.trim()
      )}`
    );
    runVerification(lookupRef.trim());
  }

  return (
    <div className="min-h-dvh bg-paper text-foreground">
      {/* Compact Event Confirmation Header */}
      <header className="border-b border-white/15 bg-nocturne text-white print:hidden">
        <div className="container-x flex h-[72px] items-center justify-between gap-4">
          <Link to="/events/new-year-eve-2027" className="flex items-center gap-2.5">
            <img
              src="/ascent-emblem.svg"
              alt="Ascent Eco Resorts official emblem"
              width={38}
              height={50}
              className="h-11 w-auto object-contain"
            />
            <span className="flex flex-col leading-none">
              <span className="text-[17px] font-bold text-white">ASCENT NYE 2027</span>
              <span className="mt-1 text-[11.5px] font-medium text-champagne">
                Booking Verification
              </span>
            </span>
          </Link>

          <Link
            to="/events/new-year-eve-2027"
            className="inline-flex items-center gap-1.5 rounded-md border border-white/25 px-3.5 py-2 text-[13.5px] font-medium text-white hover:border-champagne hover:text-champagne"
          >
            <ArrowLeft className="size-4" aria-hidden />
            <span>Back to Event</span>
          </Link>
        </div>
      </header>

      <main className="container-x py-12 sm:py-16">
        <div className="mx-auto max-w-2xl">
          {/* Manual Lookup when no booking ref in URL */}
          {!initialRef && !booking && !loading && (
            <div className="rounded-lg border border-hairline bg-white p-6 shadow-xs sm:p-8">
              <h1 className="text-[26px] font-bold text-nocturne">
                Check Your Booking Confirmation
              </h1>
              <p className="mt-2 text-[15px] text-muted-foreground">
                Enter your ASCENT booking reference (e.g. <code className="font-mono text-nocturne">ASC-NYE27-XXXXXX</code>) to verify your payment status with our server.
              </p>
              <form onSubmit={handleLookupSubmit} className="mt-6 flex flex-col gap-3 sm:flex-row">
                <label htmlFor="booking-ref-input" className="sr-only">
                  Booking reference
                </label>
                <input
                  id="booking-ref-input"
                  type="text"
                  value={lookupRef}
                  onChange={(e) => setLookupRef(e.target.value)}
                  placeholder="ASC-NYE27-XXXXXX"
                  className="h-11 flex-1 rounded-md border border-input bg-white px-3.5 text-[15px] font-medium uppercase text-nocturne"
                />
                <button type="submit" className="btn-primary h-11 px-6">
                  Verify Booking
                </button>
              </form>
            </div>
          )}

          {/* Loading State */}
          {loading && (
            <div className="rounded-lg border border-hairline bg-white p-10 text-center shadow-xs">
              <Loader2 className="mx-auto size-9 animate-spin text-emerald" aria-hidden />
              <h1 className="mt-4 text-[22px] font-bold text-nocturne">
                Verifying Payment with Cashfree...
              </h1>
              <p className="mt-2 text-[15px] text-muted-foreground">
                Confirming your transaction directly with the payment gateway. Please wait a moment.
              </p>
            </div>
          )}

          {/* Error State */}
          {!loading && error && !booking && (
            <div className="rounded-lg border border-destructive/30 bg-white p-8 text-center shadow-xs">
              <AlertCircle className="mx-auto size-10 text-destructive" aria-hidden />
              <h1 className="mt-4 text-[24px] font-bold text-nocturne">
                Could Not Verify Booking
              </h1>
              <p className="mt-2 text-[15px] text-muted-foreground">{error}</p>
              <div className="mt-6 flex flex-wrap justify-center gap-3">
                {initialRef && (
                  <button
                    type="button"
                    onClick={() => runVerification(initialRef)}
                    className="btn-primary"
                  >
                    <RefreshCw className="size-4" aria-hidden />
                    <span>Try Again</span>
                  </button>
                )}
                <a href={`tel:${config.phoneHref}`} className="btn-accent tabular-nums">
                  <Phone className="size-4" aria-hidden />
                  <span>Contact ASCENT ({config.phone})</span>
                </a>
              </div>
            </div>
          )}

          {/* VERIFIED CONFIRMED STATE */}
          {!loading && booking && booking.bookingStatus === "CONFIRMED" && (
            <article className="overflow-hidden rounded-lg border border-hairline bg-white shadow-sm">
              <div className="bg-nocturne px-6 py-8 text-white sm:px-8">
                <div className="inline-flex items-center gap-2 rounded-md border border-champagne/40 bg-champagne/15 px-3 py-1 text-[13px] font-semibold text-champagne">
                  <CheckCircle2 className="size-4" aria-hidden />
                  <span>BOOKING CONFIRMED</span>
                </div>
                <h1 className="mt-4 text-[28px] font-bold leading-tight text-white sm:text-[32px]">
                  {booking.eventName}
                </h1>
                <p className="mt-2 text-[15px] text-white/80">
                  Your payment has been verified. Present this confirmation reference at the ASCENT Eco Resort entry desk on 31 December 2026.
                </p>
              </div>

              <div className="p-6 sm:p-8">
                <div className="flex flex-wrap items-center justify-between gap-4 rounded-md border border-emerald/25 bg-paper p-4">
                  <div>
                    <p className="text-[12.5px] font-semibold uppercase tracking-wider text-muted-foreground">
                      Booking Reference
                    </p>
                    <p
                      data-testid="confirmed-booking-ref"
                      className="mt-0.5 font-mono text-[22px] font-bold text-nocturne"
                    >
                      {booking.bookingRef}
                    </p>
                  </div>
                  <div className="text-left sm:text-right">
                    <p className="text-[12.5px] font-semibold uppercase tracking-wider text-muted-foreground">
                      Amount Paid
                    </p>
                    <p className="mt-0.5 text-[24px] font-bold text-emerald tabular-nums">
                      {formatInr(booking.totalPayable)}
                    </p>
                  </div>
                </div>

                <dl className="mt-6 divide-y divide-hairline border-y border-hairline text-[15px]">
                  <div className="flex justify-between gap-4 py-3.5">
                    <dt className="text-muted-foreground">Customer Name</dt>
                    <dd className="font-semibold text-nocturne text-right">
                      {booking.customerName}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-4 py-3.5">
                    <dt className="text-muted-foreground">Event Date</dt>
                    <dd className="font-semibold text-nocturne tabular-nums">
                      31 December 2026
                    </dd>
                  </div>
                  <div className="flex justify-between gap-4 py-3.5">
                    <dt className="text-muted-foreground">Total Attendees</dt>
                    <dd className="font-bold text-nocturne tabular-nums">
                      {booking.totalAttendees}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-4 py-3.5">
                    <dt className="text-muted-foreground">Paid Tickets</dt>
                    <dd className="font-semibold text-nocturne tabular-nums">
                      {booking.paidTickets}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-4 py-3.5">
                    <dt className="text-muted-foreground">Complimentary Tickets</dt>
                    <dd className="font-semibold text-emerald tabular-nums">
                      {booking.complimentaryTickets}
                    </dd>
                  </div>
                  {booking.receiptNumber && (
                    <div className="flex justify-between gap-4 py-3.5">
                      <dt className="text-muted-foreground">Official Receipt No.</dt>
                      <dd className="font-mono text-[14px] font-bold text-emerald text-right">
                        {booking.receiptNumber}
                      </dd>
                    </div>
                  )}
                  <div className="flex justify-between gap-4 py-3.5">
                    <dt className="text-muted-foreground">Payment Reference</dt>
                    <dd className="font-mono text-[14px] font-semibold text-nocturne text-right">
                      {booking.paymentReference || booking.orderId}
                    </dd>
                  </div>
                  {booking.paymentMethod && (
                    <div className="flex justify-between gap-4 py-3.5">
                      <dt className="text-muted-foreground">Payment Method</dt>
                      <dd className="font-medium text-nocturne uppercase">
                        {booking.paymentMethod}
                      </dd>
                    </div>
                  )}
                </dl>

                <div className="mt-6 rounded-md border border-bronze/30 bg-travertine/60 p-4 text-[13.5px] text-nocturne">
                  <strong>Venue Reminder:</strong> Entry passes cover event admission only. Food &amp; beverages (50% OFF celebration offer) are billed separately at the resort stalls.
                </div>

                {shareFeedback && (
                  <p className="mt-4 text-[14px] font-semibold text-emerald">
                    {shareFeedback}
                  </p>
                )}

                {/* Confirmation Actions */}
                <div className="mt-7 flex flex-wrap gap-3 print:hidden">
                  <a
                    href={`/api/bookings/${encodeURIComponent(booking.bookingRef)}/receipt.pdf`}
                    download
                    className="btn-primary"
                  >
                    <Download className="size-4" aria-hidden />
                    <span>Download Official Receipt (PDF)</span>
                  </a>
                  <button
                    type="button"
                    onClick={handleDownloadConfirmation}
                    className="inline-flex h-11 items-center justify-center gap-2 rounded-md border border-nocturne/30 px-4 text-[14.5px] font-semibold text-nocturne hover:border-nocturne"
                  >
                    <Download className="size-4" aria-hidden />
                    <span>Download Confirmation</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex h-11 items-center justify-center gap-2 rounded-md border border-nocturne/30 px-4 text-[14.5px] font-semibold text-nocturne hover:border-nocturne"
                  >
                    <Printer className="size-4" aria-hidden />
                    <span>Print Pass</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleShareBooking}
                    className="inline-flex h-11 items-center justify-center gap-2 rounded-md border border-nocturne/30 px-4 text-[14.5px] font-semibold text-nocturne hover:border-nocturne"
                  >
                    <Share2 className="size-4" aria-hidden />
                    <span>Share Details</span>
                  </button>
                  <a
                    href={`tel:${config.phoneHref}`}
                    className="inline-flex h-11 items-center justify-center gap-2 rounded-md border border-hairline bg-paper px-4 text-[14.5px] font-semibold text-nocturne hover:border-nocturne tabular-nums"
                  >
                    <Phone className="size-4 text-bronze" aria-hidden />
                    <span>Contact ASCENT</span>
                  </a>
                </div>
              </div>
            </article>
          )}

          {/* PENDING STATE */}
          {!loading && booking && booking.bookingStatus === "PENDING" && (
            <div className="rounded-lg border border-bronze/40 bg-white p-7 shadow-xs sm:p-8">
              <div className="inline-flex items-center gap-2 rounded-md bg-travertine px-3 py-1 text-[13px] font-semibold text-bronze">
                <Clock className="size-4" aria-hidden />
                <span>PAYMENT PENDING</span>
              </div>
              <h1 className="mt-4 text-[26px] font-bold text-nocturne">
                Awaiting Payment Confirmation
              </h1>
              <p className="mt-2 text-[15.5px] leading-relaxed text-muted-foreground">
                Booking <strong className="font-mono text-nocturne">{booking.bookingRef}</strong> ({booking.totalAttendees} attendees • {formatInr(booking.totalPayable)}) has not yet been confirmed by Cashfree. If you completed UPI or bank authorization, recheck status below in a few seconds.
              </p>

              <div className="mt-6 flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => runVerification(booking.bookingRef)}
                  className="btn-primary"
                >
                  <RefreshCw className="size-4" aria-hidden />
                  <span>Recheck Payment Status</span>
                </button>
                <a
                  href={`tel:${config.phoneHref}`}
                  className="inline-flex h-11 items-center justify-center gap-2 rounded-md border border-nocturne/30 px-5 text-[14.5px] font-semibold text-nocturne tabular-nums"
                >
                  <Phone className="size-4" aria-hidden />
                  <span>{config.phone}</span>
                </a>
              </div>
            </div>
          )}

          {/* FAILED / CANCELLED / EXPIRED STATE */}
          {!loading &&
            booking &&
            (booking.bookingStatus === "FAILED" ||
              booking.bookingStatus === "CANCELLED" ||
              booking.bookingStatus === "EXPIRED") && (
              <div className="rounded-lg border border-destructive/30 bg-white p-7 shadow-xs sm:p-8">
                <div className="inline-flex items-center gap-2 rounded-md bg-destructive/10 px-3 py-1 text-[13px] font-semibold text-destructive">
                  <XCircle className="size-4" aria-hidden />
                  <span>PAYMENT {booking.bookingStatus}</span>
                </div>
                <h1 className="mt-4 text-[26px] font-bold text-nocturne">
                  Your Booking Was Not Confirmed
                </h1>
                <p className="mt-2 text-[15.5px] leading-relaxed text-muted-foreground">
                  No confirmed pass was issued for reference{" "}
                  <strong className="font-mono text-nocturne">{booking.bookingRef}</strong> (
                  {booking.totalAttendees} attendees • {formatInr(booking.totalPayable)}). You can retry payment securely below.
                </p>

                {error && (
                  <p role="alert" className="mt-4 text-[14px] font-medium text-destructive">
                    {error}
                  </p>
                )}

                <div className="mt-6 flex flex-wrap gap-3">
                  <button
                    type="button"
                    disabled={retrying}
                    onClick={handleRetryPayment}
                    className="btn-primary"
                  >
                    {retrying ? (
                      <>
                        <Loader2 className="size-4 animate-spin" aria-hidden />
                        <span>Starting Checkout...</span>
                      </>
                    ) : (
                      <>
                        <RefreshCw className="size-4" aria-hidden />
                        <span>Retry Payment ({formatInr(booking.totalPayable)})</span>
                      </>
                    )}
                  </button>
                  <Link
                    to="/events/new-year-eve-2027"
                    className="inline-flex h-11 items-center justify-center rounded-md border border-nocturne/30 px-5 text-[14.5px] font-semibold text-nocturne"
                  >
                    Return to Event Page
                  </Link>
                </div>
              </div>
            )}
        </div>
      </main>
    </div>
  );
}
