import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Tourist Vehicle Fleet",
  description: "Explore Shri Swami Travels' Innova Crysta, Tempo Travellers, and tourist coaches for group tours, pilgrimages, and events.",
  alternates: { canonical: "/fleet" },
};

export default function FleetLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return children;
}
