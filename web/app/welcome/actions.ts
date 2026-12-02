"use server";
import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { safeNext } from "@/lib/auth-config";
import { setUsername } from "@/lib/db";

export type UsernameState = { error?: string };

const MESSAGES: Record<string, string> = {
  invalid: "Use 3–20 letters, numbers or underscores.",
  reserved: "That name isn't available. Please pick another.",
  company: "That's the name of a company we track. To use it, log in with your work email at that company.",
  taken: "That username is taken. Please pick another.",
  no_user: "Please log in again.",
};

export async function chooseUsername(_prev: UsernameState, form: FormData): Promise<UsernameState> {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  const next = safeNext(String(form.get("next") ?? ""));
  let result;
  try {
    result = await setUsername(user.id, String(form.get("username") ?? ""));
  } catch {
    return { error: "Something went wrong. Please try again." };
  }
  if (result.ok) redirect(next);
  return { error: MESSAGES[result.error] ?? "Something went wrong. Please try again." };
}
