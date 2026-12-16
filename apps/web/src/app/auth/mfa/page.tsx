"use client";

import React, { useState } from "react";
import Link from "next/link";
import { CheckCircle2, ShieldCheck } from "lucide-react";
import { PublicShell } from "@/components/PublicShell";

export default function MfaVerificationPage() {
  const [code, setCode] = useState("");
  const [verified, setVerified] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function handleVerify(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = code.replace(/\s+/g, "");
    if (!/^\d{6}$/.test(cleaned)) {
      setError("Enter a valid 6-digit TOTP authenticator code.");
      setVerified(false);
      return;
    }
    setError(null);
    setVerified(true);
  }

  return (
    <PublicShell centered>
      <div className="w-full max-w-md rounded-xl border border-[var(--ubo-outline)] bg-[var(--ubo-surface-container)] p-7 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[var(--ubo-primary)] text-[var(--ubo-on-primary)]">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg font-semibold tracking-tight">Two-Factor Authentication</h1>
            <p className="text-xs text-[var(--ubo-on-surface-variant)]">
              Enter the 6-digit code from your authenticator app
            </p>
          </div>
        </div>

        <form onSubmit={handleVerify} className="mt-6 space-y-4">
          <div>
            <label htmlFor="totp" className="block text-xs font-medium text-[var(--ubo-on-surface-variant)]">
              6-Digit TOTP Code
            </label>
            <input
              id="totp"
              type="text"
              inputMode="numeric"
              maxLength={6}
              required
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="000000"
              className="font-mono-tabular mt-1.5 w-full rounded-lg border border-[var(--ubo-outline)] bg-[var(--ubo-surface)] px-3 py-2.5 text-center text-lg tracking-[0.35em] outline-none focus:border-[var(--ubo-primary)]"
            />
          </div>

          {error && (
            <div className="rounded-lg border border-[var(--ubo-risk-critical)] bg-[var(--ubo-surface-container-low)] px-3 py-2 text-xs text-[var(--ubo-risk-critical)]">
              {error}
            </div>
          )}

          {verified && (
            <div className="flex items-center gap-2 rounded-lg border border-[var(--ubo-risk-low)] bg-[var(--ubo-surface-container-low)] px-3 py-2 text-xs text-[var(--ubo-risk-low)]">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>
                TOTP format verified.{" "}
                <Link href="/" className="font-semibold underline">
                  Open Command Center
                </Link>
              </span>
            </div>
          )}

          <button
            type="submit"
            className="w-full rounded-lg bg-[var(--ubo-primary)] px-4 py-2.5 text-sm font-medium text-[var(--ubo-on-primary)]"
          >
            Verify MFA Code
          </button>
        </form>

        <div className="mt-5 border-t border-[var(--ubo-outline)] pt-4 text-center text-xs text-[var(--ubo-on-surface-variant)]">
          <Link href="/login" className="font-medium text-[var(--ubo-primary)] hover:underline">
            Back to Sign In
          </Link>
        </div>
      </div>
    </PublicShell>
  );
}
