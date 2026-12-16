"use client";

import React, { useState } from "react";
import { useTheme } from "next-themes";
import { Lock, Moon, ShieldCheck, Sun } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { ApiError } from "@/lib/api";

const DEV_PERSONAS = [
  { label: "Tenant Admin", email: "admin@alpha.local", role: "TENANT_ADMIN" },
  { label: "MLRO", email: "mlro@alpha.local", role: "MLRO" },
  { label: "Analyst", email: "analyst@alpha.local", role: "COMPLIANCE_ANALYST" },
  { label: "Auditor", email: "auditor@alpha.local", role: "AUDITOR" },
  { label: "Super Admin", email: "superadmin@ubo.local", role: "PLATFORM_SUPER_ADMIN" },
];

export default function LoginPage() {
  const { login } = useAuth();
  const { resolvedTheme, setTheme } = useTheme();
  const [email, setEmail] = useState("admin@alpha.local");
  const [password, setPassword] = useState("UboDevPass!2026");
  const [totpCode, setTotpCode] = useState("000000");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await login(email.trim(), password, totpCode.trim() || "000000");
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.code ? `${err.code}: ${err.message}` : err.message);
      } else {
        setError("Unable to reach UBO API at localhost:8000");
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[var(--ubo-surface)] px-4 py-12">
      <button
        type="button"
        aria-label="Toggle color theme"
        onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
        className="fixed right-5 top-5 flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--ubo-outline)] bg-[var(--ubo-surface-container)] text-[var(--ubo-on-surface-variant)]"
      >
        {resolvedTheme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
      </button>

      <div className="w-full max-w-md rounded-xl border border-[var(--ubo-outline)] bg-[var(--ubo-surface-container)] p-7 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[var(--ubo-primary)] text-[var(--ubo-on-primary)]">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg font-semibold tracking-tight">UBO Registry</h1>
            <p className="text-xs text-[var(--ubo-on-surface-variant)]">
              Multi-tenant beneficial ownership & shell unmasking
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label
              htmlFor="email"
              className="block text-xs font-medium text-[var(--ubo-on-surface-variant)]"
            >
              Work email
            </label>
            <input
              id="email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-[var(--ubo-outline)] bg-[var(--ubo-surface)] px-3 py-2 text-sm outline-none focus:border-[var(--ubo-primary)]"
              placeholder="analyst@alpha.local"
            />
          </div>

          <div>
            <label
              htmlFor="password"
              className="block text-xs font-medium text-[var(--ubo-on-surface-variant)]"
            >
              Password
            </label>
            <input
              id="password"
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-[var(--ubo-outline)] bg-[var(--ubo-surface)] px-3 py-2 text-sm outline-none focus:border-[var(--ubo-primary)]"
            />
          </div>

          <div>
            <label
              htmlFor="totp"
              className="block text-xs font-medium text-[var(--ubo-on-surface-variant)]"
            >
              MFA TOTP code (if enabled)
            </label>
            <input
              id="totp"
              type="text"
              value={totpCode}
              onChange={(e) => setTotpCode(e.target.value)}
              className="font-mono-tabular mt-1.5 w-full rounded-lg border border-[var(--ubo-outline)] bg-[var(--ubo-surface)] px-3 py-2 text-sm outline-none focus:border-[var(--ubo-primary)]"
            />
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-700 dark:text-red-300"
            >
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-[var(--ubo-primary)] px-4 py-2.5 text-sm font-medium text-[var(--ubo-on-primary)] transition-opacity hover:opacity-95 disabled:opacity-60"
          >
            <Lock className="h-4 w-4" />
            {submitting ? "Signing in…" : "Sign in to workspace"}
          </button>
        </form>

        <div className="mt-6 border-t border-[var(--ubo-outline)] pt-4">
          <div className="text-xs font-medium text-[var(--ubo-on-surface-variant)]">
            Seeded development personas
          </div>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {DEV_PERSONAS.map((p) => (
              <button
                key={p.email}
                type="button"
                onClick={() => {
                  setEmail(p.email);
                  setPassword("UboDevPass!2026");
                }}
                className="rounded-md border border-[var(--ubo-outline)] bg-[var(--ubo-surface-container-low)] px-2.5 py-1 text-xs font-medium text-[var(--ubo-on-surface)] hover:border-[var(--ubo-primary)]"
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
