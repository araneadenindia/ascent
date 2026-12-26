import { Facebook, Instagram, Youtube, Mail, Phone, MapPin } from "lucide-react";
import { config } from "@/config/config";
import { Link } from "@/components/site/Link";

const socials = [
  { key: "facebook", icon: Facebook, label: "Facebook" },
  { key: "instagram", icon: Instagram, label: "Instagram" },
  { key: "youtube", icon: Youtube, label: "YouTube" },
] as const;

export function Footer() {
  return (
    <footer className="bg-nocturne text-white">
      <div className="container-x py-20">
        <div className="grid grid-cols-1 gap-12 border-b border-white/15 pb-14 lg:grid-cols-12">
          {/* Official Brand Emblem Lockup */}
          <div className="lg:col-span-5">
            <Link to="/" className="inline-flex items-center gap-3.5 rounded-md">
              <img
                src="/ascent-emblem.svg"
                alt="Ascent Eco Resorts & Conventions official emblem"
                width={56}
                height={72}
                loading="lazy"
                className="h-[72px] w-auto shrink-0 object-contain"
              />
              <div>
                <p className="text-[26px] font-bold leading-none tracking-[-0.02em] text-white">
                  Ascent
                </p>
                <p className="mt-1.5 text-[14px] font-medium text-champagne">
                  Eco Resorts &amp; Conventions
                </p>
              </div>
            </Link>
            <p className="mt-6 max-w-sm text-[15px] leading-relaxed text-white/80">
              Rajahmundry&apos;s destination wedding and conventions resort — five acres of landscaped gardens, more than 30 suites and rooms, grand halls, and warm Andhra hospitality.
            </p>
            <div className="mt-7 flex gap-2.5">
              {socials.map((s) => {
                const href = config.socialMedia[s.key];
                const Icon = s.icon;
                return (
                  <a
                    key={s.key}
                    href={href}
                    aria-label={s.label}
                    target="_blank"
                    rel="noreferrer"
                    className="grid size-11 place-items-center rounded-md border border-white/20 text-white/85 transition-colors duration-150 hover:border-champagne hover:text-champagne"
                  >
                    <Icon className="size-4" aria-hidden />
                  </a>
                );
              })}
            </div>
          </div>

          <div className="lg:col-span-2">
            <h3 className="font-sans text-[15px] font-semibold text-champagne">
              The Resort
            </h3>
            <ul className="mt-5 space-y-3 text-[15px] text-white/85">
              <li><Link to="/" className="hover:text-white">Home</Link></li>
              <li><Link to="/about" className="hover:text-white">About</Link></li>
              <li><Link to="/weddings" className="hover:text-white">Weddings</Link></li>
              <li><Link to="/amenities" className="hover:text-white">Amenities</Link></li>
              <li><Link to="/tourism" className="hover:text-white">Tourism</Link></li>
            </ul>
          </div>

          <div className="lg:col-span-2">
            <h3 className="font-sans text-[15px] font-semibold text-champagne">
              Discover
            </h3>
            <ul className="mt-5 space-y-3 text-[15px] text-white/85">
              <li><Link to="/events" className="hover:text-white">Events</Link></li>
              <li><Link to="/gallery" className="hover:text-white">Gallery</Link></li>
              <li><Link to="/testimonials" className="hover:text-white">Guest Reviews</Link></li>
              <li><Link to="/faq" className="hover:text-white">FAQ</Link></li>
              <li><Link to="/contact" className="hover:text-white">Contact &amp; Enquiry</Link></li>
            </ul>
          </div>

          <div className="lg:col-span-3">
            <h3 className="font-sans text-[15px] font-semibold text-champagne">
              Concierge
            </h3>
            <ul className="mt-5 space-y-3.5 text-[15px] text-white/85">
              <li className="flex items-start gap-3">
                <MapPin className="mt-1 size-4 shrink-0 text-champagne" aria-hidden />
                <a
                  href={config.googleMapsUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="hover:text-white"
                >
                  Kanavaram, Near Raki Avenues, Chakradwarabandam, Rajahmundry
                </a>
              </li>
              <li>
                <a
                  href={`tel:${config.phoneHref}`}
                  className="flex items-center gap-3 tabular-nums hover:text-white"
                >
                  <Phone className="size-4 shrink-0 text-champagne" aria-hidden />
                  <span>{config.phone}</span>
                </a>
              </li>
              <li>
                <a
                  href={`mailto:${config.email}`}
                  className="flex items-center gap-3 hover:text-white"
                >
                  <Mail className="size-4 shrink-0 text-champagne" aria-hidden />
                  <span>{config.email}</span>
                </a>
              </li>
            </ul>
          </div>
        </div>

        <div className="flex flex-col justify-between gap-2 pt-8 text-[13px] text-white/70 sm:flex-row">
          <p>© {new Date().getFullYear()} {config.companyName}. All rights reserved.</p>
          <p>{config.tagline}</p>
        </div>
      </div>
    </footer>
  );
}
