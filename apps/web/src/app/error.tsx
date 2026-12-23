"use client";

import React from "react";
import Link from "next/link";
import { AlertTriangle } from "lucide-react";

export default function GlobalErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-[var(--ubo-surface)] p-6 text-[var(--ubo-on-surface)]">
      <div className="max-w-md rounded-2xl border border-[var(--ubo-outline)] bg-[var(--ubo-surface-container)] p-8 text-center">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-[var(--ubo-warning)]/15 text-[var(--ubo-warning)]">
          <AlertTriangle className="h-6 w-6" />
        </div>
        <div className="font-mono text-xs uppercase tracking-widest text-[var(--ubo-warning)]">
          500 · System Error
        </div>
        <h1 className="mt-2 text-xl font-semibold">Unexpected Application Fault</h1>
        <p className="mt-2 text-xs text-[var(--ubo-on-surface-variant)]">
          {error?.message || "An unexpected error occurred while rendering this view."}
        </p>
        <div className="mt-6 flex justify-center gap-3">
          <button
            onClick={reset}
            className="rounded-lg bg-[var(--ubo-primary)] px-4 py-2 text-xs font-medium text-[var(--ubo-on-primary)]"
          >
            Retry View
          </button>
          <Link
            href="/dashboard"
            className="rounded-lg border border-[var(--ubo-outline)] px-4 py-2 text-xs font-medium"
          >
            Command Center
          </Link>
        </div>
      </div>
    </div>
  );
}
