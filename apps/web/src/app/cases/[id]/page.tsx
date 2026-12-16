"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  CheckCircle2,
  ClipboardCheck,
  Network,
  ShieldAlert,
  Sparkles,
  XCircle,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { RiskBadge } from "@/components/RiskBadge";
import { useAuth } from "@/context/AuthContext";
import {
  ApiError,
  EntityItem,
  RecommendationItem,
  ScreeningRunResponse,
  UboCalculateResponse,
  VerificationCaseItem,
  uboApi,
} from "@/lib/api";

export default function CaseWorkbenchPage() {
  const params = useParams<{ id: string }>();
  const caseId = params?.id ?? "";
  const { session } = useAuth();

  const [caseItem, setCaseItem] = useState<VerificationCaseItem | null>(null);
  const [entity, setEntity] = useState<EntityItem | null>(null);
  const [uboResult, setUboResult] = useState<UboCalculateResponse | null>(null);
  const [screening, setScreening] = useState<ScreeningRunResponse | null>(null);
  const [recs, setRecs] = useState<RecommendationItem[]>([]);
  const [rationale, setRationale] = useState("Completed 4-eyes EDD review and verified UBO trail.");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!caseId) return;
    try {
      const rows = await uboApi.listCases(100);
      const found = rows.find((c) => c.id === caseId) ?? null;
      setCaseItem(found);
      if (found) {
        const ent = await uboApi.getEntity(found.entity_id);
        setEntity(ent);
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to load case workbench");
    }
  }, [caseId]);

  useEffect(() => {
    if (session) load();
  }, [session, load]);

  async function runAction(fn: () => Promise<unknown>) {
    setBusy(true);
    setError(null);
    try {
      await fn();
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Action failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <AppShell
      title="Case Investigation Workbench"
      subtitle={caseItem ? `Case ${caseItem.id.slice(0, 8)}… · ${caseItem.case_type}` : "EDD & 4-Eyes Decision Desk"}
      actions={
        <div className="flex items-center gap-2">
          {entity && (
            <Link
              href={`/entities/${entity.id}/graph`}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--ubo-primary)] px-3 py-1.5 text-xs font-medium text-[var(--ubo-on-primary)]"
            >
              <Network className="h-3.5 w-3.5" />
              Graph Explorer
            </Link>
          )}
          <Link
            href="/cases"
            className="rounded-lg border border-[var(--ubo-outline)] px-3 py-1.5 text-xs font-medium"
          >
            All Cases
          </Link>
        </div>
      }
    >
      {error && (
        <div className="mb-4 rounded-lg border border-[var(--ubo-danger)]/40 bg-[var(--ubo-danger)]/10 px-4 py-2.5 text-xs text-[var(--ubo-danger)]">
          {error}
        </div>
      )}

      {!caseItem ? (
        <div className="rounded-xl border border-[var(--ubo-outline)] bg-[var(--ubo-surface-container)] p-6 text-sm text-[var(--ubo-on-surface-variant)]">
          Loading case details…
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-5">
            <div className="rounded-xl border border-[var(--ubo-outline)] bg-[var(--ubo-surface-container)] p-5">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2 text-sm font-semibold">
                  <ClipboardCheck className="h-4 w-4 text-[var(--ubo-primary)]" />
                  Case Metadata
                </span>
                <span className="rounded-full bg-[var(--ubo-primary-container)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--ubo-on-primary-container)]">
                  {caseItem.status}
                </span>
              </div>
              <dl className="mt-3 space-y-1.5 text-xs">
                <div className="flex justify-between">
                  <dt className="text-[var(--ubo-on-surface-variant)]">Case ID</dt>
                  <dd className="font-mono">{caseItem.id}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[var(--ubo-on-surface-variant)]">Type</dt>
                  <dd>{caseItem.case_type}</dd>
                </div>
                {entity && (
                  <>
                    <div className="flex justify-between">
                      <dt className="text-[var(--ubo-on-surface-variant)]">Subject Entity</dt>
                      <dd className="font-medium">{entity.legal_name}</dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-[var(--ubo-on-surface-variant)]">Risk Tier</dt>
                      <dd><RiskBadge tier={entity.risk_tier} /></dd>
                    </div>
                  </>
                )}
              </dl>
            </div>

            <div className="rounded-xl border border-[var(--ubo-outline)] bg-[var(--ubo-surface-container)] p-5 space-y-3">
              <div className="text-sm font-semibold">4-Eyes Maker-Checker Decision</div>
              <textarea
                rows={3}
                value={rationale}
                onChange={(e) => setRationale(e.target.value)}
                className="w-full rounded-lg border border-[var(--ubo-outline)] bg-[var(--ubo-surface)] p-2.5 text-xs outline-none focus:border-[var(--ubo-primary)]"
              />
              <div className="flex flex-wrap gap-2">
                <button
                  disabled={busy}
                  onClick={() => runAction(() => uboApi.proposeCase(caseItem.id, rationale))}
                  className="rounded-lg border border-[var(--ubo-primary)] px-3 py-1.5 text-xs font-medium text-[var(--ubo-primary)] hover:bg-[var(--ubo-primary)]/10"
                >
                  Propose (Maker)
                </button>
                <button
                  disabled={busy}
                  onClick={() => runAction(() => uboApi.approveCase(caseItem.id, rationale))}
                  className="inline-flex items-center gap-1 rounded-lg bg-[var(--ubo-success)] px-3 py-1.5 text-xs font-medium text-white"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Approve (Checker)
                </button>
                <button
                  disabled={busy}
                  onClick={() => runAction(() => uboApi.rejectCase(caseItem.id, rationale))}
                  className="inline-flex items-center gap-1 rounded-lg bg-[var(--ubo-danger)] px-3 py-1.5 text-xs font-medium text-white"
                >
                  <XCircle className="h-3.5 w-3.5" />
                  Reject
                </button>
              </div>
            </div>
          </div>

          <div className="space-y-4 lg:col-span-7">
            <div className="rounded-xl border border-[var(--ubo-outline)] bg-[var(--ubo-surface-container)] p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-sm font-semibold">Automated Compliance Diagnostics</div>
                {entity && (
                  <div className="flex flex-wrap gap-2">
                    <button
                      disabled={busy}
                      onClick={() =>
                        runAction(async () => setUboResult(await uboApi.calculateUbo(entity.id)))
                      }
                      className="rounded-lg border border-[var(--ubo-outline)] px-2.5 py-1 text-xs font-medium hover:bg-[var(--ubo-surface-variant)]"
                    >
                      Run Leontief UBO
                    </button>
                    <button
                      disabled={busy}
                      onClick={() =>
                        runAction(async () => setScreening(await uboApi.runScreening(entity.id)))
                      }
                      className="inline-flex items-center gap-1 rounded-lg border border-[var(--ubo-outline)] px-2.5 py-1 text-xs font-medium hover:bg-[var(--ubo-surface-variant)]"
                    >
                      <ShieldAlert className="h-3.5 w-3.5" />
                      Run Screening
                    </button>
                    <button
                      disabled={busy}
                      onClick={() =>
                        runAction(async () => {
                          const res = await uboApi.generateRecommendations(entity.id);
                          setRecs(res.recommendations);
                        })
                      }
                      className="inline-flex items-center gap-1 rounded-lg bg-[var(--ubo-primary)] px-2.5 py-1 text-xs font-medium text-[var(--ubo-on-primary)]"
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      Generate R1–R5
                    </button>
                  </div>
                )}
              </div>

              {uboResult && (
                <div className="rounded-lg border border-[var(--ubo-outline)] bg-[var(--ubo-surface)] p-3 text-xs">
                  <div className="font-semibold">
                    UBO Solver ({uboResult.ubos.length} UBOs · Shell Score:{" "}
                    {uboResult.shell_score})
                  </div>
                  <ul className="mt-1.5 space-y-1">
                    {uboResult.ubos.map((u) => (
                      <li key={u.person_id} className="flex justify-between">
                        <span>{u.name}</span>
                        <span className="font-mono">{u.effective_equity_pct.toFixed(2)}%</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {screening && (
                <div className="rounded-lg border border-[var(--ubo-outline)] bg-[var(--ubo-surface)] p-3 text-xs">
                  <div className="font-semibold">
                    Screening Hits: {screening.hits.length} (Sanctioned Equity:{" "}
                    {screening.aggregate_sanctioned_pct.toFixed(1)}%
                    {screening.ofac_50_rule_triggered ? " · OFAC 50% Triggered" : ""})
                  </div>
                </div>
              )}

              {recs.length > 0 && (
                <div className="space-y-2">
                  {recs.map((r) => (
                    <div
                      key={r.id}
                      className="rounded-lg border border-[var(--ubo-outline)] bg-[var(--ubo-surface)] p-3 text-xs"
                    >
                      <div className="flex justify-between font-semibold">
                        <span>
                          {r.rec_type} · {r.title}
                        </span>
                        <span className="font-mono text-[var(--ubo-primary)]">
                          {(r.confidence * 100).toFixed(0)}%
                        </span>
                      </div>
                      <p className="mt-1 text-[var(--ubo-on-surface-variant)]">
                        {r.rationale}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
