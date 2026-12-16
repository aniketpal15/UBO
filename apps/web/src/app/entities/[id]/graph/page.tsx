"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  Calculator,
  Plus,
  RefreshCw,
} from "lucide-react";
import dynamic from "next/dynamic";
import { AppShell } from "@/components/AppShell";
import { RiskBadge } from "@/components/RiskBadge";

const OwnershipGraph = dynamic(
  () => import("@/components/OwnershipGraph").then((m) => m.OwnershipGraph),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-[440px] items-center justify-center rounded-lg border border-[var(--ubo-outline)] text-xs text-[var(--ubo-on-surface-variant)]">
        Loading graph canvas…
      </div>
    ),
  },
);
import { useAuth } from "@/context/AuthContext";
import {
  ApiError,
  EntityGraphResponse,
  EntityItem,
  GraphNode,
  UboCalculateResponse,
  uboApi,
} from "@/lib/api";

const EDGE_TYPES = [
  "OWNS_EQUITY",
  "CONTROLS_VOTING",
  "SENIOR_MANAGING_OFFICIAL",
  "TRUST_SETTLOR",
  "TRUST_TRUSTEE",
  "TRUST_BENEFICIARY",
  "TRUST_PROTECTOR",
  "DIRECTOR_OF",
  "NOMINEE_FOR",
];

export default function EntityGraphPage() {
  const params = useParams<{ id: string }>();
  const entityId = params.id;
  const { session } = useAuth();

  const [entity, setEntity] = useState<EntityItem | null>(null);
  const [graph, setGraph] = useState<EntityGraphResponse | null>(null);
  const [selectedNode, setSelectedNode] = useState<GraphNode | null>(null);
  const [uboResult, setUboResult] = useState<UboCalculateResponse | null>(null);
  const [calculating, setCalculating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [sourceId, setSourceId] = useState("person-1");
  const [sourceLabel, setSourceLabel] = useState("");
  const [sourceType, setSourceType] = useState<"NATURAL_PERSON" | "LEGAL_ENTITY">(
    "NATURAL_PERSON"
  );
  const [sourceJurisdiction, setSourceJurisdiction] = useState("DE");
  const [edgeType, setEdgeType] = useState("OWNS_EQUITY");
  const [weightPct, setWeightPct] = useState("50");
  const [addingEdge, setAddingEdge] = useState(false);

  const loadGraph = useCallback(async () => {
    if (!entityId) return;
    try {
      const [ent, g] = await Promise.all([
        uboApi.getEntity(entityId),
        uboApi.getEntityGraph(entityId),
      ]);
      setEntity(ent);
      setGraph(g);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to load graph");
    }
  }, [entityId]);

  useEffect(() => {
    if (session) loadGraph();
  }, [session, loadGraph]);

  async function handleAddEdge(e: React.FormEvent) {
    e.preventDefault();
    if (!entityId) return;
    setAddingEdge(true);
    setError(null);
    try {
      await uboApi.createGraphEdge({
        source_id: sourceId.trim(),
        source_label: sourceLabel.trim(),
        source_type: sourceType,
        source_jurisdiction: sourceJurisdiction.trim().toUpperCase() || null,
        target_id: entityId,
        edge_type: edgeType,
        weight_pct: Number(weightPct) || 0,
      });
      setSourceLabel("");
      await loadGraph();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to create edge");
    } finally {
      setAddingEdge(false);
    }
  }

  async function handleCalculate() {
    if (!entityId) return;
    setCalculating(true);
    setError(null);
    try {
      const res = await uboApi.calculateUbo(entityId);
      setUboResult(res);
      await loadGraph();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "UBO solver failed");
    } finally {
      setCalculating(false);
    }
  }

  return (
    <AppShell
      title={entity ? `Graph Explorer · ${entity.legal_name}` : "Ownership Graph Explorer"}
      subtitle="Neo4j multi-hop subgraph, Leontief matrix solver & S1–S12 shell unmasking"
      actions={
        <button
          type="button"
          onClick={handleCalculate}
          disabled={calculating}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--ubo-primary)] px-3.5 py-2 text-xs font-medium text-[var(--ubo-on-primary)] disabled:opacity-60"
        >
          {calculating ? (
            <RefreshCw className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Calculator className="h-3.5 w-3.5" />
          )}
          {calculating ? "Solving UBO…" : "Run Leontief UBO Solver"}
        </button>
      }
    >
      <Link
        href={`/entities/${entityId}`}
        className="mb-4 inline-flex items-center gap-1.5 text-xs font-medium text-[var(--ubo-on-surface-variant)] hover:text-[var(--ubo-on-surface)]"
      >
        <ArrowLeft className="h-3.5 w-3.5" /> Back to entity workbench
      </Link>

      {error && (
        <div className="mb-4 rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <section className="rounded-xl border border-[var(--ubo-outline)] bg-[var(--ubo-surface-container)] p-4">
            <div className="mb-3 flex items-center justify-between">
              <div className="text-xs text-[var(--ubo-on-surface-variant)]">
                Nodes: <strong className="font-mono-tabular">{graph?.nodes.length ?? 0}</strong> ·
                Edges: <strong className="font-mono-tabular">{graph?.edges.length ?? 0}</strong>
              </div>
              {selectedNode && (
                <div className="rounded-md bg-[var(--ubo-surface-container-low)] px-2.5 py-1 text-xs">
                  Selected: <strong>{selectedNode.label}</strong> ({selectedNode.node_type})
                </div>
              )}
            </div>
            <OwnershipGraph
              nodes={graph?.nodes ?? []}
              edges={graph?.edges ?? []}
              targetEntityId={entityId}
              onSelectNode={setSelectedNode}
            />
          </section>

          {uboResult && (
            <section className="rounded-xl border border-[var(--ubo-outline)] bg-[var(--ubo-surface-container)] p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-semibold">
                    Resolved Beneficial Owners (Threshold {uboResult.threshold_pct}%)
                  </h2>
                  <p className="text-xs text-[var(--ubo-on-surface-variant)]">
                    Max depth: {uboResult.max_depth} · Circular SCCs:{" "}
                    {uboResult.circular_sccs_detected} · SMO fallback:{" "}
                    {uboResult.smo_fallback_used ? "Yes" : "No"}
                  </p>
                </div>
                <RiskBadge tier={uboResult.risk_tier} score={uboResult.shell_score} />
              </div>

              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[var(--ubo-outline)] text-[var(--ubo-on-surface-variant)]">
                    <tr>
                      <th className="py-2 font-medium">Natural Person</th>
                      <th className="py-2 font-medium">Effective Equity</th>
                      <th className="py-2 font-medium">Prongs</th>
                      <th className="py-2 font-medium">UBO</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--ubo-outline)]">
                    {uboResult.ubos.map((u) => (
                      <tr key={u.person_id}>
                        <td className="py-2.5 font-medium">{u.name}</td>
                        <td className="font-mono-tabular py-2.5">
                          {u.effective_equity_pct.toFixed(2)}%
                        </td>
                        <td className="py-2.5">{u.prongs.join(", ")}</td>
                        <td className="py-2.5 font-semibold">
                          {u.is_ubo ? "YES" : "NO"}
                        </td>
                      </tr>
                    ))}
                    {uboResult.ubos.length === 0 && (
                      <tr>
                        <td colSpan={4} className="py-4 text-center text-[var(--ubo-on-surface-variant)]">
                          No natural person owners found yet. Add ownership edges on the right.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              {uboResult.triggered_flags.length > 0 && (
                <div className="mt-4 space-y-2 border-t border-[var(--ubo-outline)] pt-4">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-600 dark:text-amber-400">
                    <AlertTriangle className="h-3.5 w-3.5" />
                    Triggered Shell Red-Flags ({uboResult.triggered_flags.length})
                  </div>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {uboResult.triggered_flags.map((f) => (
                      <div
                        key={f.code}
                        className="rounded-lg border border-[var(--ubo-outline)] bg-[var(--ubo-surface-container-low)] p-2.5 text-xs"
                      >
                        <div className="font-semibold">
                          {f.code}: {f.title} (+{f.weight})
                        </div>
                        <div className="mt-0.5 text-[11px] text-[var(--ubo-on-surface-variant)]">
                          {f.detail}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </section>
          )}
        </div>

        <section className="h-fit rounded-xl border border-[var(--ubo-outline)] bg-[var(--ubo-surface-container)] p-5">
          <h2 className="text-sm font-semibold">Add Ownership / Control Edge</h2>
          <p className="mt-1 text-xs text-[var(--ubo-on-surface-variant)]">
            Persists tenant-scoped edge in Neo4j 5.x for Leontief calculation.
          </p>

          <form onSubmit={handleAddEdge} className="mt-4 space-y-3">
            <div>
              <label className="block text-xs font-medium text-[var(--ubo-on-surface-variant)]">
                Source ID
              </label>
              <input
                required
                value={sourceId}
                onChange={(e) => setSourceId(e.target.value)}
                className="font-mono-tabular mt-1 w-full rounded-lg border border-[var(--ubo-outline)] bg-[var(--ubo-surface)] px-3 py-2 text-xs"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--ubo-on-surface-variant)]">
                Source Name / Label
              </label>
              <input
                required
                value={sourceLabel}
                onChange={(e) => setSourceLabel(e.target.value)}
                placeholder="Elena Vance"
                className="mt-1 w-full rounded-lg border border-[var(--ubo-outline)] bg-[var(--ubo-surface)] px-3 py-2 text-xs"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-medium text-[var(--ubo-on-surface-variant)]">
                  Source Type
                </label>
                <select
                  value={sourceType}
                  onChange={(e) =>
                    setSourceType(
                      e.target.value as "NATURAL_PERSON" | "LEGAL_ENTITY"
                    )
                  }
                  className="mt-1 w-full rounded-lg border border-[var(--ubo-outline)] bg-[var(--ubo-surface)] px-2 py-2 text-xs"
                >
                  <option value="NATURAL_PERSON">NATURAL_PERSON</option>
                  <option value="LEGAL_ENTITY">LEGAL_ENTITY</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--ubo-on-surface-variant)]">
                  Jurisdiction
                </label>
                <input
                  maxLength={2}
                  value={sourceJurisdiction}
                  onChange={(e) =>
                    setSourceJurisdiction(e.target.value.toUpperCase())
                  }
                  className="font-mono-tabular mt-1 w-full rounded-lg border border-[var(--ubo-outline)] bg-[var(--ubo-surface)] px-3 py-2 text-xs uppercase"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-medium text-[var(--ubo-on-surface-variant)]">
                  Edge Type
                </label>
                <select
                  value={edgeType}
                  onChange={(e) => setEdgeType(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[var(--ubo-outline)] bg-[var(--ubo-surface)] px-2 py-2 text-xs"
                >
                  {EDGE_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--ubo-on-surface-variant)]">
                  Weight (%)
                </label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  step="0.01"
                  value={weightPct}
                  onChange={(e) => setWeightPct(e.target.value)}
                  className="font-mono-tabular mt-1 w-full rounded-lg border border-[var(--ubo-outline)] bg-[var(--ubo-surface)] px-3 py-2 text-xs"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={addingEdge}
              className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-[var(--ubo-primary)] bg-[var(--ubo-primary-container)] px-4 py-2 text-xs font-semibold text-[var(--ubo-primary)] disabled:opacity-60"
            >
              <Plus className="h-3.5 w-3.5" />
              {addingEdge ? "Adding Edge…" : "Add Graph Edge"}
            </button>
          </form>
        </section>
      </div>
    </AppShell>
  );
}
