"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Crown, Globe2, Plus } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useAuth } from "@/context/AuthContext";
import {
  ApiError,
  RegulatoryPresetItem,
  TenantItem,
  uboApi,
} from "@/lib/api";

export default function SuperAdminPage() {
  const { session } = useAuth();
  const [tenants, setTenants] = useState<TenantItem[]>([]);
  const [presets, setPresets] = useState<RegulatoryPresetItem[]>([]);
  const [error, setError] = useState<string | null>(null);

  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [tier, setTier] = useState<"STARTER" | "GROWTH" | "ENTERPRISE">("ENTERPRISE");
  const [region, setRegion] = useState<"EU" | "US" | "UK">("EU");
  const [preset, setPreset] = useState("EU_AMLD6");
  const [quota, setQuota] = useState("100000");

  const load = useCallback(async () => {
    try {
      const [tRows, pRows] = await Promise.all([
        uboApi.listTenants(),
        uboApi.listPresets(),
      ]);
      setTenants(tRows);
      setPresets(pRows);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to load super-admin data");
    }
  }, []);

  useEffect(() => {
    if (session) load();
  }, [session, load]);

  async function handleCreateTenant(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      await uboApi.createTenant({
        name: name.trim(),
        slug: slug.trim().toLowerCase(),
        tier,
        residency_region: region,
        policy_preset: preset,
        monthly_api_quota: Number(quota) || 25000,
      });
      setName("");
      setSlug("");
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Tenant creation failed");
    }
  }

  return (
    <AppShell
      title="Tier 1 · Platform Super-Admin"
      subtitle="Multi-tenant provisioning, data residency, API quotas & global regulatory presets"
    >
      {error && (
        <div className="mb-4 rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <section className="rounded-xl border border-[var(--ubo-outline)] bg-[var(--ubo-surface-container)] p-5">
          <h2 className="flex items-center gap-2 text-sm font-semibold">
            <Crown className="h-4 w-4 text-[var(--ubo-primary)]" />
            Provision Organization
          </h2>
          <form onSubmit={handleCreateTenant} className="mt-4 space-y-3 text-xs">
            <input
              required
              placeholder="Nordic Bank ASA"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-lg border border-[var(--ubo-outline)] bg-[var(--ubo-surface)] px-3 py-2"
            />
            <input
              required
              pattern="^[a-z0-9-]+$"
              placeholder="nordic-bank"
              value={slug}
              onChange={(e) => setSlug(e.target.value)}
              className="font-mono-tabular w-full rounded-lg border border-[var(--ubo-outline)] bg-[var(--ubo-surface)] px-3 py-2"
            />
            <div className="grid grid-cols-2 gap-2">
              <select
                value={tier}
                onChange={(e) =>
                  setTier(e.target.value as "STARTER" | "GROWTH" | "ENTERPRISE")
                }
                className="rounded-lg border border-[var(--ubo-outline)] bg-[var(--ubo-surface)] px-2 py-2"
              >
                <option value="STARTER">STARTER</option>
                <option value="GROWTH">GROWTH</option>
                <option value="ENTERPRISE">ENTERPRISE</option>
              </select>
              <select
                value={region}
                onChange={(e) => setRegion(e.target.value as "EU" | "US" | "UK")}
                className="rounded-lg border border-[var(--ubo-outline)] bg-[var(--ubo-surface)] px-2 py-2"
              >
                <option value="EU">EU</option>
                <option value="US">US</option>
                <option value="UK">UK</option>
              </select>
            </div>
            <select
              value={preset}
              onChange={(e) => setPreset(e.target.value)}
              className="w-full rounded-lg border border-[var(--ubo-outline)] bg-[var(--ubo-surface)] px-2 py-2"
            >
              {presets.map((p) => (
                <option key={p.code} value={p.code}>
                  {p.code}
                </option>
              ))}
            </select>
            <input
              type="number"
              value={quota}
              onChange={(e) => setQuota(e.target.value)}
              className="font-mono-tabular w-full rounded-lg border border-[var(--ubo-outline)] bg-[var(--ubo-surface)] px-3 py-2"
            />
            <button
              type="submit"
              className="flex w-full items-center justify-center gap-1 rounded-lg bg-[var(--ubo-primary)] px-3 py-2 font-medium text-[var(--ubo-on-primary)]"
            >
              <Plus className="h-3.5 w-3.5" /> Provision Tenant
            </button>
          </form>
        </section>

        <section className="rounded-xl border border-[var(--ubo-outline)] bg-[var(--ubo-surface-container)] p-5 lg:col-span-2">
          <h2 className="flex items-center gap-2 text-sm font-semibold">
            <Globe2 className="h-4 w-4 text-[var(--ubo-primary)]" />
            Platform Tenants ({tenants.length})
          </h2>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[var(--ubo-outline)] text-[var(--ubo-on-surface-variant)]">
                <tr>
                  <th className="py-2 font-medium">Organization</th>
                  <th className="py-2 font-medium">Tier</th>
                  <th className="py-2 font-medium">Region</th>
                  <th className="py-2 font-medium">Preset</th>
                  <th className="py-2 font-medium">Quota/mo</th>
                  <th className="py-2 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--ubo-outline)]">
                {tenants.map((t) => (
                  <tr key={t.id}>
                    <td className="py-2.5 font-medium">
                      {t.name}{" "}
                      <span className="font-mono-tabular text-[11px] text-[var(--ubo-on-surface-variant)]">
                        ({t.slug})
                      </span>
                    </td>
                    <td className="py-2.5">{t.tier}</td>
                    <td className="font-mono-tabular py-2.5">{t.residency_region}</td>
                    <td className="font-mono-tabular py-2.5">{t.policy_preset}</td>
                    <td className="font-mono-tabular py-2.5">
                      {t.monthly_api_quota.toLocaleString()}
                    </td>
                    <td className="py-2.5 font-semibold">{t.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </AppShell>
  );
}
