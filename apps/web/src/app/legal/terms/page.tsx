"use client";

import React from "react";
import { FileCheck2 } from "lucide-react";
import { PublicShell } from "@/components/PublicShell";
import { PLATFORM_NAME } from "@/lib/branding";

const CLAUSES = [
  {
    title: "1. Service Scope & Regulatory Support",
    body: `${PLATFORM_NAME} provides automated beneficial ownership graph resolution, sanctions/PEP screening aggregation, and dossier generation as decision-support tooling. Final regulatory determinations remain with the tenant's designated MLRO.`,
  },
  {
    title: "2. Service Level Agreement (SLA)",
    body: "Production API and continuous delta monitoring services target 99.95% monthly uptime. Webhook deliveries use HMAC-SHA256 signatures and record delivery status codes for audit verification.",
  },
  {
    title: "3. Four-Eyes & Access Governance",
    body: "Tenants must enforce role-based access control (RBAC) separating analyst preparation from MLRO sign-off on high-risk EDD cases and screening suppressions.",
  },
  {
    title: "4. Acceptable Use & Rate Limits",
    body: "Automated ingestion and graph queries are subject to tenant tier quotas. Unauthorized cross-tenant probing or credential sharing is strictly prohibited.",
  },
];

export default function TermsOfServicePage() {
  return (
    <PublicShell>
      <div className="mx-auto max-w-3xl rounded-xl border border-[var(--ubo-outline)] bg-[var(--ubo-surface-container)] p-8">
        <div className="flex items-center gap-2.5 text-xs font-medium text-[var(--ubo-primary)]">
          <FileCheck2 className="h-4 w-4" />
          Enterprise Master Subscription Terms
        </div>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight">Terms of Service &amp; SLA Whitepaper</h1>
        <p className="mt-1 text-xs text-[var(--ubo-on-surface-variant)]">
          Version 2026.1 · Continuous {PLATFORM_NAME} Registry &amp; Monitoring
        </p>

        <div className="mt-6 space-y-5">
          {CLAUSES.map((c) => (
            <section key={c.title} className="border-t border-[var(--ubo-outline)] pt-4">
              <h2 className="text-sm font-semibold">{c.title}</h2>
              <p className="mt-1.5 text-xs leading-relaxed text-[var(--ubo-on-surface-variant)]">
                {c.body}
              </p>
            </section>
          ))}
        </div>
      </div>
    </PublicShell>
  );
}
