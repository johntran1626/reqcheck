// The one place a Search becomes a web.search_jobs() call. Used by the /jobs page and by the CSV
// export (via runSearch in db.ts), so both always send the same filters and the same sort.
// Pure (no database), so tests/search-parity.test.ts can check it.
import type { Search } from "./search.ts";

export function searchCall(s: Search, limit: number, offset: number): { sql: string; args: unknown[] } {
  // p_min_pay is sent only when set, so the page still works before schema_web.sql is applied.
  const args: unknown[] = [
    s.q || null, s.location || null, s.work, s.level,
    s.pay ? true : null, s.visa ? "offered" : null, s.closed, s.sort,
    limit, offset, s.exclude.length ? s.exclude : null,
    s.fresh ? 7 : null, s.old ? 90 : null, s.changed ? true : null, s.reposted ? true : null,
    s.company || null,
  ];
  if (s.minPay) args.push(s.minPay);
  // p_week is sent only when set, so the page works before schema_web.sql has it
  if (s.week) args.push(s.week);
  const weekArg = s.week ? `, p_week => $${args.length}` : "";
  // change filters are sent only when set, for the same reason
  let factArgs = "";
  if (s.facts.length) {
    args.push(s.facts, s.days);
    factArgs = `, p_change_facts => $${args.length - 1}, p_change_days => $${args.length}`;
  }
  // typed builder filters go as one JSON array, sent only when set
  let filterArg = "";
  if (s.filters.length) {
    args.push(JSON.stringify(s.filters.map((f) => ({ f: f.key, op: f.op, a: f.a, ...(f.b !== undefined ? { b: f.b } : {}) }))));
    filterArg = `, p_filters => $${args.length}::jsonb`;
  }
  const sql = `select * from web.search_jobs(
       p_q => $1, p_location => $2, p_work_model => $3, p_seniority => $4,
       p_has_pay => $5, p_visa => $6, p_include_closed => $7, p_sort => $8,
       p_limit => $9, p_offset => $10, p_exclude_companies => $11, p_max_age_days => $12, p_min_age_days => $13,
       p_changed => $14, p_reposted => $15, p_company => $16, p_diversify => ${s.every ? "false" : "true"}${s.minPay ? ", p_min_pay => $17" : ""}${weekArg}${factArgs}${filterArg})`;
  return { sql, args };
}
