"use client";

import React, { useEffect, useState } from "react";
import { KeyRound, LogOut, ShieldCheck, UserCheck } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { SignOutConfirmModal } from "@/components/SignOutConfirmModal";
import { useAuth } from "@/context/AuthContext";
import { AuthMe, uboApi } from "@/lib/api";

export default function ProfileSettingsPage() {
  const { session, logout } = useAuth();
  const [signOutConfirmOpen, setSignOutConfirmOpen] = useState(false);
  const [profile, setProfile] = useState<AuthMe | null>(null);
  const [displayName, setDisplayName] = useState("");
  const [profileMsg, setProfileMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [savingProfile, setSavingProfile] = useState(false);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [pwMsg, setPwMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [savingPw, setSavingPw] = useState(false);

  useEffect(() => {
    uboApi
      .me()
      .then((data) => {
        setProfile(data);
        setDisplayName(data.full_name ?? "");
      })
      .catch(() => {});
  }, []);

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    setProfileMsg(null);
    setSavingProfile(true);
    try {
      const updated = await uboApi.updateProfile(displayName);
      setProfile((prev) => (prev ? { ...prev, ...updated } : updated));
      setProfileMsg({ type: "ok", text: "Account details updated." });
    } catch (err) {
      setProfileMsg({
        type: "err",
        text: err instanceof Error ? err.message : "Failed to update profile.",
      });
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();
    setPwMsg(null);
    if (newPassword.length < 8) {
      setPwMsg({ type: "err", text: "New password must be at least 8 characters." });
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwMsg({ type: "err", text: "New passwords do not match." });
      return;
    }
    setSavingPw(true);
    try {
      await uboApi.changePassword(currentPassword, newPassword);
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setPwMsg({ type: "ok", text: "Password updated successfully." });
    } catch (err) {
      setPwMsg({
        type: "err",
        text: err instanceof Error ? err.message : "Failed to change password.",
      });
    } finally {
      setSavingPw(false);
    }
  }

  return (
    <AppShell
      title="My Account"
      subtitle="View account details, update profile preferences, rotate your password, or sign out"
    >
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-xl border border-[var(--ubo-outline)] bg-[var(--ubo-surface-container)] p-6">
          <div className="flex items-center gap-2.5">
            <UserCheck className="h-4 w-4 text-[var(--ubo-primary)]" />
            <h2 className="text-sm font-semibold">Account Details</h2>
          </div>

          <form onSubmit={handleSaveProfile} className="mt-4 space-y-4">
            <div>
              <label htmlFor="email" className="block text-xs font-medium text-[var(--ubo-on-surface-variant)]">
                Work Email
              </label>
              <input
                id="email"
                type="email"
                disabled
                value={profile?.email ?? session?.email ?? "—"}
                className="mt-1.5 w-full rounded-lg border border-[var(--ubo-outline)] bg-[var(--ubo-surface-container-low)] px-3 py-2 text-sm text-[var(--ubo-on-surface-variant)]"
              />
            </div>

            <div>
              <label htmlFor="displayName" className="block text-xs font-medium text-[var(--ubo-on-surface-variant)]">
                Full Name
              </label>
              <input
                id="displayName"
                type="text"
                required
                minLength={2}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-[var(--ubo-outline)] bg-[var(--ubo-surface)] px-3 py-2 text-sm outline-none focus:border-[var(--ubo-primary)]"
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-lg border border-[var(--ubo-outline)] bg-[var(--ubo-surface-container-low)] p-3">
                <div className="text-[11px] text-[var(--ubo-on-surface-variant)]">Assigned RBAC Role</div>
                <div className="font-mono-tabular mt-0.5 text-xs font-semibold">
                  {profile?.role ?? session?.role ?? "—"}
                </div>
              </div>
              <div className="rounded-lg border border-[var(--ubo-outline)] bg-[var(--ubo-surface-container-low)] p-3">
                <div className="text-[11px] text-[var(--ubo-on-surface-variant)]">Tenant Scope</div>
                <div className="font-mono-tabular mt-0.5 truncate text-xs font-semibold">
                  {profile?.tenant_name ?? profile?.tenant_id ?? session?.tenant_id ?? "GLOBAL PLATFORM"}
                </div>
              </div>
              <div className="rounded-lg border border-[var(--ubo-outline)] bg-[var(--ubo-surface-container-low)] p-3">
                <div className="text-[11px] text-[var(--ubo-on-surface-variant)]">User ID</div>
                <div className="font-mono-tabular mt-0.5 truncate text-xs font-semibold">
                  {profile?.user_id ?? "—"}
                </div>
              </div>
              <div className="rounded-lg border border-[var(--ubo-outline)] bg-[var(--ubo-surface-container-low)] p-3">
                <div className="text-[11px] text-[var(--ubo-on-surface-variant)]">Last Sign-In</div>
                <div className="font-mono-tabular mt-0.5 truncate text-xs font-semibold">
                  {profile?.last_login_at
                    ? new Date(profile.last_login_at).toLocaleString()
                    : "Active Session"}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <button
                type="submit"
                disabled={savingProfile}
                className="rounded-lg bg-[var(--ubo-primary)] px-4 py-2 text-xs font-medium text-[var(--ubo-on-primary)] disabled:opacity-60"
              >
                {savingProfile ? "Saving…" : "Save Account Details"}
              </button>
              {profileMsg && (
                <span
                  className={`text-xs font-medium ${
                    profileMsg.type === "ok"
                      ? "text-[var(--ubo-risk-low)]"
                      : "text-[var(--ubo-risk-critical)]"
                  }`}
                >
                  {profileMsg.text}
                </span>
              )}
            </div>
          </form>
        </section>

        <div className="space-y-6">
          <section
            id="change-password"
            className="rounded-xl border border-[var(--ubo-outline)] bg-[var(--ubo-surface-container)] p-6"
          >
            <div className="flex items-center gap-2.5">
              <KeyRound className="h-4 w-4 text-[var(--ubo-primary)]" />
              <h2 className="text-sm font-semibold">Change Password</h2>
            </div>

            <form onSubmit={handleChangePassword} className="mt-4 space-y-3">
              <div>
                <label htmlFor="currentPassword" className="block text-xs font-medium text-[var(--ubo-on-surface-variant)]">
                  Current Password
                </label>
                <input
                  id="currentPassword"
                  type="password"
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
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
                  required
                  minLength={8}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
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
                  required
                  minLength={8}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[var(--ubo-outline)] bg-[var(--ubo-surface)] px-3 py-2 text-sm outline-none focus:border-[var(--ubo-primary)]"
                />
              </div>

              <div className="flex items-center gap-3 pt-1">
                <button
                  type="submit"
                  disabled={savingPw}
                  className="rounded-lg bg-[var(--ubo-primary)] px-4 py-2 text-xs font-medium text-[var(--ubo-on-primary)] disabled:opacity-60"
                >
                  {savingPw ? "Updating…" : "Update Password"}
                </button>
                {pwMsg && (
                  <span
                    className={`text-xs font-medium ${
                      pwMsg.type === "ok"
                        ? "text-[var(--ubo-risk-low)]"
                        : "text-[var(--ubo-risk-critical)]"
                    }`}
                  >
                    {pwMsg.text}
                  </span>
                )}
              </div>
            </form>
          </section>

          <section className="rounded-xl border border-[var(--ubo-outline)] bg-[var(--ubo-surface-container)] p-6">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <ShieldCheck className="h-4 w-4 text-[var(--ubo-primary)]" />
                <div>
                  <h2 className="text-sm font-semibold">Security &amp; Session</h2>
                  <p className="text-[11px] text-[var(--ubo-on-surface-variant)]">
                    MFA: {profile?.mfa_enabled ? "Enabled (TOTP)" : "Disabled"} · Status:{" "}
                    {profile?.is_active !== false ? "Active" : "Inactive"}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSignOutConfirmOpen(true)}
                className="flex items-center gap-2 rounded-lg border border-[var(--ubo-outline)] bg-[var(--ubo-surface)] px-3.5 py-2 text-xs font-medium text-[var(--ubo-risk-critical)] transition-colors hover:bg-[var(--ubo-surface-container-low)]"
              >
                <LogOut className="h-3.5 w-3.5" />
                Sign out
              </button>
            </div>
          </section>
        </div>
      </div>

      <SignOutConfirmModal
        open={signOutConfirmOpen}
        onCancel={() => setSignOutConfirmOpen(false)}
        onConfirm={() => {
          setSignOutConfirmOpen(false);
          logout();
        }}
      />
    </AppShell>
  );
}
