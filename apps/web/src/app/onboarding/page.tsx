"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Building2, CheckCircle2, Globe2 } from "lucide-react";
import { PublicShell } from "@/components/PublicShell";

export default function OnboardingPage() {
  const [orgName, setOrgName] = useState("");
  const [workEmail, setWorkEmail] = useState("");
  const [residency, setResidency] = useState("EU");
  const [preset, setPreset] = useState("EU_AMLD6_25");
  const [submitted, setSubmitted] = useState(false);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitted(true);
  }

  return (
    <PublicShell centered>
      <div className="w-full max-w-xl rounded-xl border border-[var(--ubo-outline)] bg-[var(--ubo-surface-container)] p-7 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[var(--ubo-primary)] text-[var(--ubo-on-primary)]">
            <Building2 className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg font-semibold tracking-tight">Organization Demo Onboarding</h1>
            <p className="text-xs text-[var(--ubo-on-surface-variant)]">
              Provision an isolated tenant sandbox with regional S3 &amp; regulatory presets
            </p>
          </div>
        </div>

        {submitted ? (
          <div className="mt-6 rounded-lg border border-[var(--ubo-risk-low)] bg-[var(--ubo-surface-container-low)] p-5">
            <div className="flex items-center gap-2 text-sm font-semibold text-[var(--ubo-risk-low)]">
              <CheckCircle2 className="h-4 w-4" />
              Sandbox Request Recorded
            </div>
            <p className="mt-2 text-xs text-[var(--ubo-on-surface-variant)]">
              Organization <span className="font-medium text-[var(--ubo-on-surface)]">{orgName}</span>{" "}
              queued for <span className="font-mono-tabular">{residency}</span> residency with preset{" "}
              <span className="font-mono-tabular">{preset}</span>. Confirmation sent to{" "}
              <span className="font-medium text-[var(--ubo-on-surface)]">{workEmail}</span>.
            </p>
            <div className="mt-4 flex gap-3">
              <Link
                href="/login"
                className="rounded-lg bg-[var(--ubo-primary)] px-3.5 py-2 text-xs font-medium text-[var(--ubo-on-primary)]"
              >
                Proceed to Sign In
              </Link>
              <button
                type="button"
                onClick={() => setSubmitted(false)}
                className="rounded-lg border border-[var(--ubo-outline)] px-3.5 py-2 text-xs font-medium"
              >
                Submit Another
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label htmlFor="orgName" className="block text-xs font-medium text-[var(--ubo-on-surface-variant)]">
                Legal Organization Name
              </label>
              <input
                id="orgName"
                type="text"
                required
                value={orgName}
                onChange={(e) => setOrgName(e.target.value)}
                placeholder="Meridian Financial Holdings Ltd"
                className="mt-1.5 w-full rounded-lg border border-[var(--ubo-outline)] bg-[var(--ubo-surface)] px-3 py-2 text-sm outline-none focus:border-[var(--ubo-primary)]"
              />
            </div>

            <div>
              <label htmlFor="workEmail" className="block text-xs font-medium text-[var(--ubo-on-surface-variant)]">
                Compliance / MLRO Work Email
              </label>
              <input
                id="workEmail"
                type="email"
                required
                value={workEmail}
                onChange={(e) => setWorkEmail(e.target.value)}
                placeholder="mlro@meridian.example"
                className="mt-1.5 w-full rounded-lg border border-[var(--ubo-outline)] bg-[var(--ubo-surface)] px-3 py-2 text-sm outline-none focus:border-[var(--ubo-primary)]"
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="residency" className="block text-xs font-medium text-[var(--ubo-on-surface-variant)]">
                  Data Residency Region
                </label>
                <div className="relative mt-1.5">
                  <Globe2 className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[var(--ubo-on-surface-variant)]" />
                  <select
                    id="residency"
                    value={residency}
                    onChange={(e) => setResidency(e.target.value)}
                    className="w-full rounded-lg border border-[var(--ubo-outline)] bg-[var(--ubo-surface)] py-2 pl-9 pr-3 text-sm outline-none focus:border-[var(--ubo-primary)]"
                  >
                    <option value="EU">EU (Frankfurt / Dublin)</option>
                    <option value="UK">UK (London)</option>
                    <option value="US">US (Virginia)</option>
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="preset" className="block text-xs font-medium text-[var(--ubo-on-surface-variant)]">
                  Regulatory Threshold Preset
                </label>
                <select
                  id="preset"
                  value={preset}
                  onChange={(e) => setPreset(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-[var(--ubo-outline)] bg-[var(--ubo-surface)] px-3 py-2 text-sm outline-none focus:border-[var(--ubo-primary)]"
                >
                  <option value="EU_AMLD6_25">EU AMLD6 (25% + Control)</option>
                  <option value="FINCEN_CDD_25">FinCEN CDD (25% / 10% High Risk)</option>
                  <option value="FATF_STRICT_10">FATF Strict (10% Threshold)</option>
                </select>
              </div>
            </div>

            <button
              type="submit"
              className="w-full rounded-lg bg-[var(--ubo-primary)] px-4 py-2.5 text-sm font-medium text-[var(--ubo-on-primary)]"
            >
              Request Isolated Tenant Sandbox
            </button>
          </form>
        )}
      </div>
    </PublicShell>
  );
}
