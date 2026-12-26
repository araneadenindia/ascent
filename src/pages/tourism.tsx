import { useRef } from "react";
import { MapPin } from "lucide-react";
import { media, nearbyAttractions } from "@/data/siteContent";
import { useCinematicScroll } from "@/lib/gsap";

export function Tourism() {
  const pageRef = useRef<HTMLDivElement>(null);
  useCinematicScroll(pageRef);

  return (
    <div ref={pageRef}>
      {/* Full-Bleed Godavari Sunrise Hero */}
      <section className="relative isolate flex min-h-[58vh] items-end overflow-hidden bg-nocturne pt-28 pb-16">
        <img
          src={media.heroTourism}
          alt="Sunrise across the Godavari riverfront near Rajahmundry"
          data-hero-media
          data-parallax
          fetchPriority="high"
          loading="eager"
          className="absolute inset-0 -z-20 h-[112%] w-full object-cover object-center"
        />
        <div className="scrim-banner absolute inset-0 -z-10" />
        <div className="container-x">
          <h1
            data-hero-heading
            className="type-hero max-w-3xl font-display text-white"
          >
            Around Rajahmundry
          </h1>
          <p
            data-hero-copy
            className="type-lead mt-4 max-w-2xl text-white/92"
          >
            Sacred ghats, forested river hills, handloom lanes, and calm boat cruises within an easy drive of Ascent.
          </p>
        </div>
      </section>

      {/* Sticky Distance Itinerary + Magazine Travel Essays */}
      <section className="bg-alabaster py-24 md:py-32">
        <div className="container-x grid grid-cols-1 gap-16 lg:grid-cols-12">
          <aside className="lg:col-span-4">
            <div className="lg:sticky lg:top-28">
              <h2 className="type-display font-display text-nocturne">
                Distances from Ascent
              </h2>
              <p className="mt-4 text-base leading-relaxed text-muted-foreground">
                Our concierge coordinates vehicles, temple visits, and private river excursions for wedding guests extending their stay.
              </p>

              <dl className="mt-10 divide-y divide-border border-y border-border text-sm">
                {nearbyAttractions.map((place) => (
                  <div key={place.name} className="flex items-baseline justify-between py-4">
                    <dt className="font-medium text-nocturne">{place.name}</dt>
                    <dd className="font-semibold text-bronze tabular-nums">{place.distance}</dd>
                  </div>
                ))}
              </dl>
            </div>
          </aside>

          <div className="space-y-16 lg:col-span-8">
            {nearbyAttractions.map((place) => (
              <article
                key={place.name}
                className="grid grid-cols-1 gap-8 border-b border-border pb-16 last:border-b-0 last:pb-0 md:grid-cols-12 md:items-center"
              >
                <div data-reveal-img className="overflow-hidden rounded-md bg-travertine md:col-span-7">
                  <img
                    src={place.image}
                    alt={place.name}
                    loading="lazy"
                    decoding="async"
                    className="aspect-[16/10] w-full object-cover"
                  />
                </div>
                <div className="md:col-span-5">
                  <span className="inline-flex items-center gap-1.5 text-[14px] font-semibold text-bronze tabular-nums">
                    <MapPin className="size-4" aria-hidden />
                    {place.distance} from estate
                  </span>
                  <h3 className="mt-2 font-display text-3xl font-normal text-nocturne">
                    {place.name}
                  </h3>
                  <p className="mt-3 text-base leading-relaxed text-muted-foreground">
                    {place.body}
                  </p>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
