import { Footer } from "@/components/site/Footer";
import { Header } from "@/components/site/Header";
import { Link } from "@/components/site/Link";
import { Preloader } from "@/components/site/Preloader";
import { ScrollToTop } from "@/components/site/ScrollToTop";
import { SeoManager } from "@/components/site/SeoManager";
import { WhatsAppFab } from "@/components/site/WhatsAppFab";
import { normalizeRoutePath, usePathname } from "@/lib/router";
import { buildSeo } from "@/lib/seo";
import { Home } from "@/pages/index";
import { About } from "@/pages/about";
import { AdminRouter } from "@/pages/admin/AdminRouter";
import { Amenities } from "@/pages/amenities";
import { Contact } from "@/pages/contact";
import { EventConfirmation } from "@/pages/eventConfirmation";
import { Events } from "@/pages/events";
import { Faq } from "@/pages/faq";
import { Gallery } from "@/pages/gallery";
import { NewYearEve2027 } from "@/pages/newYearEve2027";
import { Testimonials } from "@/pages/testimonials";
import { Tourism } from "@/pages/tourism";
import { Weddings } from "@/pages/weddings";
import { Toaster } from "sonner";

const routeComponents = {
  "/": Home,
  "/about": About,
  "/amenities": Amenities,
  "/contact": Contact,
  "/events": Events,
  "/events/new-year-eve-2027": NewYearEve2027,
  "/events/new-year-eve-2027/confirmation": EventConfirmation,
  "/faq": Faq,
  "/gallery": Gallery,
  "/testimonials": Testimonials,
  "/tourism": Tourism,
  "/weddings": Weddings,
} as const;

const routeSeo = {
  "/": buildSeo("home"),
  "/about": buildSeo("about"),
  "/amenities": buildSeo("amenities"),
  "/contact": buildSeo("contact"),
  "/events": buildSeo("events"),
  "/events/new-year-eve-2027": buildSeo("newYearEve2027"),
  "/events/new-year-eve-2027/confirmation": buildSeo("eventConfirmation"),
  "/faq": buildSeo("faq"),
  "/gallery": buildSeo("gallery"),
  "/testimonials": buildSeo("testimonials"),
  "/tourism": buildSeo("tourism"),
  "/weddings": buildSeo("weddings"),
} as const;

const standaloneRoutes = new Set([
  "/events/new-year-eve-2027",
  "/events/new-year-eve-2027/confirmation",
]);

function NotFound() {
  return (
    <div className="flex min-h-[70vh] items-center justify-center bg-background px-6 pt-28 pb-20">
      <div className="max-w-md text-center">
        <p className="text-sm font-medium text-gold tabular-nums">404</p>
        <h1 className="mt-2 font-display text-4xl text-forest-deep sm:text-5xl">
          Page not found
        </h1>
        <p className="mt-3 text-base text-muted-foreground">
          The page you are looking for is not available. Return home or contact our team.
        </p>
        <div className="mt-7 flex flex-wrap justify-center gap-3">
          <Link
            to="/"
            className="inline-flex h-11 items-center justify-center rounded-sm bg-forest-deep px-6 text-sm font-medium text-ivory transition-colors hover:bg-forest"
          >
            Back to Home
          </Link>
          <Link
            to="/contact"
            className="inline-flex h-11 items-center justify-center rounded-sm border border-border px-6 text-sm font-medium text-forest-deep transition-colors hover:bg-secondary"
          >
            Contact Us
          </Link>
        </div>
      </div>
    </div>
  );
}

export function App() {
  const pathname = normalizeRoutePath(usePathname());
  const isAdminRoute = pathname === "/admin" || pathname.startsWith("/admin/");

  if (isAdminRoute) {
    const adminSeo = buildSeo("adminEvents");
    return (
      <>
        <SeoManager
          siteName={adminSeo.siteName}
          title={adminSeo.title}
          description={adminSeo.description}
          keywords={adminSeo.keywords}
          canonical={pathname}
        />
        <AdminRouter />
        <Toaster position="top-center" richColors />
      </>
    );
  }

  const Page = routeComponents[pathname as keyof typeof routeComponents];
  const seo = routeSeo[pathname as keyof typeof routeSeo] ?? routeSeo["/"];
  const isStandalone = standaloneRoutes.has(pathname);

  return (
    <div className="flex min-h-dvh flex-col bg-background text-foreground">
      <SeoManager
        siteName={seo.siteName}
        title={seo.title}
        description={seo.description}
        keywords={seo.keywords}
        canonical={seo.canonical}
      />
      {!isStandalone && <Preloader />}
      {!isStandalone && <Header />}
      <main id="main" className="flex-1">
        {Page ? <Page /> : <NotFound />}
      </main>
      {!isStandalone && <Footer />}
      {!isStandalone && <ScrollToTop />}
      {!isStandalone && <WhatsAppFab />}
      <Toaster position="top-center" richColors />
    </div>
  );
}
