"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useTheme } from "next-themes";
import { Lock, Moon, ShieldCheck, Sun } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { ApiError } from "@/lib/api";
import { PLATFORM_NAME } from "@/lib/branding";

export default function LoginPage() {
  const { login } = useAuth();
  const { resolvedTheme, setTheme } = useTheme();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [totpCode, setTotpCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await login(email.trim(), password, totpCode.trim());
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.code ? `${err.code}: ${err.message}` : err.message);
      } else {
        setError("Unable to reach the UBOTRAX API at localhost:8000");
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="relative isolate flex min-h-screen flex-col items-center justify-center bg-[var(--ubo-surface)] px-4 py-12">
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0 overflow-hidden dark:hidden">
        <div className="absolute -left-20 top-[12%] h-[300px] w-[300px] rounded-full bg-[#818CF8]/[0.16] blur-[105px]" />
        <div className="absolute right-[6%] bottom-[12%] h-[280px] w-[280px] rounded-full bg-[#C084FC]/[0.13] blur-[105px]" />
      </div>

      <button
        type="button"
        aria-label="Toggle color theme"
        onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
        className="fixed right-5 top-5 z-10 flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--ubo-outline)] bg-[var(--ubo-surface-container)] text-[var(--ubo-on-surface-variant)]"
      >
        {resolvedTheme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
      </button>

      <div className="relative z-10 w-full max-w-md rounded-xl border border-[var(--ubo-outline)] bg-[var(--ubo-surface-container)] p-7 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[var(--ubo-primary)] text-[var(--ubo-on-primary)]">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg font-semibold tracking-tight">{PLATFORM_NAME}</h1>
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
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-[var(--ubo-outline)] bg-[var(--ubo-surface)] px-3 py-2 text-sm outline-none focus:border-[var(--ubo-primary)]"
              placeholder="name@company.com"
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
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter your password"
              className="mt-1.5 w-full rounded-lg border border-[var(--ubo-outline)] bg-[var(--ubo-surface)] px-3 py-2 text-sm outline-none focus:border-[var(--ubo-primary)]"
            />
          </div>

          <div>
            <label
              htmlFor="totp"
              className="block text-xs font-medium text-[var(--ubo-on-surface-variant)]"
            >
              Authenticator code (only if MFA is enabled)
            </label>
            <input
              id="totp"
              type="text"
              inputMode="numeric"
              value={totpCode}
              onChange={(e) => setTotpCode(e.target.value)}
              placeholder="6-digit code"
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

        <div className="mt-5 border-t border-[var(--ubo-outline)] pt-4 text-center text-xs text-[var(--ubo-on-surface-variant)]">
          New user or employee?{" "}
          <Link href="/onboarding" className="font-medium text-[var(--ubo-primary)] hover:underline">
            Start Onboarding
          </Link>
        </div>
      </div>
    </div>
  );
}
