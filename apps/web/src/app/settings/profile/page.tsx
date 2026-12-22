"use client";

import React, { useEffect, useState } from "react";
import { UserCheck } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useAuth } from "@/context/AuthContext";
import { AuthMe, uboApi } from "@/lib/api";

export default function ProfileSettingsPage() {
  const { session } = useAuth();
  const [profile, setProfile] = useState<AuthMe | null>(null);
  const [displayName, setDisplayName] = useState("");
  const [profileMsg, setProfileMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [savingProfile, setSavingProfile] = useState(false);
  const [mfaPassword, setMfaPassword] = useState("");
  const [mfaCode, setMfaCode] = useState("");
  const [mfaSetup, setMfaSetup] = useState<{
    secret: string;
    provisioning_uri: string;
  } | null>(null);
  const [mfaMsg, setMfaMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [savingMfa, setSavingMfa] = useState(false);

  useEffect(() => {
    let cancelled = false;
    uboApi
      .me()
      .then((data) => {
        if (cancelled) return;
        setProfile(data);
        setDisplayName(data.full_name ?? "");
      })
      .catch((error) => {
        if (!cancelled) {
          setProfileMsg({
            type: "err",
            text: error instanceof Error ? error.message : "Failed to load account details.",
          });
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  async function handleSaveProfile(event: React.FormEvent) {
    event.preventDefault();
    setProfileMsg(null);
    setSavingProfile(true);
    try {
      const updated = await uboApi.updateProfile(displayName);
      setProfile((previous) => (previous ? { ...previous, ...updated } : updated));
      setProfileMsg({ type: "ok", text: "Account details updated." });
    } catch (error) {
      setProfileMsg({
        type: "err",
        text: error instanceof Error ? error.message : "Failed to update account details.",
      });
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleStartMfaSetup(event: React.FormEvent) {
    event.preventDefault();
    setMfaMsg(null);
    setSavingMfa(true);
    try {
      const setup = await uboApi.startMfaSetup(mfaPassword);
      setMfaSetup(setup);
      setMfaPassword("");
      setMfaCode("");
      setMfaMsg({
        type: "ok",
        text: "Add the secret to your authenticator app, then enter its current code to enable MFA.",
      });
    } catch (error) {
      setMfaMsg({
        type: "err",
        text: error instanceof Error ? error.message : "Could not start MFA enrollment.",
      });
    } finally {
      setSavingMfa(false);
    }
  }

  async function handleConfirmMfa(event: React.FormEvent) {
    event.preventDefault();
    setMfaMsg(null);
    setSavingMfa(true);
    try {
      const result = await uboApi.confirmMfaSetup(mfaCode);
      setProfile((previous) =>
        previous ? { ...previous, mfa_enabled: result.mfa_enabled } : previous
      );
      setMfaSetup(null);
      setMfaCode("");
      setMfaMsg({ type: "ok", text: "MFA is enabled for your account." });
    } catch (error) {
      setMfaMsg({
        type: "err",
        text: error instanceof Error ? error.message : "Could not confirm MFA enrollment.",
      });
    } finally {
      setSavingMfa(false);
    }
  }

  async function handleDisableMfa(event: React.FormEvent) {
    event.preventDefault();
    setMfaMsg(null);
    setSavingMfa(true);
    try {
      await uboApi.disableMfa(mfaPassword, mfaCode);
      setProfile((previous) =>
        previous ? { ...previous, mfa_enabled: false } : previous
      );
      setMfaPassword("");
      setMfaCode("");
      setMfaMsg({ type: "ok", text: "MFA has been disabled." });
    } catch (error) {
      setMfaMsg({
        type: "err",
        text: error instanceof Error ? error.message : "Could not disable MFA.",
      });
    } finally {
      setSavingMfa(false);
    }
  }

  return (
    <AppShell
      title="My Account"
      subtitle="View and update your account details"
    >
      <section className="w-full rounded-xl border border-[var(--ubo-outline)] bg-[var(--ubo-surface-container)] p-6">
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
              onChange={(event) => setDisplayName(event.target.value)}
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

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="submit"
              disabled={savingProfile}
              className="rounded-lg bg-[var(--ubo-primary)] px-4 py-2 text-xs font-medium text-[var(--ubo-on-primary)] disabled:opacity-60"
            >
              {savingProfile ? "Saving…" : "Save Account Details"}
            </button>
            {profileMsg && (
              <span
                role={profileMsg.type === "err" ? "alert" : "status"}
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

      <section className="mt-5 w-full rounded-xl border border-[var(--ubo-outline)] bg-[var(--ubo-surface-container)] p-6">
        <div className="flex items-center gap-2.5">
          <UserCheck className="h-4 w-4 text-[var(--ubo-primary)]" />
          <h2 className="text-sm font-semibold">Multi-Factor Authentication</h2>
        </div>
        <p className="mt-2 text-xs text-[var(--ubo-on-surface-variant)]">
          Status: <strong>{profile ? (profile.mfa_enabled ? "Enabled" : "Disabled") : "Loading"}</strong>
        </p>

        {!profile ? (
          <p className="mt-4 text-xs text-[var(--ubo-on-surface-variant)]">
            Loading account security settings…
          </p>
        ) : mfaSetup ? (
          <div className="mt-4 space-y-3">
            <p className="text-xs text-[var(--ubo-on-surface-variant)]">
              Add this secret to your authenticator app. Keep it private; it will not be
              shown again after you leave this page.
            </p>
            <div className="rounded-lg border border-[var(--ubo-outline)] bg-[var(--ubo-surface-container-low)] p-3">
              <div className="text-[11px] font-medium text-[var(--ubo-on-surface-variant)]">
                Setup key
              </div>
              <code className="mt-1 block break-all text-xs">{mfaSetup.secret}</code>
              <div className="mt-3 text-[11px] font-medium text-[var(--ubo-on-surface-variant)]">
                Provisioning URI
              </div>
              <code className="mt-1 block break-all text-[11px]">{mfaSetup.provisioning_uri}</code>
            </div>
            <form onSubmit={handleConfirmMfa} className="flex flex-wrap items-end gap-3">
              <div>
                <label htmlFor="mfa-confirm-code" className="block text-xs font-medium">
                  Current authenticator code
                </label>
                <input
                  id="mfa-confirm-code"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  pattern="[0-9]{6}"
                  maxLength={6}
                  required
                  value={mfaCode}
                  onChange={(event) => setMfaCode(event.target.value)}
                  className="font-mono-tabular mt-1.5 w-44 rounded-lg border border-[var(--ubo-outline)] bg-[var(--ubo-surface)] px-3 py-2 text-sm tracking-widest"
                />
              </div>
              <button
                type="submit"
                disabled={savingMfa}
                className="rounded-lg bg-[var(--ubo-primary)] px-4 py-2 text-xs font-medium text-[var(--ubo-on-primary)] disabled:opacity-60"
              >
                {savingMfa ? "Verifying…" : "Confirm and Enable"}
              </button>
            </form>
          </div>
        ) : profile?.mfa_enabled ? (
          <form onSubmit={handleDisableMfa} className="mt-4 flex flex-wrap items-end gap-3">
            <div>
              <label htmlFor="mfa-disable-password" className="block text-xs font-medium">
                Current password
              </label>
              <input
                id="mfa-disable-password"
                type="password"
                autoComplete="current-password"
                required
                value={mfaPassword}
                onChange={(event) => setMfaPassword(event.target.value)}
                className="mt-1.5 w-56 rounded-lg border border-[var(--ubo-outline)] bg-[var(--ubo-surface)] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label htmlFor="mfa-disable-code" className="block text-xs font-medium">
                Current authenticator code
              </label>
              <input
                id="mfa-disable-code"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="[0-9]{6}"
                maxLength={6}
                required
                value={mfaCode}
                onChange={(event) => setMfaCode(event.target.value)}
                className="font-mono-tabular mt-1.5 w-44 rounded-lg border border-[var(--ubo-outline)] bg-[var(--ubo-surface)] px-3 py-2 text-sm tracking-widest"
              />
            </div>
            <button
              type="submit"
              disabled={savingMfa}
              className="rounded-lg border border-[var(--ubo-outline)] px-4 py-2 text-xs font-medium disabled:opacity-60"
            >
              {savingMfa ? "Disabling…" : "Disable MFA"}
            </button>
          </form>
        ) : (
          <form onSubmit={handleStartMfaSetup} className="mt-4 flex flex-wrap items-end gap-3">
            <div>
              <label htmlFor="mfa-setup-password" className="block text-xs font-medium">
                Confirm current password
              </label>
              <input
                id="mfa-setup-password"
                type="password"
                autoComplete="current-password"
                required
                value={mfaPassword}
                onChange={(event) => setMfaPassword(event.target.value)}
                className="mt-1.5 w-56 rounded-lg border border-[var(--ubo-outline)] bg-[var(--ubo-surface)] px-3 py-2 text-sm"
              />
            </div>
            <button
              type="submit"
              disabled={savingMfa}
              className="rounded-lg bg-[var(--ubo-primary)] px-4 py-2 text-xs font-medium text-[var(--ubo-on-primary)] disabled:opacity-60"
            >
              {savingMfa ? "Starting…" : "Set Up MFA"}
            </button>
          </form>
        )}

        {mfaMsg && (
          <p
            role={mfaMsg.type === "err" ? "alert" : "status"}
            className={`mt-3 text-xs font-medium ${
              mfaMsg.type === "ok"
                ? "text-[var(--ubo-risk-low)]"
                : "text-[var(--ubo-risk-critical)]"
            }`}
          >
            {mfaMsg.text}
          </p>
        )}
      </section>
    </AppShell>
  );
}
