import type { Metadata } from "next";
import "./globals.css";
import { siteConfig } from "@/config/site";

export const metadata: Metadata = {
  metadataBase: new URL(siteConfig.siteUrl),
  applicationName: siteConfig.name,
  title: {
    default: "Shri Swami Travels | Tours, Pilgrimages & Vehicle Rentals",
    template: "%s | Shri Swami Travels",
  },
  description: "Domestic tour packages, pilgrimages, sightseeing, and vehicle rentals planned for comfortable travel across India.",
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    siteName: siteConfig.name,
    title: "Shri Swami Travels | Tours, Pilgrimages & Vehicle Rentals",
    description: "Domestic tour packages, pilgrimages, sightseeing, and vehicle rentals planned for comfortable travel across India.",
    images: [{ url: "/western-ghats-hero.png", width: 1536, height: 1024, alt: "Scenic Western Ghats landscape" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Shri Swami Travels | Tours, Pilgrimages & Vehicle Rentals",
    description: "Domestic tour packages, pilgrimages, sightseeing, and vehicle rentals planned for comfortable travel across India.",
    images: ["/western-ghats-hero.png"],
  },
};

import { LanguageProvider } from "@/context/language-context";
import { VisualEnhancements } from "@/components/visual-enhancements";

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className="h-full">
      <body className="min-h-full flex flex-col">
        <LanguageProvider><VisualEnhancements />{children}</LanguageProvider>
      </body>
    </html>
  );
}

