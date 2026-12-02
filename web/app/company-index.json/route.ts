import { getCompanyIndex } from "@/lib/db";

// Every tracked company with its quick-look numbers, for the search bar's
// autocomplete. The browser loads it once and filters locally, so typing costs
// no requests. ~900 companies ≈ 15 KB gzipped. Not under /api/, so worker.ts
// keeps it in the edge cache for an hour like a page.
export async function GET() {
  const rows = await getCompanyIndex();
  return Response.json(rows, { headers: { "Cache-Control": "public, max-age=300" } });
}
