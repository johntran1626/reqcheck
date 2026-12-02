// `npm run dev`: load the local DB URL from .dev-db.env, then start next dev.
// The URL must NOT live in a .env* file: OpenNext copies those into the
// deployed Worker bundle (password included) and the Worker would then skip
// Hyperdrive. See README.
import { spawn } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";

if (existsSync(".dev-db.env")) process.loadEnvFile(".dev-db.env");

// Job chat ("Ask about this posting") only shows when a model key is set. Copy
// just those two from the repo-root .env into this process (never into a file
// under web/, where OpenNext would bundle it into the Worker).
if (existsSync("../.env")) {
  for (const line of readFileSync("../.env", "utf8").split("\n")) {
    const m = line.match(/^\s*(GEMINI_API_KEY|OPENAI_API_KEY)\s*=\s*(.*?)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^(['"])(.*)\1$/, "$2");
  }
}
// Accounts: the flag is set here for dev (deploy/preview/upload set it in package.json). SUPABASE_URL and the
// *publishable* key (Supabase → Settings → API Keys; public by design) come from
// the repo-root .env; the service-role key is never copied.
process.env.NEXT_PUBLIC_AUTH_ENABLED = "1";
if (existsSync("../.env")) {
  for (const line of readFileSync("../.env", "utf8").split("\n")) {
    const m = line.match(/^\s*(SUPABASE_URL|SUPABASE_PUBLISHABLE_KEY)\s*=\s*(.*?)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^(['"])(.*)\1$/, "$2");
  }
}
// Email login: Supabase checks the Turnstile token with the REAL widget's secret,
// so dev needs the real (public) site key; the widget allows localhost. Only the
// email form uses it (the waitlist and request buttons keep the test keys).
const wr = readFileSync("wrangler.jsonc", "utf8").match(/"TURNSTILE_SITE_KEY":\s*"([^"]+)"/);
if (wr && !process.env.LOGIN_TURNSTILE_SITE_KEY) process.env.LOGIN_TURNSTILE_SITE_KEY = wr[1];
const child = spawn("next", ["dev", ...process.argv.slice(2)], { stdio: "inherit", shell: true });
child.on("exit", (code) => process.exit(code ?? 0));
