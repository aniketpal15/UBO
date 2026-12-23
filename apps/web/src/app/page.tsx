"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useTheme } from "next-themes";
import {
  Activity,
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  Database,
  Eye,
  FileSearch,
  Lock,
  Moon,
  Network,
  Radar,
  ShieldAlert,
  ShieldCheck,
  Sun,
  UserCheck,
  Users,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { InteractiveSquareGrid } from "@/components/InteractiveSquareGrid";

function RevealSection({
  id,
  className = "",
  children,
}: {
  id?: string;
  className?: string;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { threshold: 0.12 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <section
      id={id}
      ref={ref}
      className={`transition-all duration-700 ease-out ${
        visible ? "translate-y-0 opacity-100" : "translate-y-6 opacity-0"
      } ${className}`}
    >
      {children}
    </section>
  );
}

const CAPABILITIES = [
  {
    icon: Network,
    tag: "Neo4j · Infinite Depth",
    span: "lg:col-span-7",
    title: "Multi-Hop Graph Traversal",
    desc: "Trace layered holding companies, nominee directors, and trust structures across deep corporate ownership chains with full path attribution.",
  },
  {
    icon: Radar,
    tag: "Leontief Matrix",
    span: "lg:col-span-5",
    title: "Circular Ownership Solver",
    desc: "Resolve cross-shareholdings and cyclic equity loops deterministically using linear algebraic convergence.",
  },
  {
    icon: ShieldAlert,
    tag: "Explainable Scoring",
    span: "lg:col-span-5",
    title: "12 Shell Heuristics (S1–S12)",
    desc: "Flag straw-man directors, circular loops, zero-substance agents, and high-risk secrecy links.",
  },
  {
    icon: Activity,
    tag: "Kafka + HMAC-SHA256",
    span: "lg:col-span-7",
    title: "Continuous Delta Monitoring",
    desc: "Stream ownership changes in real time and dispatch cryptographically signed webhook alerts to downstream compliance systems.",
  },
];

const PIPELINE_STEPS = [
  {
    step: "01",
    title: "Entity & Document Ingestion",
    desc: "Verify legal entities via GLEIF lookup and extract shareholder stakes from PDF cap tables via PyMuPDF + OCR.",
  },
  {
    step: "02",
    title: "Ownership Graph & Risk Scoring",
    desc: "Compute effective UBO percentages in Neo4j and evaluate S1–S12 shell-company risk indicators.",
  },
  {
    step: "03",
    title: "Maker-Checker Compliance Review",
    desc: "Analysts propose findings while MLROs enforce 4-Eyes EDD approval or rejection before sign-off.",
  },
  {
    step: "04",
    title: "Audit Trail & Continuous Alerts",
    desc: "Record every action in a SHA-256 hash-chained ledger and export regulator-ready PDF/JSON dossiers.",
  },
];

const ONBOARDING_ROLES = [
  {
    role: "ANALYST",
    icon: FileSearch,
    desc: "Verify entities, upload cap-table documents, run UBO graph analysis, and propose EDD decisions.",
  },
  {
    role: "MLRO",
    icon: ShieldCheck,
    desc: "Approve or reject 4-Eyes EDD cases, unmask protected PII, and manage sanctions whitelists.",
  },
  {
    role: "AUDITOR",
    icon: ClipboardCheck,
    desc: "Inspect verification cases, read tamper-evident SHA-256 audit logs, and export compliance dossiers.",
  },
  {
    role: "VIEWER",
    icon: Eye,
    desc: "Read-only visibility into tracked corporate entities, ownership graphs, and case statuses.",
  },
];

const TRUST_BADGES = [
  "FATF Rec. 24/25",
  "EU AMLD6",
  "US FinCEN CTA",
  "UK PSC",
  "PostgreSQL RLS",
  "TOTP MFA",
  "SHA-256 Audit Logs",
];

export default function LandingPage() {
  const { session } = useAuth();
  const { resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);

  useEffect(() => setMounted(true), []);

  const dashboardHref =
    session?.role === "SUPER_ADMIN" || session?.role === "PLATFORM_SUPER_ADMIN"
      ? "/super-admin"
      : "/dashboard";

  return (
    <div className="landing-page relative flex min-h-screen flex-col overflow-x-hidden bg-[var(--ubo-surface)] text-[var(--ubo-on-surface)]">
      {/* Cursor-tracking 3D lift square grid background (Landing page only) */}
      <InteractiveSquareGrid />

      {/* Subtle ambient background glow matching dark glassmorphism */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
      >
        <div className="absolute -left-24 top-12 h-80 w-80 rounded-full bg-[var(--ubo-primary)]/10 blur-[110px]" />
        <div className="absolute -right-24 top-64 h-96 w-96 rounded-full bg-[var(--ubo-trust)]/10 blur-[120px]" />
      </div>

      {/* Top Glass Navbar */}
      <header className="sticky top-0 z-30 border-b border-[var(--ubo-outline)] bg-[var(--ubo-glass-bg)] backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--ubo-primary)] text-[var(--ubo-on-primary)]">
              <ShieldCheck className="h-4 w-4" />
            </div>
            <div>
              <div className="text-sm font-semibold tracking-tight">UBO</div>
              <div className="text-[11px] text-[var(--ubo-on-surface-variant)]">
                Continuous Registry
              </div>
            </div>
          </Link>

          <nav className="hidden items-center gap-6 text-xs font-medium text-[var(--ubo-on-surface-variant)] md:flex">
            <a href="#overview" className="transition-colors hover:text-[var(--ubo-on-surface)]">
              Overview
            </a>
            <a href="#how-it-works" className="transition-colors hover:text-[var(--ubo-on-surface)]">
              How It Works
            </a>
            <a href="#capabilities" className="transition-colors hover:text-[var(--ubo-on-surface)]">
              Capabilities
            </a>
            <a href="#roles" className="transition-colors hover:text-[var(--ubo-on-surface)]">
              Roles
            </a>
          </nav>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              aria-label="Toggle color theme"
              onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--ubo-outline)] bg-[var(--ubo-surface-container)] text-[var(--ubo-on-surface-variant)] hover:text-[var(--ubo-on-surface)]"
            >
              {mounted && resolvedTheme === "dark" ? (
                <Sun className="h-3.5 w-3.5" />
              ) : (
                <Moon className="h-3.5 w-3.5" />
              )}
            </button>

            {session ? (
              <Link
                href={dashboardHref}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--ubo-primary)] px-3.5 py-2 text-xs font-medium text-[var(--ubo-on-primary)] transition-opacity hover:opacity-95"
              >
                Go to Dashboard
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            ) : (
              <>
                <Link
                  href="/login"
                  className="rounded-lg border border-[var(--ubo-outline)] bg-[var(--ubo-surface-container)] px-3 py-1.5 text-xs font-medium text-[var(--ubo-on-surface)] hover:border-[var(--ubo-primary)]"
                >
                  Login
                </Link>
                <Link
                  href="/onboarding"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--ubo-primary)] px-3.5 py-1.5 text-xs font-medium text-[var(--ubo-on-primary)] shadow-[0_6px_20px_rgba(212,242,83,0.18)] transition-opacity hover:opacity-95"
                >
                  Onboarding
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="relative z-10 mx-auto w-full max-w-6xl flex-1 px-4 py-12 sm:px-6 sm:py-20">
        {/* Hero Section (Clean, Centered over Interactive Square Grid) */}
        <section className="mx-auto max-w-4xl py-6 text-center sm:py-12">
          <div className="inline-flex items-center gap-2 rounded-full border border-[var(--ubo-outline)] bg-[var(--ubo-primary-container)] px-3.5 py-1 text-xs font-medium text-[var(--ubo-primary)] backdrop-blur-md">
            <Radar className="h-3.5 w-3.5" />
            Continuous Beneficial Ownership Intelligence
          </div>

          <h1 className="mt-6 text-4xl font-semibold tracking-tight sm:text-6xl lg:leading-[1.06]">
            Unmask Complex Ownership.{" "}
            <span className="text-[var(--ubo-primary)]">Continuously.</span>
          </h1>

          <p className="mx-auto mt-5 max-w-2xl text-sm leading-relaxed text-[var(--ubo-on-surface-variant)] sm:text-base">
            Multi-hop corporate verification, circular equity resolution, and 4-Eyes compliance
            governance—protected by PostgreSQL Row-Level Security and Admin-approved role access.
          </p>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-3.5">
            <Link
              href="/onboarding"
              className="inline-flex items-center gap-2 rounded-xl bg-[var(--ubo-primary)] px-6 py-3 text-sm font-medium text-[var(--ubo-on-primary)] shadow-[0_8px_24px_rgba(212,242,83,0.18)] transition-opacity hover:opacity-95"
            >
              Start Onboarding
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href="/login"
              className="inline-flex items-center gap-2 rounded-xl border border-[var(--ubo-outline)] bg-[var(--ubo-glass-bg)] px-6 py-3 text-sm font-medium backdrop-blur-md transition-colors hover:border-[var(--ubo-primary)]"
            >
              <Lock className="h-4 w-4" />
              Login to Portal
            </Link>
          </div>

          <div className="mx-auto mt-12 grid max-w-3xl grid-cols-2 gap-3 border-t border-[var(--ubo-outline)] pt-7 text-left sm:grid-cols-4">
            {[
              { label: "Graph Engine", value: "Multi-Hop Neo4j" },
              { label: "Risk Detection", value: "12 Shell Signals" },
              { label: "Tenant Isolation", value: "PostgreSQL RLS" },
              { label: "Sign-Off Flow", value: "4-Eyes MLRO" },
            ].map((stat) => (
              <div key={stat.label} className="px-2">
                <div className="text-[11px] text-[var(--ubo-on-surface-variant)]">{stat.label}</div>
                <div className="font-mono-tabular mt-0.5 text-xs font-semibold sm:text-sm">
                  {stat.value}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Section 1 — What UBO Does (Asymmetric Bento Spotlight Grid) */}
        <RevealSection id="overview" className="mt-28 scroll-mt-24">
          <div className="rounded-3xl border border-[var(--ubo-outline)] bg-[var(--ubo-glass-bg)] p-6 shadow-[var(--ubo-card-shadow)] backdrop-blur-md sm:p-8 lg:p-10">
          <div id="capabilities" className="mb-10 flex flex-wrap items-end justify-between gap-5">
            <div>
              <div className="font-mono-tabular text-xs font-semibold text-[var(--ubo-primary)]">
                01 · WHAT UBO DOES
              </div>
              <h2 className="mt-1.5 text-2xl font-semibold tracking-tight sm:text-3xl">
                End-to-End Beneficial Ownership Intelligence
              </h2>
            </div>
            <p className="max-w-md text-xs leading-relaxed text-[var(--ubo-on-surface-variant)] sm:text-sm">
              Built for regulated compliance teams to uncover hidden natural persons, score shell
              risks, and monitor ownership changes continuously.
            </p>
          </div>

          <div className="grid gap-4 lg:grid-cols-12">
            {CAPABILITIES.map((cap) => {
              const Icon = cap.icon;
              return (
                <div
                  key={cap.title}
                  className={`${cap.span} group relative overflow-hidden rounded-2xl border border-[var(--ubo-outline)] bg-[var(--ubo-glass-bg)] p-6 backdrop-blur-md transition-all hover:border-[var(--ubo-primary)]/60`}
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--ubo-primary-container)] text-[var(--ubo-primary)]">
                      <Icon className="h-5 w-5" />
                    </div>
                    <span className="font-mono-tabular rounded-full border border-[var(--ubo-outline)] bg-[var(--ubo-surface-container-low)] px-2.5 py-0.5 text-[11px] text-[var(--ubo-on-surface-variant)]">
                      {cap.tag}
                    </span>
                  </div>
                  <h3 className="mt-5 text-base font-semibold tracking-tight">{cap.title}</h3>
                  <p className="mt-2 text-xs leading-relaxed text-[var(--ubo-on-surface-variant)] sm:text-sm">
                    {cap.desc}
                  </p>
                </div>
              );
            })}
          </div>
          </div>
        </RevealSection>

        {/* Section 2 — How the Platform Works (Connected Horizontal Stepper) */}
        <RevealSection id="how-it-works" className="mt-28 scroll-mt-24">
          <div className="rounded-3xl border border-[var(--ubo-outline)] bg-[var(--ubo-glass-bg)] p-6 shadow-[var(--ubo-card-shadow)] backdrop-blur-md sm:p-8 lg:p-10">
          <div className="text-center">
            <div className="font-mono-tabular text-xs font-semibold text-[var(--ubo-primary)]">
              02 · HOW THE PLATFORM WORKS
            </div>
            <h2 className="mt-1.5 text-2xl font-semibold tracking-tight sm:text-3xl">
              4-Step Continuous Verification Pipeline
            </h2>
          </div>

          <div className="relative mt-12">
            {/* Desktop connecting rail */}
            <div
              aria-hidden="true"
              className="absolute left-8 right-8 top-5 hidden h-px bg-gradient-to-r from-transparent via-[var(--ubo-outline)] to-transparent lg:block"
            />
            <div className="grid gap-8 md:grid-cols-2 lg:grid-cols-4 lg:gap-6">
              {PIPELINE_STEPS.map((item) => (
                <div key={item.step} className="relative flex flex-col rounded-2xl border border-[var(--ubo-outline)] bg-[var(--ubo-surface-container-low)]/70 p-5 transition-colors hover:border-[var(--ubo-primary)]/40">
                  <div className="flex items-center gap-3">
                    <div className="font-mono-tabular relative z-10 flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[var(--ubo-primary)]/40 bg-[var(--ubo-surface)] text-xs font-semibold text-[var(--ubo-primary)] shadow-sm">
                      {item.step}
                    </div>
                    <div className="h-px flex-1 bg-[var(--ubo-outline)] lg:hidden" />
                  </div>
                  <h3 className="mt-4 text-sm font-semibold sm:text-base">{item.title}</h3>
                  <p className="mt-2 text-xs leading-relaxed text-[var(--ubo-on-surface-variant)]">
                    {item.desc}
                  </p>
                </div>
              ))}
            </div>
          </div>
          </div>
        </RevealSection>

        {/* Section 3 — Platform Roles & Onboarding Access (Split Governance + Stacked Directory) */}
        <RevealSection id="roles" className="mt-28 scroll-mt-24">
          <div className="rounded-3xl border border-[var(--ubo-outline)] bg-[var(--ubo-glass-bg)] p-6 shadow-[var(--ubo-card-shadow)] backdrop-blur-md sm:p-8 lg:p-10">
          <div className="grid items-start gap-10 lg:grid-cols-12 lg:gap-14">
            <div className="lg:col-span-5">
              <div className="font-mono-tabular text-xs font-semibold text-[var(--ubo-primary)]">
                03 · PLATFORM ROLES &amp; GOVERNANCE
              </div>
              <h2 className="mt-1.5 text-2xl font-semibold tracking-tight sm:text-3xl">
                Role-Based Onboarding with Admin Approval
              </h2>
              <p className="mt-3 text-xs leading-relaxed text-[var(--ubo-on-surface-variant)] sm:text-sm">
                New employees choose their operational role during onboarding. Workspace governance
                (<span className="font-medium text-[var(--ubo-on-surface)]">Tenant Admin</span> or{" "}
                <span className="font-medium text-[var(--ubo-on-surface)]">Super-Admin</span>)
                reviews and approves every request before login access is granted.
              </p>

              <div className="mt-5 inline-flex items-center gap-2 rounded-full border border-[var(--ubo-outline)] bg-[var(--ubo-glass-bg)] px-3.5 py-1.5 text-xs font-medium backdrop-blur-md">
                <UserCheck className="h-3.5 w-3.5 text-[var(--ubo-risk-low)]" />
                Zero-Trust Gate: PENDING_APPROVAL until Admin sign-off
              </div>

              <div className="mt-6">
                <Link
                  href="/onboarding"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--ubo-primary)] hover:underline"
                >
                  Request role access
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>

            <div className="divide-y divide-[var(--ubo-outline)] overflow-hidden rounded-2xl border border-[var(--ubo-outline)] bg-[var(--ubo-surface-container-low)]/70 lg:col-span-7">
              {ONBOARDING_ROLES.map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.role}
                    className="flex items-start gap-4 p-5 transition-colors hover:bg-[var(--ubo-surface-container-low)]/60"
                  >
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--ubo-primary-container)] text-[var(--ubo-primary)]">
                      <Icon className="h-4 w-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-mono-tabular text-xs font-semibold tracking-wide">
                          {item.role}
                        </span>
                        <span className="rounded-full border border-[var(--ubo-outline)] px-2.5 py-0.5 text-[10px] font-medium text-[var(--ubo-on-surface-variant)]">
                          Selectable at Signup
                        </span>
                      </div>
                      <p className="mt-1.5 text-xs leading-relaxed text-[var(--ubo-on-surface-variant)]">
                        {item.desc}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
          </div>
        </RevealSection>

        {/* Section 4 — Regulatory & Security Trust Strip */}
        <RevealSection className="mt-20">
          <div className="rounded-2xl border border-[var(--ubo-outline)] bg-[var(--ubo-glass-bg)] p-6 backdrop-blur-md">
            <div className="flex items-center gap-2 text-xs font-semibold text-[var(--ubo-on-surface-variant)]">
              <Database className="h-4 w-4 text-[var(--ubo-primary)]" />
              REGULATORY FRAMEWORKS &amp; SECURITY CONTROLS
            </div>
            <div className="mt-4 flex flex-wrap gap-2.5">
              {TRUST_BADGES.map((badge) => (
                <span
                  key={badge}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[var(--ubo-outline)] bg-[var(--ubo-surface-container-low)] px-3.5 py-1.5 text-xs font-medium"
                >
                  <CheckCircle2 className="h-3.5 w-3.5 text-[var(--ubo-risk-low)]" />
                  {badge}
                </span>
              ))}
            </div>
          </div>
        </RevealSection>

        {/* Section 5 — Split Call to Action */}
        <RevealSection className="mt-14">
          <div className="grid gap-5 md:grid-cols-2">
            <div className="rounded-2xl border border-[var(--ubo-outline)] bg-[var(--ubo-glass-bg)] p-7 backdrop-blur-md">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[var(--ubo-primary-container)] text-[var(--ubo-primary)]">
                <Users className="h-5 w-5" />
              </div>
              <h3 className="mt-4 text-lg font-semibold">New Employee or User?</h3>
              <p className="mt-1.5 text-xs leading-relaxed text-[var(--ubo-on-surface-variant)]">
                Submit your onboarding request and choose your operational role. Once approved by an
                Admin or Super-Admin, you can sign in immediately.
              </p>
              <Link
                href="/onboarding"
                className="mt-5 inline-flex items-center gap-2 rounded-lg bg-[var(--ubo-primary)] px-4 py-2 text-xs font-medium text-[var(--ubo-on-primary)]"
              >
                Start Onboarding
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            <div className="rounded-2xl border border-[var(--ubo-outline)] bg-[var(--ubo-glass-bg)] p-7 backdrop-blur-md">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-[var(--ubo-outline)] bg-[var(--ubo-surface-container-low)] text-[var(--ubo-on-surface)]">
                <Lock className="h-5 w-5" />
              </div>
              <h3 className="mt-4 text-lg font-semibold">Already Approved?</h3>
              <p className="mt-1.5 text-xs leading-relaxed text-[var(--ubo-on-surface-variant)]">
                Sign in with your approved employee, MLRO, Auditor, Tenant Admin, or Super-Admin
                credentials to access the compliance workspace.
              </p>
              <Link
                href="/login"
                className="mt-5 inline-flex items-center gap-2 rounded-lg border border-[var(--ubo-outline)] bg-[var(--ubo-surface)] px-4 py-2 text-xs font-medium hover:border-[var(--ubo-primary)]"
              >
                Login Now
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>
        </RevealSection>
      </main>

      {/* Minimal Footer */}
      <footer className="relative z-10 border-t border-[var(--ubo-outline)] bg-[var(--ubo-glass-bg)] py-6 text-xs text-[var(--ubo-on-surface-variant)] backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-[var(--ubo-primary)]" />
            <span className="font-medium text-[var(--ubo-on-surface)]">UBO Registry</span>
            <span>· Continuous Ultimate Beneficial Ownership Platform</span>
          </div>
          <div className="flex items-center gap-5">
            <Link href="/onboarding" className="hover:text-[var(--ubo-on-surface)]">
              Onboarding
            </Link>
            <Link href="/login" className="hover:text-[var(--ubo-on-surface)]">
              Login
            </Link>
            <Link href="/legal/privacy" className="hover:text-[var(--ubo-on-surface)]">
              Privacy
            </Link>
            <Link href="/legal/terms" className="hover:text-[var(--ubo-on-surface)]">
              Terms
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
