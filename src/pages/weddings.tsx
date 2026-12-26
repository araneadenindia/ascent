import { useRef } from "react";
import { ArrowRight } from "lucide-react";
import { Link } from "@/components/site/Link";
import { media, weddingRituals } from "@/data/siteContent";
import { useCinematicScroll } from "@/lib/gsap";

export function Weddings() {
  const pageRef = useRef<HTMLDivElement>(null);
  useCinematicScroll(pageRef);

  return (
    <div ref={pageRef}>
      {/* Full-Bleed Golden Hour Mandap Hero */}
      <section className="relative isolate flex min-h-[68vh] items-end overflow-hidden bg-nocturne pt-28 pb-16">
        <img
          src={media.heroWedding}
          alt="Wedding mandap framed by greenery at golden hour"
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
            Every ceremony, thoughtfully staged.
          </h1>
          <p
            data-hero-copy
            className="type-lead mt-5 max-w-2xl text-white/92"
          >
            Celebrate Mehendi, Haldi, Engagement, the Wedding Ceremony, and Reception across sunlit gardens and chandelier-lit halls with rooms moments away.
          </p>
        </div>
      </section>

      {/* Capacity Strip */}
      <section className="border-b border-border bg-travertine">
        <div className="container-x grid grid-cols-1 divide-y divide-border py-8 sm:grid-cols-3 sm:divide-x sm:divide-y-0">
          <div className="py-3 sm:px-8 sm:first:pl-0">
            <p className="font-sans text-3xl font-semibold text-nocturne tabular-nums">500</p>
            <p className="mt-1 text-sm text-muted-foreground">Seated banquet hall capacity</p>
          </div>
          <div className="py-3 sm:px-8">
            <p className="font-sans text-3xl font-semibold text-nocturne tabular-nums">1,000+</p>
            <p className="mt-1 text-sm text-muted-foreground">Open landscaped lawn capacity</p>
          </div>
          <div className="py-3 sm:px-8">
            <p className="font-sans text-3xl font-semibold text-nocturne tabular-nums">30+</p>
            <p className="mt-1 text-sm text-muted-foreground">On-site guest rooms and bridal suites</p>
          </div>
        </div>
      </section>

      {/* Sticky Ritual Navigation + Full Editorial Photography Chapters */}
      <section className="bg-alabaster py-24 md:py-32">
        <div className="container-x grid grid-cols-1 gap-16 lg:grid-cols-12">
          <aside className="lg:col-span-4">
            <div className="lg:sticky lg:top-28">
              <h2 className="type-display font-display text-nocturne">
                The celebration arc
              </h2>
              <p className="mt-4 text-base leading-relaxed text-muted-foreground">
                Five distinct chapters, each given its own natural light, atmosphere, and dedicated hospitality team.
              </p>

              <nav className="mt-10 hidden border-t border-border pt-6 lg:block" aria-label="Wedding rituals">
                <ol className="space-y-4 text-sm">
                  {weddingRituals.map((r) => (
                    <li key={r.title}>
                      <a
                        href={`#chapter-${r.number}`}
                        className="group flex items-baseline gap-4 text-muted-foreground transition-colors duration-150 hover:text-nocturne"
                      >
                        <span className="text-[13px] font-semibold text-bronze tabular-nums">
                          {r.number}
                        </span>
                        <span className="font-sans text-base font-semibold text-nocturne group-hover:text-emerald">
                          {r.title}
                        </span>
                        <span className="ml-auto text-[13px]">{r.setting}</span>
                      </a>
                    </li>
                  ))}
                </ol>
              </nav>

              <div className="mt-10">
                <Link
                  to="/contact?type=Destination+Wedding"
                  className="btn-primary"
                >
                  <span>Check Wedding Dates</span>
                  <ArrowRight className="size-4" aria-hidden />
                </Link>
              </div>
            </div>
          </aside>

          <div className="space-y-20 lg:col-span-8">
            {weddingRituals.map((ritual) => (
              <article
                id={`chapter-${ritual.number}`}
                key={ritual.title}
                className="scroll-mt-28 border-b border-border pb-16 last:border-b-0 last:pb-0"
              >
                <div data-reveal-img className="overflow-hidden rounded-md bg-travertine">
                  <img
                    src={ritual.image}
                    alt={`${ritual.title} venue setup at Ascent Eco Resorts`}
                    loading="lazy"
                    decoding="async"
                    className="aspect-[16/10] w-full object-cover"
                  />
                </div>
                <div className="mt-6 flex flex-wrap items-baseline justify-between gap-4">
                  <div className="flex items-baseline gap-4">
                    <span className="text-[14px] font-semibold text-bronze tabular-nums">
                      {ritual.number}
                    </span>
                    <h3 className="font-display text-3xl font-normal text-nocturne md:text-4xl">
                      {ritual.title}
                    </h3>
                  </div>
                  <span className="text-[15px] font-medium text-muted-foreground">
                    {ritual.setting}
                  </span>
                </div>
                <p className="mt-4 max-w-2xl text-base leading-relaxed text-muted-foreground">
                  {ritual.body}
                </p>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* Closing Wedding Invitation */}
      <section className="relative isolate overflow-hidden bg-nocturne py-24 text-white">
        <img
          src={media.weddingReception}
          alt="Wedding reception illuminated with crystal chandeliers"
          data-parallax
          loading="lazy"
          className="absolute inset-0 -z-20 h-[116%] w-full object-cover object-center"
        />
        <div className="scrim-dusk absolute inset-0 -z-10" />
        <div className="container-x flex flex-col items-start justify-between gap-8 md:flex-row md:items-center">
          <div className="max-w-2xl">
            <h2 className="type-display font-display text-white">
              Reserve your wedding dates
            </h2>
            <p className="type-lead mt-4 text-white/82">
              Meet with our team to walk the halls, suites, and lawns and plan a seamless multi-day celebration.
            </p>
          </div>
          <Link
            to="/contact?type=Destination+Wedding"
            className="btn-accent shrink-0"
          >
            <span>Request Availability</span>
            <ArrowRight className="size-4" aria-hidden />
          </Link>
        </div>
      </section>
    </div>
  );
}
