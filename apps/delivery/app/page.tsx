"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";

// Entry point: send signed-in delivery partners to their dashboard, everyone else to login.
export default function Home() {
  const router = useRouter();
  useEffect(() => {
    api<{ user: { role: string } }>("/api/auth/me")
      .then((r) => router.replace(r.user.role === "DELIVERY" ? "/dashboard" : "/login?denied=1"))
      // denied=1 shows a hint; signing in with a partner account replaces the session
      .catch(() => router.replace("/login"));
  }, [router]);
  return <main className="flex flex-1 items-center justify-center text-muted">Loading…</main>;
}
