"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { AlertCircle, Network, Plus, Search } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { RiskBadge } from "@/components/RiskBadge";
import { useAuth } from "@/context/AuthContext";
import {
  ApiError,
  EntityItem,
  FuzzyMatch,
  uboApi,
} from "@/lib/api";

const ENTITY_TYPES = [
  "CORP", "LLC", "PLC", "LP", "LLP", "TRUST", "FOUNDATION",
  "ANSTALT", "SPV_PCC", "CHARITY", "SOE", "LISTED", "FUND",
  "PARTNERSHIP", "SOLE_PROP", "SHELL_SUSP",
];

export default function EntitiesPage() {
  const { session } = useAuth();
  const [entities, setEntities] = useState<EntityItem[]>([]);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);

  const [legalName, setLegalName] = useState("");
  const [entityType, setEntityType] = useState("LLC");
  const [jurisdiction, setJurisdiction] = useState("DE");
  const [leiCode, setLeiCode] = useState("");
  const [regNumber, setRegNumber] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [fuzzyMatches, setFuzzyMatches] = useState<FuzzyMatch[]>([]);
  const [lastCreated, setLastCreated] = useState<EntityItem | null>(null);

  async function load() {
    setLoading(true);
    try {
      const rows = await uboApi.listEntities(100);
      setEntities(rows);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (session) load();
  }, [session]);

  async function handleVerify(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    setFuzzyMatches([]);
    setLastCreated(null);
    setSubmitting(true);
    try {
      const res = await uboApi.verifyEntity({
        legal_name: legalName.trim(),
        entity_type: entityType,
        jurisdiction_code: jurisdiction.trim().toUpperCase(),
        reg_number: regNumber.trim() || null,
        lei_code: leiCode.trim().length === 20 ? leiCode.trim() : null,
      });
      setLastCreated(res.entity);
      setFuzzyMatches(res.fuzzy_matches);
      setLegalName("");
      setRegNumber("");
      setLeiCode("");
      await load();
    } catch (err) {
      setFormError(
        err instanceof ApiError ? err.message : "Failed to verify entity"
      );
    } finally {
      setSubmitting(false);
    }
  }

  const filtered = entities.filter(
    (e) =>
      e.legal_name.toLowerCase().includes(query.toLowerCase()) ||
      e.jurisdiction_code.toLowerCase().includes(query.toLowerCase()) ||
      (e.lei_code ?? "").toLowerCase().includes(query.toLowerCase())
  );

  return (
    <AppShell
      title="Entity Registry & Ingestion"
      subtitle="Verify legal entities via GLEIF, pg_trgm deduplication, and Kafka event publishing"
    >
      <div className="grid gap-6 lg:grid-cols-3">
        <section className="rounded-xl border border-[var(--ubo-outline)] bg-[var(--ubo-surface-container)] p-5">
          <h2 className="text-sm font-semibold">Onboard / Verify Entity</h2>
          <p className="mt-1 text-xs text-[var(--ubo-on-surface-variant)]">
            Runs name normalization, trigram fuzzy match, and GLEIF enrichment.
          </p>

          <form onSubmit={handleVerify} className="mt-4 space-y-3.5">
            <div>
              <label className="block text-xs font-medium text-[var(--ubo-on-surface-variant)]">
                Legal Name
              </label>
              <input
                required
                minLength={2}
                value={legalName}
                onChange={(e) => setLegalName(e.target.value)}
                placeholder="Nordic Maritime Holdings GmbH"
                className="mt-1 w-full rounded-lg border border-[var(--ubo-outline)] bg-[var(--ubo-surface)] px-3 py-2 text-sm outline-none focus:border-[var(--ubo-primary)]"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[var(--ubo-on-surface-variant)]">
                  Entity Type
                </label>
                <select
                  value={entityType}
                  onChange={(e) => setEntityType(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[var(--ubo-outline)] bg-[var(--ubo-surface)] px-2.5 py-2 text-sm outline-none focus:border-[var(--ubo-primary)]"
                >
                  {ENTITY_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--ubo-on-surface-variant)]">
                  Jurisdiction (ISO-2)
                </label>
                <input
                  required
                  minLength={2}
                  maxLength={2}
                  value={jurisdiction}
                  onChange={(e) => setJurisdiction(e.target.value.toUpperCase())}
                  className="font-mono-tabular mt-1 w-full rounded-lg border border-[var(--ubo-outline)] bg-[var(--ubo-surface)] px-3 py-2 text-sm uppercase outline-none focus:border-[var(--ubo-primary)]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--ubo-on-surface-variant)]">
                Registration Number (optional)
              </label>
              <input
                value={regNumber}
                onChange={(e) => setRegNumber(e.target.value)}
                placeholder="HRB 149201"
                className="font-mono-tabular mt-1 w-full rounded-lg border border-[var(--ubo-outline)] bg-[var(--ubo-surface)] px-3 py-2 text-sm outline-none focus:border-[var(--ubo-primary)]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--ubo-on-surface-variant)]">
                LEI Code (20 chars, optional)
              </label>
              <input
                maxLength={20}
                value={leiCode}
                onChange={(e) => setLeiCode(e.target.value)}
                placeholder="529900T8BM49AURSDO55"
                className="font-mono-tabular mt-1 w-full rounded-lg border border-[var(--ubo-outline)] bg-[var(--ubo-surface)] px-3 py-2 text-sm outline-none focus:border-[var(--ubo-primary)]"
              />
            </div>

            {formError && (
              <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-700 dark:text-red-300">
                {formError}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-[var(--ubo-primary)] px-4 py-2.5 text-sm font-medium text-[var(--ubo-on-primary)] transition-opacity hover:opacity-95 disabled:opacity-60"
            >
              <Plus className="h-4 w-4" />
              {submitting ? "Verifying…" : "Verify & Register Entity"}
            </button>
          </form>

          {lastCreated && (
            <div className="mt-4 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs">
              Registered <strong>{lastCreated.legal_name}</strong>.{" "}
              <Link
                href={`/entities/${lastCreated.id}`}
                className="font-medium underline"
              >
                Open workbench
              </Link>
            </div>
          )}

          {fuzzyMatches.length > 0 && (
            <div className="mt-3 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs">
              <div className="flex items-center gap-1.5 font-semibold text-amber-700 dark:text-amber-300">
                <AlertCircle className="h-3.5 w-3.5" />
                Potential duplicate matches ({fuzzyMatches.length})
              </div>
              <ul className="mt-1.5 space-y-1">
                {fuzzyMatches.map((m) => (
                  <li key={m.entity_id} className="flex justify-between">
                    <span>{m.legal_name}</span>
                    <span className="font-mono-tabular">
                      {Math.round(m.similarity * 100)}%
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>

        <section className="rounded-xl border border-[var(--ubo-outline)] bg-[var(--ubo-surface-container)] lg:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--ubo-outline)] px-5 py-4">
            <h2 className="text-sm font-semibold">
              Verified Directory ({filtered.length})
            </h2>
            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-[var(--ubo-on-surface-variant)]" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search name, ISO-2, LEI…"
                className="w-full rounded-lg border border-[var(--ubo-outline)] bg-[var(--ubo-surface)] py-1.5 pl-8 pr-3 text-xs outline-none focus:border-[var(--ubo-primary)]"
              />
            </div>
          </div>

          {loading ? (
            <div className="p-8 text-center text-sm text-[var(--ubo-on-surface-variant)]">
              Loading directory…
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[var(--ubo-outline)] bg-[var(--ubo-surface-container-low)] text-xs text-[var(--ubo-on-surface-variant)]">
                  <tr>
                    <th className="px-5 py-3 font-medium">Entity</th>
                    <th className="px-4 py-3 font-medium">Type</th>
                    <th className="px-4 py-3 font-medium">Jurisdiction</th>
                    <th className="px-4 py-3 font-medium">Risk &amp; Shell</th>
                    <th className="px-5 py-3 text-right font-medium">Graph</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--ubo-outline)]">
                  {filtered.map((entity) => (
                    <tr
                      key={entity.id}
                      className="hover:bg-[var(--ubo-surface-container-low)]/60"
                    >
                      <td className="px-5 py-3">
                        <Link
                          href={`/entities/${entity.id}`}
                          className="font-medium hover:text-[var(--ubo-primary)]"
                        >
                          {entity.legal_name}
                        </Link>
                        <div className="text-[11px] text-[var(--ubo-on-surface-variant)]">
                          {entity.status}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs">{entity.entity_type}</td>
                      <td className="font-mono-tabular px-4 py-3 text-xs">
                        {entity.jurisdiction_code}
                      </td>
                      <td className="px-4 py-3">
                        <RiskBadge tier={entity.risk_tier} score={entity.shell_score} />
                      </td>
                      <td className="px-5 py-3 text-right">
                        <Link
                          href={`/entities/${entity.id}/graph`}
                          className="inline-flex items-center gap-1 rounded-md border border-[var(--ubo-outline)] px-2.5 py-1 text-xs font-medium hover:border-[var(--ubo-primary)] hover:text-[var(--ubo-primary)]"
                        >
                          <Network className="h-3.5 w-3.5" />
                          Explore
                        </Link>
                      </td>
                    </tr>
                  ))}
                  {filtered.length === 0 && (
                    <tr>
                      <td
                        colSpan={5}
                        className="px-5 py-8 text-center text-xs text-[var(--ubo-on-surface-variant)]"
                      >
                        No matching entities found.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </AppShell>
  );
}
