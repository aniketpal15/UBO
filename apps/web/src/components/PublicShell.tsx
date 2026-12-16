"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useTheme } from "next-themes";
import { Moon, ShieldCheck, Sun } from "lucide-react";

export function PublicShell({
  children,
  centered = false,
}: {
  children: React.ReactNode;
  centered?: boolean;
}) {
  const { resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);

  useEffect(() => setMounted(true), []);

  return (
    <div className="flex min-h-screen flex-col bg-[var(--ubo-surface)] text-[var(--ubo-on-surface)]">
      <header className="border-b border-[var(--ubo-outline)] bg-[var(--ubo-surface-container)]">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Link href="/welcome" className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--ubo-primary)] text-[var(--ubo-on-primary)]">
              <ShieldCheck className="h-4 w-4" />
            </div>
            <div>
              <div className="text-sm font-semibold tracking-tight">UBO Registry</div>
              <div className="text-[11px] text-[var(--ubo-on-surface-variant)]">
                Continuous Verification
              </div>
            </div>
          </Link>

          <nav className="flex items-center gap-4 text-xs font-medium text-[var(--ubo-on-surface-variant)]">
            <Link href="/welcome" className="hidden hover:text-[var(--ubo-on-surface)] sm:inline">
              Platform
            </Link>
            <Link href="/onboarding" className="hidden hover:text-[var(--ubo-on-surface)] sm:inline">
              Request Demo
            </Link>
            <Link href="/legal/privacy" className="hidden hover:text-[var(--ubo-on-surface)] md:inline">
              Privacy
            </Link>
            <Link href="/legal/terms" className="hidden hover:text-[var(--ubo-on-surface)] md:inline">
              Terms & SLA
            </Link>
            <Link
              href="/login"
              className="rounded-lg bg-[var(--ubo-primary)] px-3 py-1.5 text-xs font-medium text-[var(--ubo-on-primary)]"
            >
              Sign In
            </Link>
            <button
              type="button"
              aria-label="Toggle color theme"
              onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--ubo-outline)] bg-[var(--ubo-surface)] text-[var(--ubo-on-surface-variant)]"
            >
              {mounted && resolvedTheme === "dark" ? (
                <Sun className="h-3.5 w-3.5" />
              ) : (
                <Moon className="h-3.5 w-3.5" />
              )}
            </button>
          </nav>
        </div>
      </header>

      <main
        className={
          centered
            ? "mx-auto flex w-full max-w-6xl flex-1 items-center justify-center px-4 py-10 sm:px-6"
            : "mx-auto w-full max-w-6xl flex-1 px-4 py-10 sm:px-6"
        }
      >
        {children}
      </main>

      <footer className="border-t border-[var(--ubo-outline)] bg-[var(--ubo-surface-container)] py-5 text-xs text-[var(--ubo-on-surface-variant)]">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 sm:px-6">
          <span>UBO RegTech Platform · FATF Rec. 24/25 · EU AMLD6 · FinCEN CDD</span>
          <div className="flex items-center gap-4">
            <Link href="/legal/privacy" className="hover:text-[var(--ubo-on-surface)]">
              Privacy Policy
            </Link>
            <Link href="/legal/terms" className="hover:text-[var(--ubo-on-surface)]">
              Terms & SLA
            </Link>
            <Link href="/auth/sso" className="hover:text-[var(--ubo-on-surface)]">
              SSO
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
