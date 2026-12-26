interface PageHeroProps {
  image: string;
  title: string;
  subtitle?: string;
}

export function PageHero({ image, title, subtitle }: PageHeroProps) {
  return (
    <section className="relative isolate flex min-h-[44vh] items-end overflow-hidden bg-forest-deep pt-28 pb-12 md:min-h-[50vh] md:pb-14">
      <img
        src={image}
        alt=""
        aria-hidden
        data-parallax
        fetchPriority="high"
        loading="eager"
        className="absolute inset-0 -z-20 h-[108%] w-full object-cover object-center"
      />
      <div className="hero-scrim absolute inset-0 -z-10" />
      <div className="container-x">
        <h1 className="max-w-3xl font-display text-4xl font-medium leading-[1.08] text-card sm:text-5xl md:text-6xl">
          {title}
        </h1>
        {subtitle && (
          <p className="mt-4 max-w-2xl text-base leading-relaxed text-card/90 md:text-lg">
            {subtitle}
          </p>
        )}
      </div>
    </section>
  );
}
