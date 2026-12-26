import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";
import { buildPublicCsp } from "./src/lib/security/csp";

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

// Rendered per request with a nonce policy; keep in step with the matcher in src/proxy.ts.
const PRIVATE_PAGES = "login|register|verify-email|forgot-password|reset-password|admin|submit|profile|dashboard|claim|preview";
const CATALOG = "/:locale(en|ar)/:catalog(games|itch|mobile)";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // See createPublicClient() in src/lib/supabase/server.ts.
  env: { CATALOG_BUILD: String(Date.now()) },
  images: {
    // Images load from their own hosts (see src/lib/image-loader.ts), not through
    // Vercel's optimizer, whose plan quota ran out (new images got 402 errors).
    loader: "custom",
    loaderFile: "./src/lib/image-loader.ts",
    // 90 is used by the screenshot gallery, where store art often has text on it.
    qualities: [75, 90],
    // Fewer sizes than the default 16: every size is a long URL repeated in the HTML of each image.
    deviceSizes: [640, 828, 1200, 1920],
    imageSizes: [96, 160, 256, 384],
    remotePatterns: [
      { protocol: "https", hostname: "cdn.akamai.steamstatic.com" },
      { protocol: "https", hostname: "steamcdn-a.akamaihd.net" },
      { protocol: "https", hostname: "store.steampowered.com" },
      { protocol: "https", hostname: "shared.akamai.steamstatic.com" },
      { protocol: "https", hostname: "*.supabase.co", pathname: "/storage/v1/object/public/**" },
      { protocol: "https", hostname: "avatars.steamstatic.com" },
      { protocol: "https", hostname: "avatars.githubusercontent.com" },
      { protocol: "https", hostname: "media.rawg.io" },
      { protocol: "https", hostname: "res.cloudinary.com" },
      { protocol: "https", hostname: "img.itch.zone" },
      { protocol: "https", hostname: "play-lh.googleusercontent.com" },
      { protocol: "https", hostname: "*.mzstatic.com" },

      { protocol: "https", hostname: "i.ytimg.com" },
      { protocol: "https", hostname: "img.youtube.com" },
      { protocol: "https", hostname: "vumbnail.com" },
      { protocol: "https", hostname: "i.vimeocdn.com" },
    ],
  },
  // The plain catalog pages are saved; ?page=N maps to its own saved page. Only
  // searches, filters and sorting are rendered per request.
  async rewrites() {
    const query = ["search", "genre", "tag", "sort"];
    return {
      beforeFiles: [
        ...query.map((key) => ({
          source: CATALOG,
          has: [{ type: "query" as const, key, value: ".+" }],
          destination: "/:locale/browse/:catalog",
        })),
        {
          source: CATALOG,
          has: [{ type: "query" as const, key: "page", value: "(?<page>[1-9]\\d{0,2})" }],
          destination: "/:locale/browse/:catalog/:page",
        },
      ],
      afterFiles: [],
      fallback: [],
    };
  },
  async headers() {
    const publicCsp = [{ key: "Content-Security-Policy", value: buildPublicCsp() }];
    return [
      { source: "/:locale(en|ar)", headers: publicCsp },
      { source: `/:locale(en|ar)/:path((?!(?:${PRIVATE_PAGES})(?:/|$)).*)`, headers: publicCsp },
      {
        source: "/(.*)",
        headers: [
          { key: "Strict-Transport-Security", value: "max-age=63072000" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
          // Private pages get their Content-Security-Policy in src/proxy.ts (it needs a nonce).
          { key: "X-Frame-Options", value: "DENY" },
        ],
      },
    ];
  },
};

export default withNextIntl(nextConfig);
