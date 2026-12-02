import type { NextConfig } from "next";

// cacheComponents is off: OpenNext for Cloudflare does not fully support it yet
// (build warning, see opennextjs-cloudflare PR 1318). Pages read the DB at
// request time via connection() in lib/db.ts.
const nextConfig: NextConfig = {};

export default nextConfig;

import("@opennextjs/cloudflare").then((m) => m.initOpenNextCloudflareForDev());
