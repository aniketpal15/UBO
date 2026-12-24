"use client";

import React from "react";
import { Lock } from "lucide-react";
import { PublicShell } from "@/components/PublicShell";
import { PLATFORM_NAME } from "@/lib/branding";

const SECTIONS = [
  {
    title: "1. Tenant Isolation & Data Residency",
    body: "All corporate registry records, ownership graphs, and PII fields are strictly isolated per tenant via PostgreSQL Row-Level Security (RLS) and tenant-scoped Neo4j subgraphs. Document artifacts are stored in region-pinned S3 buckets (EU, UK, or US).",
  },
  {
    title: "2. Encryption & Key Management",
    body: "Sensitive PII attributes, webhook HMAC secrets, and TOTP seeds are encrypted at rest using AES-GCM. All API and broker communications are encrypted in transit via TLS 1.2+.",
  },
  {
    title: "3. Immutable Auditability & Retention",
    body: "Every verification, screening suppression, and EDD decision is appended to a SHA-256 hash-chained audit ledger. Retention windows align with EU AMLD6 (minimum 5 years post-relationship) and FinCEN CDD recordkeeping mandates.",
  },
  {
    title: "4. Sub-Processors & Zero-Training Guarantee",
    body: "Uploaded corporate filings and beneficial ownership extractions are never used to train external foundation models.",
  },
];

export default function PrivacyPolicyPage() {
  return (
    <PublicShell>
      <div className="mx-auto max-w-3xl rounded-xl border border-[var(--ubo-outline)] bg-[var(--ubo-surface-container)] p-8">
        <div className="flex items-center gap-2.5 text-xs font-medium text-[var(--ubo-primary)]">
          <Lock className="h-4 w-4" />
          GDPR · EU AMLD6 · SOC 2 Type II Aligned
        </div>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight">Privacy Policy &amp; Compliance</h1>
        <p className="mt-1 text-xs text-[var(--ubo-on-surface-variant)]">
          Effective Date: December 2026 · {PLATFORM_NAME} Continuous Verification Platform
        </p>

        <div className="mt-6 space-y-5">
          {SECTIONS.map((s) => (
            <section key={s.title} className="border-t border-[var(--ubo-outline)] pt-4">
              <h2 className="text-sm font-semibold">{s.title}</h2>
              <p className="mt-1.5 text-xs leading-relaxed text-[var(--ubo-on-surface-variant)]">
                {s.body}
              </p>
            </section>
          ))}
        </div>
      </div>
    </PublicShell>
  );
}
