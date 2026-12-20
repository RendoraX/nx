// apps/web/hooks/useLogin.ts
import { useState } from "react";
import { AuthService } from "../services/auth.service";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { useAuthContext } from "../providers/AuthProviders";
import api from "@/lib/axios";

// Each role has its own app. Admins and delivery partners are sent to theirs after login.
const ADMIN_URL = process.env.NEXT_PUBLIC_ADMIN_URL ?? "http://localhost:3001";
const DELIVERY_URL = process.env.NEXT_PUBLIC_DELIVERY_URL ?? "http://localhost:3002";

export function useLogin() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const router = useRouter();
  const { refreshSession } = useAuthContext();

  const login = async (
    credentials: Record<string, any>,
    redirectTo: string
  ) => {
    try {
      setLoading(true);
      setError(null);

      const data = await AuthService.login(credentials);

      if (!data.success) {
        throw new Error(data.message || "Login failed");
      }

      // 1. Role-based destination (the API decides the role; nothing is trusted from the client).
      const me = (await api.get("/api/auth/session")).data?.user;
      if (me?.role === "ADMIN" || me?.role === "SUPER_ADMIN") {
        toast("Admin account — opening the admin dashboard.");
        window.location.href = ADMIN_URL;
        return;
      }
      if (me?.role === "DELIVERY") {
        toast("Delivery partner account — opening the delivery app.");
        window.location.href = DELIVERY_URL;
        return;
      }

      // 2. Refresh global user context state
      await refreshSession();

      // 2. Prevent redirect loops if target is /login
      const target = redirectTo === "/login" ? "/account" : redirectTo;
      const safeRedirect =
        target && target.startsWith("/")
          ? target
          : "/account";

      router.replace(safeRedirect);

    } catch (err: any) {
      toast(err.message || "Check your credentials and try again.");
      setError(
        err?.message || "Check your credentials and try again."
      );
    } finally {
      setLoading(false);
    }
  };

  return {
    login,
    loading,
    error,
  };
}