// The company list for in-browser matching (/company-index.json, edge-cached),
// loaded once per page and shared by every picker that needs it.
import type { CompanyIndexEntry } from "@/lib/company-match";

let indexPromise: Promise<CompanyIndexEntry[]> | null = null;
export function loadIndex(): Promise<CompanyIndexEntry[]> {
  indexPromise ??= fetch("/company-index.json")
    .then((r) => (r.ok ? r.json() : []))
    .catch(() => {
      indexPromise = null; // try again next time
      return [];
    });
  return indexPromise;
}
