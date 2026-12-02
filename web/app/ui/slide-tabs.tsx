"use client";

import Link from "next/link";
import { useLayoutEffect, useRef, useState } from "react";

// Soft segmented switch with a white tile that slides to the picked item.
// Items with href are links (separate pages: the tile starts where the last page left it, via
// sessionStorage, and glides over); items without are buttons that call onPick.
export type SlideItem = { id: string; label: string; href?: string };

export function SlideTabs({ items, active, onPick, label, memory }: {
  items: SlideItem[]; active: string; onPick?: (id: string) => void; label: string; memory?: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [rect, setRect] = useState<{ x: number; w: number } | null>(null);
  const [still, setStill] = useState(true);   // no animation for the first placement

  useLayoutEffect(() => {
    const at = (id: string) => {
      const el = box.current?.querySelector<HTMLElement>(`[data-id="${CSS.escape(id)}"]`);
      return el ? { x: el.offsetLeft, w: el.offsetWidth } : null;
    };
    const now = at(active);
    if (!now) return;
    const prevId = memory ? sessionStorage.getItem(memory) : null;
    const from = prevId && prevId !== active && still ? at(prevId) : null;
    if (from) {
      setRect(from);                                   // start where the last page left it
      const raf = requestAnimationFrame(() => requestAnimationFrame(() => { setStill(false); setRect(now); }));
      if (memory) sessionStorage.setItem(memory, active);
      return () => cancelAnimationFrame(raf);
    }
    setStill(false);
    setRect(now);
    if (memory) sessionStorage.setItem(memory, active);
  }, [active, memory]);  // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="slide-tabs" role="group" aria-label={label} ref={box}>
      {rect && (
        <span className="slide-thumb" aria-hidden="true"
          style={{ width: rect.w, transform: `translateX(${rect.x}px)`, transition: still ? "none" : undefined }} />
      )}
      {items.map((it) => {
        const cls = it.id === active ? "slide-tab on" : "slide-tab";
        return it.href ? (
          <Link key={it.id} href={it.href} data-id={it.id} className={cls} aria-current={it.id === active ? "page" : undefined}>{it.label}</Link>
        ) : (
          <button key={it.id} type="button" data-id={it.id} className={cls} aria-pressed={it.id === active} onClick={() => onPick?.(it.id)}>{it.label}</button>
        );
      })}
    </div>
  );
}
