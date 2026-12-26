import { useEffect, useRef, useState } from "react";
import gsap from "gsap";

export const PRELOADER_SESSION_KEY = "ascent_preloader_seen";
export const PRELOADER_DONE_EVENT = "ascent:preloader-done";

export function isPreloaderActive(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return !window.sessionStorage.getItem(PRELOADER_SESSION_KEY);
  } catch {
    return false;
  }
}

export function Preloader() {
  const [mounted, setMounted] = useState(() => isPreloaderActive());

  const overlayRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const wordmarkRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!mounted) {
      window.dispatchEvent(new CustomEvent(PRELOADER_DONE_EVENT));
      return;
    }

    const overlay = overlayRef.current;
    const svg = svgRef.current;
    const wordmark = wordmarkRef.current;
    if (!overlay || !svg || !wordmark) {
      setMounted(false);
      window.dispatchEvent(new CustomEvent(PRELOADER_DONE_EVENT));
      return;
    }

    let dispatched = false;
    const notifyReady = () => {
      if (dispatched) return;
      dispatched = true;
      window.dispatchEvent(new CustomEvent(PRELOADER_DONE_EVENT));
    };

    const markDone = () => {
      try {
        window.sessionStorage.setItem(PRELOADER_SESSION_KEY, "1");
      } catch {
        // ignore
      }
      notifyReady();
      setMounted(false);
    };

    const safetyTimer = window.setTimeout(markDone, 2600);

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reducedMotion) {
      const quickTimer = window.setTimeout(markDone, 250);
      return () => {
        window.clearTimeout(safetyTimer);
        window.clearTimeout(quickTimer);
      };
    }

    const ctx = gsap.context(() => {
      const paths = Array.from(svg.querySelectorAll<SVGPathElement>("path"));
      paths.forEach((p) => {
        const len = p.getTotalLength();
        gsap.set(p, { strokeDasharray: len, strokeDashoffset: len });
      });

      gsap.set(wordmark, { opacity: 0, y: 10 });

      const tl = gsap.timeline({
        onComplete: () => {
          window.clearTimeout(safetyTimer);
          markDone();
        },
      });

      tl.to(".draw-arch, .draw-arch-inner", {
        strokeDashoffset: 0,
        duration: 0.65,
        ease: "power2.inOut",
      })
        .to(
          ".draw-tree, .draw-canopy, .draw-bamboo, .draw-pavilion, .draw-river",
          {
            strokeDashoffset: 0,
            duration: 0.7,
            stagger: 0.05,
            ease: "power2.out",
          },
          "-=0.3"
        )
        .to(
          wordmark,
          { opacity: 1, y: 0, duration: 0.35, ease: "power2.out" },
          "-=0.2"
        )
        // Fire hero entrance right as preloader starts fading out!
        .call(notifyReady, [], "+=0.12")
        .to(overlay, {
          opacity: 0,
          duration: 0.42,
          ease: "power2.inOut",
        });
    }, overlay);

    return () => {
      window.clearTimeout(safetyTimer);
      ctx.revert();
    };
  }, [mounted]);

  if (!mounted) return null;

  return (
    <div
      ref={overlayRef}
      role="presentation"
      aria-label="Loading Ascent Eco Resorts & Conventions"
      className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-nocturne px-6 text-white"
    >
      <svg
        ref={svgRef}
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 240 280"
        fill="none"
        stroke="#E3C474"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="h-36 w-auto sm:h-40"
        aria-hidden="true"
      >
        <path
          className="draw-arch"
          d="M32 238 V112 C32 70 68 38 120 18 C172 38 208 70 208 112 V238 Z"
        />
        <path
          className="draw-arch-inner"
          d="M44 226 V114 C44 78 76 50 120 32 C164 50 196 78 196 114 V226"
          strokeWidth="1.2"
          opacity="0.5"
        />
        <path
          className="draw-tree"
          d="M104 196 C110 174 112 150 112 126 C100 116 90 108 82 102 M112 130 C114 114 118 102 122 92 M112 134 C124 122 136 114 146 108 M124 196 C118 174 116 150 116 128"
        />
        <path
          className="draw-canopy"
          d="M74 118 C62 114 58 98 68 88 C66 74 80 62 94 66 C102 52 126 50 136 62 C152 56 168 68 166 84 C178 90 178 108 164 116 C158 126 142 126 134 120"
        />
        <path
          className="draw-bamboo"
          d="M68 196 V128 M68 170 L56 162 M68 152 L54 142 M68 144 L80 134 M80 194 V142 M80 164 L90 156"
          strokeWidth="1.8"
        />
        <path
          className="draw-pavilion"
          d="M142 196 V158 H182 V196 M138 158 H186 M146 158 C146 142 156 132 162 126 C168 132 178 142 178 158 M162 126 V118 M152 196 V174 C152 167 157 163 162 160 C167 163 172 167 172 174 V196"
          strokeWidth="1.8"
        />
        <path
          className="draw-river"
          d="M42 204 C74 192 104 194 134 204 C158 212 180 210 198 200"
        />
        <path
          className="draw-river"
          d="M54 220 C84 210 112 212 142 220 C162 225 178 223 192 216"
          strokeWidth="1.6"
        />
      </svg>

      <div ref={wordmarkRef} className="mt-4 text-center">
        <p className="text-2xl font-bold tracking-[-0.02em] text-white">Ascent</p>
        <p className="mt-1 text-[13px] font-medium text-champagne">
          Eco Resorts &amp; Conventions
        </p>
      </div>
    </div>
  );
}
