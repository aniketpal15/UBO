"use client";

import React, { useCallback, useEffect, useState } from "react";
import { CheckCircle2, FileSearch, ShieldCheck, XCircle } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useAuth } from "@/context/AuthContext";
import {
  ApiError,
  AuditLogItem,
  AuditVerifyResponse,
  uboApi,
} from "@/lib/api";

export default function AuditPage() {
  const { session } = useAuth();
  const [logs, setLogs] = useState<AuditLogItem[]>([]);
  const [verifyRes, setVerifyRes] = useState<AuditVerifyResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [rows, v] = await Promise.all([
        uboApi.listAuditLogs(50),
        uboApi.verifyAuditChain(),
      ]);
      setLogs(rows);
      setVerifyRes(v);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to load audit logs");
    }
  }, []);

  useEffect(() => {
    if (session) load();
  }, [session, load]);

  return (
    <AppShell
      title="Immutable Audit Trail"
      subtitle="Cryptographic SHA-256 hash-chained ledger of all compliance & admin actions"
      actions={
        <button
          type="button"
          onClick={load}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--ubo-primary)] px-3.5 py-2 text-xs font-medium text-[var(--ubo-on-primary)]"
        >
          <ShieldCheck className="h-3.5 w-3.5" />
          Re-verify SHA-256 Chain
        </button>
      }
    >
      {error && (
        <div className="mb-4 rounded-lg border border-red-700/35 bg-red-600/15 px-4 py-3 text-xs font-medium text-red-800 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300">
          {error}
        </div>
      )}

      {verifyRes && (
        <div
          className={`mb-5 flex items-center gap-3 rounded-xl border px-5 py-4 text-xs ${
            verifyRes.chain_valid
              ? "border-emerald-700/35 bg-emerald-600/15 text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300"
              : "border-red-700/35 bg-red-600/15 text-red-800 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300"
          }`}
        >
          {verifyRes.chain_valid ? (
            <CheckCircle2 className="h-5 w-5 shrink-0" />
          ) : (
            <XCircle className="h-5 w-5 shrink-0" />
          )}
          <div>
            <div className="font-semibold">
              {verifyRes.chain_valid
                ? "SHA-256 Hash Chain Verified Intact"
                : `Chain Tamper Detected at Entry #${verifyRes.broken_entry_id}`}
            </div>
            <div className="font-mono-tabular opacity-85">
              Entries checked: {verifyRes.entries_checked}
            </div>
          </div>
        </div>
      )}

      <section className="rounded-xl border border-[var(--ubo-outline)] bg-[var(--ubo-surface-container)]">
        <div className="flex items-center gap-2 border-b border-[var(--ubo-outline)] px-5 py-4">
          <FileSearch className="h-4 w-4 text-[var(--ubo-primary)]" />
          <h2 className="text-sm font-semibold">Recent Ledger Entries ({logs.length})</h2>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[var(--ubo-outline)] bg-[var(--ubo-surface-container-low)] text-[var(--ubo-on-surface-variant)]">
              <tr>
                <th className="px-4 py-3 font-medium">#</th>
                <th className="px-4 py-3 font-medium">Action</th>
                <th className="px-4 py-3 font-medium">Target</th>
                <th className="px-4 py-3 font-medium">Entry Hash</th>
                <th className="px-4 py-3 font-medium">Timestamp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--ubo-outline)]">
              {logs.map((l) => (
                <tr key={l.id}>
                  <td className="font-mono-tabular px-4 py-3">{l.id}</td>
                  <td className="px-4 py-3 font-semibold">{l.action}</td>
                  <td className="font-mono-tabular px-4 py-3">
                    {l.target_type} · {l.target_id.slice(0, 8)}
                  </td>
                  <td className="font-mono-tabular px-4 py-3 text-[11px] text-[var(--ubo-on-surface-variant)]">
                    {l.entry_hash.slice(0, 20)}…
                  </td>
                  <td className="font-mono-tabular px-4 py-3 text-[var(--ubo-on-surface-variant)]">
                    {new Date(l.created_at).toLocaleString()}
                  </td>
                </tr>
              ))}
              {logs.length === 0 && !error && (
                <tr>
                  <td colSpan={5} className="p-8 text-center text-[var(--ubo-on-surface-variant)]">
                    No audit entries recorded yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </AppShell>
  );
}
