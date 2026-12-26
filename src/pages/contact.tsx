import { Mail, MapPin, MessageCircle, Phone } from "lucide-react";
import { EnquiryForm } from "@/components/site/EnquiryForm";
import { config } from "@/config/config";
import { useRouter } from "@/lib/router";

export function Contact() {
  const { search } = useRouter();
  const params = new URLSearchParams(search);
  const initialType = params.get("type") ?? undefined;
  const initialDate = params.get("date") ?? undefined;
  const initialGuests = params.get("guests") ?? undefined;

  return (
    <div className="pt-[72px]">
      <section className="border-b border-border bg-alabaster py-16 md:py-24">
        <div className="container-x">
          <h1 className="type-display max-w-3xl font-display text-nocturne">
            Let&apos;s plan your celebration.
          </h1>
          <p className="type-lead mt-4 max-w-2xl text-muted-foreground">
            Call our front desk, chat on WhatsApp, or share your preferred dates below. We respond within one business day.
          </p>
        </div>
      </section>

      <section className="bg-paper py-16 md:py-24">
        <div className="container-x grid grid-cols-1 gap-14 lg:grid-cols-12">
          {/* Direct Concierge Column */}
          <div className="space-y-8 lg:col-span-5">
            <div className="divide-y divide-border border-y border-border">
              <a
                href={`tel:${config.phoneHref}`}
                className="flex items-start gap-4 py-5 transition-colors duration-150 hover:text-emerald"
              >
                <Phone className="mt-1 size-5 shrink-0 text-bronze" aria-hidden />
                <div>
                  <span className="block text-[13px] font-medium text-muted-foreground">Telephone</span>
                  <span className="mt-0.5 block text-lg font-semibold text-nocturne tabular-nums">
                    {config.phone}
                  </span>
                </div>
              </a>
              <a
                href={`https://wa.me/${config.whatsapp}`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-start gap-4 py-5 transition-colors duration-150 hover:text-emerald"
              >
                <MessageCircle className="mt-1 size-5 shrink-0 text-bronze" aria-hidden />
                <div>
                  <span className="block text-[13px] font-medium text-muted-foreground">WhatsApp</span>
                  <span className="mt-0.5 block text-lg font-semibold text-nocturne">
                    Chat with our team
                  </span>
                </div>
              </a>
              <a
                href={`mailto:${config.email}`}
                className="flex items-start gap-4 py-5 transition-colors duration-150 hover:text-emerald"
              >
                <Mail className="mt-1 size-5 shrink-0 text-bronze" aria-hidden />
                <div>
                  <span className="block text-[13px] font-medium text-muted-foreground">Email</span>
                  <span className="mt-0.5 block text-lg font-semibold text-nocturne">
                    {config.email}
                  </span>
                </div>
              </a>
              <a
                href={config.googleMapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-start gap-4 py-5 transition-colors duration-150 hover:text-emerald"
              >
                <MapPin className="mt-1 size-5 shrink-0 text-bronze" aria-hidden />
                <div>
                  <span className="block text-[13px] font-medium text-muted-foreground">Estate Address</span>
                  <span className="mt-0.5 block text-base leading-relaxed text-nocturne">
                    Kanavaram, Near Raki Avenues, Chakradwarabandam, Rajahmundry, Andhra Pradesh
                  </span>
                </div>
              </a>
            </div>

            <div className="overflow-hidden rounded-md border border-border bg-white">
              <iframe
                title="Ascent Eco Resorts & Conventions location map"
                src={config.googleMapsEmbed}
                width="100%"
                height="320"
                loading="lazy"
                referrerPolicy="no-referrer-when-downgrade"
                className="block w-full border-0"
              />
            </div>
          </div>

          {/* Editorial Underline Enquiry Form */}
          <div className="rounded-md border border-border bg-white p-8 sm:p-12 lg:col-span-7">
            <h2 className="type-section font-display text-nocturne">
              Send an enquiry
            </h2>
            <p className="mt-2 text-[15px] text-muted-foreground">
              Name, phone number, and enquiry category are required.
            </p>
            <div className="mt-8">
              <EnquiryForm
                key={`${initialType ?? ""}-${initialDate ?? ""}-${initialGuests ?? ""}`}
                initialType={initialType}
                initialDate={initialDate}
                initialGuests={initialGuests}
              />
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
