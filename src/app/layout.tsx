import type { Metadata } from "next";
import { headers } from "next/headers";
import "./globals.css";
import { siteConfig } from "@/config/site";

export async function generateMetadata(): Promise<Metadata> {
  const m = await getMessages(metaMessages);
  return {
    metadataBase: new URL(siteConfig.siteUrl),
    applicationName: siteConfig.name,
    title: { default: m.siteTitle, template: m.siteTemplate },
    description: m.siteDescription,
    alternates: { canonical: "/" },
    openGraph: {
      type: "website",
      siteName: siteConfig.name,
      title: m.siteTitle,
      description: m.siteDescription,
      images: [{ url: "/western-ghats-hero.png", width: 1536, height: 1024, alt: m.heroImageAlt }],
    },
    twitter: {
      card: "summary_large_image",
      title: m.siteTitle,
      description: m.siteDescription,
      images: ["/western-ghats-hero.png"],
    },
  };
}

import { LanguageProvider } from "@/context/language-context";
import { VisualEnhancements } from "@/components/visual-enhancements";
import { metaMessages } from "@/i18n/messages/meta";
import { getLanguage, getMessages, getSiteEdits } from "@/i18n/server";

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  // Reading the request headers renders every page per request, so Next.js adds the CSP
  // nonce from src/proxy.ts to its scripts. Pre-built pages carry no nonce and the browser
  // would block all of their JavaScript.
  await headers();
  const [language, edits] = await Promise.all([getLanguage(), getSiteEdits()]);
  return (
    <html lang={language} className="h-full">
      <body className="min-h-full flex flex-col">
        <LanguageProvider initialLanguage={language} edits={edits}><VisualEnhancements />{children}</LanguageProvider>
      </body>
    </html>
  );
}

