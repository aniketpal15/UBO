"use client";

import { useEffect } from "react";
import { LogOut } from "lucide-react";

export function SignOutConfirmModal({
  open,
  onCancel,
  onConfirm,
}: {
  open: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCancel();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, onCancel]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
      onClick={onCancel}
      role="dialog"
      aria-modal="true"
      aria-labelledby="signout-dialog-title"
    >
      <div
        className="w-full max-w-sm rounded-xl border border-[var(--ubo-outline)] bg-[var(--ubo-surface-container)] p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-red-500/10 text-[var(--ubo-risk-critical)]">
            <LogOut className="h-5 w-5" />
          </div>
          <div>
            <h2 id="signout-dialog-title" className="text-sm font-semibold text-[var(--ubo-on-surface)]">
              Confirm Sign Out
            </h2>
            <p className="mt-0.5 text-xs text-[var(--ubo-on-surface-variant)]">
              Do you want to sign out of this account?
            </p>
          </div>
        </div>

        <div className="mt-6 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg border border-[var(--ubo-outline)] bg-[var(--ubo-surface)] px-4 py-2 text-xs font-medium text-[var(--ubo-on-surface)] transition-colors hover:bg-[var(--ubo-surface-container-low)]"
          >
            No
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="rounded-lg bg-[var(--ubo-risk-critical)] px-4 py-2 text-xs font-semibold text-white transition-opacity hover:opacity-90"
          >
            Yes
          </button>
        </div>
      </div>
    </div>
  );
}
