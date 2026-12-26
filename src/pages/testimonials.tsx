import { ArrowRight } from "lucide-react";
import { Link } from "@/components/site/Link";
import { googleReviews, guestStories } from "@/data/siteContent";

export function Testimonials() {
  return (
    <div className="pt-[72px]">
      {/* Dark Nocturne Editorial Opening */}
      <section className="bg-nocturne py-20 text-white md:py-28">
        <div className="container-x">
          <h1 className="type-hero max-w-3xl font-display text-white">
            Words from families who celebrated with us.
          </h1>

          <div className="mt-16 divide-y divide-white/15 border-y border-white/15">
            {googleReviews.map((review) => (
              <figure
                key={review.name}
                className="grid gap-6 py-10 md:grid-cols-12 md:items-baseline"
              >
                <figcaption className="md:col-span-3">
                  <p className="text-base font-semibold capitalize text-champagne">
                    {review.name}
                  </p>
                  <p className="mt-1 text-[14px] text-white/75">{review.role}</p>
                </figcaption>
                <blockquote className="font-display text-2xl leading-[1.35] text-white md:col-span-9 md:text-3xl">
                  “{review.review}”
                </blockquote>
              </figure>
            ))}
          </div>
        </div>
      </section>

      {/* Guestbook Notes on Pure Alabaster */}
      <section className="bg-alabaster py-24 md:py-28">
        <div className="container-x">
          <div className="mb-12 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <h2 className="type-display font-display text-nocturne">
              From our guestbook
            </h2>
            <Link
              to="/contact"
              className="editorial-link text-sm font-semibold text-nocturne"
            >
              Plan your celebration
              <ArrowRight className="size-4" aria-hidden />
            </Link>
          </div>

          <div className="grid grid-cols-1 gap-10 md:grid-cols-2">
            {guestStories.map((story) => (
              <figure
                key={story.name}
                className="flex flex-col justify-between border-t border-border pt-8"
              >
                <blockquote className="font-display text-2xl leading-[1.38] text-nocturne md:text-[26px]">
                  “{story.body}”
                </blockquote>
                <figcaption className="mt-6">
                  <p className="font-semibold text-nocturne">{story.name}</p>
                  <p className="text-[14px] text-muted-foreground">{story.role}</p>
                </figcaption>
              </figure>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
