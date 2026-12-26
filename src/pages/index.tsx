import { useEffect, useRef, useState, type FormEvent } from "react";
import gsap from "gsap";
import { ArrowLeft, ArrowRight, Check, MessageCircle, Phone } from "lucide-react";
import { config } from "@/config/config";
import {
  estateSpaces,
  googleReviews,
  heroSlides,
  media,
  resortStats,
  weddingRituals,
} from "@/data/siteContent";
import { enquiryCategories } from "@/components/site/EnquiryForm";
import { useCinematicScroll } from "@/lib/gsap";
import { useRouter } from "@/lib/router";
import { Link } from "@/components/site/Link";

export function Home() {
  const pageRef = useRef<HTMLDivElement>(null);
  const { navigate } = useRouter();

  const [heroIndex, setHeroIndex] = useState(0);
  const [occasion, setOccasion] = useState<string>(enquiryCategories[0]);
  const [eventDate, setEventDate] = useState("");
  const [guestCount, setGuestCount] = useState("");
  const [activeSpaceId, setActiveSpaceId] = useState(estateSpaces[0].id);
  const [activeRitualIndex, setActiveRitualIndex] = useState(3);
  const [reviewIndex, setReviewIndex] = useState(0);
  const spaceStageRef = useRef<HTMLDivElement>(null);
  const ritualStageRef = useRef<HTMLDivElement>(null);

  useCinematicScroll(pageRef);

  useEffect(() => {
    if (!spaceStageRef.current) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    gsap.fromTo(
      spaceStageRef.current,
      { opacity: 0.4, y: 12 },
      { opacity: 1, y: 0, duration: 0.45, ease: "power2.out", clearProps: "transform,opacity" }
    );
  }, [activeSpaceId]);

  useEffect(() => {
    if (!ritualStageRef.current) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    gsap.fromTo(
      ritualStageRef.current,
      { opacity: 0.45, scale: 1.03 },
      { opacity: 1, scale: 1, duration: 0.5, ease: "power2.out", clearProps: "transform,opacity" }
    );
  }, [activeRitualIndex]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setHeroIndex((curr) => (curr + 1) % heroSlides.length);
    }, 6800);
    return () => window.clearInterval(timer);
  }, []);

  const handleConciergeSubmit = (e: FormEvent) => {
    e.preventDefault();
    const params = new URLSearchParams();
    if (occasion) params.set("type", occasion);
    if (eventDate) params.set("date", eventDate);
    if (guestCount.trim()) params.set("guests", guestCount.trim());
    navigate(`/contact?${params.toString()}`);
  };

  const currentSpace =
    estateSpaces.find((s) => s.id === activeSpaceId) ?? estateSpaces[0];
  const currentRitual = weddingRituals[activeRitualIndex];
  const currentReview = googleReviews[reviewIndex];

  return (
    <div ref={pageRef}>
      {/* ACT 1 — FULL-BLEED CINEMATIC HERO + FLOATING CONCIERGE BAR */}
      <section className="relative isolate flex min-h-[100svh] flex-col justify-end overflow-hidden bg-nocturne pt-28 pb-8 md:pb-12">
        <div data-hero-media className="absolute inset-0 -z-20">
          {heroSlides.map((slide, idx) => (
            <img
              key={slide.alt}
              src={slide.image}
              alt={slide.alt}
              fetchPriority={idx === 0 ? "high" : undefined}
              loading={idx === 0 ? "eager" : "lazy"}
              decoding="async"
              className={`absolute inset-0 h-full w-full object-cover object-center transition-opacity duration-1000 ${
                idx === heroIndex ? "opacity-100" : "opacity-0"
              }`}
            />
          ))}
        </div>
        <div className="scrim-hero absolute inset-0 -z-10" />

        <div className="container-x">
          <div className="grid items-end gap-8 pb-10 lg:grid-cols-12 md:pb-12">
            <div className="lg:col-span-9">
              <h1
                data-hero-heading
                className="type-hero max-w-3xl font-display text-white"
              >
                Where celebrations meet nature.
              </h1>
              <p
                data-hero-copy
                className="type-lead mt-5 max-w-2xl text-white/92"
              >
                Rajahmundry&apos;s destination wedding and conventions estate — five acres of orchard calm, grand halls, and quiet guest suites in Kanavaram.
              </p>
            </div>

            {/* Slide Switcher */}
            <div className="flex items-center gap-3 lg:col-span-3 lg:justify-end">
              <button
                type="button"
                onClick={() =>
                  setHeroIndex(
                    (curr) => (curr - 1 + heroSlides.length) % heroSlides.length
                  )
                }
                aria-label="Previous hero image"
                className="glass-btn grid size-11 place-items-center rounded-md text-white transition-colors duration-200"
              >
                <ArrowLeft className="size-4" aria-hidden />
              </button>
              <span className="min-w-[3.5rem] text-center text-[13px] font-medium text-white tabular-nums">
                0{heroIndex + 1} / 0{heroSlides.length}
              </span>
              <button
                type="button"
                onClick={() =>
                  setHeroIndex((curr) => (curr + 1) % heroSlides.length)
                }
                aria-label="Next hero image"
                className="glass-btn grid size-11 place-items-center rounded-md text-white transition-colors duration-200"
              >
                <ArrowRight className="size-4" aria-hidden />
              </button>
            </div>
          </div>

          {/* Floating Glass Concierge Availability Bar */}
          <form
            data-hero-action
            onSubmit={handleConciergeSubmit}
            aria-label="Quick availability planner"
            className="concierge-glass grid grid-cols-1 gap-4 rounded-xl p-5 text-white sm:grid-cols-2 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,0.9fr)_auto] lg:items-center lg:gap-6 lg:px-7 lg:py-5"
          >
            <div className="lg:border-r lg:border-white/20 lg:pr-5">
              <label
                htmlFor="hero-occasion"
                className="block text-[13px] font-medium text-champagne"
              >
                Occasion
              </label>
              <select
                id="hero-occasion"
                value={occasion}
                onChange={(e) => setOccasion(e.target.value)}
                className="mt-1.5 w-full bg-transparent text-[15px] font-medium text-white focus:outline-none [&>option]:text-nocturne"
              >
                {enquiryCategories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div className="lg:border-r lg:border-white/20 lg:pr-5">
              <label
                htmlFor="hero-date"
                className="block text-[13px] font-medium text-champagne"
              >
                Preferred date
              </label>
              <input
                id="hero-date"
                type="date"
                value={eventDate}
                onChange={(e) => setEventDate(e.target.value)}
                className="mt-1.5 w-full bg-transparent text-[15px] font-medium text-white tabular-nums focus:outline-none [color-scheme:dark]"
              />
            </div>

            <div>
              <label
                htmlFor="hero-guests"
                className="block text-[13px] font-medium text-champagne"
              >
                Estimated guests
              </label>
              <input
                id="hero-guests"
                type="text"
                inputMode="numeric"
                placeholder="e.g. 300"
                value={guestCount}
                onChange={(e) => setGuestCount(e.target.value)}
                className="mt-1.5 w-full bg-transparent text-[15px] font-medium text-white tabular-nums placeholder:text-white/65 focus:outline-none"
              />
            </div>

            <button
              type="submit"
              className="btn-accent h-12 px-7"
            >
              <span>Check Availability</span>
              <ArrowRight className="size-4" aria-hidden />
            </button>
          </form>
        </div>
      </section>

      {/* ACT 2 — ASYMMETRIC EDITORIAL INTRO + OVERLAPPING PHOTOGRAPHY DIPTYCH */}
      <section className="bg-alabaster py-20 md:py-24">
        <div className="container-x grid grid-cols-1 gap-12 lg:grid-cols-12 lg:items-center">
          <div data-reveal-heading className="lg:col-span-5">
            <h2 className="type-display text-nocturne">
              A quiet sanctuary created so families stay together throughout every celebration.
            </h2>
            <p className="mt-5 max-w-prose text-base leading-relaxed text-muted-foreground">
              Just 15 km from Rajahmundry and 30 minutes from the airport, Ascent Eco Resorts &amp; Conventions brings indoor banquet halls, sunlit gardens, a chandelier dining pavilion, and more than 30 private guest rooms onto one serene five-acre estate.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-8">
              <Link
                to="/about"
                className="editorial-link text-[15px] font-semibold text-nocturne"
              >
                Read our story
                <ArrowRight className="size-4" aria-hidden />
              </Link>
              <Link
                to="/amenities"
                className="text-[15px] font-medium text-muted-foreground transition-colors duration-150 hover:text-nocturne"
              >
                Explore the grounds
              </Link>
            </div>
          </div>

          <div className="relative lg:col-span-7 lg:pl-8">
            <div
              data-reveal-img
              className="ml-auto w-full overflow-hidden rounded-md bg-travertine sm:w-[86%]"
            >
              <img
                src={media.mainHallImg}
                alt="Main function hall inside Ascent Eco Resorts with chandelier and orchard views"
                loading="lazy"
                decoding="async"
                className="aspect-[4/3] w-full object-cover"
              />
            </div>
            <div
              data-reveal-img
              data-float-parallax
              className="mt-6 w-full overflow-hidden rounded-md border-4 border-white bg-travertine shadow-xl sm:mt-0 sm:w-[46%] lg:absolute lg:-bottom-10 lg:left-0"
            >
              <img
                src={media.bridalRoomImg}
                alt="Bridal suite with circular bed and soft cove lighting at Ascent"
                loading="lazy"
                decoding="async"
                className="aspect-[4/3] w-full object-cover"
              />
            </div>
          </div>
        </div>
      </section>

      {/* ACT 3 — FULL-BLEED PANORAMIC ESTATE INTERLUDE */}
      <section className="relative isolate flex min-h-[54vh] items-end overflow-hidden bg-nocturne py-12 md:min-h-[60vh]">
        <div data-reveal-img className="absolute inset-0 -z-20">
          <img
            src={media.skyviewImg}
            alt="Aerial panoramic photograph of Ascent Eco Resorts & Conventions surrounded by green trees"
            data-parallax
            loading="lazy"
            decoding="async"
            className="h-[112%] w-full object-cover object-center"
          />
        </div>
        <div className="scrim-banner absolute inset-0 -z-10" />

        <div className="container-x">
          <div data-reveal-heading className="grid grid-cols-1 gap-8 border-t border-white/25 pt-7 text-white lg:grid-cols-12 lg:items-end">
            <div className="lg:col-span-4">
              <p className="text-2xl font-semibold text-white">
                Five acres in Kanavaram
              </p>
              <p className="mt-2 text-[15px] text-white/85">
                Surrounded by orchards near Chakradwarabandam, Rajahmundry
              </p>
            </div>
            <dl className="grid grid-cols-2 gap-6 sm:grid-cols-4 lg:col-span-8">
              {resortStats.map((stat) => (
                <div key={stat.label}>
                  <dd className="text-3xl font-bold text-champagne tabular-nums">
                    {stat.value}
                  </dd>
                  <dt className="mt-1.5 text-[14px] leading-snug text-white/90">
                    {stat.label}
                  </dt>
                </div>
              ))}
            </dl>
          </div>
        </div>
      </section>

      {/* ACT 4 — SIGNATURE SPACES (Deep Nocturne Interactive Showcase) */}
      <section className="bg-nocturne py-20 text-white md:py-24">
        <div className="container-x">
          <div data-reveal-heading className="flex flex-col justify-between gap-6 border-b border-white/15 pb-8 md:flex-row md:items-end">
            <div className="max-w-2xl">
              <h2 className="type-display text-white">
                Spaces crafted for gathering
              </h2>
              <p className="type-lead mt-3 text-white/82">
                Move effortlessly from air-conditioned banquet halls to chandelier dining, private suites, and tree-lined lawns.
              </p>
            </div>
            <Link
              to="/amenities"
              className="editorial-link text-[15px] font-medium text-champagne"
            >
              View all amenities
              <ArrowRight className="size-4" aria-hidden />
            </Link>
          </div>

          <div
            className="mt-8 flex flex-wrap gap-3"
            role="tablist"
            aria-label="Resort spaces"
          >
            {estateSpaces.map((space, idx) => {
              const selected = space.id === currentSpace.id;
              return (
                <button
                  key={space.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setActiveSpaceId(space.id)}
                  className={`inline-flex h-11 items-center gap-2.5 rounded-md border px-4 text-[14.5px] font-medium transition-colors duration-200 ${
                    selected
                      ? "border-champagne bg-champagne text-nocturne font-semibold"
                      : "border-white/25 text-white/90 hover:border-white/60 hover:text-white"
                  }`}
                >
                  <span className="text-[13px] opacity-80 tabular-nums">0{idx + 1}</span>
                  <span>{space.name}</span>
                </button>
              );
            })}
          </div>

          <div
            ref={spaceStageRef}
            role="tabpanel"
            className="mt-8 grid grid-cols-1 gap-10 lg:grid-cols-12 lg:items-center"
          >
            <div data-reveal-img className="overflow-hidden rounded-md bg-emerald lg:col-span-7">
              <img
                key={currentSpace.id}
                src={currentSpace.image}
                alt={currentSpace.alt}
                loading="lazy"
                decoding="async"
                className="aspect-[16/10] w-full object-cover"
              />
            </div>

            <div className="lg:col-span-5 lg:pl-4">
              <p className="text-[14.5px] font-medium text-champagne tabular-nums">
                {currentSpace.capacity}
              </p>
              <h3 className="type-section mt-2 text-white">
                {currentSpace.name}
              </h3>
              <p className="mt-4 text-base leading-relaxed text-white/85">
                {currentSpace.summary}
              </p>
              <ul className="mt-6 space-y-3 border-t border-white/15 pt-5 text-[15px] text-white/90">
                {currentSpace.details.map((d) => (
                  <li key={d} className="flex items-start gap-3">
                    <Check className="mt-1 size-4 shrink-0 text-champagne" aria-hidden />
                    <span>{d}</span>
                  </li>
                ))}
              </ul>
              <div className="mt-7">
                <Link
                  to="/contact"
                  className="btn-outline-light"
                >
                  Inquire about this space
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ACT 5 — DESTINATION WEDDINGS EDITORIAL SPREAD */}
      <section className="bg-alabaster py-20 md:py-24">
        <div className="container-x grid grid-cols-1 gap-12 lg:grid-cols-12 lg:items-center">
          <div className="lg:col-span-6">
            <div ref={ritualStageRef} data-reveal-img className="overflow-hidden rounded-md bg-travertine">
              <img
                key={currentRitual.title}
                src={currentRitual.image}
                alt={`${currentRitual.title} ceremony at Ascent Eco Resorts`}
                loading="lazy"
                decoding="async"
                className="aspect-[4/4.1] w-full object-cover"
              />
            </div>
            <div className="mt-4 flex items-baseline justify-between gap-4">
              <span className="text-xl font-semibold text-nocturne">
                {currentRitual.title}
              </span>
              <span className="text-[14.5px] text-muted-foreground">
                {currentRitual.setting}
              </span>
            </div>
          </div>

          <div data-reveal-heading className="lg:col-span-6 lg:pl-6">
            <h2 className="type-display text-nocturne">
              Destination weddings, unhurried from first ritual to final toast.
            </h2>
            <p className="mt-4 max-w-prose text-base leading-relaxed text-muted-foreground">
              Select a ceremony to preview its venue across the property. Every space is steps away from your family&apos;s suites.
            </p>

            <div className="mt-7 divide-y divide-border border-y border-border">
              {weddingRituals.map((ritual, idx) => {
                const active = idx === activeRitualIndex;
                return (
                  <button
                    key={ritual.title}
                    type="button"
                    onClick={() => setActiveRitualIndex(idx)}
                    className="block w-full py-4 text-left transition-colors duration-150 hover:bg-paper"
                  >
                    <div className="flex items-baseline justify-between gap-4">
                      <span className="flex items-baseline gap-4">
                        <span className="text-[14px] font-semibold text-bronze tabular-nums">
                          {ritual.number}
                        </span>
                        <span
                          className={`text-lg font-semibold ${
                            active ? "text-nocturne" : "text-foreground/75"
                          }`}
                        >
                          {ritual.title}
                        </span>
                      </span>
                      <span className="text-[14px] text-muted-foreground">
                        {ritual.setting}
                      </span>
                    </div>
                    {active && (
                      <p className="mt-2.5 pl-9 text-[15px] leading-relaxed text-muted-foreground">
                        {ritual.body}
                      </p>
                    )}
                  </button>
                );
              })}
            </div>

            <div className="mt-8 flex flex-wrap items-center gap-6">
              <Link
                to="/weddings"
                className="btn-primary"
              >
                Explore Weddings
              </Link>
              <Link
                to="/gallery"
                className="editorial-link text-[15px] font-semibold text-nocturne"
              >
                View Wedding Gallery
                <ArrowRight className="size-4" aria-hidden />
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* ACT 6 — PHOTOGRAPHY MOSAIC */}
      <section className="bg-travertine py-20 md:py-24">
        <div className="container-x">
          <div data-reveal-heading className="mb-10 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div className="max-w-xl">
              <h2 className="type-display text-nocturne">
                Moments across the grounds
              </h2>
              <p className="mt-3 text-base text-muted-foreground">
                Real photographs from our halls, suites, dining room, and landscaped lawns.
              </p>
            </div>
            <Link
              to="/gallery"
              className="editorial-link text-[15px] font-semibold text-nocturne"
            >
              Open Full Gallery
              <ArrowRight className="size-4" aria-hidden />
            </Link>
          </div>

          <div data-gallery-grid className="grid grid-cols-1 gap-5 md:grid-cols-12">
            <Link
              data-gallery-item
              to="/gallery"
              className="group overflow-hidden rounded-md bg-white md:col-span-7"
            >
              <img
                src={media.restaurantImg}
                alt="Chandelier dining hall at Ascent Eco Resorts"
                loading="lazy"
                decoding="async"
                className="aspect-[16/10] h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
              />
            </Link>
            <Link
              data-gallery-item
              to="/gallery"
              className="group overflow-hidden rounded-md bg-white md:col-span-5"
            >
              <img
                src={media.eastRoomImg}
                alt="Twin luxury guest room at Ascent"
                loading="lazy"
                decoding="async"
                className="aspect-[4/3] h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
              />
            </Link>
            <Link
              data-gallery-item
              to="/gallery"
              className="group overflow-hidden rounded-md bg-white md:col-span-4"
            >
              <img
                src={media.butterflyPoolImg}
                alt="Butterfly tropical pool garden illuminated at dusk"
                loading="lazy"
                decoding="async"
                className="aspect-[4/3] h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
              />
            </Link>
            <Link
              data-gallery-item
              to="/gallery"
              className="group overflow-hidden rounded-md bg-white md:col-span-4"
            >
              <img
                src={media.lawnImg}
                alt="Tree-shaded open wedding lawn at Ascent"
                loading="lazy"
                decoding="async"
                className="aspect-[4/3] h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
              />
            </Link>
            <Link
              data-gallery-item
              to="/gallery"
              className="group overflow-hidden rounded-md bg-white md:col-span-4"
            >
              <img
                src={media.mainHallWideImg}
                alt="Wide seating layout inside the main function hall"
                loading="lazy"
                decoding="async"
                className="aspect-[4/3] h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
              />
            </Link>
          </div>
        </div>
      </section>

      {/* ACT 7 — GUEST VOICES */}
      <section className="bg-alabaster py-20 md:py-24">
        <div className="container-x">
          <div data-reveal-heading className="mx-auto max-w-3xl text-center">
            <h2 className="sr-only">Guest Reviews</h2>
            <blockquote className="text-2xl font-medium leading-[1.45] text-nocturne md:text-[28px]">
              “{currentReview.review}”
            </blockquote>
            <p className="mt-7 text-base font-semibold capitalize text-nocturne">
              {currentReview.name}
            </p>
            <p className="mt-1 text-[14px] text-muted-foreground">
              {currentReview.role}
            </p>

            <div className="mt-7 flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={() =>
                  setReviewIndex(
                    (curr) => (curr - 1 + googleReviews.length) % googleReviews.length
                  )
                }
                aria-label="Previous guest review"
                className="grid size-11 place-items-center rounded-md border border-border text-nocturne transition-colors duration-200 hover:border-nocturne"
              >
                <ArrowLeft className="size-4" aria-hidden />
              </button>
              <span className="min-w-[3.5rem] text-[13px] font-medium text-muted-foreground tabular-nums">
                0{reviewIndex + 1} / 0{googleReviews.length}
              </span>
              <button
                type="button"
                onClick={() =>
                  setReviewIndex((curr) => (curr + 1) % googleReviews.length)
                }
                aria-label="Next guest review"
                className="grid size-11 place-items-center rounded-md bg-nocturne text-white transition-colors duration-200 hover:bg-emerald"
              >
                <ArrowRight className="size-4" aria-hidden />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* ACT 8 — FULL-BLEED DUSK CLOSING INVITATION */}
      <section className="relative isolate overflow-hidden bg-nocturne py-24 text-white md:py-28">
        <div data-reveal-img className="absolute inset-0 -z-20">
          <img
            src={media.heroResort}
            alt="Illuminated courtyard arches of the resort at twilight"
            data-parallax
            loading="lazy"
            decoding="async"
            className="h-[112%] w-full object-cover object-center"
          />
        </div>
        <div className="scrim-dusk absolute inset-0 -z-10" />

        <div data-reveal-heading className="container-x text-center">
          <h2 className="type-hero mx-auto max-w-3xl text-white">
            Begin planning your celebration at Ascent.
          </h2>
          <p className="type-lead mx-auto mt-4 max-w-xl text-white/90">
            Arrange a private walkthrough of our halls, suites, and gardens with our hospitality desk.
          </p>

          <div className="mt-9 flex flex-wrap items-center justify-center gap-4">
            <Link
              to="/contact"
              className="btn-accent"
            >
              Check Availability
            </Link>
            <a
              href={`tel:${config.phoneHref}`}
              className="btn-outline-light tabular-nums"
            >
              <Phone className="size-4" aria-hidden />
              <span>{config.phone}</span>
            </a>
            <a
              href={`https://wa.me/${config.whatsapp}`}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-outline-light"
            >
              <MessageCircle className="size-4" aria-hidden />
              <span>WhatsApp</span>
            </a>
          </div>
        </div>
      </section>
    </div>
  );
}
