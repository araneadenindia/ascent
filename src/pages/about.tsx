import { useRef } from "react";
import { ArrowRight } from "lucide-react";
import { Link } from "@/components/site/Link";
import { aboutValues, media, resortStats } from "@/data/siteContent";
import { useCinematicScroll } from "@/lib/gsap";

export function About() {
  const pageRef = useRef<HTMLDivElement>(null);
  useCinematicScroll(pageRef);

  return (
    <div ref={pageRef}>
      {/* Full-Bleed Aerial Estate Hero */}
      <section className="relative isolate flex min-h-[64vh] items-end overflow-hidden bg-nocturne pt-28 pb-16">
        <img
          src={media.droneViewImg}
          alt="Aerial photograph of Ascent Eco Resorts & Conventions surrounded by green trees"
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
            Built for unhurried celebrations in the Godavari region.
          </h1>
        </div>
      </section>

      {/* Editorial Story + Overlapping Diptych */}
      <section className="bg-alabaster py-24 md:py-36">
        <div className="container-x grid grid-cols-1 gap-16 lg:grid-cols-12 lg:items-center">
          <div className="lg:col-span-5" data-lift>
            <h2 className="type-display font-display text-nocturne">
              Destination luxury within easy reach of Rajahmundry.
            </h2>
            <p className="mt-6 text-base leading-relaxed text-muted-foreground">
              Rajahmundry lacked a true destination-style venue where indoor banquet halls, landscaped lawns, luxury guest rooms, in-house dining, and quiet greenery existed together. Ascent was built at Kanavaram near Chakradwarabandam to fill that void.
            </p>
            <p className="mt-4 text-base leading-relaxed text-muted-foreground">
              Every corner of the five-acre estate — from the grand chandelier hall to the bridal suite and orchard lawns — is arranged around a simple belief: families should spend their celebrations together, never commuting across town.
            </p>

            <dl className="mt-10 grid grid-cols-2 gap-6 border-t border-border pt-8">
              {resortStats.map((s) => (
                <div key={s.label}>
                  <dd className="font-sans text-3xl font-semibold text-nocturne tabular-nums">
                    {s.value}
                  </dd>
                  <dt className="mt-1 text-sm text-muted-foreground">{s.label}</dt>
                </div>
              ))}
            </dl>
          </div>

          <div className="relative lg:col-span-7 lg:pl-8">
            <div data-reveal-img className="ml-auto w-full overflow-hidden rounded-md bg-travertine sm:w-[86%]">
              <img
                src={media.amenityGarden}
                alt="Landscaped gardens at Ascent Eco Resorts"
                loading="lazy"
                className="aspect-[4/3] w-full object-cover"
              />
            </div>
            <div
              data-reveal-img
              data-float-parallax
              className="mt-6 w-full overflow-hidden rounded-md border-4 border-white bg-travertine shadow-xl sm:mt-0 sm:w-[46%] lg:absolute lg:-bottom-12 lg:left-0"
            >
              <img
                src={media.mainHallImg}
                alt="Grand function hall interior at Ascent"
                loading="lazy"
                className="aspect-[4/3] w-full object-cover"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Guiding Manifesto on Deep Nocturne */}
      <section className="bg-nocturne py-24 text-white md:py-32">
        <div className="container-x">
          <h2 className="type-display max-w-2xl font-display text-white">
            Three principles that guide every stay and celebration
          </h2>
          <div className="mt-14 divide-y divide-white/15 border-y border-white/15">
            {aboutValues.map((v) => (
              <div
                key={v.number}
                className="grid gap-4 py-10 md:grid-cols-12 md:items-baseline"
              >
                <span className="font-sans text-[14px] font-semibold text-champagne tabular-nums md:col-span-2">
                  {v.number}
                </span>
                <h3 className="font-sans text-2xl font-semibold text-white md:col-span-4">
                  {v.title}
                </h3>
                <p className="text-base leading-relaxed text-white/85 md:col-span-6">
                  {v.body}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Mission & Vision Editorial Spread */}
      <section className="bg-travertine py-24 md:py-32">
        <div className="container-x">
          <div className="grid grid-cols-1 gap-12 lg:grid-cols-2 lg:gap-16">
            <div className="border-t border-nocturne/25 pt-8">
              <p className="text-sm font-semibold text-bronze">Our Mission</p>
              <p className="type-sub mt-5 font-display text-nocturne">
                To create unforgettable destination celebrations where nature, luxury, hospitality, and meaningful experiences come together under one roof.
              </p>
            </div>
            <div className="border-t border-nocturne/25 pt-8">
              <p className="text-sm font-semibold text-bronze">Our Vision</p>
              <p className="type-sub mt-5 font-display text-nocturne">
                To become Andhra Pradesh&apos;s most admired destination wedding and events resort by delivering world-class hospitality, exceptional venues, and memorable celebrations.
              </p>
            </div>
          </div>

          <div className="mt-16 flex flex-wrap items-center justify-between gap-6 border-t border-border pt-10">
            <p className="font-display text-3xl text-nocturne md:text-4xl">
              Experience the estate in person.
            </p>
            <Link
              to="/contact"
              className="btn-primary"
            >
              <span>Schedule a Site Visit</span>
              <ArrowRight className="size-4" aria-hidden />
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
