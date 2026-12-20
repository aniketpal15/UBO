"use client";

import React, { useEffect, useState } from "react";
import { KeyRound, X } from "lucide-react";
import { uboApi } from "@/lib/api";

export function ChangePasswordModal({ onClose }: { onClose: () => void }) {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [message, setMessage] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setMessage(null);
    if (newPassword.length < 8) {
      setMessage({ type: "err", text: "New password must be at least 8 characters." });
      return;
    }
    if (newPassword !== confirmPassword) {
      setMessage({ type: "err", text: "New passwords do not match." });
      return;
    }

    setSaving(true);
    try {
      await uboApi.changePassword(currentPassword, newPassword);
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setMessage({ type: "ok", text: "Password updated successfully." });
    } catch (error) {
      setMessage({
        type: "err",
        text: error instanceof Error ? error.message : "Failed to change password.",
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="change-password-title"
        className="w-full max-w-md rounded-2xl border border-[var(--ubo-outline)] bg-[var(--ubo-surface-container)] p-6 shadow-2xl"
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <KeyRound className="h-4 w-4 text-[var(--ubo-primary)]" />
            <h2 id="change-password-title" className="text-sm font-semibold">
              Change Password
            </h2>
          </div>
          <button
            type="button"
            aria-label="Close change password dialog"
            onClick={onClose}
            className="rounded-lg p-2 text-[var(--ubo-on-surface-variant)] transition-colors hover:bg-[var(--ubo-surface-container-low)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3">
          <div>
            <label htmlFor="currentPassword" className="block text-xs font-medium text-[var(--ubo-on-surface-variant)]">
              Current Password
            </label>
            <input
              id="currentPassword"
              type="password"
              autoComplete="current-password"
              required
              value={currentPassword}
              onChange={(event) => setCurrentPassword(event.target.value)}
              className="mt-1 w-full rounded-lg border border-[var(--ubo-outline)] bg-[var(--ubo-surface)] px-3 py-2 text-sm outline-none focus:border-[var(--ubo-primary)]"
            />
          </div>
          <div>
            <label htmlFor="newPassword" className="block text-xs font-medium text-[var(--ubo-on-surface-variant)]">
              New Password (min 8 characters)
            </label>
            <input
              id="newPassword"
              type="password"
              autoComplete="new-password"
              minLength={8}
              required
              value={newPassword}
              onChange={(event) => setNewPassword(event.target.value)}
              className="mt-1 w-full rounded-lg border border-[var(--ubo-outline)] bg-[var(--ubo-surface)] px-3 py-2 text-sm outline-none focus:border-[var(--ubo-primary)]"
            />
          </div>
          <div>
            <label htmlFor="confirmPassword" className="block text-xs font-medium text-[var(--ubo-on-surface-variant)]">
              Confirm New Password
            </label>
            <input
              id="confirmPassword"
              type="password"
              autoComplete="new-password"
              minLength={8}
              required
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
              className="mt-1 w-full rounded-lg border border-[var(--ubo-outline)] bg-[var(--ubo-surface)] px-3 py-2 text-sm outline-none focus:border-[var(--ubo-primary)]"
            />
          </div>

          {message && (
            <p
              role={message.type === "err" ? "alert" : "status"}
              className={`text-xs font-medium ${
                message.type === "ok"
                  ? "text-[var(--ubo-risk-low)]"
                  : "text-[var(--ubo-risk-critical)]"
              }`}
            >
              {message.text}
            </p>
          )}

          <button
            type="submit"
            disabled={saving}
            className="rounded-lg bg-[var(--ubo-primary)] px-4 py-2 text-xs font-medium text-[var(--ubo-on-primary)] disabled:opacity-60"
          >
            {saving ? "Updating…" : "Update Password"}
          </button>
        </form>
      </section>
    </div>
  );
}
