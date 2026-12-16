"use client";

import React, { useEffect, useState } from "react";
import { Download, FileJson, FileText } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { RiskBadge } from "@/components/RiskBadge";
import { useAuth } from "@/context/AuthContext";
import { ApiError, EntityItem, uboApi } from "@/lib/api";

export default function DossiersPage() {
  const { session } = useAuth();
  const [entities, setEntities] = useState<EntityItem[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [jsonPreview, setJsonPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!session) return;
    uboApi
      .listEntities(100)
      .then((rows) => {
        setEntities(rows);
        if (rows.length > 0) setSelectedId(rows[0].id);
      })
      .catch((err) =>
        setError(err instanceof ApiError ? err.message : "Failed to load entities")
      );
  }, [session]);

  async function handleExport(format: "pdf" | "json") {
    if (!selectedId) return;
    setBusy(true);
    setError(null);
    try {
      const blob = await uboApi.downloadDossier(selectedId, format);
      if (format === "json") {
        setJsonPreview(await blob.text());
      } else {
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `ubo-dossier-${selectedId}.pdf`;
        a.click();
        URL.revokeObjectURL(url);
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to generate dossier");
    } finally {
      setBusy(false);
    }
  }

  return (
    <AppShell
      title="Compliance Dossiers & Reports"
      subtitle="Generate regulator-ready PDF and JSON beneficial ownership dossiers with SHA-256 audit provenance"
    >
      {error && (
        <div className="mb-4 rounded-lg border border-[var(--ubo-danger)]/40 bg-[var(--ubo-danger)]/10 px-4 py-2 text-xs text-[var(--ubo-danger)]">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-4 rounded-xl border border-[var(--ubo-outline)] bg-[var(--ubo-surface-container)] p-5 lg:col-span-5">
          <div className="flex items-center gap-2 text-sm font-semibold">
            <FileText className="h-4 w-4 text-[var(--ubo-primary)]" />
            Select Entity for Dossier Export
          </div>

          <select
            value={selectedId}
            onChange={(e) => setSelectedId(e.target.value)}
            className="w-full rounded-lg border border-[var(--ubo-outline)] bg-[var(--ubo-surface)] px-3 py-2 text-sm outline-none focus:border-[var(--ubo-primary)]"
          >
            {entities.map((ent) => (
              <option key={ent.id} value={ent.id}>
                {ent.legal_name} ({ent.jurisdiction_code})
              </option>
            ))}
          </select>

          {selectedId && (() => {
            const ent = entities.find((x) => x.id === selectedId);
            if (!ent) return null;
            return (
              <div className="rounded-lg border border-[var(--ubo-outline)] bg-[var(--ubo-surface)] p-3 text-xs space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-semibold">{ent.legal_name}</span>
                  <RiskBadge tier={ent.risk_tier} />
                </div>
                <div className="text-[var(--ubo-on-surface-variant)]">
                  Type: {ent.entity_type} · Shell Score: {ent.shell_score}
                </div>
              </div>
            );
          })()}

          <div className="flex flex-wrap gap-2">
            <button
              disabled={busy || !selectedId}
              onClick={() => handleExport("pdf")}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--ubo-primary)] px-3.5 py-2 text-xs font-medium text-[var(--ubo-on-primary)] disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5" />
              Download PDF Dossier
            </button>
            <button
              disabled={busy || !selectedId}
              onClick={() => handleExport("json")}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--ubo-outline)] px-3.5 py-2 text-xs font-medium hover:bg-[var(--ubo-surface-variant)] disabled:opacity-50"
            >
              <FileJson className="h-3.5 w-3.5" />
              Preview JSON Payload
            </button>
          </div>
        </div>

        <div className="rounded-xl border border-[var(--ubo-outline)] bg-[var(--ubo-surface-container)] p-5 lg:col-span-7">
          <div className="mb-2 text-sm font-semibold">JSON Dossier Preview</div>
          <pre className="max-h-[460px] overflow-auto rounded-lg border border-[var(--ubo-outline)] bg-[var(--ubo-surface)] p-3 font-mono text-[11px] text-[var(--ubo-on-surface-variant)]">
            {jsonPreview ?? "Click 'Preview JSON Payload' to inspect the structured dossier."}
          </pre>
        </div>
      </div>
    </AppShell>
  );
}
