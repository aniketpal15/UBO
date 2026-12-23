"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, CheckCircle2, Clock3, ShieldCheck, UserPlus } from "lucide-react";
import { PublicShell } from "@/components/PublicShell";
import { ApiError, uboApi } from "@/lib/api";

const FALLBACK_ROLES = [
  { code: "ANALYST", description: "Verify entities, upload cap tables, propose UBO & EDD decisions" },
  { code: "MLRO", description: "Approve or reject 4-Eyes EDD cases, unmask PII, manage whitelists" },
  { code: "AUDITOR", description: "Read entities & cases, inspect and export SHA-256 audit logs" },
  { code: "VIEWER", description: "Read-only access to tracked entities and verification cases" },
];

function getPasswordStrength(password: string): { label: string; score: number } {
  let score = 0;
  if (password.length >= 10) score += 1;
  if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score += 1;
  if (/\d/.test(password)) score += 1;
  if (/[^A-Za-z0-9]/.test(password)) score += 1;
  const labels = ["Too short", "Weak", "Fair", "Strong", "Excellent"];
  return { label: labels[score] ?? "Too short", score };
}

export default function OnboardingPage() {
  const [roles, setRoles] = useState(FALLBACK_ROLES);
  const [tenants, setTenants] = useState<Array<{ id: string; name: string; slug: string }>>([]);
  const [selectedTenantId, setSelectedTenantId] = useState("");

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [requestedRole, setRequestedRole] = useState("ANALYST");
  const [note, setNote] = useState("");

  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState<{
    requested_role: string;
    tenant_name: string;
    email: string;
  } | null>(null);

  const strength = useMemo(() => getPasswordStrength(password), [password]);

  useEffect(() => {
    uboApi
      .getOnboardingOptions()
      .then((data) => {
        if (data.roles.length > 0) {
          setRoles(data.roles);
          setRequestedRole(data.roles[0].code);
        }
        if (data.tenants.length > 0) {
          setTenants(data.tenants);
          setSelectedTenantId(data.tenants[0].id);
        }
      })
      .catch(() => {
        // Fallback roles remain available if API is temporarily unreachable
      });
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (fullName.trim().length < 2) {
      setError("Full Name must be at least 2 characters.");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError("Please enter a valid work email address.");
      return;
    }
    if (password.length < 10) {
      setError("Password must be at least 10 characters.");
      return;
    }
    if (new TextEncoder().encode(password).length > 72) {
      setError("Password must not exceed 72 UTF-8 bytes.");
      return;
    }
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await uboApi.submitOnboardingRequest({
        full_name: fullName.trim(),
        email: email.trim().toLowerCase(),
        password,
        requested_role: requestedRole,
        note: note.trim() || undefined,
        tenant_id: selectedTenantId || undefined,
      });
      setSubmitted({
        requested_role: res.requested_role,
        tenant_name: res.tenant_name,
        email: res.email,
      });
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.code ? `${err.code}: ${err.message}` : err.message);
      } else {
        setError("Unable to reach UBO API to submit onboarding request.");
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <PublicShell centered>
      <div className="w-full max-w-xl rounded-xl border border-[var(--ubo-outline)] bg-[var(--ubo-surface-container)] p-6 shadow-sm sm:p-8">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[var(--ubo-primary)] text-[var(--ubo-on-primary)]">
            <UserPlus className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg font-semibold tracking-tight">
              Employee &amp; User Role Onboarding
            </h1>
            <p className="text-xs text-[var(--ubo-on-surface-variant)]">
              Request access to an operational role. Admin or Super-Admin approval is required before login.
            </p>
          </div>
        </div>

        {submitted ? (
          <div className="mt-6 space-y-5">
            <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-sm font-semibold text-[var(--ubo-risk-medium)]">
                  <Clock3 className="h-4 w-4" />
                  Request Submitted
                </div>
                <span className="font-mono-tabular rounded-full border border-amber-500/40 bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-[var(--ubo-risk-medium)]">
                  PENDING APPROVAL
                </span>
              </div>

              <p className="mt-3 text-xs leading-relaxed text-[var(--ubo-on-surface)]">
                Your onboarding request for the{" "}
                <span className="font-mono-tabular font-semibold">{submitted.requested_role}</span>{" "}
                role has been submitted. Once an Admin or Super-Admin approves your account, you
                will be able to log in.
              </p>

              <div className="mt-3 flex flex-wrap gap-4 border-t border-[var(--ubo-outline)] pt-3 text-[11px] text-[var(--ubo-on-surface-variant)]">
                <span>Email: {submitted.email}</span>
                <span>Workspace: {submitted.tenant_name}</span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <Link
                href="/"
                className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--ubo-primary)] px-4 py-2 text-xs font-medium text-[var(--ubo-on-primary)]"
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                Return to Landing Page
              </Link>
              <Link
                href="/login"
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--ubo-outline)] px-4 py-2 text-xs font-medium hover:border-[var(--ubo-primary)]"
              >
                Go to Login
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            {error && (
              <div
                role="alert"
                className="rounded-lg border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300"
              >
                {error}
              </div>
            )}

            <div>
              <label htmlFor="fullName" className="block text-xs font-medium text-[var(--ubo-on-surface-variant)]">
                Full Name
              </label>
              <input
                id="fullName"
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Elena Vance"
                className="mt-1.5 w-full rounded-lg border border-[var(--ubo-outline)] bg-[var(--ubo-surface)] px-3 py-2 text-sm outline-none focus:border-[var(--ubo-primary)]"
              />
            </div>

            <div>
              <label htmlFor="workEmail" className="block text-xs font-medium text-[var(--ubo-on-surface-variant)]">
                Work Email
              </label>
              <input
                id="workEmail"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="elena.vance@company.com"
                className="mt-1.5 w-full rounded-lg border border-[var(--ubo-outline)] bg-[var(--ubo-surface)] px-3 py-2 text-sm outline-none focus:border-[var(--ubo-primary)]"
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="password" className="block text-xs font-medium text-[var(--ubo-on-surface-variant)]">
                  Password (min 10 chars)
                </label>
                <input
                  id="password"
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Create a strong password"
                  className="mt-1.5 w-full rounded-lg border border-[var(--ubo-outline)] bg-[var(--ubo-surface)] px-3 py-2 text-sm outline-none focus:border-[var(--ubo-primary)]"
                />
                <div className="mt-1 flex items-center justify-between text-[11px] text-[var(--ubo-on-surface-variant)]">
                  <span>Strength: {strength.label}</span>
                  <span className="font-mono-tabular">{strength.score}/4</span>
                </div>
              </div>

              <div>
                <label htmlFor="confirmPassword" className="block text-xs font-medium text-[var(--ubo-on-surface-variant)]">
                  Confirm Password
                </label>
                <input
                  id="confirmPassword"
                  type="password"
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter password"
                  className="mt-1.5 w-full rounded-lg border border-[var(--ubo-outline)] bg-[var(--ubo-surface)] px-3 py-2 text-sm outline-none focus:border-[var(--ubo-primary)]"
                />
              </div>
            </div>

            <div>
              <label htmlFor="requestedRole" className="block text-xs font-medium text-[var(--ubo-on-surface-variant)]">
                Requested Role
              </label>
              <select
                id="requestedRole"
                value={requestedRole}
                onChange={(e) => setRequestedRole(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-[var(--ubo-outline)] bg-[var(--ubo-surface)] px-3 py-2 text-sm outline-none focus:border-[var(--ubo-primary)]"
              >
                {roles.map((r) => (
                  <option key={r.code} value={r.code}>
                    {r.code} — {r.description}
                  </option>
                ))}
              </select>
              <p className="mt-1 flex items-center gap-1 text-[11px] text-[var(--ubo-on-surface-variant)]">
                <CheckCircle2 className="h-3 w-3 text-[var(--ubo-risk-low)]" />
                Admin roles are restricted and cannot be self-requested.
              </p>
            </div>

            {tenants.length > 1 && (
              <div>
                <label htmlFor="tenantSelect" className="block text-xs font-medium text-[var(--ubo-on-surface-variant)]">
                  Organization Workspace
                </label>
                <select
                  id="tenantSelect"
                  value={selectedTenantId}
                  onChange={(e) => setSelectedTenantId(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-[var(--ubo-outline)] bg-[var(--ubo-surface)] px-3 py-2 text-sm outline-none focus:border-[var(--ubo-primary)]"
                >
                  {tenants.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name} ({t.slug})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label htmlFor="note" className="block text-xs font-medium text-[var(--ubo-on-surface-variant)]">
                Department / Reason for Access (optional)
              </label>
              <textarea
                id="note"
                rows={2}
                maxLength={400}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="e.g., Joining Financial Crime & EDD Compliance team"
                className="mt-1.5 w-full rounded-lg border border-[var(--ubo-outline)] bg-[var(--ubo-surface)] px-3 py-2 text-sm outline-none focus:border-[var(--ubo-primary)]"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-[var(--ubo-primary)] px-4 py-2.5 text-sm font-medium text-[var(--ubo-on-primary)] transition-opacity hover:opacity-95 disabled:opacity-60"
            >
              {submitting ? "Submitting Request…" : "Submit Onboarding Request"}
            </button>

            <div className="border-t border-[var(--ubo-outline)] pt-4 text-center text-xs text-[var(--ubo-on-surface-variant)]">
              Already have an approved account?{" "}
              <Link href="/login" className="font-medium text-[var(--ubo-primary)] hover:underline">
                Login here
              </Link>
            </div>
          </form>
        )}
      </div>
    </PublicShell>
  );
}
