"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  CheckCircle2,
  Network,
  Plus,
  ShieldAlert,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { RiskBadge } from "@/components/RiskBadge";
import { useAuth } from "@/context/AuthContext";
import { EntityItem, uboApi } from "@/lib/api";

export default function CommandCenterPage() {
  const { session } = useAuth();
  const [entities, setEntities] = useState<EntityItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!session) return;
    let active = true;
    uboApi
      .listEntities(100)
      .then((rows) => {
        if (active) setEntities(rows);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Failed to load entities");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [session]);

  const total = entities.length;
  const verified = entities.filter((e) => e.status === "VERIFIED").length;
  const eddRequired = entities.filter((e) => e.status === "EDD_REQUIRED").length;
  const highOrCritical = entities.filter(
    (e) => e.risk_tier === "HIGH" || e.risk_tier === "CRITICAL"
  ).length;
  const avgShellScore =
    total > 0
      ? Math.round(entities.reduce((acc, e) => acc + e.shell_score, 0) / total)
      : 0;

  return (
    <AppShell
      title="Compliance Command Center"
      subtitle="Real-time beneficial ownership telemetry & entity risk posture"
      actions={
        <Link
          href="/entities"
          className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--ubo-primary)] px-3.5 py-2 text-xs font-medium text-[var(--ubo-on-primary)] transition-opacity hover:opacity-95"
        >
          <Plus className="h-3.5 w-3.5" />
          Verify Entity
        </Link>
      }
    >
      {error && (
        <div className="mb-5 rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          label="Tracked Legal Entities"
          value={loading ? "—" : String(total)}
          icon={<Building2 className="h-4 w-4 text-[var(--ubo-primary)]" />}
          hint="RLS tenant-scoped registry"
        />
        <KpiCard
          label="Verified Clear"
          value={loading ? "—" : String(verified)}
          icon={<CheckCircle2 className="h-4 w-4 text-emerald-500" />}
          hint="Below EDD shell threshold"
        />
        <KpiCard
          label="EDD Escalations"
          value={loading ? "—" : String(eddRequired)}
          icon={<AlertTriangle className="h-4 w-4 text-amber-500" />}
          hint="Pending enhanced due diligence"
        />
        <KpiCard
          label="High / Critical Risk"
          value={loading ? "—" : String(highOrCritical)}
          icon={<ShieldAlert className="h-4 w-4 text-red-500" />}
          hint={`Avg shell score: ${avgShellScore}/100`}
        />
      </div>

      <section className="mt-6 rounded-xl border border-[var(--ubo-outline)] bg-[var(--ubo-surface-container)]">
        <div className="flex items-center justify-between border-b border-[var(--ubo-outline)] px-5 py-4">
          <div>
            <h2 className="text-sm font-semibold">Recent Corporate Entities</h2>
            <p className="text-xs text-[var(--ubo-on-surface-variant)]">
              Select an entity to inspect cap-table uploads or run the Leontief UBO solver
            </p>
          </div>
          <Link
            href="/entities"
            className="inline-flex items-center gap-1 text-xs font-medium text-[var(--ubo-primary)] hover:underline"
          >
            View directory <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        {loading ? (
          <div className="p-8 text-center text-sm text-[var(--ubo-on-surface-variant)]">
            Loading tenant entities…
          </div>
        ) : entities.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm font-medium">No corporate entities registered yet</p>
            <p className="mt-1 text-xs text-[var(--ubo-on-surface-variant)]">
              Onboard your first entity via GLEIF lookup or manual registration.
            </p>
            <Link
              href="/entities"
              className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-[var(--ubo-primary)] px-4 py-2 text-xs font-medium text-[var(--ubo-on-primary)]"
            >
              <Plus className="h-3.5 w-3.5" />
              Onboard Entity
            </Link>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[var(--ubo-outline)] bg-[var(--ubo-surface-container-low)] text-xs text-[var(--ubo-on-surface-variant)]">
                <tr>
                  <th className="px-5 py-3 font-medium">Legal Name</th>
                  <th className="px-4 py-3 font-medium">Type</th>
                  <th className="px-4 py-3 font-medium">Jurisdiction</th>
                  <th className="px-4 py-3 font-medium">Risk &amp; Shell</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-5 py-3 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--ubo-outline)]">
                {entities.slice(0, 8).map((entity) => (
                  <tr
                    key={entity.id}
                    className="hover:bg-[var(--ubo-surface-container-low)]/60"
                  >
                    <td className="px-5 py-3.5">
                      <Link
                        href={`/entities/${entity.id}`}
                        className="font-medium hover:text-[var(--ubo-primary)]"
                      >
                        {entity.legal_name}
                      </Link>
                      {entity.lei_code && (
                        <div className="font-mono-tabular text-[11px] text-[var(--ubo-on-surface-variant)]">
                          LEI {entity.lei_code}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-xs">{entity.entity_type}</td>
                    <td className="font-mono-tabular px-4 py-3.5 text-xs">
                      {entity.jurisdiction_code}
                    </td>
                    <td className="px-4 py-3.5">
                      <RiskBadge tier={entity.risk_tier} score={entity.shell_score} />
                    </td>
                    <td className="px-4 py-3.5 text-xs font-medium">{entity.status}</td>
                    <td className="px-5 py-3.5 text-right">
                      <Link
                        href={`/entities/${entity.id}/graph`}
                        className="inline-flex items-center gap-1 rounded-md border border-[var(--ubo-outline)] px-2.5 py-1 text-xs font-medium hover:border-[var(--ubo-primary)] hover:text-[var(--ubo-primary)]"
                      >
                        <Network className="h-3.5 w-3.5" />
                        Graph
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </AppShell>
  );
}

function KpiCard({
  label,
  value,
  icon,
  hint,
}: {
  label: string;
  value: string;
  icon: React.ReactNode;
  hint: string;
}) {
  return (
    <div className="rounded-xl border border-[var(--ubo-outline)] bg-[var(--ubo-surface-container)] p-5">
      <div className="flex items-center justify-between text-xs text-[var(--ubo-on-surface-variant)]">
        <span>{label}</span>
        {icon}
      </div>
      <div className="font-mono-tabular mt-2 text-2xl font-semibold tracking-tight">
        {value}
      </div>
      <div className="mt-1 text-[11px] text-[var(--ubo-on-surface-variant)]">
        {hint}
      </div>
    </div>
  );
}
