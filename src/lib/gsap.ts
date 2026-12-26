import { useEffect, type RefObject } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import {
  isPreloaderActive,
  PRELOADER_DONE_EVENT,
} from "@/components/site/Preloader";

gsap.registerPlugin(ScrollTrigger);

declare global {
  interface Window {
    __ASCENT_GSAP__?: {
      getTriggerCount: () => number;
      heroPlayed: boolean;
    };
  }
}

/**
 * Visible, Verified GSAP + ScrollTrigger Motion System.
 * - Coordinates with Preloader so the hero entrance plays visibly as the curtain lifts (not hidden behind it).
 * - Uses clip-path curtain reveals on hero media and key scroll photographs.
 * - Uses gsap.matchMedia() to respect prefers-reduced-motion and disable parallax on mobile (< 1024px).
 * - Cleans up all timelines & ScrollTriggers cleanly on unmount.
 * - Never hides content permanently via CSS; all completed animations clear inline styles.
 */
export function useCinematicScroll(scopeRef: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const scope = scopeRef.current;
    if (!scope || typeof window === "undefined") return;

    const mm = gsap.matchMedia();
    let heroListener: (() => void) | null = null;

    mm.add(
      {
        isDesktop: "(min-width: 1024px)",
        reduceMotion: "(prefers-reduced-motion: reduce)",
      },
      (context) => {
        const { isDesktop, reduceMotion } = context.conditions as {
          isDesktop: boolean;
          reduceMotion: boolean;
        };

        if (reduceMotion) return;

        // 1. Sequenced Hero Entrance Timeline
        const playHero = () => {
          const heroMedia = scope.querySelector<HTMLElement>("[data-hero-media]");
          const heroHeading = scope.querySelector<HTMLElement>("[data-hero-heading]");
          const heroCopy = scope.querySelector<HTMLElement>("[data-hero-copy]");
          const heroAction = scope.querySelector<HTMLElement>("[data-hero-action]");
          const header = document.querySelector<HTMLElement>("[data-site-header]");

          if (!heroMedia && !heroHeading && !heroCopy && !heroAction) return;

          const tl = gsap.timeline({
            defaults: { ease: "power3.out" },
            onStart: () => {
              if (window.__ASCENT_GSAP__) window.__ASCENT_GSAP__.heroPlayed = true;
            },
          });

          if (heroMedia) {
            tl.fromTo(
              heroMedia,
              {
                clipPath: "inset(8% 3% 8% 3% round 12px)",
                scale: 1.09,
              },
              {
                clipPath: "inset(0% 0% 0% 0% round 0px)",
                scale: 1,
                duration: 1.15,
                ease: "power3.out",
                clearProps: "transform,clipPath",
              },
              0
            );
          }

          if (header) {
            tl.fromTo(
              header,
              { y: -14, opacity: 0.7 },
              {
                y: 0,
                opacity: 1,
                duration: 0.65,
                clearProps: "transform,opacity",
              },
              0.12
            );
          }

          if (heroHeading) {
            tl.fromTo(
              heroHeading,
              {
                y: 38,
                opacity: 0,
                clipPath: "inset(0% 0% 100% 0%)",
              },
              {
                y: 0,
                opacity: 1,
                clipPath: "inset(0% 0% 0% 0%)",
                duration: 0.85,
                clearProps: "transform,opacity,clipPath",
              },
              0.2
            );
          }

          if (heroCopy) {
            tl.fromTo(
              heroCopy,
              { y: 24, opacity: 0 },
              {
                y: 0,
                opacity: 1,
                duration: 0.7,
                clearProps: "transform,opacity",
              },
              0.42
            );
          }

          if (heroAction) {
            tl.fromTo(
              heroAction,
              { y: 28, opacity: 0 },
              {
                y: 0,
                opacity: 1,
                duration: 0.75,
                clearProps: "transform,opacity",
              },
              0.56
            );
          }
        };

        if (isPreloaderActive()) {
          heroListener = () => playHero();
          window.addEventListener(PRELOADER_DONE_EVENT, heroListener, { once: true });
        } else {
          playHero();
        }

        // 2. Scroll-Triggered Clip-Path Image Reveals ([data-reveal-img])
        gsap.utils.toArray<HTMLElement>("[data-reveal-img]").forEach((frame) => {
          const img = frame.querySelector("img");
          const tl = gsap.timeline({
            scrollTrigger: {
              trigger: frame,
              start: "top 84%",
              once: true,
            },
          });

          tl.fromTo(
            frame,
            { clipPath: "inset(16% 0% 0% 0%)", opacity: 0.25 },
            {
              clipPath: "inset(0% 0% 0% 0%)",
              opacity: 1,
              duration: 0.95,
              ease: "power3.out",
              clearProps: "clipPath,opacity",
            },
            0
          );

          if (img) {
            tl.fromTo(
              img,
              { scale: 1.1 },
              {
                scale: 1,
                duration: 1.1,
                ease: "power2.out",
                clearProps: "transform",
              },
              0
            );
          }
        });

        // 3. Selected Editorial Heading & Content Entrances ([data-reveal-heading])
        gsap.utils.toArray<HTMLElement>("[data-reveal-heading]").forEach((el) => {
          gsap.fromTo(
            el,
            { y: 30, opacity: 0 },
            {
              y: 0,
              opacity: 1,
              duration: 0.8,
              ease: "power3.out",
              clearProps: "transform,opacity",
              scrollTrigger: {
                trigger: el,
                start: "top 86%",
                once: true,
              },
            }
          );
        });

        // 4. Staggered Gallery Grid Reveals ([data-gallery-grid])
        gsap.utils.toArray<HTMLElement>("[data-gallery-grid]").forEach((grid) => {
          const cards = grid.querySelectorAll<HTMLElement>("[data-gallery-item]");
          if (cards.length === 0) return;
          gsap.fromTo(
            cards,
            { y: 26, opacity: 0, scale: 0.98 },
            {
              y: 0,
              opacity: 1,
              scale: 1,
              duration: 0.7,
              stagger: 0.06,
              ease: "power3.out",
              clearProps: "transform,opacity",
              scrollTrigger: {
                trigger: grid,
                start: "top 85%",
                once: true,
              },
            }
          );
        });

        // 5. Desktop-Only Restrained Parallax
        if (isDesktop) {
          gsap.utils.toArray<HTMLElement>("[data-parallax]").forEach((el) => {
            gsap.fromTo(
              el,
              { yPercent: -3 },
              {
                yPercent: 6,
                ease: "none",
                scrollTrigger: {
                  trigger: el.parentElement ?? el,
                  start: "top bottom",
                  end: "bottom top",
                  scrub: 0.6,
                },
              }
            );
          });

          gsap.utils.toArray<HTMLElement>("[data-float-parallax]").forEach((el) => {
            gsap.fromTo(
              el,
              { y: 20 },
              {
                y: -20,
                ease: "none",
                scrollTrigger: {
                  trigger: el.parentElement ?? el,
                  start: "top bottom",
                  end: "bottom top",
                  scrub: 0.6,
                },
              }
            );
          });
        }

        // Expose diagnostic handle for Playwright motion verification
        window.__ASCENT_GSAP__ = {
          getTriggerCount: () => ScrollTrigger.getAll().length,
          heroPlayed: false,
        };
      },
      scope
    );

    return () => {
      if (heroListener) {
        window.removeEventListener(PRELOADER_DONE_EVENT, heroListener);
      }
      mm.revert();
    };
  }, [scopeRef]);
}
