import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Plan Your Trip",
  description: "Send Shri Swami Travels your destination, preferred dates, and traveller count for a custom itinerary or vehicle quotation.",
  alternates: { canonical: "/booking" },
};

export default function BookingLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return children;
}
