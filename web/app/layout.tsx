import type { Metadata, Viewport } from "next";
import { Manrope } from "next/font/google";
import Link from "next/link";
import Script from "next/script";
import { CORRECTIONS_EMAIL, SITE_DESCRIPTION, SITE_TITLE, SITE_URL } from "@/lib/site";
import { shareMeta } from "@/lib/share";
import { Logo } from "./logo";
import { MainNav } from "./main-nav";
import { AuthNav } from "./auth-nav";
import { ThemeToggle } from "./theme-toggle";
import { AUTH_ENABLED } from "@/lib/auth-config";
import { BILLING_ENABLED } from "@/lib/billing-config";
import "./globals.css";

// Self-hosted at build time (no request to Google from visitors' browsers).
const manrope = Manrope({ subsets: ["latin"], variable: "--font-manrope", display: "swap" });

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: SITE_TITLE, template: "%s · ReqCheck" },
  description: SITE_DESCRIPTION,
  ...shareMeta(SITE_TITLE, SITE_DESCRIPTION, "/"),
};

export const viewport: Viewport = { themeColor: "#FFFDF6" };

const CORRECTION = `mailto:${CORRECTIONS_EMAIL}?subject=${encodeURIComponent("Correction")}`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={manrope.variable} suppressHydrationWarning>
      <head>
        {/* Applies the saved theme before first paint (no flash). Stored in localStorage only, no cookie. */}
        <Script id="theme-init" strategy="beforeInteractive" dangerouslySetInnerHTML={{ __html: `try{if(localStorage.getItem("theme")==="dark")document.documentElement.dataset.theme="dark"}catch(e){}` }} />
      </head>
      <body>
        <a href="#main" className="skip">Skip to content</a>
        <header className="site-header">
          <div className="wrap header-row">
            <Link href="/" className="brand" aria-label="ReqCheck home"><Logo /></Link>
            <MainNav />
            <div className="header-right">
              <ThemeToggle />
              {AUTH_ENABLED && <AuthNav />}
            </div>
          </div>
        </header>
        <main id="main" className="wrap">{children}</main>
        <footer className="site-footer">
          <div className="wrap footer-row">
            <div className="footer-brand">
              <Logo size={24} />
              <p>Facts, not verdicts. Source: each company&apos;s public job board, checked daily.</p>
            </div>
            {/* Header links (Jobs, Companies, State of Hiring, Pricing) are not repeated here. */}
            <nav aria-label="Footer" className="footer-cols">
              <div className="footer-col">
                <p className="footer-head">ReqCheck</p>
                <Link href="/about">About</Link>
                <Link href="/roadmap">Roadmap</Link>
                <Link href="/data">Data</Link>
                {BILLING_ENABLED && <Link href="/docs/api">API docs</Link>}
              </div>
              <div className="footer-col">
                <p className="footer-head">Help and legal</p>
                <a href={CORRECTION}>Report a correction</a>
                <Link href="/privacy">Privacy</Link>
                <Link href="/terms">Terms</Link>
              </div>
            </nav>
          </div>
        </footer>
      </body>
    </html>
  );
}
