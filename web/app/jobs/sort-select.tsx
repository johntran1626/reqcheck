"use client";
// Sort for /jobs: belongs to the search form (form="jobs-form"), so a change
// keeps the typed words and filters, and sends the form as soon as it is picked.
import { Dropdown } from "../ui/dropdown";

export function SortSelect({ value, options }: { value: string; options: [string, string][] }) {
  return <Dropdown name="sort" form="jobs-form" value={value} options={options} autoSubmit className="dd-sort" />;
}
