import { Link } from "@/components/site/Link";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { config } from "@/config/config";
import { faqsList } from "@/data/siteContent";

export function Faq() {
  return (
    <div className="pt-[72px]">
      <section className="border-b border-border bg-alabaster py-16 md:py-24">
        <div className="container-x">
          <h1 className="type-display max-w-3xl font-display text-nocturne">
            Frequently asked questions
          </h1>
          <p className="type-lead mt-4 max-w-2xl text-muted-foreground">
            Clear answers about booking timelines, in-house catering, guest rooms, venue capacities, and reaching Ascent.
          </p>
        </div>
      </section>

      <section className="bg-paper py-20 md:py-28">
        <div className="container-x grid grid-cols-1 gap-14 lg:grid-cols-12">
          <aside className="lg:col-span-4">
            <div className="rounded-md bg-nocturne p-8 text-white lg:sticky lg:top-28">
              <h2 className="font-display text-3xl text-white">
                Prefer to speak with us?
              </h2>
              <p className="mt-3 text-[15px] leading-relaxed text-white/85">
                Our front desk is available to answer questions on preferred dates, room blocks, and guided visits.
              </p>
              <div className="mt-7 space-y-4">
                <a
                  href={`tel:${config.phoneHref}`}
                  className="block text-lg font-semibold text-champagne tabular-nums hover:underline"
                >
                  {config.phone}
                </a>
                <Link
                  to="/contact"
                  className="btn-accent w-full"
                >
                  Send an Enquiry
                </Link>
              </div>
            </div>
          </aside>

          <div className="lg:col-span-8">
            <Accordion
              type="single"
              collapsible
              className="w-full divide-y divide-border border-y border-border"
            >
              {faqsList.map((f, i) => (
                <AccordionItem key={f.q} value={`item-${i}`} className="border-none">
                  <AccordionTrigger className="py-6 text-left font-sans text-lg font-semibold text-nocturne hover:text-emerald hover:no-underline md:text-xl">
                    {f.q}
                  </AccordionTrigger>
                  <AccordionContent className="pb-6 text-base leading-relaxed text-muted-foreground">
                    {f.a}
                  </AccordionContent>
                </AccordionItem>
              ))}
            </Accordion>
          </div>
        </div>
      </section>
    </div>
  );
}
