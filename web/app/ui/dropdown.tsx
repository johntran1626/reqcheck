"use client";
// Site-styled dropdown (the browser's own <select> menu looks like a phone
// picker on a Mac). A hidden input carries the value, so it works inside a GET
// form like the native control. `form` ties it to a form elsewhere on the page;
// `autoSubmit` sends that form as soon as a choice is made.
import { useEffect, useId, useRef, useState } from "react";
import { flushSync } from "react-dom";

export function Dropdown({ name, value, options, form, autoSubmit, className }: {
  name: string;
  value: string;
  options: [string, string][]; // [value, label]
  form?: string;
  autoSubmit?: boolean;
  className?: string;
}) {
  const id = useId();
  const [cur, setCur] = useState(value);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const hidden = useRef<HTMLInputElement>(null);
  const btn = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const close = (e: MouseEvent) => { if (root.current && !root.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  const label = options.find(([v]) => v === cur)?.[1] ?? options[0]?.[1] ?? "";
  const show = () => { setActive(Math.max(0, options.findIndex(([v]) => v === cur))); setOpen(true); };
  const pick = (v: string) => {
    flushSync(() => { setCur(v); setOpen(false); });
    btn.current?.focus();
    if (autoSubmit && v !== cur) hidden.current?.form?.requestSubmit();
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!open) return show();
      setActive((a) => (e.key === "ArrowDown" ? (a + 1) % options.length : (a - 1 + options.length) % options.length));
    } else if ((e.key === "Enter" || e.key === " ") && open) {
      e.preventDefault();
      pick(options[active][0]);
    } else if (e.key === "Escape" && open) {
      e.preventDefault();
      setOpen(false);
    } else if (e.key === "Tab") {
      setOpen(false);
    }
  };

  return (
    <div className={`dd ${className ?? ""}`} ref={root}>
      <input ref={hidden} type="hidden" name={name} value={cur} form={form} />
      <button
        ref={btn} type="button" className="dd-btn" role="combobox" aria-haspopup="listbox"
        aria-expanded={open} aria-controls={`${id}-list`}
        onClick={() => (open ? setOpen(false) : show())} onKeyDown={onKeyDown}
      >
        <span>{label}</span>
      </button>
      {open && (
        <ul id={`${id}-list`} role="listbox" className="dd-panel">
          {options.map(([v, l], i) => (
            <li
              key={v} role="option" aria-selected={v === cur} className={i === active ? "dd-opt active" : "dd-opt"}
              onMouseEnter={() => setActive(i)} onMouseDown={(e) => e.preventDefault()} onClick={() => pick(v)}
            >
              <span className="dd-check" aria-hidden="true">{v === cur ? "✓" : ""}</span>{l}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
