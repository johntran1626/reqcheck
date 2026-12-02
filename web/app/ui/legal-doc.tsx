// /terms and /privacy: the Data page's long-document layout (contents column on the
// left, readable text on the right). Each section's h2 needs the id listed in `toc`.
import type { ReactNode } from "react";
import { LEGAL_UPDATED } from "@/lib/site";

export function LegalDoc({ title, toc, children }: { title: string; toc: [string, string][]; children: ReactNode }) {
  return (
    <div className="doc-wrap">
      <nav aria-label="Sections" className="doc-toc">
        <span className="doc-toc-head">Contents</span>
        <div className="doc-toc-group">
          {toc.map(([id, label]) => <a key={id} href={`#${id}`}>{label}</a>)}
        </div>
      </nav>
      <article className="doc doc-legal">
        <span className="eyebrow eyebrow-dim">Last updated {LEGAL_UPDATED}</span>
        <h1 className="page-title">{title}</h1>
        {children}
      </article>
    </div>
  );
}
