import seo from "@/seo/seo.json";

type SeoEntry = {
  title: string;
  description: string;
  keywords: string;
  path: string;
};

type SeoJson = {
  defaults: {
    siteName: string;
    titleTemplate: string;
    description: string;
    keywords: string;
  };
} & Record<string, SeoEntry>;

const data = seo as unknown as SeoJson;

export type SeoRoute = Exclude<keyof typeof seo, "defaults">;

export type SeoData = {
  siteName: string;
  title: string;
  description: string;
  keywords: string;
  canonical: string;
  image?: string;
};

export function buildSeo(routeKey: SeoRoute, opts?: { image?: string }): SeoData {
  const entry = data[routeKey] as SeoEntry;
  const { siteName, titleTemplate } = data.defaults;
  const isHome = entry.path === "/";
  const fullTitle = isHome
    ? entry.title
    : titleTemplate.replace("%a", entry.title);

  return {
    siteName,
    title: fullTitle,
    description: entry.description,
    keywords: entry.keywords,
    canonical: entry.path,
    image: opts?.image,
  };
}
