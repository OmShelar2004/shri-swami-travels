import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Tour Packages",
  description: "Explore domestic tour packages, pilgrimage journeys, hill stations, beaches, and sightseeing with Shri Swami Travels.",
  alternates: { canonical: "/packages" },
};

export default function PackagesLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return children;
}
