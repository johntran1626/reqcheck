// Company logos: web/public/logos/<slug>.webp, made by ../fetch_logos.py, which
// also writes logos.json ({slug: content hash}). The hash goes in the URL, so
// the files can be cached forever and a re-download still shows up.
// Server-side only (the search bar gets `logo` through /company-index.json),
// so the manifest never lands in the browser bundle.
import manifest from "./logos.json";

const LOGOS: Record<string, string> = manifest;

export function logoSrc(slug: string | null | undefined): string | null {
  const v = slug ? LOGOS[slug] : undefined;
  return v ? `/logos/${slug}.webp?v=${v}` : null;
}
