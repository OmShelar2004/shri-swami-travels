import type { Metadata } from "next";
import { metaMessages } from "@/i18n/messages/meta";
import { getMessages } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const m = await getMessages(metaMessages);
  return { title: m.aboutTitle, description: m.aboutDescription, alternates: { canonical: "/about" } };
}

export default function AboutLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return children;
}
