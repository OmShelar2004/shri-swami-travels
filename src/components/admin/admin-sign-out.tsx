"use client";

import { useRouter } from "next/navigation";

export function AdminSignOut() {
  const router = useRouter();
  async function signOut() {
    await fetch("/api/auth/sign-out", { method: "POST" }).catch(() => undefined);
    router.push("/login");
    router.refresh();
  }
  return <button type="button" onClick={signOut} className="hover:underline">Sign out</button>;
}
