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
    </AppShell>
  );
}
