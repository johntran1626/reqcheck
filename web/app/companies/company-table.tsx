"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { fmtDays, fmtInt, fmtPct } from "@/lib/format";
import { CoMark } from "../co-mark";

export type CompanyTableRow = {
  slug: string;
  name: string;
  logo: string | null;
  open_jobs: number;
  pct_open_with_pay: number | null;
  median_open_age_days: number | null;
  open_90_plus_days: number;
  new_last_30d: number;
  closed_last_30d: number;
  reposts_last_90d: number;
};

type SortKey = Exclude<keyof CompanyTableRow, "slug" | "logo">;
type Dir = "asc" | "desc";

const COLUMNS: { key: SortKey; label: string; num: boolean }[] = [
  { key: "name", label: "Company", num: false },
  { key: "open_jobs", label: "Open jobs", num: true },
  { key: "pct_open_with_pay", label: "Pay disclosed", num: true },
  { key: "median_open_age_days", label: "Median age", num: true },
  { key: "open_90_plus_days", label: "Open 90+ days", num: true },
  { key: "new_last_30d", label: "New (30d)", num: true },
  { key: "closed_last_30d", label: "Closed (30d)", num: true },
  { key: "reposts_last_90d", label: "Reposts (90d)", num: true },
];

function matches(name: string, q: string): boolean {
  const n = name.toLowerCase();
  return n.startsWith(q) || n.includes(" " + q) || n.includes("-" + q);
}

const PAGE_SIZE = 10;

export default function CompanyTable({ rows }: { rows: CompanyTableRow[] }) {
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<{ key: SortKey; dir: Dir }>({ key: "open_jobs", dir: "desc" });

  const [page, setPage] = useState(1);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = q ? rows.filter((r) => matches(r.name, q)) : rows.slice();
    const sign = sort.dir === "asc" ? 1 : -1;
    list.sort((a, b) => {
      const x = a[sort.key];
      const y = b[sort.key];
      if (x === null && y === null) return a.name.localeCompare(b.name);
      if (x === null) return 1; // empty values always last
      if (y === null) return -1;
      const cmp = typeof x === "string" ? x.localeCompare(y as string) : (x as number) - (y as number);
      return cmp !== 0 ? cmp * sign : a.name.localeCompare(b.name);
    });
    return list;
  }, [rows, query, sort]);

  const pages = Math.max(1, Math.ceil(shown.length / PAGE_SIZE));
  const cur = Math.min(page, pages);
  const visible = shown.slice((cur - 1) * PAGE_SIZE, cur * PAGE_SIZE);

  function toggle(key: SortKey, num: boolean) {
    setPage(1);
    setSort((s) => (s.key === key ? { key, dir: s.dir === "asc" ? "desc" : "asc" } : { key, dir: num ? "desc" : "asc" }));
  }

  return (
    <>
      <div className="co-filter">
        <input
          type="search"
          value={query}
          onChange={(e) => { setQuery(e.target.value); setPage(1); }}
          placeholder="Filter companies by name"
          aria-label="Filter companies by name"
          autoComplete="off"
          spellCheck={false}
        />
        {query.trim() && (
          <span className="co-filter-count">
            {fmtInt(shown.length)} of {fmtInt(rows.length)}
          </span>
        )}
      </div>
      <div className="table-card table-scroll">
        <table className="co-table">
          {/* Fixed widths: the table keeps its shape on every page and sort. */}
          <colgroup>
            <col className="co-col-name" />
            {COLUMNS.slice(1).map((c) => <col key={c.key} />)}
          </colgroup>
          <thead>
            <tr>
              {COLUMNS.map((c) => (
                <th
                  key={c.key}
                  className={c.num ? "num" : undefined}
                  aria-sort={sort.key === c.key ? (sort.dir === "asc" ? "ascending" : "descending") : "none"}
                >
                  <button type="button" className="sort-btn" onClick={() => toggle(c.key, c.num)}>
                    {c.label}
                    <span className="sort-arrows" aria-hidden="true">
                      <span className={sort.key === c.key && sort.dir === "asc" ? "on" : undefined}>▲</span>
                      <span className={sort.key === c.key && sort.dir === "desc" ? "on" : undefined}>▼</span>
                    </span>
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {visible.map((c) => (
              <tr key={c.slug}>
                <td>
                  <Link href={`/companies/${c.slug}`} prefetch={false} className="ct-name">
                    <CoMark name={c.name} src={c.logo} />
                    <span>{c.name}</span>
                  </Link>
                </td>
                <td className="num">{fmtInt(c.open_jobs)}</td>
                <td className="num">{fmtPct(c.pct_open_with_pay)}</td>
                <td className="num">{fmtDays(c.median_open_age_days)}</td>
                <td className="num">{fmtInt(c.open_90_plus_days)}</td>
                <td className="num">{fmtInt(c.new_last_30d)}</td>
                <td className="num">{fmtInt(c.closed_last_30d)}</td>
                <td className="num">{fmtInt(c.reposts_last_90d)}</td>
              </tr>
            ))}
            {shown.length === 0 && (
              <tr>
                <td colSpan={COLUMNS.length} className="table-empty">
                  No tracked company matches &ldquo;{query.trim()}&rdquo;.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {pages > 1 && (
        <nav className="co-pager" aria-label="Pages">
          <button type="button" disabled={cur === 1} onClick={() => setPage(cur - 1)}>← Prev</button>
          <span>Page {fmtInt(cur)} of {fmtInt(pages)}</span>
          <button type="button" disabled={cur === pages} onClick={() => setPage(cur + 1)}>Next →</button>
        </nav>
      )}
    </>
  );
}
