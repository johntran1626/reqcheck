"use client";
import { useActionState } from "react";
import { chooseUsername, type UsernameState } from "./actions";

export function UsernameForm({ next, suggestion }: { next: string; suggestion: string }) {
  const [state, action, pending] = useActionState<UsernameState, FormData>(chooseUsername, {});
  return (
    <form action={action} className="auth-form">
      <input type="hidden" name="next" value={next} />
      <label>
        <span>Username</span>
        <input name="username" defaultValue={suggestion} required minLength={3} maxLength={20} pattern="[A-Za-z0-9_]{3,20}"
          autoComplete="username" autoCapitalize="none" spellCheck={false} autoFocus />
      </label>
      <p className="fine">3–20 characters: letters, numbers, underscore. Not case-sensitive.</p>
      {state.error ? <p className="notice" role="alert">{state.error}</p> : null}
      <button type="submit" className="btn-ink auth-submit" disabled={pending}>{pending ? "Saving…" : "Create account"}</button>
    </form>
  );
}
