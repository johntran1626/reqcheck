"use client";
// A number that counts up once when it scrolls into view. The server HTML has
// the real value (search engines, no-JS, reduced motion all see it).
import { useEffect, useRef, useState } from "react";

export function CountUp({ value, suffix = "", ms = 1600 }: { value: number; suffix?: string; ms?: number }) {
  const [shown, setShown] = useState(value);
  const el = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const node = el.current;
    if (!node || value <= 0 || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let raf = 0;
    const run = () => {
      const start = performance.now();
      const step = (now: number) => {
        const t = Math.min(1, (now - start) / ms);
        setShown(Math.round(value * (1 - Math.pow(1 - t, 3))));
        if (t < 1) raf = requestAnimationFrame(step);
      };
      raf = requestAnimationFrame(step);
    };
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) { io.disconnect(); run(); }
    });
    io.observe(node);
    return () => { io.disconnect(); cancelAnimationFrame(raf); };
  }, [value, ms]);

  return (
    <span ref={el} className="num-tab">
      {/* Screen readers get the final value only, not every frame. */}
      <span aria-hidden="true">{shown.toLocaleString("en-US")}{suffix}</span>
      <span className="sr-only">{value.toLocaleString("en-US")}{suffix}</span>
    </span>
  );
}
