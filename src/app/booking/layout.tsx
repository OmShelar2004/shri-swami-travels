import type { Metadata } from "next";
import { metaMessages } from "@/i18n/messages/meta";
import { getMessages } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const m = await getMessages(metaMessages);
  return { title: m.bookingTitle, description: m.bookingDescription, alternates: { canonical: "/booking" } };
}

export default function BookingLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return children;
}
