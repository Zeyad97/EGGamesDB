/**
 * Next.js image loader (next.config.ts `images.loaderFile`).
 *
 * Images load straight from where they live (Steam, itch.io, Google Play, the
 * App Store, YouTube, Supabase Storage, /public) instead of through Vercel's
 * image optimizer, whose monthly quota on this plan ran out and then answered
 * every new image with 402 Payment Required. These hosts already serve
 * compressed images; the ones that can resize do so here.
 */
export default function imageLoader({ src, width }: { src: string; width: number; quality?: number }): string {
  // Google Play art (play-lh.googleusercontent.com) is sized with a "=w<width>" suffix.
  if (src.startsWith("https://play-lh.googleusercontent.com/")) {
    return `${src.replace(/=[a-z0-9-]*$/i, "")}=w${width}`;
  }
  // App Store art ends in "<w>x<h>bb.<ext>"; ask for the width we need, keeping the shape.
  const appStore = src.match(/^(https:\/\/[a-z0-9-]+\.mzstatic\.com\/.+\/)(\d+)x(\d+)(bb|cc|sr)?\.(jpg|jpeg|png|webp)$/i);
  if (appStore) {
    const [, base, w, h, suffix = "bb", ext] = appStore;
    const height = Math.round((width * Number(h)) / Number(w));
    return `${base}${width}x${height}${suffix}.${ext}`;
  }
  return src;
}
