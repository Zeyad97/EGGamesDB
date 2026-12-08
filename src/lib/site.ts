export const SITE_URL = (process.env.NEXT_PUBLIC_APP_URL || "https://www.eggamedb.com").replace(/\/$/, "");

export function buildAlternates(locale: string, pathWithoutLocale: string) {
  const path = pathWithoutLocale === "/" ? "" : `/${pathWithoutLocale.replace(/^\/+|\/+$/g, "")}`;
  const en = `${SITE_URL}/en${path}`;
  return {
    canonical: `${SITE_URL}/${locale}${path}`,
    languages: { en, ar: `${SITE_URL}/ar${path}`, "x-default": en },
  };
}

export function absoluteLocaleUrl(locale: string, pathWithoutLocale: string) {
  const path = pathWithoutLocale === "/" ? "" : `/${pathWithoutLocale.replace(/^\/+|\/+$/g, "")}`;
  return `${SITE_URL}/${locale}${path}`;
}

/**
 * Site-wide structured data (schema.org WebSite + Organization) for the landing
 * and store pages, so search engines learn the site's name, logo and search box.
 */
export function siteSchemas(locale: string) {
  return [
    {
      "@context": "https://schema.org",
      "@type": "WebSite",
      name: "EGGameDB",
      alternateName: ["EG Game DB", "Egyptian Games Database"],
      url: `${SITE_URL}/${locale}`,
      inLanguage: locale,
      potentialAction: { "@type": "SearchAction", target: `${SITE_URL}/${locale}/games?search={search_term_string}`, "query-input": "required name=search_term_string" },
    },
    { "@context": "https://schema.org", "@type": "Organization", name: "EGGameDB", url: SITE_URL, logo: `${SITE_URL}/icon`, sameAs: ["https://github.com/Zeyad97/EGGamesDB"] },
  ];
}

/** JSON for a <script type="application/ld+json">, with "<" escaped so it cannot close the tag. */
export function jsonLd(data: unknown) {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}
