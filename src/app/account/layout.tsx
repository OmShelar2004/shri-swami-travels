import type { Metadata } from "next";
import { accountMessages } from "@/i18n/messages/account";
import { getMessages } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const m = (await getMessages(accountMessages)).bookings;
  return { title: m.metaTitle, description: m.metaDescription, robots: { index: false, follow: false } };
}

export default function AccountLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return children;
}
