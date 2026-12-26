import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import gsap from "gsap";
import { ChevronLeft, ChevronRight, Play, X } from "lucide-react";
import { config } from "@/config/config";
import { galleryItems } from "@/data/galleryData";
import { useCinematicScroll } from "@/lib/gsap";

type Category = (typeof config.galleryCategories)[number];

export function Gallery() {
  const pageRef = useRef<HTMLDivElement>(null);
  const lightboxContentRef = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState<Category>("All");
  const [lightboxId, setLightboxId] = useState<number | null>(null);

  useCinematicScroll(pageRef);

  useEffect(() => {
    if (lightboxId === null || !lightboxContentRef.current) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    gsap.fromTo(
      lightboxContentRef.current,
      { opacity: 0, scale: 0.96, y: 12 },
      { opacity: 1, scale: 1, y: 0, duration: 0.35, ease: "power2.out", clearProps: "transform,opacity" }
    );
  }, [lightboxId]);

  const filteredPhotos = useMemo(
    () =>
      galleryItems.filter(
        (i) => i.type === "image" && (active === "All" || i.category === active)
      ),
    [active]
  );

  const filteredVideos = useMemo(
    () =>
      galleryItems.filter(
        (i) => i.type === "video" && (active === "All" || i.category === active)
      ),
    [active]
  );

  const combined = useMemo(
    () => [...filteredPhotos, ...filteredVideos],
    [filteredPhotos, filteredVideos]
  );

  const currentIdx = useMemo(
    () => (lightboxId === null ? -1 : combined.findIndex((item) => item.id === lightboxId)),
    [combined, lightboxId]
  );

  const close = useCallback(() => setLightboxId(null), []);
  const prev = useCallback(() => {
    if (combined.length === 0 || currentIdx < 0) return;
    const nextIdx = (currentIdx - 1 + combined.length) % combined.length;
    setLightboxId(combined[nextIdx].id);
  }, [combined, currentIdx]);

  const next = useCallback(() => {
    if (combined.length === 0 || currentIdx < 0) return;
    const nextIdx = (currentIdx + 1) % combined.length;
    setLightboxId(combined[nextIdx].id);
  }, [combined, currentIdx]);

  useEffect(() => {
    if (lightboxId === null) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
      if (e.key === "ArrowLeft") prev();
      if (e.key === "ArrowRight") next();
    };
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = "";
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [lightboxId, close, prev, next]);

  const currentItem = currentIdx >= 0 ? combined[currentIdx] : null;

  return (
    <div ref={pageRef} className="pt-[72px]">
      {/* Gallery Header */}
      <section className="border-b border-border bg-alabaster py-16 md:py-24">
        <div className="container-x flex flex-col justify-between gap-8 lg:flex-row lg:items-end">
          <div className="max-w-2xl">
            <h1 className="type-display font-display text-nocturne">
              A visual walk through Ascent.
            </h1>
            <p className="type-lead mt-4 text-muted-foreground">
              Original photographs and tour films across our halls, bridal suites, landscaped lawns, and celebrations.
            </p>
          </div>

          <div
            className="flex shrink-0 flex-wrap gap-2 lg:flex-nowrap"
            role="tablist"
            aria-label="Gallery categories"
          >
            {config.galleryCategories.map((cat) => {
              const isSelected = active === cat;
              const count =
                cat === "All"
                  ? galleryItems.length
                  : galleryItems.filter((i) => i.category === cat).length;
              return (
                <button
                  key={cat}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => {
                    setActive(cat);
                    setLightboxId(null);
                  }}
                  className={`inline-flex h-11 items-center rounded-md border px-4 text-[14.5px] font-medium transition-colors duration-200 ${
                    isSelected
                      ? "border-nocturne bg-nocturne text-white"
                      : "border-border bg-paper text-nocturne hover:border-nocturne"
                  }`}
                >
                  {cat} <span className="ml-1 opacity-70 tabular-nums">{count}</span>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Editorial Photography Masonry */}
      <section className="bg-paper py-16 md:py-24">
        <div className="container-x">
          <div data-gallery-grid className="columns-1 gap-6 space-y-6 sm:columns-2 lg:columns-3">
            {filteredPhotos.map((item) => (
              <button
                key={item.id}
                data-gallery-item
                type="button"
                onClick={() => setLightboxId(item.id)}
                className="group block w-full break-inside-avoid overflow-hidden rounded-md bg-white text-left"
                aria-label={`View ${item.alt}`}
              >
                <div className="overflow-hidden bg-travertine">
                  <img
                    src={item.src}
                    alt={item.alt}
                    loading="lazy"
                    decoding="async"
                    className="h-auto w-full object-cover transition-transform duration-700 group-hover:scale-[1.03]"
                  />
                </div>
                <div className="flex items-baseline justify-between gap-3 px-4 py-3.5 text-[15px]">
                  <span className="font-medium text-nocturne">{item.alt}</span>
                  <span className="shrink-0 text-[13px] text-muted-foreground">
                    {item.category}
                  </span>
                </div>
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Dedicated Film Theater Band (when videos exist for active filter) */}
      {filteredVideos.length > 0 && (
        <section className="bg-nocturne py-20 text-white md:py-24">
          <div className="container-x">
            <div className="mb-10">
              <h2 className="type-section font-display text-white">
                Resort and wedding films
              </h2>
            </div>

            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {filteredVideos.map((video) => (
                <button
                  key={video.id}
                  type="button"
                  onClick={() => setLightboxId(video.id)}
                  className="group overflow-hidden rounded-md border border-white/15 bg-white/5 text-left transition-colors duration-200 hover:border-champagne/60"
                  aria-label={`Play ${video.alt}`}
                >
                  <div className="relative aspect-video w-full overflow-hidden bg-nocturne">
                    <img
                      src={video.src}
                      alt={video.alt}
                      loading="lazy"
                      className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.04]"
                    />
                    <div className="absolute inset-0 flex items-center justify-center bg-nocturne/35">
                      <span className="grid size-14 place-items-center rounded-full bg-champagne text-nocturne shadow-lg transition-transform duration-200 group-hover:scale-105">
                        <Play className="ml-0.5 size-5 fill-current" aria-hidden />
                      </span>
                    </div>
                  </div>
                  <div className="flex items-baseline justify-between gap-3 px-4 py-3.5 text-[15px]">
                    <span className="font-medium text-white">{video.alt}</span>
                    <span className="text-[13px] text-champagne">{video.category}</span>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Lightbox */}
      {currentItem && (
        <div
          className="lightbox-surface fixed inset-0 z-[70] flex items-center justify-center p-4 md:p-8"
          onClick={close}
          role="dialog"
          aria-modal="true"
          aria-label={currentItem.alt}
        >
          <button
            type="button"
            onClick={close}
            aria-label="Close lightbox"
            className="glass-btn absolute right-4 top-4 z-10 grid size-11 place-items-center rounded-md text-white"
          >
            <X className="size-5" aria-hidden />
          </button>

          {combined.length > 1 && (
            <>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  prev();
                }}
                aria-label="Previous item"
                className="glass-btn absolute left-3 top-1/2 z-10 grid size-11 -translate-y-1/2 place-items-center rounded-md text-white md:left-6"
              >
                <ChevronLeft className="size-5" aria-hidden />
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  next();
                }}
                aria-label="Next item"
                className="glass-btn absolute right-3 top-1/2 z-10 grid size-11 -translate-y-1/2 place-items-center rounded-md text-white md:right-6"
              >
                <ChevronRight className="size-5" aria-hidden />
              </button>
            </>
          )}

          <div
            ref={lightboxContentRef}
            className="flex max-h-full w-full max-w-5xl flex-col items-center gap-4"
            onClick={(e) => e.stopPropagation()}
          >
            {currentItem.type === "image" ? (
              <img
                src={currentItem.src}
                alt={currentItem.alt}
                className="max-h-[78vh] w-auto max-w-full rounded-sm object-contain"
              />
            ) : (
              <div className="relative w-full pt-[56.25%]">
                <iframe
                  className="absolute inset-0 h-full w-full rounded-sm"
                  src={`https://www.youtube.com/embed/${currentItem.youtubeId}?autoplay=1`}
                  title={currentItem.alt}
                  allow="autoplay; encrypted-media; picture-in-picture"
                  allowFullScreen
                />
              </div>
            )}
            <div className="flex w-full max-w-3xl items-center justify-between text-sm text-white">
              <span className="font-display text-2xl">{currentItem.alt}</span>
              <span className="tabular-nums text-champagne">
                {currentIdx + 1} / {combined.length}
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
