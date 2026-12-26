import { useEffect, useRef, useState } from "react";
import { ArrowRight } from "lucide-react";
import { Link } from "@/components/site/Link";
import { useCinematicScroll } from "@/lib/gsap";
import {
  FALLBACK_NYE_EVENT,
  fetchEvents,
  fetchPublicCmsScope,
  type PublicEventItem,
} from "@/lib/eventsApi";
import { DEFAULT_PRICING_CONFIG, formatInr } from "@/lib/eventPricing";
import poolVenueImg from "@/assets/Resort/Swimmingpool.webp";
import lawnVenueImg from "@/assets/Gardens/Lawn.webp";
import rainDanceImg from "@/assets/Resort/Raindance.webp";

export function Events() {
  const scopeRef = useRef<HTMLDivElement>(null);
  useCinematicScroll(scopeRef);

  const [events, setEvents] = useState<PublicEventItem[]>([FALLBACK_NYE_EVENT]);
  const [introCms, setIntroCms] = useState<Record<string, string>>({});

  useEffect(() => {
    let active = true;
    const loadEvents = () => {
      fetchEvents()
        .then((list) => {
          if (active && list.length > 0) setEvents(list);
        })
        .catch(() => {});
    };

    loadEvents();
    fetchPublicCmsScope("site:main", false)
      .then((res) => {
        if (active && res.sections?.events_listing_hero) {
          setIntroCms(res.sections.events_listing_hero as Record<string, string>);
        }
      })
      .catch(() => {});

    // Live updates when admin publishes new ticket pricing or availability
    let es: EventSource | null = null;
    try {
      es = new EventSource("/api/realtime/stream");
      es.addEventListener("pricing_updated", loadEvents);
      es.addEventListener("availability_updated", loadEvents);
      es.addEventListener("cms_updated", () => {
        fetchPublicCmsScope("site:main", false)
          .then((res) => {
            if (active && res.sections?.events_listing_hero) {
              setIntroCms(res.sections.events_listing_hero as Record<string, string>);
            }
          })
          .catch(() => {});
      });
    } catch {
      // Fallback remains functional
    }

    return () => {
      active = false;
      es?.close();
    };
  }, []);

  const featured = events[0] ?? FALLBACK_NYE_EVENT;
  const pricing = featured.pricing || {
    ...DEFAULT_PRICING_CONFIG,
    unitPriceInr: featured.ticketPriceInr,
    groupBuyCount: featured.buyCount,
    groupFreeCount: featured.freeCount,
  };

  return (
    <div ref={scopeRef} className="bg-alabaster text-foreground">
      {/* Clean Photography-Led Header */}
      <section className="relative overflow-hidden bg-nocturne pt-32 pb-20 text-white sm:pt-40 sm:pb-24">
        <div data-hero-media className="pointer-events-none absolute inset-0">
          <img
            src={lawnVenueImg}
            alt="Ascent Eco Resorts outdoor lawn in Kanavaram, Rajahmundry"
            className="h-full w-full object-cover opacity-40"
          />
          <div className="scrim-hero absolute inset-0" />
        </div>

        <div className="container-x relative z-10 max-w-3xl">
          <h1 data-hero-heading className="type-hero text-white">
            {introCms.heading || "Events at Ascent"}
          </h1>
          <p data-hero-copy className="type-lead mt-5 max-w-xl text-white/85">
            {introCms.description ||
              "Seasonal celebrations and open-air evenings hosted on our five-acre resort grounds in Kanavaram, Rajahmundry."}
          </p>
        </div>
      </section>

      {/* Featured Event — Editorial Layout Without Tags/Pills */}
      <section className="py-18 sm:py-24">
        <div className="container-x">
          <article className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:items-center lg:gap-14">
            <div data-reveal-img className="lg:col-span-6 overflow-hidden rounded-md">
              <img
                src={poolVenueImg}
                alt="Swimming pool and lawn area at Ascent Eco Resorts"
                className="aspect-[4/3] w-full object-cover"
              />
            </div>

            <div className="lg:col-span-6 space-y-5">
              <p className="text-[15px] font-medium text-emerald tabular-nums">
                31 December 2026 &nbsp;·&nbsp; Rajahmundry
              </p>

              <h2 className="type-display text-nocturne">
                {featured.name}
              </h2>

              <p className="text-[18px] font-medium text-ink/85">
                {featured.tagline}
              </p>

              <p className="max-w-xl text-[16px] leading-relaxed text-muted-foreground">
                {featured.description}
              </p>

              <div className="flex flex-wrap items-baseline gap-x-8 gap-y-2 border-y border-hairline py-4 text-[15px] tabular-nums">
                <div>
                  <span className="text-muted-foreground">Entry pass </span>
                  <strong className="text-[20px] font-bold text-nocturne">
                    {formatInr(pricing.unitPriceInr)}
                  </strong>
                  <span className="text-muted-foreground"> per person</span>
                </div>
                {pricing.groupOfferEnabled && pricing.groupFreeCount > 0 && (
                  <p className="font-semibold text-emerald">
                    {pricing.groupOfferDescription ||
                      `Buy ${pricing.groupBuyCount}, Get ${pricing.groupFreeCount} Free`}
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-4 pt-1">
                <Link
                  to={`/events/${featured.slug}?book=1`}
                  className="btn-primary h-11 px-6"
                >
                  {featured.canBook ? "Book Tickets" : "View Details"}
                </Link>
                <Link
                  to={`/events/${featured.slug}`}
                  className="inline-flex h-11 items-center gap-2 text-[15px] font-semibold text-nocturne underline-offset-4 hover:underline"
                >
                  <span>Event details</span>
                  <ArrowRight className="size-4" aria-hidden />
                </Link>
              </div>
            </div>
          </article>
        </div>
      </section>

      {/* Private Gatherings */}
      <section className="border-t border-hairline bg-paper py-16 sm:py-20">
        <div className="container-x grid grid-cols-1 items-center gap-10 lg:grid-cols-12">
          <div className="lg:col-span-6">
            <h2 className="type-section text-nocturne">
              Private gatherings &amp; corporate events
            </h2>
            <p className="mt-3 max-w-lg text-[16px] leading-relaxed text-muted-foreground">
              Looking to host a family celebration, reception, or company outing? Our lawns, convention halls, and outdoor rain-dance deck can be reserved year-round.
            </p>
            <div className="mt-6 flex flex-wrap gap-4">
              <Link to="/contact" className="btn-primary">
                Contact our team
              </Link>
              <Link
                to="/weddings"
                className="inline-flex h-11 items-center text-[15px] font-semibold text-nocturne underline-offset-4 hover:underline"
              >
                Weddings &amp; venues
              </Link>
            </div>
          </div>

          <div data-reveal-img className="lg:col-span-6 overflow-hidden rounded-md">
            <img
              src={rainDanceImg}
              alt="Outdoor rain dance arena at Ascent Eco Resorts"
              loading="lazy"
              className="aspect-[16/10] w-full object-cover"
            />
          </div>
        </div>
      </section>
    </div>
  );
}
