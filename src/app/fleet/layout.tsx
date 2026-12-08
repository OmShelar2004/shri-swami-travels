import type { Metadata } from "next";
import { fleetMessages } from "@/i18n/messages/fleet";
import { getMessages } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const m = await getMessages(fleetMessages);
  return { title: m.metaTitle, description: m.metaDescription, alternates: { canonical: "/fleet" } };
}

export default function FleetLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return children;
}
