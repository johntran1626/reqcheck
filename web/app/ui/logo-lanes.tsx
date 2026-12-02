// Moving rows of tracked company logos (home, login). Pure CSS: each lane holds
// its list twice and slides by half; hovering a chip pauses it; reduced motion stops it
// and lets the row scroll by hand. Only companies with a real logo are shown.
import Link from "next/link";
import { logoSrc } from "@/lib/logos";
import { fmtInt } from "@/lib/format";

export type LaneCompany = { slug: string; name: string; open_jobs: number };

// The biggest boards that have a logo, split into `lanes` rows.
export function pickLaneCompanies(all: LaneCompany[], perLane = 18, lanes = 2): LaneCompany[][] {
  const withLogo = all.filter((c) => c.open_jobs > 0 && logoSrc(c.slug)).sort((a, b) => b.open_jobs - a.open_jobs);
  return Array.from({ length: lanes }, (_, i) => withLogo.slice(i * perLane, (i + 1) * perLane)).filter((l) => l.length > 0);
}

// size "sm" (login panel): small chips with the name only, no job count.
export function LogoLanes({ lanes, tone = "light", links = true, size = "md" }: { lanes: LaneCompany[][]; tone?: "light" | "dark"; links?: boolean; size?: "md" | "sm" }) {
  const sm = size === "sm";
  return (
    <div className={`lanes lanes-${tone}${sm ? " lanes-sm" : ""}`}>
      {lanes.map((lane, i) => (
        <div key={i} className="lane">
          <ul className={`track${i % 2 ? " rev" : ""}`}>
            {[...lane, ...lane].map((c, k) => {
              const dup = k >= lane.length; // second copy: hidden from screen readers and tabbing
              const inner = (
                <>
                  {/* eslint-disable-next-line @next/next/no-img-element -- tiny static file, no optimizer on Workers */}
                  <img src={logoSrc(c.slug)!} alt="" width={sm ? 26 : 44} height={sm ? 26 : 44} loading="lazy" decoding="async" />
                  <span className="lane-text">
                    <span className="lane-name">{c.name}</span>
                    {!sm && <span className="lane-note">{fmtInt(c.open_jobs)} open {c.open_jobs === 1 ? "job" : "jobs"}</span>}
                  </span>
                </>
              );
              return (
                <li key={k} aria-hidden={dup || undefined}>
                  {links
                    ? <Link href={`/companies/${c.slug}`} prefetch={false} className="lane-pill" tabIndex={dup ? -1 : undefined}>{inner}</Link>
                    : <span className="lane-pill">{inner}</span>}
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </div>
  );
}
