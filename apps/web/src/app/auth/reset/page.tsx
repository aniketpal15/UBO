"use client";

import React, { useState } from "react";
import Link from "next/link";
import { CheckCircle2, Mail } from "lucide-react";
import { PublicShell } from "@/components/PublicShell";

export default function ResetPasswordPage() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSent(true);
  }

  return (
    <PublicShell centered>
      <div className="w-full max-w-md rounded-xl border border-[var(--ubo-outline)] bg-[var(--ubo-surface-container)] p-7 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[var(--ubo-primary)] text-[var(--ubo-on-primary)]">
            <Mail className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg font-semibold tracking-tight">Reset Password</h1>
            <p className="text-xs text-[var(--ubo-on-surface-variant)]">
              Request a time-limited recovery link for your operator account
            </p>
          </div>
        </div>

        {sent ? (
          <div className="mt-6 rounded-lg border border-[var(--ubo-risk-low)] bg-[var(--ubo-surface-container-low)] p-4 text-xs">
            <div className="flex items-center gap-2 font-semibold text-[var(--ubo-risk-low)]">
              <CheckCircle2 className="h-4 w-4" />
              Recovery Request Dispatched
            </div>
            <p className="mt-1.5 text-[var(--ubo-on-surface-variant)]">
              If <span className="font-medium text-[var(--ubo-on-surface)]">{email}</span> is
              registered, a single-use recovery token has been queued.
            </p>
            <Link
              href="/login"
              className="mt-3 inline-block font-medium text-[var(--ubo-primary)] hover:underline"
            >
              Return to Sign In
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label htmlFor="email" className="block text-xs font-medium text-[var(--ubo-on-surface-variant)]">
                Work Email
              </label>
              <input
                id="email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="analyst@alpha.local"
                className="mt-1.5 w-full rounded-lg border border-[var(--ubo-outline)] bg-[var(--ubo-surface)] px-3 py-2 text-sm outline-none focus:border-[var(--ubo-primary)]"
              />
            </div>

            <button
              type="submit"
              className="w-full rounded-lg bg-[var(--ubo-primary)] px-4 py-2.5 text-sm font-medium text-[var(--ubo-on-primary)]"
            >
              Send Recovery Link
            </button>
          </form>
        )}

        <div className="mt-5 border-t border-[var(--ubo-outline)] pt-4 text-center text-xs text-[var(--ubo-on-surface-variant)]">
          Remembered your credentials?{" "}
          <Link href="/login" className="font-medium text-[var(--ubo-primary)] hover:underline">
            Sign In
          </Link>
        </div>
      </div>
    </PublicShell>
  );
}
