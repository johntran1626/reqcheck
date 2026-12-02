import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <div className="page-head">
      <h1>Page not found</h1>
      <p className="lede">
        That page doesn&apos;t exist, or the company or posting isn&apos;t one we track. Paste a job link or type a
        company in the search box above, or <Link href="/companies">browse all companies</Link>.
      </p>
    </div>
  );
}
