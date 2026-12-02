"use server";
// "Request this company" form on /check. Only provider + board token are
// stored (web.request_tracking); requests are reviewed by hand, nothing auto-seeds.
import { headers } from "next/headers";
import { requestTracking } from "@/lib/db";
import { PROVIDERS, TOKEN_RE, type Provider } from "@/lib/check-url";
import { verifyTurnstile } from "@/lib/turnstile";

export type RequestState = { status: "idle" | "ok" | "error"; message?: string };

export async function requestCompany(_prev: RequestState, form: FormData): Promise<RequestState> {
  const provider = String(form.get("provider") ?? "");
  const token = String(form.get("token") ?? "");
  if (!(PROVIDERS as readonly string[]).includes(provider) || !TOKEN_RE.test(token)) {
    return { status: "error", message: "That board can't be requested." };
  }
  const ip = (await headers()).get("cf-connecting-ip");
  if (!(await verifyTurnstile(String(form.get("cf-turnstile-response") ?? ""), ip))) {
    return { status: "error", message: "The bot check didn't pass. Please try again." };
  }
  try {
    const r = await requestTracking(provider as Provider, token);
    return {
      status: "ok",
      message: r.already_tracked
        ? "We already track this board. Its postings show up after the next daily update."
        : "Thanks, request noted. We review requests by hand and add boards that belong to the company they name.",
    };
  } catch {
    return { status: "error", message: "Something went wrong. Please try again later." };
  }
}
