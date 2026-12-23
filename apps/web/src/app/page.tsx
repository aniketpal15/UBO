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
  FileCheck2,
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
    title: "Multi-Hop Graph Traversal",
    desc: "Trace layered holding companies, nominee directors, and trust structures across deep corporate ownership chains.",
  },
  {
    icon: Radar,
    title: "Circular Ownership Solver",
    desc: "Resolve cross-shareholdings and cyclic equity loops deterministically using Leontief matrix math.",
  },
  {
    icon: ShieldAlert,
    title: "12 Shell Heuristics (S1–S12)",
    desc: "Flag straw-man directors, circular loops, zero-substance agents, and high-risk secrecy links with explainable scoring.",
  },
  {
    icon: Activity,
    title: "Continuous Delta Monitoring",
    desc: "Stream ownership changes via Kafka/Redpanda and dispatch HMAC-SHA256 signed webhook alerts.",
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

  // Interactive 3D tilt state for the hero card
  const [tilt, setTilt] = useState({ rx: 0, ry: 0, gx: 50, gy: 50, hovering: false });

  useEffect(() => setMounted(true), []);

  const dashboardHref =
    session?.role === "SUPER_ADMIN" || session?.role === "PLATFORM_SUPER_ADMIN"
      ? "/super-admin"
      : "/app/dashboard";

  function handleHeroMouseMove(e: React.MouseEvent<HTMLDivElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;
    setTilt({
      rx: (0.5 - py) * 14,
      ry: (px - 0.5) * 16,
      gx: Math.round(px * 100),
      gy: Math.round(py * 100),
      hovering: true,
    });
  }

  function handleHeroMouseLeave() {
    setTilt({ rx: 0, ry: 0, gx: 50, gy: 50, hovering: false });
  }

  return (
    <div className="relative flex min-h-screen flex-col overflow-x-hidden bg-[var(--ubo-surface)] text-[var(--ubo-on-surface)]">
      {/* Subtle ambient background glow matching dark glassmorphism */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 -z-10 overflow-hidden"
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

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-10 sm:px-6 sm:py-16">
        {/* Hero Section */}
        <section className="grid items-center gap-10 lg:grid-cols-12">
          <div className="lg:col-span-6">
            <div className="inline-flex items-center gap-2 rounded-full border border-[var(--ubo-outline)] bg-[var(--ubo-primary-container)] px-3 py-1 text-xs font-medium text-[var(--ubo-primary)]">
              <Radar className="h-3.5 w-3.5" />
              Continuous Beneficial Ownership Intelligence
            </div>
            <h1 className="mt-5 text-4xl font-semibold tracking-tight sm:text-5xl lg:leading-[1.08]">
              Unmask Complex Ownership. Continuously.
            </h1>
            <p className="mt-4 max-w-xl text-sm leading-relaxed text-[var(--ubo-on-surface-variant)] sm:text-base">
              Multi-hop corporate verification, circular equity resolution, and 4-Eyes compliance
              governance—protected by PostgreSQL Row-Level Security and Admin-approved role access.
            </p>

            <div className="mt-7 flex flex-wrap items-center gap-3">
              <Link
                href="/onboarding"
                className="inline-flex items-center gap-2 rounded-lg bg-[var(--ubo-primary)] px-5 py-2.5 text-sm font-medium text-[var(--ubo-on-primary)] transition-opacity hover:opacity-95"
              >
                Start Onboarding
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/login"
                className="inline-flex items-center gap-2 rounded-lg border border-[var(--ubo-outline)] bg-[var(--ubo-surface-container)] px-5 py-2.5 text-sm font-medium hover:border-[var(--ubo-primary)]"
              >
                <Lock className="h-4 w-4" />
                Login to Portal
              </Link>
            </div>
          </div>

          {/* Interactive Cursor-Moving 3D UBO Graph Visual */}
          <div
            className="lg:col-span-6"
            style={{ perspective: "1100px" }}
            onMouseMove={handleHeroMouseMove}
            onMouseLeave={handleHeroMouseLeave}
          >
            <div
              style={{
                transform: `rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg)`,
                transition: tilt.hovering ? "transform 80ms ease-out" : "transform 450ms ease-out",
                transformStyle: "preserve-3d",
              }}
              className="relative rounded-2xl border border-[var(--ubo-outline)] bg-[var(--ubo-surface-container)] p-6 shadow-2xl"
            >
              {/* Specular pointer glare */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 rounded-2xl transition-opacity duration-300"
                style={{
                  opacity: tilt.hovering ? 1 : 0.35,
                  background: `radial-gradient(circle at ${tilt.gx}% ${tilt.gy}%, rgba(212, 242, 83, 0.14), transparent 55%)`,
                }}
              />

              {/* Header Row */}
              <div
                className="relative flex items-center justify-between border-b border-[var(--ubo-outline)] pb-4"
                style={{ transform: "translateZ(20px)" }}
              >
                <div className="flex items-center gap-2.5">
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--ubo-primary-container)] text-[var(--ubo-primary)]">
                    <Network className="h-4 w-4" />
                  </div>
                  <div>
                    <div className="text-xs font-semibold">3D Ownership Graph · Node Inspector</div>
                    <div className="font-mono-tabular text-[11px] text-[var(--ubo-on-surface-variant)]">
                      LEI 5493002107A3BDDF8E00
                    </div>
                  </div>
                </div>
                <span className="font-mono-tabular rounded-full border border-amber-500/35 bg-amber-500/15 px-3 py-1 text-[11px] font-semibold text-[var(--ubo-risk-high)]">
                  Shell Risk Score: 67/100
                </span>
              </div>

              {/* Layered 3D Node Tree */}
              <div className="relative mt-5 space-y-3" style={{ transform: "translateZ(34px)" }}>
                {/* Beneficial Owner Node */}
                <div className="flex items-center justify-between rounded-xl border border-emerald-500/30 bg-[var(--ubo-surface-container-low)] px-4 py-3">
                  <div>
                    <div className="text-[11px] font-medium text-[var(--ubo-risk-low)]">
                      ULTIMATE BENEFICIAL OWNER (NATURAL PERSON)
                    </div>
                    <div className="mt-0.5 text-sm font-semibold">E. Lindqvist · SE</div>
                  </div>
                  <span className="font-mono-tabular rounded-md bg-emerald-500/15 px-2.5 py-1 text-xs font-semibold text-[var(--ubo-risk-low)]">
                    31.8% Effective
                  </span>
                </div>

                {/* Connecting Vector Indicator */}
                <div className="flex items-center justify-center gap-2 text-[11px] text-[var(--ubo-on-surface-variant)]">
                  <span className="h-4 w-px bg-[var(--ubo-outline)]" />
                  <span className="font-mono-tabular rounded-full border border-[var(--ubo-outline)] bg-[var(--ubo-surface)] px-2.5 py-0.5">
                    75% Indirect Equity · Hop 2
                  </span>
                  <span className="h-4 w-px bg-[var(--ubo-outline)]" />
                </div>

                {/* Intermediate Holding */}
                <div className="flex items-center justify-between rounded-xl border border-[var(--ubo-outline)] bg-[var(--ubo-surface-container-low)] px-4 py-3">
                  <div>
                    <div className="text-[11px] text-[var(--ubo-on-surface-variant)]">
                      INTERMEDIATE HOLDING · NOMINEE DIRECTOR (S2)
                    </div>
                    <div className="mt-0.5 text-sm font-semibold">Nordic Maritime Trust · LU</div>
                  </div>
                  <span className="font-mono-tabular text-xs font-semibold">42.5%</span>
                </div>

                {/* Target Entity */}
                <div className="flex items-center justify-between rounded-xl border border-amber-500/30 bg-[var(--ubo-surface-container-low)] px-4 py-3">
                  <div>
                    <div className="text-[11px] text-[var(--ubo-risk-high)]">
                      TARGET ENTITY · CIRCULAR LOOP FLAGGED (S4)
                    </div>
                    <div className="mt-0.5 text-sm font-semibold">Meridian Holdings Ltd · CY</div>
                  </div>
                  <span className="font-mono-tabular text-xs font-semibold text-[var(--ubo-risk-high)]">
                    EDD_REQUIRED
                  </span>
                </div>
              </div>

              {/* Footer Telemetry */}
              <div
                className="relative mt-4 flex items-center justify-between border-t border-[var(--ubo-outline)] pt-3 text-[11px] text-[var(--ubo-on-surface-variant)]"
                style={{ transform: "translateZ(16px)" }}
              >
                <span className="flex items-center gap-1.5">
                  <FileCheck2 className="h-3.5 w-3.5 text-[var(--ubo-primary)]" />
                  SHA-256 Tamper-Evident Ledger
                </span>
                <span className="font-mono-tabular">Move cursor to inspect 3D depth</span>
              </div>
            </div>
          </div>
        </section>

        {/* Section 1 — What UBO Does (Capabilities) */}
        <RevealSection id="overview" className="mt-20">
          <div id="capabilities" className="mb-6">
            <div className="font-mono-tabular text-xs font-semibold text-[var(--ubo-primary)]">
              01 · WHAT UBO DOES
            </div>
            <h2 className="mt-1 text-2xl font-semibold tracking-tight">
              End-to-End Beneficial Ownership Intelligence
            </h2>
            <p className="mt-1.5 max-w-2xl text-xs leading-relaxed text-[var(--ubo-on-surface-variant)] sm:text-sm">
              Built for regulated compliance teams to uncover hidden natural persons, score shell
              risks across 12 heuristics, and monitor ownership changes continuously.
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {CAPABILITIES.map((cap) => {
              const Icon = cap.icon;
              return (
                <div
                  key={cap.title}
                  className="rounded-xl border border-[var(--ubo-outline)] bg-[var(--ubo-surface-container)] p-5 transition-colors hover:border-[var(--ubo-primary)]/50"
                >
                  <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[var(--ubo-primary-container)] text-[var(--ubo-primary)]">
                    <Icon className="h-4 w-4" />
                  </div>
                  <h3 className="mt-3 text-sm font-semibold">{cap.title}</h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-[var(--ubo-on-surface-variant)]">
                    {cap.desc}
                  </p>
                </div>
              );
            })}
          </div>
        </RevealSection>

        {/* Section 2 — How the Platform Works (4-Step Pipeline) */}
        <RevealSection id="how-it-works" className="mt-16">
          <div className="rounded-2xl border border-[var(--ubo-outline)] bg-[var(--ubo-surface-container)] p-7 sm:p-8">
            <div className="font-mono-tabular text-xs font-semibold text-[var(--ubo-primary)]">
              02 · HOW THE PLATFORM WORKS
            </div>
            <h2 className="mt-1 text-2xl font-semibold tracking-tight">
              4-Step Continuous Verification Pipeline
            </h2>

            <div className="mt-6 grid gap-4 md:grid-cols-2 lg:grid-cols-4">
              {PIPELINE_STEPS.map((item) => (
                <div
                  key={item.step}
                  className="rounded-xl border border-[var(--ubo-outline)] bg-[var(--ubo-surface-container-low)] p-5"
                >
                  <div className="font-mono-tabular text-xs font-semibold text-[var(--ubo-primary)]">
                    STEP {item.step}
                  </div>
                  <h3 className="mt-2 text-sm font-semibold">{item.title}</h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-[var(--ubo-on-surface-variant)]">
                    {item.desc}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </RevealSection>

        {/* Section 3 — Platform Roles & Onboarding Access */}
        <RevealSection id="roles" className="mt-16">
          <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
            <div>
              <div className="font-mono-tabular text-xs font-semibold text-[var(--ubo-primary)]">
                03 · PLATFORM ROLES &amp; GOVERNANCE
              </div>
              <h2 className="mt-1 text-2xl font-semibold tracking-tight">
                Role-Based Onboarding with Admin Approval
              </h2>
              <p className="mt-1.5 max-w-2xl text-xs leading-relaxed text-[var(--ubo-on-surface-variant)] sm:text-sm">
                New employees choose their operational role during onboarding. Workspace governance
                (<span className="font-medium text-[var(--ubo-on-surface)]">Tenant Admin</span> or{" "}
                <span className="font-medium text-[var(--ubo-on-surface)]">Super-Admin</span>)
                reviews and approves every request before login access is granted.
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--ubo-outline)] bg-[var(--ubo-surface-container)] px-3 py-1 text-xs font-medium">
              <UserCheck className="h-3.5 w-3.5 text-[var(--ubo-risk-low)]" />
              Admin Approval Required
            </span>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {ONBOARDING_ROLES.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.role}
                  className="rounded-xl border border-[var(--ubo-outline)] bg-[var(--ubo-surface-container)] p-5"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono-tabular rounded-md bg-[var(--ubo-primary-container)] px-2 py-0.5 text-[11px] font-semibold text-[var(--ubo-primary)]">
                      {item.role}
                    </span>
                    <Icon className="h-4 w-4 text-[var(--ubo-on-surface-variant)]" />
                  </div>
                  <p className="mt-3 text-xs leading-relaxed text-[var(--ubo-on-surface-variant)]">
                    {item.desc}
                  </p>
                </div>
              );
            })}
          </div>
        </RevealSection>

        {/* Section 4 — Regulatory & Security Trust Strip */}
        <RevealSection className="mt-14">
          <div className="rounded-2xl border border-[var(--ubo-outline)] bg-[var(--ubo-surface-container)] p-6">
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
            <div className="rounded-2xl border border-[var(--ubo-outline)] bg-[var(--ubo-surface-container)] p-7">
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

            <div className="rounded-2xl border border-[var(--ubo-outline)] bg-[var(--ubo-surface-container)] p-7">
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
      <footer className="border-t border-[var(--ubo-outline)] bg-[var(--ubo-surface-container)] py-6 text-xs text-[var(--ubo-on-surface-variant)]">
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
