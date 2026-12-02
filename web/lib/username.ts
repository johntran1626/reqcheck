// Suggested username for the "Choose a username" screen: GitHub login name, or
// (Google) the part of the email before the "@", then the display name, squeezed
// into the allowed alphabet. Only a prefill: the person can change it, and the
// database still checks it (format, reserved names, company names, taken).
// (No imports: node --test loads this file directly. Keep in step with USERNAME_RE.)
const USERNAME_RE = /^[a-z0-9_]{3,20}$/;

type Meta = Record<string, unknown> | undefined;

export function cleanUsername(raw: string): string {
  const s = raw
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "") // é -> e
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, "")
    .slice(0, 20);
  return USERNAME_RE.test(s) ? s : "";
}

const str = (v: unknown) => (typeof v === "string" ? v : "");

export function suggestUsername(provider: unknown, meta: Meta, email: string | undefined | null): string {
  const m = meta ?? {};
  // "bob.smith+jobs@gmail.com" -> "bob.smith" (drop a +tag; the dot is removed by cleanUsername)
  const handle = (email ?? "").split("@")[0]?.split("+")[0] ?? "";
  const candidates =
    provider === "github"
      ? [str(m.user_name), str(m.preferred_username), handle, str(m.name)]
      : [handle, str(m.full_name), str(m.name)]; // Google: email name first, then display name
  for (const c of candidates) {
    const u = cleanUsername(c);
    if (u) return u;
  }
  return "";
}
