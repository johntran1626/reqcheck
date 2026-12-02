// A company's square mark: its logo when we have one, else the first letter.
// Works in server and client components; pass src from logoSrc() (server) or
// the company index's `logo` field (search bar).
export function CoMark({ name, src, className = "initial" }: { name: string; src?: string | null; className?: string }) {
  if (src) {
    return (
      <span className={`${className} has-logo`} aria-hidden="true">
        {/* eslint-disable-next-line @next/next/no-img-element -- tiny static file, no optimizer on Workers */}
        <img src={src} alt="" width={64} height={64} loading="lazy" decoding="async" />
      </span>
    );
  }
  return <span className={className} aria-hidden="true">{name.charAt(0)}</span>;
}
