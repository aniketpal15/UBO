"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  Download,
  FileText,
  Network,
  Upload,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { RiskBadge } from "@/components/RiskBadge";
import { useAuth } from "@/context/AuthContext";
import {
  ApiError,
  DocumentUploadResponse,
  EntityItem,
  uboApi,
} from "@/lib/api";

export default function EntityDetailPage() {
  const params = useParams<{ id: string }>();
  const entityId = params.id;
  const { session } = useAuth();

  const [entity, setEntity] = useState<EntityItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [file, setFile] = useState<File | null>(null);
  const [docType, setDocType] = useState("CAP_TABLE");
  const [uploading, setUploading] = useState(false);
  const [uploadResult, setUploadResult] = useState<DocumentUploadResponse | null>(
    null
  );

  useEffect(() => {
    if (!session || !entityId) return;
    let active = true;
    uboApi
      .getEntity(entityId)
      .then((res) => {
        if (active) setEntity(res);
      })
      .catch((err) => {
        if (active)
          setError(err instanceof ApiError ? err.message : "Failed to load entity");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [session, entityId]);

  async function handleUpload(e: React.FormEvent) {
    e.preventDefault();
    if (!file || !entityId) return;
    setUploading(true);
    setError(null);
    try {
      const res = await uboApi.uploadDocument(entityId, file, docType);
      setUploadResult(res);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Upload failed");
    } finally {
      setUploading(false);
    }
  }

  async function handleDownload(format: "json" | "pdf") {
    if (!entityId || !entity) return;
    try {
      const blob = await uboApi.downloadDossier(entityId, format);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `ubo-dossier-${entity.normalized_name.replace(/\s+/g, "_")}.${format}`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Dossier export failed");
    }
  }

  return (
    <AppShell
      title={entity?.legal_name ?? "Entity Workbench"}
      subtitle={entity ? `${entity.entity_type} · ${entity.jurisdiction_code} · ${entity.status}` : undefined}
      actions={
        entity && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => handleDownload("json")}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--ubo-outline)] px-3 py-1.5 text-xs font-medium hover:border-[var(--ubo-primary)]"
            >
              <Download className="h-3.5 w-3.5" />
              JSON
            </button>
            <button
              type="button"
              onClick={() => handleDownload("pdf")}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--ubo-outline)] px-3 py-1.5 text-xs font-medium hover:border-[var(--ubo-primary)]"
            >
              <FileText className="h-3.5 w-3.5" />
              PDF Dossier
            </button>
            <Link
              href={`/entities/${entity.id}/graph`}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--ubo-primary)] px-3.5 py-1.5 text-xs font-medium text-[var(--ubo-on-primary)]"
            >
              <Network className="h-3.5 w-3.5" />
              Open Graph Explorer
            </Link>
          </div>
        )
      }
    >
      <Link
        href="/entities"
        className="mb-4 inline-flex items-center gap-1.5 text-xs font-medium text-[var(--ubo-on-surface-variant)] hover:text-[var(--ubo-on-surface)]"
      >
        <ArrowLeft className="h-3.5 w-3.5" /> Back to directory
      </Link>

      {error && (
        <div className="mb-4 rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {loading || !entity ? (
        <div className="rounded-xl border border-[var(--ubo-outline)] bg-[var(--ubo-surface-container)] p-8 text-center text-sm text-[var(--ubo-on-surface-variant)]">
          Loading entity details…
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          <section className="rounded-xl border border-[var(--ubo-outline)] bg-[var(--ubo-surface-container)] p-5">
            <h2 className="text-sm font-semibold">Entity Profile</h2>
            <dl className="mt-4 grid grid-cols-2 gap-y-3 text-xs">
              <dt className="text-[var(--ubo-on-surface-variant)]">Normalized Name</dt>
              <dd className="font-medium">{entity.normalized_name}</dd>

              <dt className="text-[var(--ubo-on-surface-variant)]">Entity Type</dt>
              <dd className="font-medium">{entity.entity_type}</dd>

              <dt className="text-[var(--ubo-on-surface-variant)]">Jurisdiction</dt>
              <dd className="font-mono-tabular font-medium">{entity.jurisdiction_code}</dd>

              <dt className="text-[var(--ubo-on-surface-variant)]">LEI Code</dt>
              <dd className="font-mono-tabular">{entity.lei_code ?? "—"}</dd>

              <dt className="text-[var(--ubo-on-surface-variant)]">Reg Number</dt>
              <dd className="font-mono-tabular">{entity.reg_number ?? "—"}</dd>

              <dt className="text-[var(--ubo-on-surface-variant)]">Risk &amp; Shell</dt>
              <dd>
                <RiskBadge tier={entity.risk_tier} score={entity.shell_score} />
              </dd>
            </dl>
          </section>

          <section className="rounded-xl border border-[var(--ubo-outline)] bg-[var(--ubo-surface-container)] p-5">
            <h2 className="text-sm font-semibold">Cap-Table &amp; Registry Document Upload</h2>
            <p className="mt-1 text-xs text-[var(--ubo-on-surface-variant)]">
              Uploads to configured S3-compatible storage with SHA-256 sealing and PDF text/OCR extraction.
            </p>

            <form onSubmit={handleUpload} className="mt-4 space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-[var(--ubo-on-surface-variant)]">
                  Document Type
                </label>
                <select
                  value={docType}
                  onChange={(e) => setDocType(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[var(--ubo-outline)] bg-[var(--ubo-surface)] px-3 py-2 text-sm"
                >
                  <option value="CAP_TABLE">Cap Table / Shareholder Register</option>
                  <option value="INCORPORATION_CERT">Certificate of Incorporation</option>
                  <option value="TRUST_DEED">Trust Deed / Foundation Charter</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-[var(--ubo-on-surface-variant)]">
                  PDF Document
                </label>
                <input
                  type="file"
                  accept=".pdf,application/pdf"
                  required
                  onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                  className="mt-1 block w-full text-xs text-[var(--ubo-on-surface-variant)] file:mr-3 file:rounded-md file:border-0 file:bg-[var(--ubo-primary-container)] file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-[var(--ubo-primary)]"
                />
              </div>

              <button
                type="submit"
                disabled={uploading || !file}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--ubo-primary)] px-4 py-2 text-xs font-medium text-[var(--ubo-on-primary)] disabled:opacity-60"
              >
                <Upload className="h-3.5 w-3.5" />
                {uploading ? "Uploading & extracting…" : "Upload & Extract"}
              </button>
            </form>

            {uploadResult && (
              <div className="mt-4 rounded-lg border border-[var(--ubo-outline)] bg-[var(--ubo-surface-container-low)] p-3 text-xs">
                <div className="font-semibold">
                  Extraction Status: {uploadResult.ocr_status}
                </div>
                <div className="font-mono-tabular mt-1 truncate text-[11px] text-[var(--ubo-on-surface-variant)]">
                  S3: {uploadResult.s3_object_key}
                </div>
                <div className="font-mono-tabular truncate text-[11px] text-[var(--ubo-on-surface-variant)]">
                  SHA-256: {uploadResult.sha256_checksum}
                </div>
                {uploadResult.extraction?.extractor_engine && (
                  <div className="mt-2">
                    Extractor: {uploadResult.extraction.extractor_engine}
                  </div>
                )}
                {uploadResult.extraction?.holders &&
                  uploadResult.extraction.holders.length > 0 && (
                    <ul className="mt-2 space-y-1">
                      {uploadResult.extraction.holders.map((holder, index) => (
                        <li key={index} className="flex justify-between">
                          <span>{holder.holder_name}</span>
                          <span>{holder.ownership_pct}%</span>
                        </li>
                      ))}
                    </ul>
                  )}
              </div>
            )}
          </section>
        </div>
      )}
    </AppShell>
  );
}
