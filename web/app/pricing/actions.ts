"use server";
// Waitlist signup on /pricing. Turnstile + a honeypot field keep bots out; the
// reply is the same for new and repeat emails (doesn't reveal who signed up).
import { headers } from "next/headers";
import { joinWaitlist } from "@/lib/db";
import { verifyTurnstile } from "@/lib/turnstile";
import { parseWaitlist } from "@/lib/waitlist";

export type WaitlistState = { status: "idle" | "ok" | "error"; message?: string };

const THANKS =
  "You're on the list as a founding member, with 2 months free and the founding price for your first year. We'll email you before paid plans launch.";

export async function joinWaitlistAction(_prev: WaitlistState, form: FormData): Promise<WaitlistState> {
  // Honeypot: hidden from people, filled in by naive bots. Pretend it worked.
  if (String(form.get("website") ?? "") !== "") return { status: "ok", message: THANKS };

  const parsed = parseWaitlist(form);
  if (!parsed.ok) return { status: "error", message: parsed.error };

  const ip = (await headers()).get("cf-connecting-ip");
  if (!(await verifyTurnstile(String(form.get("cf-turnstile-response") ?? ""), ip))) {
    return { status: "error", message: "The bot check didn't pass. Please try again." };
  }
  try {
    await joinWaitlist(parsed.value);
    return { status: "ok", message: THANKS };
  } catch {
    return { status: "error", message: "Something went wrong. Please try again later." };
  }
}
