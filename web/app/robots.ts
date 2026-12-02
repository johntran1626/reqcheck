import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

// Cloudflare adds its managed block (AI-training crawlers disallowed, content
// signals) in front of this file; keep this part to the sitemap and a plain allow.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/" },
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
