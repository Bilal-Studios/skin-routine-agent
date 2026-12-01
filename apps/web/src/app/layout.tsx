import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { themeScript, tokenCss } from "../lib/tokens.ts";
import { theme } from "../theme.ts";
import { display, mono, sans } from "./fonts.ts";
import "./globals.css";

const { identity } = theme;
const origin = new URL(identity.canonicalUrl).origin;

export const metadata: Metadata = {
  metadataBase: new URL(origin),
  title: `${identity.name} · ${identity.title}`,
  description: identity.description,
  alternates: { canonical: identity.canonicalUrl },
  openGraph: {
    type: "website",
    url: identity.canonicalUrl,
    siteName: identity.name,
    title: identity.title,
    description: identity.description,
    images: [
      {
        url: `${origin}${identity.ogImagePath}`,
        width: 1200,
        height: 630,
        alt: identity.ogAlt,
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: identity.title,
    description: identity.description,
    images: [{ url: `${origin}${identity.ogImagePath}`, alt: identity.ogAlt }],
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: dark)", color: theme.color.dark.page },
    { media: "(prefers-color-scheme: light)", color: theme.color.light.page },
  ],
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html
      lang="en"
      className={`${display.variable} ${sans.variable} ${mono.variable}`}
      suppressHydrationWarning
    >
      <head>
        <link
          rel="alternate"
          type="text/markdown"
          href={theme.links.llmsTxt}
          title="AI Agent Docs"
        />
        {/* biome-ignore lint/security/noDangerouslySetInnerHtml: static theme script and tokens built from theme.ts, no user input */}
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
        {/* biome-ignore lint/security/noDangerouslySetInnerHtml: static CSS tokens built from theme.ts */}
        <style dangerouslySetInnerHTML={{ __html: tokenCss() }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
