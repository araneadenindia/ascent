import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  Calendar,
  MapPin,
  Menu,
  Minus,
  Phone,
  Plus,
  Ticket,
  X,
} from "lucide-react";
import { config } from "@/config/config";
import { Link } from "@/components/site/Link";
import { BookingModal } from "@/components/events/BookingModal";
import { useCinematicScroll } from "@/lib/gsap";
import {
  calculateTicketPricing,
  DEFAULT_PRICING_CONFIG,
  formatInr,
  type DynamicPricingConfig,
} from "@/lib/eventPricing";
import {
  FALLBACK_NYE_EVENT,
  fetchEventBySlug,
  fetchPublicCmsScope,
  type PublicEventItem,
} from "@/lib/eventsApi";
import { useRouter } from "@/lib/router";
import { cn } from "@/lib/utils";

import poolEveningImg from "@/assets/Resort/Swimmingpool.webp";
import rainDanceVenueImg from "@/assets/Resort/Raindance.webp";
import restaurantVenueImg from "@/assets/Resort/Restaurant.webp";
import lawnVenueImg from "@/assets/Gardens/Lawn1.webp";
import mainHallImg from "@/assets/Weddings/MainFunctionhall.webp";

const COUNTDOWN_TARGET_ISO = "2027-01-01T00:00:00+05:30"; // 1 January 2027, 12:00 AM IST

const eventNavItems = [
  { href: "#overview", label: "Overview" },
  { href: "#highlights", label: "Highlights" },
  { href: "#food-beverages", label: "Food & Beverages" },
  { href: "#tickets", label: "Tickets & Offers" },
  { href: "#contact", label: "Contact" },
] as const;

const highlights = [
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
] as const;

const foodItems = [
  {
    name: "Shawarma",
    detail: "Freshly carved live-grill rolls served hot through the night.",
  },
  {
    name: "Special Biryani",
    detail: "Aromatic festive biryani prepared by the ASCENT culinary kitchen.",
  },
  {
    name: "Chicken & Veg Starters",
    detail: "Crisp tandoori and pan-tossed small plates for sharing at your table.",
  },
  {
    name: "Chinese Cuisine",
    detail: "Wok-tossed Indo-Chinese favourites cooked fresh to order.",
  },
  {
    name: "Dessert Stall",
    detail: "Curated festive sweets and warm desserts to end the year.",
  },
  {
    name: "Mocktails & Beer",
    detail: "Crafted non-alcoholic coolers and venue-licensed beverages (age verification applies).",
  },
] as const;

const PRICING_EXAMPLES = [1, 5, 6, 11, 12] as const;

interface CountdownState {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  reached: boolean;
}

function computeCountdown(targetIso: string): CountdownState {
  const targetMs = new Date(targetIso).getTime();
  const diff = Math.max(0, targetMs - Date.now());
  if (diff <= 0) {
    return { days: 0, hours: 0, minutes: 0, seconds: 0, reached: true };
  }
  const totalSeconds = Math.floor(diff / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return { days, hours, minutes, seconds, reached: false };
}

function pad2(n: number) {
  return String(n).padStart(2, "0");
}

export function NewYearEve2027() {
  const scopeRef = useRef<HTMLDivElement>(null);
  useCinematicScroll(scopeRef);

  const { search } = useRouter();
  const [event, setEvent] = useState<PublicEventItem>(FALLBACK_NYE_EVENT);
  const [cms, setCms] = useState<Record<string, Record<string, any>>>({});
  const [isPreviewMode, setIsPreviewMode] = useState(false);
  const [attendees, setAttendees] = useState(6);
  const [bookingOpen, setBookingOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  const heroCms = cms.hero || {};
  const highlightsCms = cms.highlights || {};
  const foodCms = cms.food_beverages || {};
  const ticketsCms = cms.tickets_copy || {};
  const faqsCms = cms.faqs || {};
  const contactCms = cms.contact_footer || {};

  const targetIso =
    (typeof heroCms.countdownTarget === "string" && heroCms.countdownTarget) ||
    event.config?.countdownTarget ||
    COUNTDOWN_TARGET_ISO;
  const [countdown, setCountdown] = useState<CountdownState>(() =>
    computeCountdown(targetIso)
  );

  // Fetch live event status, dynamic pricing & published CMS sections
  // AND subscribe to real-time SSE updates so changes in /admin reflect immediately without manual refresh!
  useEffect(() => {
    let active = true;
    const params = new URLSearchParams(search);
    const wantsPreview = params.get("preview") === "1";

    const loadEventAndPricing = () => {
      fetchEventBySlug("new-year-eve-2027")
        .then((liveEvent) => {
          if (active) setEvent(liveEvent);
        })
        .catch(() => {});
    };

    const loadCms = () => {
      fetchPublicCmsScope("event:new-year-eve-2027", wantsPreview)
        .then((data) => {
          if (!active) return;
          setCms(data.sections || {});
          setIsPreviewMode(Boolean(data.preview));
        })
        .catch(() => {
          if (wantsPreview) {
            fetchPublicCmsScope("event:new-year-eve-2027", false)
              .then((pub) => {
                if (active) {
                  setCms(pub.sections || {});
                  setIsPreviewMode(false);
                }
              })
              .catch(() => {});
          }
        });
    };

    loadEventAndPricing();
    loadCms();

    let es: EventSource | null = null;
    try {
      es = new EventSource("/api/realtime/stream");
      es.addEventListener("pricing_updated", (e: MessageEvent) => {
        try {
          const msg = JSON.parse(e.data);
          if (msg?.eventSlug === "new-year-eve-2027" && msg?.pricing && active) {
            setEvent((prev) => ({
              ...prev,
              ticketPriceInr: msg.pricing.unitPriceInr,
              buyCount: msg.pricing.groupBuyCount,
              freeCount: msg.pricing.groupFreeCount,
              maxPerBooking: msg.pricing.maxPerBooking,
              pricing: msg.pricing,
            }));
          } else {
            loadEventAndPricing();
          }
        } catch {
          loadEventAndPricing();
        }
      });
      es.addEventListener("cms_updated", () => {
        if (!wantsPreview) loadCms();
      });
      es.addEventListener("availability_updated", loadEventAndPricing);
    } catch {
      // Fallback relies on initial fetch + checkout server validation
    }

    return () => {
      active = false;
      es?.close();
    };
  }, [search]);

  // Auto-open booking modal if navigated via /events/new-year-eve-2027?book=1
  useEffect(() => {
    const params = new URLSearchParams(search);
    if (params.get("book") === "1") {
      setBookingOpen(true);
    }
  }, [search]);

  // Live 1-second IST countdown timer (stops cleanly at zero)
  useEffect(() => {
    const update = () => setCountdown(computeCountdown(targetIso));
    update();
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, [targetIso]);

  // Scroll state for event navigation bar
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 36);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // Lock body scroll when mobile drawer is open
  useEffect(() => {
    if (!mobileMenuOpen) return;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = "";
    };
  }, [mobileMenuOpen]);

  const activePricing: DynamicPricingConfig = useMemo(
    () =>
      event.pricing || {
        ...DEFAULT_PRICING_CONFIG,
        unitPriceInr: event.ticketPriceInr,
        unitPricePaise: event.ticketPriceInr * 100,
        groupBuyCount: event.buyCount,
        groupFreeCount: event.freeCount,
        maxPerBooking: event.maxPerBooking,
      },
    [event.pricing, event.ticketPriceInr, event.buyCount, event.freeCount, event.maxPerBooking]
  );

  const maxAllowed = useMemo(() => {
    const rem = event.inventory.remainingCapacity;
    if (rem !== null && rem >= 0) return Math.max(1, Math.min(activePricing.maxPerBooking, rem));
    return activePricing.maxPerBooking;
  }, [activePricing.maxPerBooking, event.inventory.remainingCapacity]);

  const groupSize = activePricing.groupBuyCount + activePricing.groupFreeCount;
  const pricing = calculateTicketPricing(attendees, activePricing);

  const activeHighlights =
    Array.isArray(highlightsCms.items) && highlightsCms.items.length > 0
      ? highlightsCms.items
      : highlights;
  const activeFoodItems =
    Array.isArray(foodCms.items) && foodCms.items.length > 0
      ? foodCms.items
      : foodItems;
  const activeFaqs =
    Array.isArray(faqsCms.items) && faqsCms.items.length > 0 ? faqsCms.items : [];

  return (
    <div ref={scopeRef} className="min-h-dvh bg-alabaster text-foreground">
      {isPreviewMode && (
        <div className="fixed inset-x-0 bottom-0 z-[65] flex items-center justify-between gap-4 border-t border-champagne/40 bg-nocturne px-5 py-2.5 text-[13.5px] text-champagne shadow-lg">
          <span>
            <strong>CMS Draft Preview Mode:</strong> Viewing unpublished draft changes (visible only to authenticated administrators).
          </span>
          <Link to="/admin/cms" className="rounded bg-champagne px-3 py-1 text-[12.5px] font-bold text-nocturne">
            Back to CMS Editor
          </Link>
        </div>
      )}
      {/* ============================================================
          DEDICATED EVENT MICROSITE NAVIGATION
      ============================================================ */}
      <header
        data-site-header
        className={cn(
          "fixed inset-x-0 top-0 z-50 h-[72px] transition-colors duration-200",
          scrolled || mobileMenuOpen
            ? "border-b border-white/15 bg-nocturne/95 backdrop-blur-md"
            : "border-b border-white/10 bg-nocturne/55 backdrop-blur-sm"
        )}
      >
        <div className="container-x flex h-full items-center justify-between gap-4">
          {/* Left: Official Emblem + Event Identity */}
          <div className="flex items-center gap-3">
            <a
              href="#overview"
              className="flex shrink-0 items-center gap-2.5 rounded-md py-1"
              aria-label="ASCENT New Year Eve 2027"
            >
              <img
                src="/ascent-emblem.svg"
                alt="Ascent Eco Resorts official emblem"
                width={38}
                height={50}
                className="h-11 w-auto shrink-0 object-contain"
              />
              <span className="flex flex-col leading-none">
                <span className="text-[17px] font-bold tracking-[-0.02em] text-white sm:text-[18px]">
                  ASCENT NYE 2027
                </span>
                <span className="mt-1 text-[11.5px] font-medium text-champagne">
                  31 December 2026 • Rajahmundry
                </span>
              </span>
            </a>

            <Link
              to="/"
              className="hidden items-center gap-1.5 rounded-md border border-white/20 px-2.5 py-1 text-[12.5px] font-medium text-white/80 transition-colors hover:border-champagne hover:text-champagne xl:inline-flex"
            >
              <ArrowLeft className="size-3.5" aria-hidden />
              <span>Main Resort</span>
            </Link>
          </div>

          {/* Center: Event Section Links */}
          <nav
            className="hidden items-center gap-5 lg:flex xl:gap-6"
            aria-label="Event navigation"
          >
            {eventNavItems.map((item) => (
              <a
                key={item.href}
                href={item.href}
                className="whitespace-nowrap text-[14px] font-medium text-white/85 transition-colors hover:text-champagne"
              >
                {item.label}
              </a>
            ))}
          </nav>

          {/* Right: Prominent Book Your Passes CTA */}
          <div className="hidden items-center gap-3 lg:flex">
            <button
              type="button"
              onClick={() => setBookingOpen(true)}
              className="btn-accent h-10 px-4 text-[13.5px] font-bold"
            >
              BOOK YOUR PASSES
            </button>
          </div>

          {/* Mobile Drawer Trigger */}
          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            aria-expanded={mobileMenuOpen}
            aria-controls="nye-mobile-menu"
            aria-label={mobileMenuOpen ? "Close event menu" : "Open event menu"}
            className="grid size-10 place-items-center rounded-md border border-white/30 bg-nocturne/60 text-white lg:hidden"
          >
            {mobileMenuOpen ? <X className="size-5" aria-hidden /> : <Menu className="size-5" aria-hidden />}
          </button>
        </div>
      </header>

      {/* Sibling Mobile Drawer (never clipped by header backdrop-filter) */}
      <div
        id="nye-mobile-menu"
        aria-hidden={!mobileMenuOpen}
        className={cn(
          "fixed inset-x-0 bottom-0 top-[72px] z-40 overflow-y-auto bg-nocturne text-white transition-opacity duration-200 lg:hidden",
          mobileMenuOpen ? "pointer-events-auto opacity-100" : "pointer-events-none opacity-0"
        )}
      >
        <nav className="container-x flex min-h-full flex-col justify-between py-7" aria-label="Mobile event navigation">
          <div className="flex flex-col divide-y divide-white/15 border-y border-white/15">
            {eventNavItems.map((item) => (
              <a
                key={item.href}
                href={item.href}
                onClick={() => setMobileMenuOpen(false)}
                className="flex h-13 items-center text-[17px] font-medium text-white hover:text-champagne"
              >
                {item.label}
              </a>
            ))}
            <Link
              to="/events"
              onClick={() => setMobileMenuOpen(false)}
              className="flex h-13 items-center text-[16px] font-medium text-white/80 hover:text-champagne"
            >
              All ASCENT Events
            </Link>
            <Link
              to="/"
              onClick={() => setMobileMenuOpen(false)}
              className="flex h-13 items-center gap-2 text-[16px] font-medium text-champagne"
            >
              <ArrowLeft className="size-4" aria-hidden />
              <span>Return to Main ASCENT Website</span>
            </Link>
          </div>

          <div className="mt-7 grid gap-3">
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                setBookingOpen(true);
              }}
              className="btn-accent h-12 w-full font-bold"
            >
              BOOK YOUR PASSES
            </button>
            <a
              href={`tel:${config.phoneHref}`}
              className="btn-outline-light h-11 w-full tabular-nums"
            >
              Call {config.phone}
            </a>
          </div>
        </nav>
      </div>

      {/* ============================================================
          SECTION 1 — CELEBRATORY EVENT HERO & LIVE IST COUNTDOWN
      ============================================================ */}
      <section
        id="overview"
        className="relative flex min-h-[92dvh] items-end overflow-hidden bg-nocturne pt-28 pb-16 text-white sm:pt-36 sm:pb-24"
      >
        <div data-hero-media className="pointer-events-none absolute inset-0">
          <img
            src={
              typeof heroCms.heroImageUrl === "string" && heroCms.heroImageUrl.trim()
                ? heroCms.heroImageUrl.trim()
                : poolEveningImg
            }
            alt={
              heroCms.heroImageAlt ||
              "ASCENT Eco Resorts poolside grounds — venue for New Year Eve 2027"
            }
            className="h-full w-full object-cover opacity-45"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-nocturne/80 via-nocturne/60 to-nocturne" />
        </div>

        <div className="container-x relative z-10 w-full">
          <div className="grid grid-cols-1 items-end gap-12 lg:grid-cols-12">
            {/* Left Editorial Hero Lockup */}
            <div className="lg:col-span-7">
              <div className="flex flex-wrap items-center gap-3 text-[14px] font-semibold text-champagne">
                <span className="inline-flex items-center gap-2 tabular-nums">
                  <Calendar className="size-4" aria-hidden />
                  {heroCms.eventDateLabel || "31 December 2026"}
                </span>
                <span aria-hidden className="text-white/35">•</span>
                <span className="inline-flex items-center gap-2">
                  <MapPin className="size-4" aria-hidden />
                  {heroCms.venueLabel || "ASCENT ECO RESORT, Rajahmundry"}
                </span>
              </div>

              <h1
                data-hero-heading
                className="type-hero mt-5 text-white"
              >
                {heroCms.heading || "ASCENT NEW YEAR EVE 2027"}
              </h1>

              <p className="mt-4 text-[22px] font-semibold tracking-[-0.015em] text-champagne sm:text-[26px]">
                {heroCms.tagline || "Celebrate. Dance. Welcome 2027!"}
              </p>

              <p
                data-hero-copy
                className="type-lead mt-5 max-w-2xl text-white/85"
              >
                {heroCms.description ||
                  "Get ready for an unforgettable New Year's Eve celebration at ASCENT ECO RESORT! Celebrate the arrival of 2027 with an exciting night filled with music, dance, delicious food and unforgettable memories."}
              </p>

              <div
                data-hero-action
                className="mt-8 flex flex-wrap items-center gap-3.5"
              >
                <button
                  type="button"
                  onClick={() => setBookingOpen(true)}
                  className="btn-accent h-12 px-6 text-[15.5px] font-bold"
                >
                  <Ticket className="size-4 shrink-0" aria-hidden />
                  <span>
                    {heroCms.primaryCtaLabel || "Book Tickets"} — {formatInr(event.ticketPriceInr)}
                  </span>
                </button>
                <a
                  href={heroCms.secondaryCtaHref || "#highlights"}
                  className="btn-outline-light h-12 px-6 text-[15px]"
                >
                  {heroCms.secondaryCtaLabel || "Explore Event"}
                </a>
              </div>

              <p className="mt-5 text-[13px] text-white/65">
                {heroCms.venueCaption ||
                  "Venue photography shown depicts ASCENT Eco Resorts & Conventions grounds. Group offer: Buy 5 Tickets & Get 1 Free."}
              </p>
            </div>

            {/* Right Live Asia/Kolkata Countdown Panel */}
            <div className="lg:col-span-5">
              <div className="rounded-lg border border-champagne/30 bg-nocturne/85 p-6 backdrop-blur-md sm:p-7">
                <div className="flex items-center justify-between gap-3 border-b border-white/15 pb-4">
                  <div>
                    <p className="text-[13px] font-semibold text-champagne">
                      Countdown to 2027
                    </p>
                    <p className="mt-0.5 text-[13px] text-white/70 tabular-nums">
                      1 January 2027 • 12:00 AM IST (Asia/Kolkata)
                    </p>
                  </div>
                  <span className="rounded-md border border-champagne/40 bg-champagne/10 px-2.5 py-1 text-[12px] font-semibold text-champagne">
                    {countdown.reached ? "Happy 2027!" : event.status}
                  </span>
                </div>

                <div
                  aria-label="Countdown to 1 January 2027 midnight IST"
                  className="mt-5 grid grid-cols-4 gap-2.5 text-center sm:gap-3"
                >
                  {[
                    { label: "Days", value: String(countdown.days) },
                    { label: "Hours", value: pad2(countdown.hours) },
                    { label: "Mins", value: pad2(countdown.minutes) },
                    { label: "Secs", value: pad2(countdown.seconds) },
                  ].map((unit) => (
                    <div
                      key={unit.label}
                      className="rounded-md border border-white/15 bg-white/5 px-2 py-3.5"
                    >
                      <p className="text-[26px] font-bold leading-none text-white tabular-nums sm:text-[32px]">
                        {unit.value}
                      </p>
                      <p className="mt-2 text-[12px] font-medium text-champagne/90">
                        {unit.label}
                      </p>
                    </div>
                  ))}
                </div>

                <div className="mt-5 flex items-center justify-between border-t border-white/15 pt-4 text-[14px]">
                  <span className="text-white/75">Entry Pass</span>
                  <span data-testid="nye-hero-price" className="font-bold text-white tabular-nums">
                    {formatInr(activePricing.unitPriceInr)} / person
                  </span>
                </div>
                {activePricing.groupOfferEnabled && activePricing.groupFreeCount > 0 && (
                  <div className="mt-1.5 flex items-center justify-between text-[14px]">
                    <span className="text-white/75">Group Offer</span>
                    <span className="font-semibold text-champagne">
                      {activePricing.groupOfferDescription}
                    </span>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ============================================================
          SECTION 2 — EVENT HIGHLIGHTS (Asymmetrical Editorial Flow)
      ============================================================ */}
      <section
        id="highlights"
        className="scroll-mt-[72px] bg-alabaster py-20 sm:py-28"
      >
        <div className="container-x">
          <div
            data-reveal-heading
            className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-end"
          >
            <div className="lg:col-span-7">
              <p className="text-[14px] font-semibold text-bronze">
                {highlightsCms.eyebrow || "The Celebration Programme"}
              </p>
              <h2 className="type-display mt-2 text-nocturne">
                {highlightsCms.heading || "Five Signature Experiences Under One Night Sky"}
              </h2>
            </div>
            <p className="text-[16px] leading-relaxed text-muted-foreground lg:col-span-5">
              {highlightsCms.description ||
                "From sunset beats across the open lawns to our rain-dance arena, ceremonial midnight cake cutting, and fireworks welcoming 2027."}
            </p>
          </div>

          {/* Asymmetrical Editorial Composition — No Repetitive Generic Icon Cards */}
          <div className="mt-14 grid grid-cols-1 gap-10 lg:grid-cols-12">
            {/* Left: Lead Highlight Visuals */}
            <div className="space-y-6 lg:col-span-6">
              <figure data-reveal-img className="overflow-hidden rounded-lg">
                <img
                  src={rainDanceVenueImg}
                  alt="ASCENT Eco Resorts dedicated outdoor rain dance arena"
                  loading="lazy"
                  className="aspect-[16/11] w-full object-cover"
                />
                <figcaption className="mt-2.5 text-[13.5px] text-muted-foreground">
                  ASCENT&apos;s outdoor Rain Dance Arena — host to the Exciting Rain Dance segment on 31 December 2026.
                </figcaption>
              </figure>

              <figure data-reveal-img className="overflow-hidden rounded-lg">
                <img
                  src={lawnVenueImg}
                  alt="ASCENT Eco Resorts landscaped open-air celebration lawn"
                  loading="lazy"
                  className="aspect-[16/9] w-full object-cover"
                />
                <figcaption className="mt-2.5 text-[13.5px] text-muted-foreground">
                  Open-air celebration lawns prepared for Live DJ sets, Midnight Countdown, and Fireworks.
                </figcaption>
              </figure>
            </div>

            {/* Right: Numbered Editorial Highlights Ledger */}
            <div className="flex flex-col justify-between lg:col-span-6">
              <ol className="divide-y divide-hairline border-y border-hairline">
                {activeHighlights.map((item: { index?: string; title: string; summary: string }, i: number) => (
                  <li
                    key={item.title || i}
                    className="grid grid-cols-1 gap-2 py-6 sm:grid-cols-[52px_1fr] sm:gap-4"
                  >
                    <span className="text-[15px] font-bold text-bronze tabular-nums">
                      {item.index || String(i + 1).padStart(2, "0")}
                    </span>
                    <div>
                      <h3 className="text-[21px] font-bold text-nocturne">
                        {item.title}
                      </h3>
                      <p className="mt-1.5 text-[15.5px] leading-relaxed text-muted-foreground">
                        {item.summary}
                      </p>
                    </div>
                  </li>
                ))}
              </ol>

              <div className="mt-8 flex flex-wrap items-center justify-between gap-4 rounded-lg bg-paper p-6 border border-hairline">
                <div>
                  <p className="text-[16px] font-semibold text-nocturne">
                    Ready to celebrate with your group?
                  </p>
                  <p className="mt-0.5 text-[14.5px] text-muted-foreground">
                    Reserve passes online with instant server-verified booking references.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setBookingOpen(true)}
                  className="btn-primary"
                >
                  BOOK YOUR PASSES
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ============================================================
          SECTION 3 — FOOD & BEVERAGES (A FEAST TO REMEMBER)
      ============================================================ */}
      <section
        id="food-beverages"
        className="scroll-mt-[72px] bg-nocturne py-20 text-white sm:py-28"
      >
        <div className="container-x">
          <div className="grid grid-cols-1 gap-12 lg:grid-cols-12 lg:items-start">
            {/* Left Header + Dining Photography */}
            <div className="lg:col-span-5">
              <p className="text-[14px] font-semibold text-champagne">
                {foodCms.eyebrow || "Food & Beverage Stalls"}
              </p>
              <h2 className="type-display mt-2 text-white">
                {foodCms.heading || "A FEAST TO REMEMBER"}
              </h2>

              {/* Prominent Dynamic Food Offer Callout */}
              {activePricing.foodOfferEnabled && (
                <div className="mt-6 rounded-lg border border-champagne/45 bg-champagne/10 p-5">
                  <p className="text-[22px] font-bold tracking-[-0.01em] text-champagne sm:text-[26px]">
                    {foodCms.offerBanner || `${activePricing.foodDiscountPercent}% OFF ON FOOD & BEVERAGES`}
                  </p>
                  <p className="mt-2 text-[14.5px] leading-relaxed text-white/85">
                    {activePricing.foodOfferDescription ||
                      foodCms.offerSubtext ||
                      "Food & beverages are billed separately at the venue."}
                  </p>
                </div>
              )}

              <figure data-reveal-img className="mt-8 overflow-hidden rounded-lg">
                <img
                  src={restaurantVenueImg}
                  alt="ASCENT Eco Resorts poolside dining restaurant venue"
                  loading="lazy"
                  className="aspect-[16/10] w-full object-cover"
                />
                <figcaption className="mt-2.5 text-[13px] text-white/65">
                  ASCENT Eco Resorts dining pavilion &amp; culinary kitchens.
                </figcaption>
              </figure>
            </div>

            {/* Right Menu Offerings + Clear Separate Billing Disclosure */}
            <div className="lg:col-span-7">
              <div className="grid grid-cols-1 gap-x-8 gap-y-6 border-t border-white/15 pt-8 sm:grid-cols-2">
                {activeFoodItems.map((item: { name: string; detail: string }) => (
                  <div
                    key={item.name}
                    className="border-b border-white/15 pb-5"
                  >
                    <h3 className="text-[19px] font-bold text-white">
                      {item.name}
                    </h3>
                    <p className="mt-1.5 text-[15px] leading-relaxed text-white/75">
                      {item.detail}
                    </p>
                  </div>
                ))}
              </div>

              {/* Mandatory Transparency Notice */}
              <div className="mt-8 rounded-lg border border-white/20 bg-white/5 p-5 sm:p-6">
                <h3 className="text-[15.5px] font-semibold text-champagne">
                  Important Food &amp; Beverage Information
                </h3>
                <p className="mt-2 text-[14.5px] leading-relaxed text-white/85">
                  The ₹999 entry pass covers event admission only and does <strong>not</strong> include food or beverages. Food and beverages are purchased separately at the resort stalls (with the 50% OFF celebration offer applied at the venue).
                </p>
                <p className="mt-2 text-[13.5px] leading-relaxed text-white/70">
                  Online payment is collected exclusively for event entry passes — no alcohol ordering or payment is accepted online. All beverage service at the venue remains subject to applicable state licensing and legal age verification.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ============================================================
          SECTION 4 — TICKET PRICING & INTERACTIVE CALCULATOR
      ============================================================ */}
      <section id="tickets" className="scroll-mt-[72px] bg-paper py-20 sm:py-28">
        <div className="container-x">
          <div data-reveal-heading className="max-w-3xl">
            <h2 className="type-display text-nocturne">
              {formatInr(activePricing.unitPriceInr)} per person
              {activePricing.groupOfferEnabled && activePricing.groupFreeCount > 0
                ? ` — ${activePricing.groupOfferDescription}`
                : ""}
            </h2>
            <p className="mt-3 text-[16px] leading-relaxed text-muted-foreground">
              {activePricing.groupOfferEnabled && activePricing.groupFreeCount > 0
                ? `For every ${activePricing.groupBuyCount} paid entry tickets, ${activePricing.groupFreeCount} complimentary ticket${activePricing.groupFreeCount === 1 ? " is" : "s are"} automatically added.`
                : "Select your total guests below to see your payable amount."}
            </p>
          </div>

          <div className="mt-12 grid grid-cols-1 gap-8 lg:grid-cols-12">
            {/* Interactive Ticket Calculator */}
            <div className="rounded-lg border border-hairline bg-white p-6 shadow-xs sm:p-8 lg:col-span-7">
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-hairline pb-6">
                <div>
                  <h3 className="text-[20px] font-bold text-nocturne">
                    Select Total Attendees
                  </h3>
                  <p className="mt-1 text-[14px] text-muted-foreground">
                    Up to {maxAllowed} attendees per online booking
                  </p>
                </div>

                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    data-testid="calc-decrease"
                    onClick={() => setAttendees((n) => Math.max(1, n - 1))}
                    disabled={attendees <= 1}
                    aria-label="Decrease ticket quantity"
                    className="grid size-11 place-items-center rounded-md border border-input bg-paper text-nocturne transition-colors hover:border-nocturne disabled:opacity-40"
                  >
                    <Minus className="size-4" aria-hidden />
                  </button>
                  <span
                    data-testid="calc-attendees-value"
                    className="inline-flex h-11 min-w-[60px] items-center justify-center rounded-md border border-nocturne/20 bg-white px-3 text-[22px] font-bold text-nocturne tabular-nums"
                  >
                    {attendees}
                  </span>
                  <button
                    type="button"
                    data-testid="calc-increase"
                    onClick={() => setAttendees((n) => Math.min(maxAllowed, n + 1))}
                    disabled={attendees >= maxAllowed}
                    aria-label="Increase ticket quantity"
                    className="grid size-11 place-items-center rounded-md border border-input bg-paper text-nocturne transition-colors hover:border-nocturne disabled:opacity-40"
                  >
                    <Plus className="size-4" aria-hidden />
                  </button>
                </div>
              </div>

              {/* Quick Presets */}
              <div className="mt-5">
                <p className="text-[13px] font-semibold text-muted-foreground">
                  Quick Select
                </p>
                <div className="mt-2.5 flex flex-wrap gap-2.5">
                  {[1, 2, 5, 6, 11, 12]
                    .filter((q) => q >= activePricing.minPerBooking && q <= maxAllowed)
                    .map((qty) => {
                      const free =
                        activePricing.groupOfferEnabled && activePricing.groupFreeCount > 0
                          ? Math.floor(qty / groupSize) * activePricing.groupFreeCount
                          : 0;
                      const active = attendees === qty;
                      return (
                        <button
                          key={qty}
                          type="button"
                          data-testid={`preset-${qty}`}
                          onClick={() => setAttendees(qty)}
                          className={`rounded-md border px-3.5 py-2 text-[14px] font-semibold tabular-nums transition-colors ${
                            active
                              ? "border-nocturne bg-nocturne text-white"
                              : "border-hairline bg-paper text-nocturne hover:border-nocturne"
                          }`}
                        >
                          {qty}{" "}
                          {free > 0
                            ? `(${qty - free} Paid + ${free} Free)`
                            : qty === 1
                            ? "Guest"
                            : "Guests"}
                        </button>
                      );
                    })}
                </div>
              </div>

              {/* Live Breakdown Readout */}
              <dl className="mt-7 grid grid-cols-2 gap-4 rounded-lg border border-hairline bg-paper p-5 tabular-nums sm:grid-cols-4">
                <div>
                  <dt className="text-[13px] font-medium text-muted-foreground">
                    Paid Tickets
                  </dt>
                  <dd
                    data-testid="calc-paid"
                    className="mt-1 text-[24px] font-bold text-nocturne"
                  >
                    {pricing.paidTickets}
                  </dd>
                </div>
                <div>
                  <dt className="text-[13px] font-medium text-muted-foreground">
                    Free Tickets
                  </dt>
                  <dd
                    data-testid="calc-free"
                    className="mt-1 text-[24px] font-bold text-emerald"
                  >
                    {pricing.complimentaryTickets}
                  </dd>
                </div>
                <div>
                  <dt className="text-[13px] font-medium text-muted-foreground">
                    You Save
                  </dt>
                  <dd
                    data-testid="calc-savings"
                    className="mt-1 text-[24px] font-bold text-emerald"
                  >
                    {formatInr(pricing.savingsAmount)}
                  </dd>
                </div>
                <div>
                  <dt className="text-[13px] font-medium text-muted-foreground">
                    Final Payable
                  </dt>
                  <dd
                    data-testid="calc-payable"
                    className="mt-1 text-[24px] font-bold text-nocturne"
                  >
                    {formatInr(pricing.totalPayable)}
                  </dd>
                </div>
              </dl>

              {/* Next-free-ticket nudge when 1 guest away from group bonus */}
              {activePricing.groupOfferEnabled &&
                activePricing.groupFreeCount > 0 &&
                attendees % groupSize === activePricing.groupBuyCount &&
                attendees + activePricing.groupFreeCount <= maxAllowed && (
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-md border border-emerald/30 bg-emerald/5 px-4 py-3 text-[14px]">
                    <span className="font-medium text-emerald">
                      Add {activePricing.groupFreeCount} more guest{activePricing.groupFreeCount === 1 ? "" : "s"} ({attendees + activePricing.groupFreeCount} total) at the same price ({formatInr(pricing.totalPayable)}).
                    </span>
                    <button
                      type="button"
                      onClick={() => setAttendees((n) => n + activePricing.groupFreeCount)}
                      className="font-bold text-nocturne underline underline-offset-4 hover:text-emerald"
                    >
                      Add free guest{activePricing.groupFreeCount === 1 ? "" : "s"}
                    </button>
                  </div>
                )}

              <div className="mt-7 flex flex-wrap items-center justify-between gap-4">
                <p className="text-[13.5px] text-muted-foreground">
                  {event.inventory.remainingCapacity !== null
                    ? `${event.inventory.remainingCapacity} passes currently available`
                    : "All amounts are verified server-side via Cashfree Payments."}
                </p>
                <button
                  type="button"
                  data-testid="calc-book-btn"
                  disabled={!event.canBook}
                  onClick={() => setBookingOpen(true)}
                  className="btn-primary h-12 px-7 text-[15.5px] disabled:opacity-50"
                >
                  <Ticket className="size-4 shrink-0" aria-hidden />
                  <span>
                    {event.canBook
                      ? `BOOK YOUR PASSES (${formatInr(pricing.totalPayable)})`
                      : "Bookings Closed"}
                  </span>
                </button>
              </div>
            </div>

            {/* Right: Clear Group Offer Pricing Table */}
            <div className="flex flex-col justify-between rounded-lg border border-hairline bg-white p-6 sm:p-8 lg:col-span-5">
              <div>
                <h3 className="text-[20px] font-bold text-nocturne">
                  {activePricing.groupOfferEnabled && activePricing.groupFreeCount > 0
                    ? `${activePricing.groupOfferDescription} — Price Guide`
                    : "Entry Pass Price Guide"}
                </h3>
                <p className="mt-1.5 text-[14.5px] text-muted-foreground">
                  {activePricing.groupOfferEnabled && activePricing.groupFreeCount > 0
                    ? `Complimentary passes are added automatically for every group of ${groupSize} guests.`
                    : `Standard entry price is ${formatInr(activePricing.unitPriceInr)} per guest.`}
                </p>

                <div className="mt-6 overflow-x-auto">
                  <table className="w-full text-left text-[14.5px] tabular-nums">
                    <thead>
                      <tr className="border-b border-hairline text-[13px] font-semibold text-muted-foreground">
                        <th className="py-2.5 pr-3">Attendees</th>
                        <th className="py-2.5 px-2">Paid</th>
                        <th className="py-2.5 px-2">Free</th>
                        <th className="py-2.5 pl-2 text-right">Payable</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-hairline">
                      {PRICING_EXAMPLES.map((n) => {
                        const row = calculateTicketPricing(n, activePricing);
                        const isSelected = attendees === n;
                        return (
                          <tr
                            key={n}
                            onClick={() => setAttendees(n)}
                            className={cn(
                              "cursor-pointer transition-colors hover:bg-paper",
                              isSelected && "bg-travertine/70 font-semibold"
                            )}
                          >
                            <td className="py-3 pr-3 font-semibold text-nocturne">
                              {row.totalAttendees}
                            </td>
                            <td className="py-3 px-2 text-nocturne">{row.paidTickets}</td>
                            <td className="py-3 px-2 font-semibold text-emerald">
                              {row.complimentaryTickets}
                            </td>
                            <td className="py-3 pl-2 text-right font-bold text-nocturne">
                              {formatInr(row.totalPayable)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              <p className="mt-6 border-t border-hairline pt-4 text-[13px] leading-relaxed text-muted-foreground">
                Entry pass price: {formatInr(event.ticketPriceInr)} per paid ticket (INR). Food &amp; beverages billed separately at the venue.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* ============================================================
          SECTION 4.5 — EVENT FAQS (CMS-EDITABLE)
      ============================================================ */}
      {activeFaqs.length > 0 && (
        <section className="border-t border-hairline bg-alabaster py-16 sm:py-20">
          <div className="container-x">
            <h2 className="type-section text-nocturne">
              {faqsCms.heading || "Event Questions & Practical Details"}
            </h2>
            <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-3">
              {activeFaqs.map((item: { question: string; answer: string }, idx: number) => (
                <div key={idx} className="rounded-lg border border-hairline bg-paper p-6">
                  <h3 className="text-[17px] font-bold text-nocturne">{item.question}</h3>
                  <p className="mt-2.5 text-[14.5px] leading-relaxed text-muted-foreground">
                    {item.answer}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* ============================================================
          SECTION 5 — EVENT VENUE & CONTACT
      ============================================================ */}
      <section id="contact" className="scroll-mt-[72px] border-t border-hairline bg-alabaster py-20 sm:py-24">
        <div className="container-x grid grid-cols-1 gap-10 lg:grid-cols-12 lg:items-center">
          <div className="lg:col-span-6">
            <p className="text-[14px] font-semibold text-bronze">
              Venue &amp; Event Helpdesk
            </p>
            <h2 className="type-section mt-2 text-nocturne">
              {contactCms.heading || "ASCENT Eco Resorts & Conventions"}
            </h2>
            <p className="mt-4 text-[16px] leading-relaxed text-muted-foreground">
              {contactCms.addressText ||
                `${config.address}, Rajahmundry — just 15 km from the city centre with ample guest parking across five acres.`}
            </p>

            <div className="mt-7 space-y-3 text-[15.5px]">
              <a
                href={`tel:${config.phoneHref}`}
                className="flex items-center gap-3 font-semibold text-nocturne tabular-nums hover:text-emerald"
              >
                <Phone className="size-4 text-bronze" aria-hidden />
                <span>{config.phone}</span>
              </a>
              <a
                href={config.googleMapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-3 font-medium text-nocturne hover:text-emerald"
              >
                <MapPin className="size-4 text-bronze" aria-hidden />
                <span>Open Directions in Google Maps</span>
              </a>
            </div>

            <div className="mt-8 flex flex-wrap gap-3.5">
              <button
                type="button"
                onClick={() => setBookingOpen(true)}
                className="btn-primary"
              >
                BOOK YOUR PASSES
              </button>
              <a
                href={`https://wa.me/${config.whatsapp}?text=${encodeURIComponent(
                  "Hello ASCENT team, I have a question regarding ASCENT NEW YEAR EVE 2027 passes."
                )}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-11 items-center justify-center rounded-md border border-nocturne/30 px-5 text-[15px] font-semibold text-nocturne transition-colors hover:border-nocturne"
              >
                WhatsApp Event Desk
              </a>
            </div>
          </div>

          <div data-reveal-img className="overflow-hidden rounded-lg lg:col-span-6">
            <img
              src={mainHallImg}
              alt="ASCENT Eco Resorts & Conventions venue architecture"
              loading="lazy"
              className="aspect-[16/10] w-full object-cover"
            />
          </div>
        </div>
      </section>

      {/* ============================================================
          DEDICATED EVENT MICROSITE FOOTER
      ============================================================ */}
      <footer className="border-t border-white/15 bg-nocturne py-12 text-white">
        <div className="container-x flex flex-col justify-between gap-8 sm:flex-row sm:items-center">
          <div className="flex items-center gap-3.5">
            <img
              src="/ascent-emblem.svg"
              alt="Ascent Eco Resorts official emblem"
              width={44}
              height={56}
              className="h-13 w-auto shrink-0 object-contain"
            />
            <div>
              <p className="text-[18px] font-bold text-white">
                ASCENT NEW YEAR EVE 2027
              </p>
              <p className="text-[13.5px] text-champagne">
                Hosted by ASCENT Eco Resorts &amp; Conventions, Rajahmundry
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-5 text-[14px] text-white/80">
            <Link to="/" className="hover:text-champagne">
              ← Main ASCENT Website
            </Link>
            <Link to="/events" className="hover:text-champagne">
              All Events
            </Link>
            <Link to="/contact" className="hover:text-champagne">
              Resort Contact
            </Link>
            <Link to="/admin" className="text-white/55 hover:text-white">
              Staff Admin
            </Link>
          </div>
        </div>
      </footer>

      {/* Booking & Cashfree Checkout Modal */}
      <BookingModal
        open={bookingOpen}
        onClose={() => setBookingOpen(false)}
        event={event}
        initialAttendees={attendees}
      />
    </div>
  );
}
