import type { Metadata } from "next";
import Link from "next/link";
import { requireAdminPage } from "@/features/admin/admin-session";
import { AdminSignOut } from "@/components/admin/admin-sign-out";

export const metadata: Metadata = {
  title: { default: "Admin", template: "%s | Admin | Shri Swami Travels" },
  robots: { index: false, follow: false },
};

/** Every page under /admin is checked on the server: signed in, active admin. */
export default async function AdminLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const session = await requireAdminPage("/admin");
  return (
    <div className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200 bg-blue-950 text-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-5 py-3">
          <div className="flex flex-wrap items-center gap-5">
            <Link href="/admin" className="font-bold tracking-wide">SST Admin</Link>
            <nav aria-label="Admin" className="flex flex-wrap gap-4 text-sm">
              <Link href="/admin" className="hover:underline">Overview</Link>
              <Link href="/admin/bookings" className="hover:underline">Bookings</Link>
              <Link href="/admin/departures" className="hover:underline">Departures</Link>
              <Link href="/admin/enquiries" className="hover:underline">Enquiries</Link>
              <Link href="/admin/cancellations" className="hover:underline">Cancellations &amp; refunds</Link>
              <Link href="/admin/policies" className="hover:underline">Policies</Link>
              <Link href="/admin/content" className="hover:underline">Website content</Link>
            </nav>
          </div>
          <div className="flex items-center gap-3 text-xs">
            <span className="rounded-full bg-white/15 px-3 py-1 font-semibold">
              {session.role === "OWNER" ? "Owner" : "Staff"}{session.email ? ` · ${session.email}` : ""}
            </span>
            <Link href="/" className="hover:underline">Website</Link>
            <AdminSignOut />
          </div>
        </div>
      </header>
      <main data-no-reveal className="mx-auto max-w-6xl px-5 py-8">{children}</main>
    </div>
  );
}
