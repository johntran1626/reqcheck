// Runs before `npm run deploy`. Refuses to deploy unless the web/ folder is committed and
// HEAD is exactly origin/main. Why: the monthly Action deploys origin/main; a deploy of
// anything else would be silently overwritten by it (or would overwrite its new logos).
// Override once on purpose with:  ALLOW_UNCOMMITTED_DEPLOY=1 npm run deploy
import { execSync } from "node:child_process";

const run = (cmd) => execSync(cmd, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
const problems = [];

try {
  const dirty = run("git status --porcelain -- .");
  if (dirty) problems.push(`uncommitted changes in web/:\n${dirty.split("\n").map((l) => "    " + l).join("\n")}`);
  try {
    run("git fetch -q origin main");
    const head = run("git rev-parse HEAD");
    const remote = run("git rev-parse origin/main");
    if (head !== remote) {
      const ahead = run("git rev-list --count origin/main..HEAD");
      const behind = run("git rev-list --count HEAD..origin/main");
      problems.push(`HEAD is not origin/main (${ahead} commit(s) ahead, ${behind} behind): push or pull first`);
    }
  } catch (e) {
    problems.push(`could not compare with origin/main (${String(e.message).split("\n")[0]})`);
  }
} catch (e) {
  problems.push(`git check failed: ${String(e.message).split("\n")[0]}`);
}

if (problems.length === 0) process.exit(0);
console.error("\nDeploy blocked:\n- " + problems.join("\n- "));
if (process.env.ALLOW_UNCOMMITTED_DEPLOY === "1") {
  console.error("\nALLOW_UNCOMMITTED_DEPLOY=1 set: continuing anyway. The next automatic deploy will replace this version with origin/main.\n");
  process.exit(0);
}
console.error("\nCommit and push first, or override once with ALLOW_UNCOMMITTED_DEPLOY=1 npm run deploy\n");
process.exit(1);
