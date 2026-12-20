"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Sliders } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useAuth } from "@/context/AuthContext";
import { ApiError, CompliancePolicyItem, uboApi } from "@/lib/api";

export default function AdminRulesPage() {
  const { session } = useAuth();
  const [policies, setPolicies] = useState<CompliancePolicyItem[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [eqThreshold, setEqThreshold] = useState("25");
  const [hrThreshold, setHrThreshold] = useState("10");
  const [eddCutoff, setEddCutoff] = useState("60");
  const [smoFallback, setSmoFallback] = useState(true);

  const loadPolicies = useCallback(async () => {
    try {
      setPolicies(await uboApi.listPolicies());
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to load policies");
    }
  }, []);

  useEffect(() => {
    if (session) loadPolicies();
  }, [session, loadPolicies]);

  async function handlePublishPolicy(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    try {
      await uboApi.publishPolicy({
        equity_threshold_pct: Number(eqThreshold) || 25,
        high_risk_threshold_pct: Number(hrThreshold) || 10,
        shell_edd_cutoff: Number(eddCutoff) || 60,
        auto_approve_conf: 0.9,
        enable_smo_fallback: smoFallback,
      });
      await loadPolicies();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Policy publish failed");
    }
  }

  return (
    <AppShell
      title="Admin: Rules & Threshold"
      subtitle="Configure and publish tenant compliance policy versions"
    >
      {error && (
        <div role="alert" className="mb-4 rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      <section className="w-full rounded-xl border border-[var(--ubo-outline)] bg-[var(--ubo-surface-container)] p-5">
        <h2 className="flex items-center gap-2 text-sm font-semibold">
          <Sliders className="h-4 w-4 text-[var(--ubo-primary)]" />
          Rule &amp; Threshold Studio
        </h2>
        <form onSubmit={handlePublishPolicy} className="mt-5 space-y-4 text-sm">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs text-[var(--ubo-on-surface-variant)]">
                Equity UBO %
              </label>
              <input
                type="number"
                min={1}
                max={100}
                value={eqThreshold}
                onChange={(event) => setEqThreshold(event.target.value)}
                className="font-mono-tabular mt-1.5 w-full rounded-lg border border-[var(--ubo-outline)] bg-[var(--ubo-surface)] px-3 py-2"
              />
            </div>
            <div>
              <label className="block text-xs text-[var(--ubo-on-surface-variant)]">
                High-Risk %
              </label>
              <input
                type="number"
                min={1}
                max={100}
                value={hrThreshold}
                onChange={(event) => setHrThreshold(event.target.value)}
                className="font-mono-tabular mt-1.5 w-full rounded-lg border border-[var(--ubo-outline)] bg-[var(--ubo-surface)] px-3 py-2"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs text-[var(--ubo-on-surface-variant)]">
              Shell EDD Cutoff (0–100)
            </label>
            <input
              type="number"
              min={10}
              max={100}
              value={eddCutoff}
              onChange={(event) => setEddCutoff(event.target.value)}
              className="font-mono-tabular mt-1.5 w-full rounded-lg border border-[var(--ubo-outline)] bg-[var(--ubo-surface)] px-3 py-2"
            />
          </div>
          <label className="flex items-center gap-2 text-xs">
            <input
              type="checkbox"
              checked={smoFallback}
              onChange={(event) => setSmoFallback(event.target.checked)}
            />
            <span>Enable SMO / Control-Prong Fallback</span>
          </label>
          <button
            type="submit"
            className="w-full rounded-lg bg-[var(--ubo-primary)] px-4 py-2.5 text-sm font-semibold text-[var(--ubo-on-primary)]"
          >
            Publish Policy Version
          </button>
        </form>

        <div className="mt-5 space-y-2 border-t border-[var(--ubo-outline)] pt-4 text-sm">
          <h3 className="text-xs font-semibold text-[var(--ubo-on-surface-variant)]">
            Published Versions
          </h3>
          {policies.slice(0, 10).map((policy) => (
            <div key={policy.id} className="flex justify-between gap-4">
              <span className="font-mono-tabular font-semibold">v{policy.version}</span>
              <span className="font-mono-tabular text-xs text-[var(--ubo-on-surface-variant)]">
                UBO {policy.equity_threshold_pct}% · EDD ≥{policy.shell_edd_cutoff}
              </span>
            </div>
          ))}
        </div>
      </section>
    </AppShell>
  );
}
