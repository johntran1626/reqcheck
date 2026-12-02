"use client";
import { useActionState, useState } from "react";
import { renameUser, type RenameState } from "./actions";

export function UsernameEdit({ username }: { username: string }) {
  const [editing, setEditing] = useState(false);
  const [state, action, pending] = useActionState<RenameState, FormData>(async (prev, form) => {
    const r = await renameUser(prev, form);
    if (r.status === "ok") setEditing(false);
    return r;
  }, { status: "idle" });

  if (!editing) {
    return (
      <>
        <div className="account-row">
          <dd>@{username}</dd>
          <button type="button" className="icon-btn" onClick={() => setEditing(true)} aria-label="Edit username" title="Edit username">
            <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
              <path d="m14.5 5.5 3 3" />
            </svg>
          </button>
        </div>
        {state.status === "ok" && <p className="fine" role="status">Username updated.</p>}
      </>
    );
  }
  return (
    <form action={action} className="account-edit">
      <div className="edit-row">
        <input name="username" defaultValue={username} required minLength={3} maxLength={20}
          pattern="[A-Za-z0-9_]{3,20}" autoComplete="off" autoCapitalize="none" spellCheck={false} autoFocus />
        <button type="submit" className="btn-ink" disabled={pending}>{pending ? "Saving…" : "Save"}</button>
        <button type="button" className="link-btn" onClick={() => setEditing(false)}>Cancel</button>
      </div>
      <p className="fine">3–20 characters: letters, numbers, underscore. You can change it once every 30 days.</p>
      {state.status === "error" && <p className="notice" role="alert">{state.message}</p>}
    </form>
  );
}
