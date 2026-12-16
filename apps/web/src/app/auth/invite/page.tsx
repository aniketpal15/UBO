"use client";

import React, { useState } from "react";
import Link from "next/link";
import { CheckCircle2, UserPlus } from "lucide-react";
import { PublicShell } from "@/components/PublicShell";

export default function InviteActivationPage() {
  const [token, setToken] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [activated, setActivated] = useState(false);

  function handleActivate(e: React.FormEvent) {
    e.preventDefault();
    if (password.length < 12) {
      setError("Password must be at least 12 characters.");
      return;
    }
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }
    setError(null);
    setActivated(true);
  }

  return (
    <PublicShell centered>
      <div className="w-full max-w-md rounded-xl border border-[var(--ubo-outline)] bg-[var(--ubo-surface-container)] p-7 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[var(--ubo-primary)] text-[var(--ubo-on-primary)]">
            <UserPlus className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg font-semibold tracking-tight">Team Invitation Activation</h1>
            <p className="text-xs text-[var(--ubo-on-surface-variant)]">
              Accept your tenant invitation and set an operator password
            </p>
          </div>
        </div>

        {activated ? (
          <div className="mt-6 rounded-lg border border-[var(--ubo-risk-low)] bg-[var(--ubo-surface-container-low)] p-4 text-xs">
            <div className="flex items-center gap-2 font-semibold text-[var(--ubo-risk-low)]">
              <CheckCircle2 className="h-4 w-4" />
              Account Activated
            </div>
            <p className="mt-1.5 text-[var(--ubo-on-surface-variant)]">
              Your credentials are configured. Proceed to sign in and enroll MFA.
            </p>
            <Link
              href="/login"
              className="mt-3 inline-block rounded-lg bg-[var(--ubo-primary)] px-3.5 py-2 font-medium text-[var(--ubo-on-primary)]"
            >
              Sign In
            </Link>
          </div>
        ) : (
          <form onSubmit={handleActivate} className="mt-6 space-y-4">
            <div>
              <label htmlFor="inviteToken" className="block text-xs font-medium text-[var(--ubo-on-surface-variant)]">
                Invitation Token
              </label>
              <input
                id="inviteToken"
                type="text"
                required
                value={token}
                onChange={(e) => setToken(e.target.value)}
                placeholder="inv_live_..."
                className="font-mono-tabular mt-1.5 w-full rounded-lg border border-[var(--ubo-outline)] bg-[var(--ubo-surface)] px-3 py-2 text-sm outline-none focus:border-[var(--ubo-primary)]"
              />
            </div>

            <div>
              <label htmlFor="password" className="block text-xs font-medium text-[var(--ubo-on-surface-variant)]">
                New Password (min 12 chars)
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
              <label htmlFor="confirmPassword" className="block text-xs font-medium text-[var(--ubo-on-surface-variant)]">
                Confirm Password
              </label>
              <input
                id="confirmPassword"
                type="password"
                required
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-[var(--ubo-outline)] bg-[var(--ubo-surface)] px-3 py-2 text-sm outline-none focus:border-[var(--ubo-primary)]"
              />
            </div>

            {error && (
              <div className="rounded-lg border border-[var(--ubo-risk-critical)] bg-[var(--ubo-surface-container-low)] px-3 py-2 text-xs text-[var(--ubo-risk-critical)]">
                {error}
              </div>
            )}

            <button
              type="submit"
              className="w-full rounded-lg bg-[var(--ubo-primary)] px-4 py-2.5 text-sm font-medium text-[var(--ubo-on-primary)]"
            >
              Activate Operator Account
            </button>
          </form>
        )}
      </div>
    </PublicShell>
  );
}
