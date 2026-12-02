"use client";
// "Hide companies": type a name, pick from the 5 matching companies with the
// most open jobs (logo + open count), and each pick becomes a gray chip with a
// remove button. Every chip is a hidden `exclude` field, so the GET form sends
// ?exclude=A&exclude=B (names can contain commas, so one parameter each).
import { useEffect, useId, useRef, useState } from "react";
import { matchCompanies, normName, type CompanyIndexEntry } from "@/lib/company-match";
import { CoMark } from "../co-mark";
import { loadIndex } from "../ui/company-index";

const MAX = 10;
const SHOWN = 5;

export function ExcludePicker({ initial }: { initial: string[] }) {
  const id = useId();
  const [chosen, setChosen] = useState<string[]>(initial);
  const [q, setQ] = useState("");
  const [index, setIndex] = useState<CompanyIndexEntry[] | null>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const boxRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Load the company list up front (small, edge-cached) so the dropdown is instant on focus.
  useEffect(() => { loadIndex().then(setIndex); }, []);

  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  const taken = new Set(chosen.map(normName));
  const text = q.trim();
  // The index is already ordered by open jobs, so an empty box shows the biggest.
  const options = !index ? [] : (text ? matchCompanies(index, text, 30) : index)
    .filter((c) => !taken.has(normName(c.name)))
    .slice(0, SHOWN);
  const full = chosen.length >= MAX;
  const showPanel = open && !full && (options.length > 0 || (!!text && !!index));
  const listId = `${id}-list`;

  const add = (name: string) => {
    if (full || taken.has(normName(name))) return;
    setChosen((c) => [...c, name]);
    setQ("");
    setActive(0);
    inputRef.current?.focus();
  };
  const remove = (name: string) => setChosen((c) => c.filter((x) => x !== name));

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown" && options.length) {
      e.preventDefault();
      setOpen(true);
      setActive((a) => (a + 1) % options.length);
    } else if (e.key === "ArrowUp" && options.length) {
      e.preventDefault();
      setActive((a) => (a <= 0 ? options.length - 1 : a - 1));
    } else if (e.key === "Enter" && showPanel && options[active]) {
      e.preventDefault(); // pick the company instead of submitting the search
      add(options[active].name);
    } else if (e.key === "Escape") {
      setOpen(false);
    } else if (e.key === "Backspace" && !q && chosen.length) {
      setChosen((c) => c.slice(0, -1));
    }
  };

  return (
    <div className="exclude" ref={boxRef}>
      <label htmlFor={`${id}-q`}>Hide companies</label>
      <div className="ex-box" onClick={() => inputRef.current?.focus()}>
        {chosen.map((name) => (
          <span key={name} className="ex-chip">
            <input type="hidden" name="exclude" value={name} />
            {name}
            <button type="button" aria-label={`Show ${name} again`} onClick={() => remove(name)}>×</button>
          </span>
        ))}
        <input
          ref={inputRef} id={`${id}-q`} type="text" className="ex-input" autoComplete="off" spellCheck={false}
          maxLength={60} value={q} disabled={full}
          placeholder={full ? "Limit reached" : chosen.length ? "Add another" : "e.g. SpaceX, Anduril"}
          role="combobox" aria-autocomplete="list" aria-expanded={showPanel} aria-controls={listId}
          onFocus={() => setOpen(true)} onClick={() => setOpen(true)}
          onChange={(e) => { setQ(e.target.value); setOpen(true); setActive(0); }}
          onKeyDown={onKeyDown}
        />
      </div>
      {showPanel && (
        <div className="ex-panel">
          {options.length > 0 ? (
            <ul id={listId} role="listbox" aria-label="Companies to hide">
              {options.map((c, i) => (
                <li key={c.slug} role="option" aria-selected={i === active}>
                  <button type="button" className="ex-opt" onMouseEnter={() => setActive(i)} onClick={() => add(c.name)}>
                    <CoMark name={c.name} src={c.logo} />
                    <span className="ex-name">{c.name}</span>
                    <span className="ex-open">{c.open_jobs.toLocaleString("en-US")} open</span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="sbar-hint">No tracked company matches “{text}”.</p>
          )}
        </div>
      )}
    </div>
  );
}
