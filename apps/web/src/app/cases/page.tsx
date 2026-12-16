"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  ClipboardCheck,
  ShieldAlert,
  Sparkles,
  XCircle,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useAuth } from "@/context/AuthContext";
import {
  ApiError,
  EntityItem,
  RecommendationItem,
  ScreeningRunResponse,
  VerificationCaseItem,
  uboApi,
} from "@/lib/api";

export default function CasesPage() {
  const { session } = useAuth();
  const [cases, setCases] = useState<VerificationCaseItem[]>([]);
  const [entities, setEntities] = useState<EntityItem[]>([]);
  const [selectedEntityId, setSelectedEntityId] = useState("");
  const [caseType, setCaseType] = useState<"ONBOARDING" | "DELTA_ALERT" | "EDD">("EDD");
  const [rationale, setRationale] = useState("Verified corporate structure & source of wealth.");
  const [screening, setScreening] = useState<ScreeningRunResponse | null>(null);
  const [recs, setRecs] = useState<RecommendationItem[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const [cRows, eRows] = await Promise.all([
        uboApi.listCases(50),
        uboApi.listEntities(100),
      ]);
      setCases(cRows);
      setEntities(eRows);
      if (!selectedEntityId && eRows.length > 0) {
        setSelectedEntityId(eRows[0].id);
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to load cases");
    }
  }, [selectedEntityId]);

  useEffect(() => {
    if (session) load();
  }, [session, load]);

  async function handleOpenCase(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedEntityId) return;
    setBusy(true);
    setError(null);
    try {
      await uboApi.createCase(selectedEntityId, caseType);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to open case");
    } finally {
      setBusy(false);
    }
  }

  async function handleCaseAction(
    caseId: string,
    action: "propose" | "approve" | "reject"
  ) {
    setBusy(true);
    setError(null);
    try {
      if (action === "propose") await uboApi.proposeCase(caseId, rationale);
      if (action === "approve") await uboApi.approveCase(caseId, rationale);
      if (action === "reject") await uboApi.rejectCase(caseId, rationale);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Case action failed");
    } finally {
      setBusy(false);
    }
  }

  async function handleRunComplianceTools() {
    if (!selectedEntityId) return;
    setBusy(true);
    setError(null);
    try {
      const [sRes, rRes] = await Promise.all([
        uboApi.runScreening(selectedEntityId),
        uboApi.generateRecommendations(selectedEntityId),
      ]);
      setScreening(sRes);
      setRecs(rRes.recommendations);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Compliance run failed");
    } finally {
      setBusy(false);
    }
  }

  async function handleRecAction(recId: string, action: "ACCEPT" | "DISMISS") {
    try {
      await uboApi.actRecommendation(
        recId,
        action,
        action === "DISMISS" ? "Dismissed by compliance analyst" : undefined
      );
      setRecs((prev) =>
        prev.map((r) => (r.id === recId ? { ...r, analyst_action: action } : r))
      );
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to update recommendation");
    }
  }

  const entityName = (id: string) =>
    entities.find((e) => e.id === id)?.legal_name ?? id.slice(0, 8);

  return (
    <AppShell
      title="EDD & 4-Eyes Case Queue"
      subtitle="Maker-Checker verification workflow, OFAC 50% screening & R1–R5 hybrid recommendations"
    >
      {error && (
        <div className="mb-4 rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <section className="rounded-xl border border-[var(--ubo-outline)] bg-[var(--ubo-surface-container)] p-5">
          <h2 className="text-sm font-semibold">Entity Compliance Workbench</h2>
          <form onSubmit={handleOpenCase} className="mt-4 space-y-3">
            <div>
              <label className="block text-xs font-medium text-[var(--ubo-on-surface-variant)]">
                Target Entity
              </label>
              <select
                value={selectedEntityId}
                onChange={(e) => setSelectedEntityId(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[var(--ubo-outline)] bg-[var(--ubo-surface)] px-3 py-2 text-xs"
              >
                {entities.map((ent) => (
                  <option key={ent.id} value={ent.id}>
                    {ent.legal_name} ({ent.jurisdiction_code})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--ubo-on-surface-variant)]">
                Case Type
              </label>
              <select
                value={caseType}
                onChange={(e) =>
                  setCaseType(e.target.value as "ONBOARDING" | "DELTA_ALERT" | "EDD")
                }
                className="mt-1 w-full rounded-lg border border-[var(--ubo-outline)] bg-[var(--ubo-surface)] px-3 py-2 text-xs"
              >
                <option value="EDD">EDD (Enhanced Due Diligence)</option>
                <option value="ONBOARDING">ONBOARDING</option>
                <option value="DELTA_ALERT">DELTA_ALERT</option>
              </select>
            </div>

            <div className="flex gap-2">
              <button
                type="submit"
                disabled={busy || !selectedEntityId}
                className="flex-1 rounded-lg bg-[var(--ubo-primary)] px-3 py-2 text-xs font-medium text-[var(--ubo-on-primary)] disabled:opacity-60"
              >
                Open Case
              </button>
              <button
                type="button"
                disabled={busy || !selectedEntityId}
                onClick={handleRunComplianceTools}
                className="flex-1 rounded-lg border border-[var(--ubo-primary)] bg-[var(--ubo-primary-container)] px-3 py-2 text-xs font-semibold text-[var(--ubo-primary)] disabled:opacity-60"
              >
                Screen &amp; Recommend
              </button>
            </div>
          </form>

          <div className="mt-5 border-t border-[var(--ubo-outline)] pt-4">
            <label className="block text-xs font-medium text-[var(--ubo-on-surface-variant)]">
              Maker / Checker Decision Rationale
            </label>
            <textarea
              rows={3}
              value={rationale}
              onChange={(e) => setRationale(e.target.value)}
              className="mt-1 w-full rounded-lg border border-[var(--ubo-outline)] bg-[var(--ubo-surface)] px-3 py-2 text-xs"
            />
          </div>
        </section>

        <section className="rounded-xl border border-[var(--ubo-outline)] bg-[var(--ubo-surface-container)] lg:col-span-2">
          <div className="flex items-center justify-between border-b border-[var(--ubo-outline)] px-5 py-4">
            <div className="flex items-center gap-2">
              <ClipboardCheck className="h-4 w-4 text-[var(--ubo-primary)]" />
              <h2 className="text-sm font-semibold">4-Eyes Verification Queue ({cases.length})</h2>
            </div>
            <span className="text-xs text-[var(--ubo-on-surface-variant)]">
              Maker ≠ Checker enforced by RBAC
            </span>
          </div>

          <div className="divide-y divide-[var(--ubo-outline)]">
            {cases.map((c) => (
              <div key={c.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 text-xs">
                <div>
                  <div className="font-semibold">{entityName(c.entity_id)}</div>
                  <div className="mt-0.5 text-[var(--ubo-on-surface-variant)]">
                    {c.case_type} · Status: <strong>{c.status}</strong>
                  </div>
                  {c.decision_rationale && (
                    <div className="mt-1 text-[11px] text-[var(--ubo-on-surface-variant)]">
                      “{c.decision_rationale}”
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <Link
                    href={`/cases/${c.id}`}
                    className="rounded-lg border border-[var(--ubo-outline)] px-2.5 py-1 text-[11px] font-medium hover:bg-[var(--ubo-surface-variant)]"
                  >
                    Workbench
                  </Link>
                  {c.status === "OPEN" && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleCaseAction(c.id, "propose")}
                      className="rounded-md border border-[var(--ubo-outline)] px-2.5 py-1 font-medium hover:border-[var(--ubo-primary)]"
                    >
                      Propose (Maker)
                    </button>
                  )}
                  {c.status === "MAKER_PROPOSED" && (
                    <>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleCaseAction(c.id, "approve")}
                        className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-2.5 py-1 font-medium text-white"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Approve
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleCaseAction(c.id, "reject")}
                        className="inline-flex items-center gap-1 rounded-md bg-red-600 px-2.5 py-1 font-medium text-white"
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        Reject
                      </button>
                    </>
                  )}
                </div>
              </div>
            ))}
            {cases.length === 0 && (
              <div className="p-8 text-center text-xs text-[var(--ubo-on-surface-variant)]">
                No open cases. Select an entity and click “Open Case”.
              </div>
            )}
          </div>
        </section>
      </div>

      {(screening || recs.length > 0) && (
        <div className="mt-6 grid gap-6 lg:grid-cols-2">
          {screening && (
            <section className="rounded-xl border border-[var(--ubo-outline)] bg-[var(--ubo-surface-container)] p-5">
              <div className="flex items-center justify-between">
                <h3 className="flex items-center gap-1.5 text-sm font-semibold">
                  <ShieldAlert className="h-4 w-4 text-amber-500" />
                  OFAC / Sanctions Screening
                </h3>
                <span className="font-mono-tabular text-xs">
                  Aggregate: {screening.aggregate_sanctioned_pct.toFixed(1)}% · OFAC 50%:{" "}
                  {screening.ofac_50_rule_triggered ? "TRIGGERED" : "CLEAR"}
                </span>
              </div>
              <div className="mt-3 space-y-2 text-xs">
                {screening.hits.map((h) => (
                  <div
                    key={h.id}
                    className="flex items-center justify-between rounded-lg border border-[var(--ubo-outline)] p-2.5"
                  >
                    <div>
                      <strong>{h.list_source}</strong> · Score{" "}
                      <span className="font-mono-tabular">{h.match_score}</span> ({h.status})
                    </div>
                  </div>
                ))}
                {screening.hits.length === 0 && (
                  <p className="text-[var(--ubo-on-surface-variant)]">
                    No sanctions or PEP hits matched.
                  </p>
                )}
              </div>
            </section>
          )}

          {recs.length > 0 && (
            <section className="rounded-xl border border-[var(--ubo-outline)] bg-[var(--ubo-surface-container)] p-5">
              <h3 className="flex items-center gap-1.5 text-sm font-semibold">
                <Sparkles className="h-4 w-4 text-[var(--ubo-primary)]" />
                Hybrid Recommendations (R1–R5)
              </h3>
              <div className="mt-3 space-y-2.5 text-xs">
                {recs.map((r) => (
                  <div
                    key={r.id}
                    className="rounded-lg border border-[var(--ubo-outline)] p-3"
                  >
                    <div className="flex items-center justify-between">
                      <strong>
                        {r.rec_type}: {r.title}
                      </strong>
                      <span className="font-mono-tabular text-[var(--ubo-on-surface-variant)]">
                        {Math.round(r.confidence * 100)}% conf
                      </span>
                    </div>
                    <p className="mt-1 text-[var(--ubo-on-surface-variant)]">
                      {r.rationale}
                    </p>
                    <div className="mt-2 flex items-center gap-2">
                      {r.analyst_action ? (
                        <span className="font-semibold text-[var(--ubo-primary)]">
                          Actioned: {r.analyst_action}
                        </span>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => handleRecAction(r.id, "ACCEPT")}
                            className="rounded border border-[var(--ubo-primary)] px-2 py-0.5 text-[11px] font-medium text-[var(--ubo-primary)]"
                          >
                            Accept
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRecAction(r.id, "DISMISS")}
                            className="rounded border border-[var(--ubo-outline)] px-2 py-0.5 text-[11px]"
                          >
                            Dismiss
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}
    </AppShell>
  );
}
