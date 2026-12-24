"use client";

import React from "react";
import Link from "next/link";
import {
  Activity,
  ArrowRight,
  FileCheck2,
  Lock,
  Network,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import { PublicShell } from "@/components/PublicShell";
import { PLATFORM_NAME } from "@/lib/branding";

const CAPABILITIES = [
  {
    icon: Network,
    title: "Multi-Hop Graph Solver",
    desc: "Unmask layered holding companies, nominee directors, and trust settlors across 10+ edge types.",
  },
  {
    icon: ShieldAlert,
    title: "OFAC 50% Aggregation",
    desc: "Automatic aggregate sanctions ownership detection across indirect and fragmented equity chains.",
  },
  {
    icon: Activity,
    title: "Continuous Delta Monitoring",
    desc: "Real-time Redpanda event stream with HMAC-SHA256 signed webhook alerts on ownership shifts.",
  },
  {
    icon: FileCheck2,
    title: "Tamper-Evident Audit & Dossiers",
    desc: "SHA-256 hash-chained audit trail and regulator-ready PDF/JSON compliance dossiers.",
  },
];

export default function WelcomePage() {
  return (
    <PublicShell>
      <section className="rounded-2xl border border-[var(--ubo-outline)] bg-[var(--ubo-surface-container)] p-8 sm:p-12">
        <div className="inline-flex items-center gap-2 rounded-full bg-[var(--ubo-primary-container)] px-3 py-1 text-xs font-medium text-[var(--ubo-primary)]">
          <ShieldCheck className="h-3.5 w-3.5" />
          Enterprise Continuous {PLATFORM_NAME} Intelligence
        </div>
        <h1 className="mt-4 max-w-3xl text-3xl font-semibold tracking-tight sm:text-4xl">
          Unmask beneficial ownership, shell networks, and hidden control in real time.
        </h1>
        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[var(--ubo-on-surface-variant)]">
          Built for MLROs, Tier-1 compliance teams, and regulated institutions. Isolate tenant data
          with PostgreSQL Row-Level Security, compute effective ownership in Neo4j, and stream
          every change via Redpanda.
        </p>

        <div className="mt-6 flex flex-wrap items-center gap-3">
          <Link
            href="/onboarding"
            className="inline-flex items-center gap-2 rounded-lg bg-[var(--ubo-primary)] px-4 py-2.5 text-sm font-medium text-[var(--ubo-on-primary)]"
          >
            Request Organization Demo
            <ArrowRight className="h-4 w-4" />
          </Link>
          <Link
            href="/login"
            className="inline-flex items-center gap-2 rounded-lg border border-[var(--ubo-outline)] bg-[var(--ubo-surface)] px-4 py-2.5 text-sm font-medium"
          >
            <Lock className="h-4 w-4" />
            Tenant Sign In
          </Link>
          <Link
            href="/auth/sso"
            className="inline-flex items-center gap-2 rounded-lg border border-[var(--ubo-outline)] bg-[var(--ubo-surface)] px-4 py-2.5 text-sm font-medium text-[var(--ubo-on-surface-variant)]"
          >
            Enterprise SSO
          </Link>
        </div>

        <div className="mt-8 grid gap-4 border-t border-[var(--ubo-outline)] pt-6 sm:grid-cols-3">
          <div>
            <div className="font-mono-tabular text-2xl font-semibold">99.95%</div>
            <div className="text-xs text-[var(--ubo-on-surface-variant)]">Platform SLA & Uptime</div>
          </div>
          <div>
            <div className="font-mono-tabular text-2xl font-semibold">&lt; 150ms</div>
            <div className="text-xs text-[var(--ubo-on-surface-variant)]">Multi-Hop Graph Traversal</div>
          </div>
          <div>
            <div className="font-mono-tabular text-2xl font-semibold">4-Eyes</div>
            <div className="text-xs text-[var(--ubo-on-surface-variant)]">Enforced EDD & Maker-Checker</div>
          </div>
        </div>
      </section>

      <section className="mt-8 grid gap-4 sm:grid-cols-2">
        {CAPABILITIES.map((cap) => {
          const Icon = cap.icon;
          return (
            <div
              key={cap.title}
              className="rounded-xl border border-[var(--ubo-outline)] bg-[var(--ubo-surface-container)] p-6"
            >
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[var(--ubo-primary-container)] text-[var(--ubo-primary)]">
                <Icon className="h-4 w-4" />
              </div>
              <h2 className="mt-3 text-base font-semibold">{cap.title}</h2>
              <p className="mt-1.5 text-xs leading-relaxed text-[var(--ubo-on-surface-variant)]">
                {cap.desc}
              </p>
            </div>
          );
        })}
      </section>
    </PublicShell>
  );
}
