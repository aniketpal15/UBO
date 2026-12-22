"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  FileUp,
  Network,
  Sparkles,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { RiskBadge } from "@/components/RiskBadge";
import {
  ApiError,
  DocumentUploadResponse,
  EntityVerifyResponse,
  uboApi,
} from "@/lib/api";

const ENTITY_TYPES = [
  "LLC",
  "CORP",
  "TRUST",
  "FOUNDATION",
  "ANSTALT",
  "SPV_PCC",
  "PARTNERSHIP",
  "HOLDING",
];

export default function NewEntityVerificationPage() {
  const [legalName, setLegalName] = useState("");
  const [entityType, setEntityType] = useState("LLC");
  const [jurisdictionCode, setJurisdictionCode] = useState("LU");
  const [regNumber, setRegNumber] = useState("");
  const [leiCode, setLeiCode] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [verifyResult, setVerifyResult] = useState<EntityVerifyResponse | null>(null);
  const [docResult, setDocResult] = useState<DocumentUploadResponse | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!legalName.trim()) return;
    setBusy(true);
    setError(null);
    setDocResult(null);
    try {
      const res = await uboApi.verifyEntity({
        legal_name: legalName.trim(),
        entity_type: entityType,
        jurisdiction_code: jurisdictionCode.trim().toUpperCase(),
        reg_number: regNumber.trim() || null,
        lei_code: leiCode.trim() || null,
      });
      setVerifyResult(res);

      if (file) {
        const doc = await uboApi.uploadDocument(res.entity.id, file);
        setDocResult(doc);
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Verification failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <AppShell
      title="New Entity Verification"
      subtitle="Onboard a corporate entity, check fuzzy/GLEIF registry matches, and ingest beneficial ownership filings"
      actions={
        <Link
          href="/entities"
          className="rounded-lg border border-[var(--ubo-outline)] px-3 py-1.5 text-xs font-medium text-[var(--ubo-on-surface)] hover:bg-[var(--ubo-surface-variant)]"
        >
          Back to Registry
        </Link>
      }
    >
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <form
          onSubmit={handleSubmit}
          className="space-y-4 rounded-xl border border-[var(--ubo-outline)] bg-[var(--ubo-surface-container)] p-5 lg:col-span-6"
        >
          <div className="flex items-center gap-2 text-sm font-semibold">
            <Building2 className="h-4 w-4 text-[var(--ubo-primary)]" />
            Corporate Entity &amp; Filing Input
          </div>

          {error && (
            <div className="rounded-lg border border-[var(--ubo-danger)]/40 bg-[var(--ubo-danger)]/10 px-3 py-2 text-xs text-[var(--ubo-danger)]">
              {error}
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--ubo-on-surface-variant)]">
              Legal Entity Name *
            </label>
            <input
              required
              value={legalName}
              onChange={(e) => setLegalName(e.target.value)}
              placeholder="e.g. Borealis Maritime Holdings S.à r.l."
              className="w-full rounded-lg border border-[var(--ubo-outline)] bg-[var(--ubo-surface)] px-3 py-2 text-sm outline-none focus:border-[var(--ubo-primary)]"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--ubo-on-surface-variant)]">
                Legal Entity Type
              </label>
              <select
                value={entityType}
                onChange={(e) => setEntityType(e.target.value)}
                className="w-full rounded-lg border border-[var(--ubo-outline)] bg-[var(--ubo-surface)] px-3 py-2 text-sm outline-none focus:border-[var(--ubo-primary)]"
              >
                {ENTITY_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--ubo-on-surface-variant)]">
                Jurisdiction (ISO-2) *
              </label>
              <input
                required
                maxLength={3}
                value={jurisdictionCode}
                onChange={(e) => setJurisdictionCode(e.target.value.toUpperCase())}
                placeholder="LU"
                className="w-full rounded-lg border border-[var(--ubo-outline)] bg-[var(--ubo-surface)] px-3 py-2 text-sm uppercase outline-none focus:border-[var(--ubo-primary)]"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--ubo-on-surface-variant)]">
                Registration Number
              </label>
              <input
                value={regNumber}
                onChange={(e) => setRegNumber(e.target.value)}
                placeholder="B-248190"
                className="w-full rounded-lg border border-[var(--ubo-outline)] bg-[var(--ubo-surface)] px-3 py-2 text-sm outline-none focus:border-[var(--ubo-primary)]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--ubo-on-surface-variant)]">
                GLEIF LEI (20 chars)
              </label>
              <input
                maxLength={20}
                value={leiCode}
                onChange={(e) => setLeiCode(e.target.value.toUpperCase())}
                placeholder="549300..."
                className="w-full rounded-lg border border-[var(--ubo-outline)] bg-[var(--ubo-surface)] px-3 py-2 text-sm font-mono uppercase outline-none focus:border-[var(--ubo-primary)]"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 flex items-center gap-1.5 text-xs font-medium text-[var(--ubo-on-surface-variant)]">
              <FileUp className="h-3.5 w-3.5" />
              Registry Filing / Share Register (PDF, optional)
            </label>
            <input
              type="file"
              accept=".pdf,application/pdf"
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              className="w-full rounded-lg border border-dashed border-[var(--ubo-outline)] bg-[var(--ubo-surface)] px-3 py-2 text-xs text-[var(--ubo-on-surface-variant)]"
            />
          </div>

          <button
            type="submit"
            disabled={busy}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-[var(--ubo-primary)] px-4 py-2.5 text-sm font-medium text-[var(--ubo-on-primary)] transition hover:opacity-90 disabled:opacity-50"
          >
            <Sparkles className="h-4 w-4" />
            {busy ? "Verifying & Ingesting…" : "Verify Entity & Run KYB Intake"}
          </button>
        </form>

        <div className="space-y-4 rounded-xl border border-[var(--ubo-outline)] bg-[var(--ubo-surface-container)] p-5 lg:col-span-6">
          <div className="text-sm font-semibold">Intake &amp; Extraction Results</div>
          {!verifyResult ? (
            <p className="text-xs text-[var(--ubo-on-surface-variant)]">
              Submit an entity on the left to execute               PostgreSQL trigram entity resolution,
              GLEIF LEI lookup, Neo4j node provisioning, and optional PDF text/OCR extraction.
            </p>
          ) : (
            <div className="space-y-4">
              <div className="rounded-lg border border-[var(--ubo-success)]/30 bg-[var(--ubo-success)]/10 p-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-sm font-semibold text-[var(--ubo-success)]">
                    <CheckCircle2 className="h-4 w-4" />
                    {verifyResult.entity.legal_name}
                  </div>
                  <RiskBadge tier={verifyResult.entity.risk_tier} />
                </div>
                <div className="mt-1 text-xs text-[var(--ubo-on-surface-variant)]">
                  ID: <span className="font-mono">{verifyResult.entity.id}</span> ·{" "}
                  {verifyResult.entity.entity_type} · {verifyResult.entity.jurisdiction_code} ·
                  Kafka: {verifyResult.kafka_published ? "Published" : "Queued"}
                </div>
              </div>

              {verifyResult.fuzzy_matches.length > 0 && (
                <div>
                  <div className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-[var(--ubo-on-surface-variant)]">
                    Fuzzy Resolution Candidates ({verifyResult.fuzzy_matches.length})
                  </div>
                  <div className="space-y-1.5">
                    {verifyResult.fuzzy_matches.map((m) => (
                      <div
                        key={m.entity_id}
                        className="flex items-center justify-between rounded-lg border border-[var(--ubo-outline)] bg-[var(--ubo-surface)] px-3 py-2 text-xs"
                      >
                        <span>
                          {m.legal_name} ({m.jurisdiction_code})
                        </span>
                        <span className="font-mono text-[var(--ubo-primary)]">
                          {(m.similarity * 100).toFixed(0)}% match
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {docResult && (
                <div className="rounded-lg border border-[var(--ubo-outline)] bg-[var(--ubo-surface)] p-3 text-xs">
                  <div className="font-semibold">
                    Document Processed ({docResult.ocr_status})
                  </div>
                  <div className="mt-1 font-mono text-[11px] text-[var(--ubo-on-surface-variant)]">
                    S3: {docResult.s3_object_key} · SHA-256: {docResult.sha256_checksum.slice(0, 16)}…
                  </div>
                  {docResult.extraction?.holders &&
                    docResult.extraction.holders.length > 0 && (
                      <ul className="mt-2 space-y-1">
                        {docResult.extraction.holders.map((holder, idx) => (
                          <li key={idx} className="flex justify-between">
                            <span>{holder.holder_name}</span>
                            <span className="font-mono">{holder.ownership_pct}%</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  {docResult.extraction?.extractor_engine && (
                    <div className="mt-2 text-[11px] text-[var(--ubo-on-surface-variant)]">
                      Extractor: {docResult.extraction.extractor_engine}
                    </div>
                  )}
                </div>
              )}

              <div className="flex flex-wrap gap-2 pt-1">
                <Link
                  href={`/entities/${verifyResult.entity.id}/graph`}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--ubo-primary)] px-3 py-2 text-xs font-medium text-[var(--ubo-on-primary)]"
                >
                  <Network className="h-3.5 w-3.5" />
                  Open Graph Explorer
                </Link>
                <Link
                  href={`/entities/${verifyResult.entity.id}`}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--ubo-outline)] px-3 py-2 text-xs font-medium"
                >
                  Entity Profile
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>
          )}
        </div>
      </div>
    </AppShell>
  );
}
