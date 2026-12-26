import { useEffect, useState } from "react";
import { Menu, Phone, X } from "lucide-react";
import { config } from "@/config/config";
import { Link } from "@/components/site/Link";
import { usePathname } from "@/lib/router";
import { cn } from "@/lib/utils";

const nav = [
  { to: "/about", label: "About" },
  { to: "/weddings", label: "Weddings" },
  { to: "/events", label: "Events" },
  { to: "/amenities", label: "Amenities" },
  { to: "/tourism", label: "Tourism" },
  { to: "/gallery", label: "Gallery" },
  { to: "/faq", label: "FAQ" },
] as const;

const heroBannerRoutes = new Set(["/", "/about", "/weddings", "/tourism", "/events"]);

export function Header() {
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const pathname = usePathname();
  const hasDarkHero = heroBannerRoutes.has(pathname);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 32);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    document.body.style.overflow = open ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [open]);

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  const solid = !hasDarkHero || scrolled || open;

  return (
    <>
      <header
        data-site-header
        className={cn(
          "fixed inset-x-0 top-0 z-50 h-[72px] transition-colors duration-200",
          solid ? "header-solid" : "header-hero"
        )}
      >
        <div className="container-x flex h-full items-center justify-between gap-4 lg:grid lg:grid-cols-[1fr_auto_1fr] lg:gap-6">
          {/* Left: Compact Brand Lockup (36px emblem mark) */}
          <Link
            to="/"
            className="flex w-fit shrink-0 items-center gap-2.5 rounded-md py-1"
            aria-label={config.companyName}
          >
            <img
              src="/ascent-emblem.svg"
              alt="Ascent Eco Resorts & Conventions official emblem"
              width={40}
              height={52}
              loading="eager"
              decoding="sync"
              className="h-11 w-auto shrink-0 object-contain sm:h-12"
            />
            <span className="flex flex-col justify-center leading-none">
              <span
                className={cn(
                  "text-[20px] font-bold leading-none tracking-[-0.02em] transition-colors duration-200",
                  solid ? "text-nocturne" : "text-white"
                )}
              >
                Ascent
              </span>
              <span
                className={cn(
                  "mt-1 text-[12px] font-medium leading-none transition-colors duration-200",
                  solid ? "text-emerald" : "text-champagne"
                )}
              >
                Eco Resorts &amp; Conventions
              </span>
            </span>
          </Link>

          {/* Center: Compact Primary Navigation (Manrope Medium) */}
          <nav
            className="hidden items-center justify-center gap-5 xl:gap-6 lg:flex"
            aria-label="Primary"
          >
            {nav.map((item) => {
              const isActive = pathname.startsWith(item.to);
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className={cn(
                    "relative inline-flex h-10 items-center whitespace-nowrap text-[14.5px] font-medium transition-colors duration-150",
                    solid
                      ? isActive
                        ? "text-nocturne font-semibold"
                        : "text-foreground/75 hover:text-nocturne"
                      : isActive
                      ? "text-champagne font-semibold"
                      : "text-white/90 hover:text-white"
                  )}
                >
                  {item.label}
                  {isActive && (
                    <span
                      aria-hidden
                      className={cn(
                        "absolute inset-x-0 bottom-1 h-[2px]",
                        solid ? "bg-bronze" : "bg-champagne"
                      )}
                    />
                  )}
                </Link>
              );
            })}
          </nav>

          {/* Right: Phone + Compact 40px CTA */}
          <div className="hidden items-center justify-end gap-5 lg:flex">
            <a
              href={`tel:${config.phoneHref}`}
              aria-label={`Call ${config.phone}`}
              className={cn(
                "hidden h-10 items-center gap-2 whitespace-nowrap text-[14px] font-medium tabular-nums transition-colors duration-150 xl:inline-flex",
                solid
                  ? "text-nocturne hover:text-emerald"
                  : "text-white hover:text-champagne"
              )}
            >
              <Phone className="size-3.5 shrink-0" aria-hidden />
              <span>{config.phone}</span>
            </a>

            <Link
              to="/contact"
              className={cn(
                "inline-flex h-10 shrink-0 items-center justify-center whitespace-nowrap rounded-md px-4 text-[14px] font-semibold transition-colors duration-150",
                solid
                  ? "bg-nocturne text-white hover:bg-emerald"
                  : "border border-white/70 bg-nocturne/35 text-white hover:border-white hover:bg-white hover:text-nocturne"
              )}
            >
              Plan an Event
            </Link>
          </div>

          {/* Mobile Menu Trigger */}
          <button
            type="button"
            className={cn(
              "grid size-10 shrink-0 place-items-center rounded-md border transition-colors duration-150 lg:hidden",
              solid
                ? "border-border bg-white text-nocturne hover:border-nocturne"
                : "border-white/45 bg-nocturne/40 text-white hover:border-white"
            )}
            onClick={() => setOpen((v) => !v)}
            aria-expanded={open}
            aria-controls="mobile-menu"
            aria-label={open ? "Close menu" : "Open menu"}
          >
            {open ? <X className="size-5" aria-hidden /> : <Menu className="size-5" aria-hidden />}
          </button>
        </div>
      </header>

      {/* Mobile Navigation Drawer */}
      <div
        id="mobile-menu"
        aria-hidden={!open}
        className={cn(
          "fixed inset-x-0 bottom-0 top-[72px] z-40 overflow-y-auto bg-nocturne text-white transition-opacity duration-200 lg:hidden",
          open ? "pointer-events-auto opacity-100" : "pointer-events-none opacity-0"
        )}
      >
        <nav
          className="container-x flex min-h-full flex-col justify-between py-7"
          aria-label="Mobile"
        >
          <div className="flex flex-col divide-y divide-white/15 border-y border-white/15">
            <Link
              to="/"
              onClick={() => setOpen(false)}
              className={cn(
                "flex h-13 items-center justify-between text-[17px] font-medium",
                pathname === "/" ? "text-champagne font-semibold" : "text-white"
              )}
            >
              <span>Home</span>
            </Link>
            {nav.map((item) => {
              const isActive = pathname.startsWith(item.to);
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  onClick={() => setOpen(false)}
                  className={cn(
                    "flex h-13 items-center justify-between text-[17px] font-medium",
                    isActive ? "text-champagne font-semibold" : "text-white"
                  )}
                >
                  <span>{item.label}</span>
                </Link>
              );
            })}
            <Link
              to="/testimonials"
              onClick={() => setOpen(false)}
              className={cn(
                "flex h-13 items-center justify-between text-[17px] font-medium",
                pathname === "/testimonials" ? "text-champagne font-semibold" : "text-white"
              )}
            >
              <span>Guest Reviews</span>
            </Link>
          </div>

          <div className="mt-7 grid gap-3">
            <Link
              to="/contact"
              onClick={() => setOpen(false)}
              className="btn-accent w-full"
            >
              Plan an Event
            </Link>
            <div className="grid grid-cols-2 gap-3">
              <a
                href={`tel:${config.phoneHref}`}
                className="btn-outline-light w-full tabular-nums"
              >
                Call Us
              </a>
              <a
                href={`https://wa.me/${config.whatsapp}`}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-outline-light w-full"
              >
                WhatsApp
              </a>
            </div>
            <p className="mt-2 text-center text-[14px] text-white/80 tabular-nums">
              {config.phone}
            </p>
          </div>
        </nav>
      </div>
    </>
  );
}
