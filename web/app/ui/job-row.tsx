// One job in a list (/jobs, company pages): logo, title (the link covers the
// whole row), company and meta, pay and days open, then change markers.
import Link from "next/link";
import type { ReactNode } from "react";
import type { JobRow } from "@/lib/db";
import { logoSrc } from "@/lib/logos";
import { fmtInt, fmtPayRange } from "@/lib/format";
import { jobMeta } from "@/lib/search";
import { CoMark } from "../co-mark";
import { Marker } from "./marker";

export const days = (n: number) => `${fmtInt(n)} ${n === 1 ? "day" : "days"}`;

export function JobLine({ j, tags, more, showCompany = true, preferLocation }: {
  j: Pick<JobRow, "job_id" | "company_slug" | "company" | "title" | "location" | "work_model" | "seniority" | "is_open"
    | "posting_age_days" | "pay_min_annual" | "pay_max_annual" | "pay_currency">;
  tags: ReactNode[];
  more?: ReactNode;
  showCompany?: boolean;
  preferLocation?: string;
}) {
  const pay = fmtPayRange(j.pay_min_annual, j.pay_max_annual, j.pay_currency);
  const meta = jobMeta(j, preferLocation);
  const age = j.posting_age_days === null ? null : Math.floor(j.posting_age_days);
  return (
    <li className="jrow">
      {showCompany && <CoMark name={j.company} src={logoSrc(j.company_slug)} className="co-logo co-logo-44" />}
      <div className="jrow-main">
        <Link href={`/jobs/${j.job_id}`} prefetch={false} className="jrow-title">{j.title}</Link>
        <span className="jrow-sub">
          {showCompany && <><Link href={`/companies/${j.company_slug}`} prefetch={false} className="jrow-co">{j.company}</Link>{meta && " · "}</>}
          {meta}
        </span>
        {more}
      </div>
      <div className="jrow-pay">
        {pay ? <strong>{pay}</strong> : <span className="jrow-nopay">No pay listed</span>}
        {j.is_open && age !== null && (
          <span className="jrow-age">{age >= 90 && <Marker kind="old" size={14} />}Open {days(age)}</span>
        )}
      </div>
      <div className="jrow-tags">{tags}</div>
    </li>
  );
}
