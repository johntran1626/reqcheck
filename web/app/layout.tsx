import type { Metadata, Viewport } from "next";
import { Manrope } from "next/font/google";
import Link from "next/link";
import { SITE_DESCRIPTION, SITE_TITLE, SITE_URL } from "@/lib/site";
import { shareMeta } from "@/lib/share";
import { Logo } from "./logo";
import { SearchBar } from "./search-bar";
import { AuthNav } from "./auth-nav";
import { AUTH_ENABLED } from "@/lib/auth-config";
import "./globals.css";

// Self-hosted at build time (no request to Google from visitors' browsers).
const manrope = Manrope({ subsets: ["latin"], variable: "--font-manrope", display: "swap" });

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: SITE_TITLE, template: "%s · ReqCheck" },
  description: SITE_DESCRIPTION,
  ...shareMeta(SITE_TITLE, SITE_DESCRIPTION, "/"),
};

export const viewport: Viewport = { themeColor: "#FFD93D" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={manrope.variable}>
      <body>
        <a href="#main" className="skip">Skip to content</a>
        <header className="site-header">
          <div className="wrap">
            <Link href="/" className="brand" aria-label="ReqCheck home"><Logo /></Link>
            {/* Phones: the waitlist button sits on the logo row (the one in <nav> is hidden). */}
            {!AUTH_ENABLED && <Link href="/pricing#waitlist" className="nav-cta header-cta">Join the waitlist</Link>}
            <div className="header-search"><SearchBar size="mini" /></div>
            <nav aria-label="Main">
              <Link href="/companies">Companies</Link>
              <Link href="/jobs">Jobs</Link>
              <Link href="/state-of-hiring">State of Hiring</Link>
              <Link href="/pricing">Pricing</Link>
              {!AUTH_ENABLED && <Link href="/pricing#waitlist" className="nav-cta">Join the waitlist</Link>}
            </nav>
            {/* Local only for now: Log in / Sign up replace the waitlist button. */}
            {AUTH_ENABLED && <AuthNav />}
          </div>
        </header>
        <main id="main" className="wrap">{children}</main>
        <footer className="site-footer">
          <div className="wrap">
            <Logo size={22} />
            <p>Data from each company&apos;s public job board, checked daily. Facts, not verdicts.</p>
            <nav aria-label="Legal" className="footer-links">
              <Link href="/privacy">Privacy</Link>
              <Link href="/terms">Terms</Link>
            </nav>
          </div>
        </footer>
      </body>
    </html>
  );
}
