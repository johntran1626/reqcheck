// A logo inside a sentence: sits on the text baseline and scales with the
// font (~1.1em), never an inline-flex chip. Decorative: the name is next to it.
import { logoSrc } from "@/lib/logos";
import { ATS_NAME } from "@/lib/site";

export function InlineLogo({ src }: { src: string | null | undefined }) {
  if (!src) return null;
  // eslint-disable-next-line @next/next/no-img-element -- tiny static file, no optimizer on Workers
  return <img className="inline-logo" src={src} alt="" width={20} height={20} loading="lazy" decoding="async" />;
}

// "[logo] Greenhouse" for a job board provider; plain text when unknown.
export function AtsName({ provider }: { provider: string | null | undefined }) {
  if (!provider || !ATS_NAME[provider]) return <>its job board</>;
  return <span className="logo-name"><InlineLogo src={`/ats/${provider}.png`} />{ATS_NAME[provider]}</span>;
}

// "[logo] Stripe" for a tracked company (letter-free: no logo, just the name).
export function CompanyName({ slug, name }: { slug: string; name: string }) {
  return <span className="logo-name"><InlineLogo src={logoSrc(slug)} />{name}</span>;
}
