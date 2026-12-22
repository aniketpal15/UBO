"use client";

import Link from "next/link";
import { ShieldCheck } from "lucide-react";
import { PublicShell } from "@/components/PublicShell";

export default function MfaVerificationPage() {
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
              MFA codes are verified securely during sign in.
            </p>
          </div>
        </div>

        <p className="mt-6 rounded-lg border border-[var(--ubo-outline)] bg-[var(--ubo-surface-container-low)] px-3 py-3 text-xs leading-5 text-[var(--ubo-on-surface-variant)]">
          To enable or manage MFA, sign in and open <strong>My Account</strong>. A
          six-digit code is never considered verified by this page alone.
        </p>

        <div className="mt-5 border-t border-[var(--ubo-outline)] pt-4 text-center text-xs text-[var(--ubo-on-surface-variant)]">
          <Link href="/login" className="font-medium text-[var(--ubo-primary)] hover:underline">
            Sign in to manage MFA
          </Link>
        </div>
      </div>
    </PublicShell>
  );
}
