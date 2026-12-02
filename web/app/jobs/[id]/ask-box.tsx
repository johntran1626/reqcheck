"use client";
// Small chat box under a posting's history: preset questions + free text.
// Answers come from /check/ask (facts we store for this posting only).
import { useRef, useState } from "react";
import { useTurnstile } from "../../use-turnstile";
import { Mark } from "../../logo";

const PRESETS = ["What skills does it ask for?", "Has the pay changed?", "What changed since it was posted?"];
type Msg = { who: "me" | "bot"; text: string };

export function AskBox({ jobId, siteKey }: { jobId: number; siteKey: string }) {
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const { box, reset } = useTurnstile(siteKey, "ask_job");

  async function send(question: string) {
    const text = question.trim();
    if (!text || busy) return;
    const token = new FormData(formRef.current!).get("cf-turnstile-response");
    setMsgs((m) => [...m, { who: "me", text }]);
    setQ("");
    setBusy(true);
    let reply = "Can't answer right now. Please try again later.";
    try {
      const res = await fetch("/check/ask", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ job_id: jobId, q: text, token: typeof token === "string" ? token : "" }),
      });
      const data = (await res.json()) as { answer?: string; error?: string };
      reply = data.answer ?? data.error ?? reply;
    } catch { /* keep the default message */ }
    setMsgs((m) => [...m, { who: "bot", text: reply }]);
    setBusy(false);
    reset(); // a Turnstile token is single-use
  }

  return (
    <form ref={formRef} className="ask-box" onSubmit={(e) => { e.preventDefault(); send(q); }}>
      {msgs.map((m, i) =>
        m.who === "me" ? (
          <div key={i} className="chat-ask"><p className="bubble bubble-me">{m.text}</p></div>
        ) : (
          <div key={i} className="chat-turn">
            <span className="chat-avatar" aria-hidden="true"><Mark size={24} /></span>
            <div className="chat-bubbles"><p className="bubble">{m.text}</p></div>
          </div>
        ),
      )}
      {busy && (
        <div className="chat-turn" role="status" aria-label="Looking at the facts">
          <span className="chat-avatar" aria-hidden="true"><Mark size={24} /></span>
          <div className="chat-bubbles"><p className="bubble typing" aria-hidden="true"><i /><i /><i /></p></div>
        </div>
      )}
      {msgs.length === 0 && (
        <div className="ask-presets">
          {PRESETS.map((p) => <button key={p} type="button" onClick={() => send(p)} disabled={busy}>{p}</button>)}
        </div>
      )}
      <div ref={box} className="turnstile" />
      <div className="ask-row">
        <input value={q} onChange={(e) => setQ(e.target.value)} maxLength={300} placeholder="Ask about this posting…" aria-label="Ask about this posting" />
        <button type="submit" className="btn-ink" disabled={busy || !q.trim()}>Ask</button>
      </div>
      <p className="fine">Answers use only the facts shown on this page and can be wrong.</p>
    </form>
  );
}
