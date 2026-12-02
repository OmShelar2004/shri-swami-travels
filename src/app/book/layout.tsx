import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Book online",
  description: "Choose a departure, add travellers and see the price for your Shri Swami Travels tour.",
  robots: { index: false, follow: false },
};

export default function BookLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return children;
}
