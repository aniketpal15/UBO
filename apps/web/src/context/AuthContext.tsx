"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AuthSession,
  getStoredSession,
  setStoredSession,
  uboApi,
} from "@/lib/api";

interface AuthContextValue {
  session: AuthSession | null;
  isLoading: boolean;
  login: (email: string, password: string, totpCode?: string) => Promise<void>;
  logout: () => void;
}

const ROLE_HOME_ROUTES: Record<string, string> = {
  SUPER_ADMIN: "/super-admin",
  PLATFORM_SUPER_ADMIN: "/super-admin",
  TENANT_ADMIN: "/admin",
};

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<AuthSession | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const router = useRouter();

  useEffect(() => {
    const existing = getStoredSession();
    setSession(existing);
    setIsLoading(false);
  }, []);

  const login = useCallback(
    async (email: string, password: string, totpCode = "000000") => {
      const next = await uboApi.login(email, password, totpCode);
      setSession(next);
      router.push(ROLE_HOME_ROUTES[next.role] ?? "/");
    },
    [router]
  );

  const logout = useCallback(() => {
    setStoredSession(null);
    setSession(null);
    router.push("/login");
  }, [router]);

  return (
    <AuthContext.Provider value={{ session, isLoading, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside AuthProvider");
  }
  return ctx;
}
