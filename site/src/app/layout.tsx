import "./globals.css";
import type { Metadata, Viewport } from "next";
import { Providers } from "@/theme/Providers";
import { SiteHeader } from "@/components/SiteHeader";
import { DESCRIPTION, REPO_URL, SITE_NAME, SITE_URL, SUPPORT_URL, TAGLINE } from "@/lib/site";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: `${SITE_NAME}: ${TAGLINE}`, template: `%s · ${SITE_NAME}` },
  description: DESCRIPTION,
  openGraph: {
    siteName: SITE_NAME,
    type: "website",
    images: [{ url: "/media/og.png", width: 1200, height: 630, alt: "Strategy Lab: learn markets, test ideas" }],
  },
  twitter: { card: "summary_large_image" },
  alternates: { canonical: "./" },
  icons: { icon: "/icon.svg", apple: "/icon.svg" },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f5f5f7" },
    { media: "(prefers-color-scheme: dark)", color: "#000000" },
  ],
};

const FOOT: { title: string; items: { href: string; label: string; ext?: boolean }[] }[] = [
  {
    title: "Get started",
    items: [
      { href: "/docs/introduction/", label: "What you need" },
      { href: "/docs/quick-start/", label: "Quick start" },
      { href: "/docs/setup-wizard/", label: "The setup wizard" },
      { href: "/docs/troubleshooting/", label: "Troubleshooting" },
    ],
  },
  {
    title: "Install the stack",
    items: [
      { href: "/docs/mongodb/", label: "MongoDB" },
      { href: "/docs/github-sign-in/", label: "GitHub sign-in" },
      { href: "/docs/ollama/", label: "Local AI (Ollama)" },
      { href: "/docs/desktop-app/", label: "Desktop app" },
    ],
  },
  {
    title: "Project",
    items: [
      { href: REPO_URL, label: "Source on GitHub", ext: true },
      { href: `${REPO_URL}/issues`, label: "Report a problem", ext: true },
      { href: SUPPORT_URL, label: "Support the project", ext: true },
      { href: "/docs/data-sources/", label: "Where the data comes from" },
      { href: "https://govtrades.mlynn.dev", label: "GovTrades, its sister site", ext: true },
    ],
  },
];

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body>
        <Providers>
          <a className="skip" href="#main">
            Skip to content
          </a>
          <SiteHeader />
          <main id="main">{children}</main>
          <footer className="sl-foot">
            <div className="sl-foot-inner">
              <div className="sl-foot-cols">
                {FOOT.map((c) => (
                  <nav key={c.title} aria-label={c.title}>
                    <h2>{c.title}</h2>
                    <ul>
                      {c.items.map((n) => (
                        <li key={n.href}>
                          <a
                            href={n.href}
                            {...(n.ext ? { target: "_blank", rel: "noopener" } : {})}
                          >
                            {n.label}
                          </a>
                        </li>
                      ))}
                    </ul>
                  </nav>
                ))}
              </div>
              <p className="sl-foot-fine">
                Strategy Lab is for learning and testing ideas. It reports what rules would have
                done in the past; it doesn&apos;t give financial advice, and it never places real
                trades. Past results don&apos;t promise future ones. Screenshots use made-up demo
                data. Made by Michael Lynn.
              </p>
            </div>
          </footer>
        </Providers>
      </body>
    </html>
  );
}
