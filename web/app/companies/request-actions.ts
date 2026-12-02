"use server";
// "Request a company" popup on /companies. Open to everyone (no login). A Turnstile
// check runs first; the request is emailed to requests@getreqcheck.com and NOT stored,
// and nothing about the sender is kept or sent.
import { headers } from "next/headers";
import { verifyTurnstile } from "@/lib/turnstile";
import { sendEmail } from "@/lib/email";
import { cleanRequest, requestEmail } from "@/lib/request-email";

export type CompanyRequestState = { status: "idle" | "ok" | "error"; message?: string };

const TO = "requests@getreqcheck.com";

export async function requestCompanyByName(_prev: CompanyRequestState, form: FormData): Promise<CompanyRequestState> {
  const r = cleanRequest(form.get("company"), form.get("details"));
  if (!r) return { status: "error", message: "Please enter the company name." };
  const ip = (await headers()).get("cf-connecting-ip");
  if (!(await verifyTurnstile(String(form.get("cf-turnstile-response") ?? ""), ip))) {
    return { status: "error", message: "The bot check didn't pass. Please try again." };
  }
  try {
    await sendEmail(TO, requestEmail(r));
    return { status: "ok", message: "Thanks, we got it. We review requests by hand and add companies whose public job board we can read." };
  } catch {
    return { status: "error", message: "Something went wrong. Please try again later." };
  }
}
