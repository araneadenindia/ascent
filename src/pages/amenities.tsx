import { useMemo, useRef, useState } from "react";
import { ArrowRight, Check } from "lucide-react";
import { Link } from "@/components/site/Link";
import { amenityEssentials, amenityHighlights } from "@/data/siteContent";
import { useCinematicScroll } from "@/lib/gsap";

const filterCategories = ["All", "Venues", "Stay", "Dining", "Outdoors"] as const;
type FilterCat = (typeof filterCategories)[number];

export function Amenities() {
  const pageRef = useRef<HTMLDivElement>(null);
  const [filter, setFilter] = useState<FilterCat>("All");
  useCinematicScroll(pageRef);

  const visibleItems = useMemo(
    () =>
      filter === "All"
        ? amenityHighlights
        : amenityHighlights.filter((i) => i.category === filter),
    [filter]
  );

  return (
    <div ref={pageRef} className="pt-[72px]">
      {/* Bright Airy Header with Single-Line Pill Filter */}
      <section className="border-b border-border bg-alabaster py-16 md:py-24">
        <div className="container-x flex flex-col justify-between gap-8 lg:flex-row lg:items-end">
          <div className="max-w-2xl">
            <h1 className="type-display font-display text-nocturne">
              Every space thoughtfully prepared for guests.
            </h1>
            <p className="type-lead mt-4 text-muted-foreground">
              From air-conditioned suites and bridal rooms to chandelier banquet halls, dining, poolside gardens, and open lawns.
            </p>
          </div>

          <div
            className="flex shrink-0 flex-wrap gap-2 lg:flex-nowrap"
            role="tablist"
            aria-label="Filter amenities"
          >
            {filterCategories.map((cat) => {
              const selected = filter === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setFilter(cat)}
                  className={`inline-flex h-11 items-center rounded-md border px-5 text-[14.5px] font-medium transition-colors duration-200 ${
                    selected
                      ? "border-nocturne bg-nocturne text-white"
                      : "border-border bg-paper text-nocturne hover:border-nocturne"
                  }`}
                >
                  {cat}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Alternating Asymmetric Editorial Spreads (NOT a generic uniform card grid) */}
      <section className="bg-paper py-16 md:py-24">
        <div className="container-x divide-y divide-border">
          {visibleItems.map((item, idx) => {
            const flip = idx % 2 === 1;
            return (
              <article
                key={item.title}
                className="grid grid-cols-1 gap-10 py-16 first:pt-4 last:pb-4 lg:grid-cols-12 lg:items-center lg:gap-16"
              >
                <div
                  data-reveal-img
                  className={`overflow-hidden rounded-md bg-travertine lg:col-span-7 ${
                    flip ? "lg:order-2" : ""
                  }`}
                >
                  <img
                    src={item.image}
                    alt={item.title}
                    loading={idx < 2 ? "eager" : "lazy"}
                    decoding="async"
                    className="aspect-[16/10] w-full object-cover"
                  />
                </div>
                <div className={`lg:col-span-5 ${flip ? "lg:order-1" : ""}`}>
                  <p className="text-[14px] font-medium text-bronze">
                    {item.category}
                  </p>
                  <h2 className="type-section mt-2 font-display text-nocturne">
                    {item.title}
                  </h2>
                  <p className="mt-4 max-w-prose text-base leading-relaxed text-muted-foreground">
                    {item.body}
                  </p>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* Dark Nocturne Guest Essentials Band */}
      <section className="bg-nocturne py-24 text-white">
        <div className="container-x">
          <div className="grid grid-cols-1 gap-12 lg:grid-cols-12">
            <div className="lg:col-span-4">
              <h2 className="type-display font-display text-white">
                Guest essentials
              </h2>
              <p className="mt-4 text-base text-white/75">
                Standard across every wedding, convention, and family stay at Ascent.
              </p>
            </div>
            <div className="grid grid-cols-1 gap-8 sm:grid-cols-2 lg:col-span-8">
              {amenityEssentials.map((item) => (
                <div
                  key={item.title}
                  className="border-t border-white/15 pt-6"
                >
                  <div className="flex items-center gap-2.5">
                    <Check className="size-4 text-champagne" aria-hidden />
                    <h3 className="font-sans text-base font-semibold text-white">
                      {item.title}
                    </h3>
                  </div>
                  <p className="mt-3 text-[15px] leading-relaxed text-white/85">
                    {item.body}
                  </p>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-16 flex flex-wrap items-center justify-between gap-6 border-t border-white/15 pt-10">
            <p className="font-display text-3xl text-white">
              Walk the halls, rooms, and lawns in person.
            </p>
            <Link
              to="/contact?type=Schedule+a+Site+Visit"
              className="btn-accent"
            >
              <span>Book a Site Visit</span>
              <ArrowRight className="size-4" aria-hidden />
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
