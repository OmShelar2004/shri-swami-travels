import type { Metadata } from "next";
import { packagesMessages } from "@/i18n/messages/packages";
import { getMessages } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const m = await getMessages(packagesMessages);
  return { title: m.metaTitle, description: m.metaDescription, alternates: { canonical: "/packages" } };
}

export default function PackagesLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return children;
}
