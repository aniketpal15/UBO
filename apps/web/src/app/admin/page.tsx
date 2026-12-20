"use client";

import React, { useCallback, useEffect, useState } from "react";
import { KeyRound, Plus, Sliders, Trash2, Users } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useAuth } from "@/context/AuthContext";
import {
  ApiError,
  ApiKeyItem,
  CompliancePolicyItem,
  TeamMemberItem,
  uboApi,
} from "@/lib/api";

export default function TenantAdminPage() {
  const { session } = useAuth();
  const [team, setTeam] = useState<TeamMemberItem[]>([]);
  const [policies, setPolicies] = useState<CompliancePolicyItem[]>([]);
  const [apiKeys, setApiKeys] = useState<ApiKeyItem[]>([]);
  const [error, setError] = useState<string | null>(null);

  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteName, setInviteName] = useState("");
  const [inviteRole, setInviteRole] = useState("ANALYST");
  const [invitePass, setInvitePass] = useState("UboDevPass!2026");

  const [eqThreshold, setEqThreshold] = useState("25");
  const [hrThreshold, setHrThreshold] = useState("10");
  const [eddCutoff, setEddCutoff] = useState("60");
  const [smoFallback, setSmoFallback] = useState(true);

  const [keyLabel, setKeyLabel] = useState("");
  const [newRawKey, setNewRawKey] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [t, p, k] = await Promise.all([
        uboApi.listTeam(),
        uboApi.listPolicies(),
        uboApi.listApiKeys(),
      ]);
      setTeam(t);
      setPolicies(p);
      setApiKeys(k);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to load tenant admin");
    }
  }, []);

  useEffect(() => {
    if (session) load();
  }, [session, load]);

  async function handleInvite(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      await uboApi.inviteTeamMember({
        email: inviteEmail,
        full_name: inviteName,
        role: inviteRole,
        password: invitePass,
      });
      setInviteEmail("");
      setInviteName("");
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Invite failed");
    }
  }

  async function handlePublishPolicy(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      await uboApi.publishPolicy({
        equity_threshold_pct: Number(eqThreshold) || 25,
        high_risk_threshold_pct: Number(hrThreshold) || 10,
        shell_edd_cutoff: Number(eddCutoff) || 60,
        auto_approve_conf: 0.9,
        enable_smo_fallback: smoFallback,
      });
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Policy publish failed");
    }
  }

  async function handleCreateKey(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      const created = await uboApi.createApiKey(keyLabel);
      setNewRawKey(created.raw_api_key ?? null);
      setKeyLabel("");
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "API key creation failed");
    }
  }

  async function handleRevoke(id: string) {
    try {
      await uboApi.revokeApiKey(id);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to revoke key");
    }
  }

  return (
    <AppShell
      title="Tier 2 · Tenant Compliance Admin"
      subtitle="Manage team RBAC, versioned UBO threshold policies & API integration keys"
    >
      {error && (
        <div className="mb-4 rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <section className="rounded-xl border border-[var(--ubo-outline)] bg-[var(--ubo-surface-container)] p-5">
          <h2 className="flex items-center gap-2 text-sm font-semibold">
            <Users className="h-4 w-4 text-[var(--ubo-primary)]" />
            Team &amp; RBAC ({team.length})
          </h2>
          <form onSubmit={handleInvite} className="mt-4 space-y-2.5">
            <input
              required
              placeholder="Full Name"
              value={inviteName}
              onChange={(e) => setInviteName(e.target.value)}
              className="w-full rounded-lg border border-[var(--ubo-outline)] bg-[var(--ubo-surface)] px-3 py-1.5 text-xs"
            />
            <input
              required
              type="email"
              placeholder="analyst2@alpha.local"
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              className="w-full rounded-lg border border-[var(--ubo-outline)] bg-[var(--ubo-surface)] px-3 py-1.5 text-xs"
            />
            <div className="grid grid-cols-2 gap-2">
              <select
                value={inviteRole}
                onChange={(e) => setInviteRole(e.target.value)}
                className="rounded-lg border border-[var(--ubo-outline)] bg-[var(--ubo-surface)] px-2 py-1.5 text-xs"
              >
                <option value="ANALYST">ANALYST</option>
                <option value="MLRO">MLRO</option>
                <option value="AUDITOR">AUDITOR</option>
                <option value="VIEWER">VIEWER</option>
                <option value="TENANT_ADMIN">TENANT_ADMIN</option>
              </select>
              <input
                required
                minLength={10}
                type="password"
                value={invitePass}
                onChange={(e) => setInvitePass(e.target.value)}
                className="rounded-lg border border-[var(--ubo-outline)] bg-[var(--ubo-surface)] px-2 py-1.5 text-xs"
              />
            </div>
            <button
              type="submit"
              className="flex w-full items-center justify-center gap-1 rounded-lg bg-[var(--ubo-primary)] px-3 py-1.5 text-xs font-medium text-[var(--ubo-on-primary)]"
            >
              <Plus className="h-3.5 w-3.5" /> Add Team Member
            </button>
          </form>

          <ul className="mt-4 divide-y divide-[var(--ubo-outline)] text-xs">
            {team.map((m) => (
              <li key={m.id} className="py-2">
                <div className="font-medium">{m.full_name}</div>
                <div className="text-[11px] text-[var(--ubo-on-surface-variant)]">
                  {m.email} · {m.role}
                </div>
              </li>
            ))}
          </ul>
        </section>

        <section className="rounded-xl border border-[var(--ubo-outline)] bg-[var(--ubo-surface-container)] p-5">
          <h2 className="flex items-center gap-2 text-sm font-semibold">
            <Sliders className="h-4 w-4 text-[var(--ubo-primary)]" />
            Rule &amp; Threshold Studio
          </h2>
          <form onSubmit={handlePublishPolicy} className="mt-4 space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[var(--ubo-on-surface-variant)]">
                  Equity UBO %
                </label>
                <input
                  type="number"
                  value={eqThreshold}
                  onChange={(e) => setEqThreshold(e.target.value)}
                  className="font-mono-tabular mt-1 w-full rounded-lg border border-[var(--ubo-outline)] bg-[var(--ubo-surface)] px-2.5 py-1.5"
                />
              </div>
              <div>
                <label className="block text-[var(--ubo-on-surface-variant)]">
                  High-Risk %
                </label>
                <input
                  type="number"
                  value={hrThreshold}
                  onChange={(e) => setHrThreshold(e.target.value)}
                  className="font-mono-tabular mt-1 w-full rounded-lg border border-[var(--ubo-outline)] bg-[var(--ubo-surface)] px-2.5 py-1.5"
                />
              </div>
            </div>
            <div>
              <label className="block text-[var(--ubo-on-surface-variant)]">
                Shell EDD Cutoff (0–100)
              </label>
              <input
                type="number"
                value={eddCutoff}
                onChange={(e) => setEddCutoff(e.target.value)}
                className="font-mono-tabular mt-1 w-full rounded-lg border border-[var(--ubo-outline)] bg-[var(--ubo-surface)] px-2.5 py-1.5"
              />
            </div>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={smoFallback}
                onChange={(e) => setSmoFallback(e.target.checked)}
              />
              <span>Enable SMO / Control-Prong Fallback</span>
            </label>
            <button
              type="submit"
              className="w-full rounded-lg bg-[var(--ubo-primary)] px-3 py-1.5 font-medium text-[var(--ubo-on-primary)]"
            >
              Publish Policy Version
            </button>
          </form>

          <div className="mt-4 space-y-1.5 border-t border-[var(--ubo-outline)] pt-3 text-xs">
            {policies.slice(0, 4).map((p) => (
              <div key={p.id} className="flex justify-between">
                <span className="font-mono-tabular font-semibold">v{p.version}</span>
                <span className="font-mono-tabular text-[var(--ubo-on-surface-variant)]">
                  UBO {p.equity_threshold_pct}% · EDD ≥{p.shell_edd_cutoff}
                </span>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-xl border border-[var(--ubo-outline)] bg-[var(--ubo-surface-container)] p-5">
          <h2 className="flex items-center gap-2 text-sm font-semibold">
            <KeyRound className="h-4 w-4 text-[var(--ubo-primary)]" />
            Tenant API Keys ({apiKeys.length})
          </h2>
          <form onSubmit={handleCreateKey} className="mt-4 flex gap-2">
            <input
              required
              placeholder="ERP Integration Key"
              value={keyLabel}
              onChange={(e) => setKeyLabel(e.target.value)}
              className="flex-1 rounded-lg border border-[var(--ubo-outline)] bg-[var(--ubo-surface)] px-3 py-1.5 text-xs"
            />
            <button
              type="submit"
              className="rounded-lg bg-[var(--ubo-primary)] px-3 py-1.5 text-xs font-medium text-[var(--ubo-on-primary)]"
            >
              Issue
            </button>
          </form>

          {newRawKey && (
            <div className="mt-3 rounded-lg border border-amber-500/30 bg-amber-500/10 p-2.5 text-[11px]">
              <div className="font-semibold">Copy key now (shown once):</div>
              <div className="font-mono-tabular mt-1 break-all">{newRawKey}</div>
            </div>
          )}

          <ul className="mt-4 divide-y divide-[var(--ubo-outline)] text-xs">
            {apiKeys.map((k) => (
              <li key={k.id} className="flex items-center justify-between py-2">
                <div>
                  <div className="font-medium">{k.label}</div>
                  <div className="text-[11px] text-[var(--ubo-on-surface-variant)]">
                    {k.is_active ? "ACTIVE" : "REVOKED"}
                  </div>
                </div>
                {k.is_active && (
                  <button
                    type="button"
                    onClick={() => handleRevoke(k.id)}
                    className="rounded p-1 text-red-500 hover:bg-red-500/10"
                    aria-label={`Revoke ${k.label}`}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </li>
            ))}
          </ul>
        </section>
      </div>
    </AppShell>
  );
}
