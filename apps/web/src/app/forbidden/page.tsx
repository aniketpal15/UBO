"use client";

import React from "react";
import Link from "next/link";
import { ShieldBan } from "lucide-react";

export default function ForbiddenPage() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-[var(--ubo-surface)] p-6 text-[var(--ubo-on-surface)]">
      <div className="max-w-md rounded-2xl border border-[var(--ubo-outline)] bg-[var(--ubo-surface-container)] p-8 text-center">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-[var(--ubo-danger)]/15 text-[var(--ubo-danger)]">
          <ShieldBan className="h-6 w-6" />
        </div>
        <div className="font-mono text-xs uppercase tracking-widest text-[var(--ubo-danger)]">
          403 · Access Restricted
        </div>
        <h1 className="mt-2 text-xl font-semibold">
          4-Eyes &amp; RBAC Policy Enforcement
        </h1>
        <p className="mt-2 text-xs text-[var(--ubo-on-surface-variant)]">
          Your current role or Maker-Checker separation rule prevents performing this
          action. Please contact your Tenant Compliance Admin or MLRO.
        </p>
        <div className="mt-6 flex justify-center gap-3">
          <Link
            href="/dashboard"
            className="rounded-lg bg-[var(--ubo-primary)] px-4 py-2 text-xs font-medium text-[var(--ubo-on-primary)]"
          >
            Return to Command Center
          </Link>
        </div>
      </div>
    </div>
  );
}
