import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "My bookings",
  description: "Your Shri Swami Travels bookings.",
  robots: { index: false, follow: false },
};

export default function AccountLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return children;
}
