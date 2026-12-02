"use server";
import { revalidatePath } from "next/cache";
import { getSessionUser } from "@/lib/auth";
import { setUsername } from "@/lib/db";

export type RenameState = { status: "idle" | "ok" | "error"; message?: string };

export async function renameUser(_prev: RenameState, form: FormData): Promise<RenameState> {
  const user = await getSessionUser();
  if (!user) return { status: "error", message: "Please log in again." };
  let r;
  try {
    r = await setUsername(user.id, String(form.get("username") ?? ""));
  } catch {
    return { status: "error", message: "Something went wrong. Please try again." };
  }
  if (r.ok) {
    revalidatePath("/account");
    return { status: "ok" };
  }
  switch (r.error) {
    case "invalid": return { status: "error", message: "Use 3–20 letters, numbers or underscores." };
    case "reserved": return { status: "error", message: "That name isn't available. Please pick another." };
    case "company": return { status: "error", message: "That's the name of a company we track. To use it, log in with your work email at that company." };
    case "taken": return { status: "error", message: "That username is taken. Please pick another." };
    case "too_soon": {
      const d = new Date(r.available_at).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });
      return { status: "error", message: `You can change your username once every 30 days. Next change: ${d}.` };
    }
    default: return { status: "error", message: "Please log in again." };
  }
}
