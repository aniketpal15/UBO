"use client";

import React, { useState } from "react";
import Link from "next/link";
import { KeyRound, ShieldCheck, UserCheck } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useAuth } from "@/context/AuthContext";

export default function ProfileSettingsPage() {
  const { session } = useAuth();
  const [displayName, setDisplayName] = useState("Compliance Officer");
  const [mfaEnabled, setMfaEnabled] = useState(true);
  const [saved, setSaved] = useState(false);

  function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaved(true);
    setTimeout(() => setSaved(false), 3000);
  }

  return (
    <AppShell
      title="User Profile & Security"
      subtitle="Manage operator identity, MFA posture, and active session credentials"
    >
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-xl border border-[var(--ubo-outline)] bg-[var(--ubo-surface-container)] p-6">
          <div className="flex items-center gap-2.5">
            <UserCheck className="h-4 w-4 text-[var(--ubo-primary)]" />
            <h2 className="text-sm font-semibold">Operator Identity</h2>
          </div>

          <form onSubmit={handleSave} className="mt-4 space-y-4">
            <div>
              <label htmlFor="email" className="block text-xs font-medium text-[var(--ubo-on-surface-variant)]">
                Work Email
              </label>
              <input
                id="email"
                type="email"
                disabled
                value={session?.email ?? "operator@alpha.local"}
                className="mt-1.5 w-full rounded-lg border border-[var(--ubo-outline)] bg-[var(--ubo-surface-container-low)] px-3 py-2 text-sm text-[var(--ubo-on-surface-variant)]"
              />
            </div>

            <div>
              <label htmlFor="displayName" className="block text-xs font-medium text-[var(--ubo-on-surface-variant)]">
                Display Name
              </label>
              <input
                id="displayName"
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-[var(--ubo-outline)] bg-[var(--ubo-surface)] px-3 py-2 text-sm outline-none focus:border-[var(--ubo-primary)]"
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-lg border border-[var(--ubo-outline)] bg-[var(--ubo-surface-container-low)] p-3">
                <div className="text-[11px] text-[var(--ubo-on-surface-variant)]">Assigned RBAC Role</div>
                <div className="font-mono-tabular mt-0.5 text-xs font-semibold">
                  {session?.role ?? "—"}
                </div>
              </div>
              <div className="rounded-lg border border-[var(--ubo-outline)] bg-[var(--ubo-surface-container-low)] p-3">
                <div className="text-[11px] text-[var(--ubo-on-surface-variant)]">Tenant Scope</div>
                <div className="font-mono-tabular mt-0.5 truncate text-xs font-semibold">
                  {session?.tenant_id ?? "PLATFORM"}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <button
                type="submit"
                className="rounded-lg bg-[var(--ubo-primary)] px-4 py-2 text-xs font-medium text-[var(--ubo-on-primary)]"
              >
                Save Preferences
              </button>
              {saved && (
                <span className="text-xs font-medium text-[var(--ubo-risk-low)]">
                  Profile preferences updated
                </span>
              )}
            </div>
          </form>
        </section>

        <section className="rounded-xl border border-[var(--ubo-outline)] bg-[var(--ubo-surface-container)] p-6">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="h-4 w-4 text-[var(--ubo-primary)]" />
            <h2 className="text-sm font-semibold">Multi-Factor Authentication &amp; Keys</h2>
          </div>

          <div className="mt-4 space-y-4">
            <div className="flex items-center justify-between rounded-lg border border-[var(--ubo-outline)] bg-[var(--ubo-surface-container-low)] p-4">
              <div>
                <div className="text-xs font-semibold">TOTP Authenticator App</div>
                <div className="text-[11px] text-[var(--ubo-on-surface-variant)]">
                  Required for MLRO sign-off and 4-eyes EDD overrides
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMfaEnabled((prev) => !prev)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium ${
                  mfaEnabled
                    ? "bg-[var(--ubo-primary-container)] text-[var(--ubo-primary)]"
                    : "border border-[var(--ubo-outline)] bg-[var(--ubo-surface)]"
                }`}
              >
                {mfaEnabled ? "Enabled" : "Disabled"}
              </button>
            </div>

            <div className="flex items-center justify-between rounded-lg border border-[var(--ubo-outline)] bg-[var(--ubo-surface-container-low)] p-4">
              <div className="flex items-center gap-2.5">
                <KeyRound className="h-4 w-4 text-[var(--ubo-on-surface-variant)]" />
                <div>
                  <div className="text-xs font-semibold">Rotate Password</div>
                  <div className="text-[11px] text-[var(--ubo-on-surface-variant)]">
                    Last rotated within active policy window
                  </div>
                </div>
              </div>
              <Link
                href="/auth/reset"
                className="rounded-lg border border-[var(--ubo-outline)] bg-[var(--ubo-surface)] px-3 py-1.5 text-xs font-medium"
              >
                Reset
              </Link>
            </div>
          </div>
        </section>
      </div>
    </AppShell>
  );
}
