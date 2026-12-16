"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ArrowRight, CheckCircle2, KeyRound } from "lucide-react";
import { PublicShell } from "@/components/PublicShell";

export default function SsoHandshakePage() {
  const [domain, setDomain] = useState("alpha.local");
  const [protocol, setProtocol] = useState<"OIDC" | "SAML2">("OIDC");
  const [status, setStatus] = useState<"idle" | "redirecting">("idle");

  function handleContinue(e: React.FormEvent) {
    e.preventDefault();
    setStatus("redirecting");
  }

  return (
    <PublicShell centered>
      <div className="w-full max-w-md rounded-xl border border-[var(--ubo-outline)] bg-[var(--ubo-surface-container)] p-7 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[var(--ubo-primary)] text-[var(--ubo-on-primary)]">
            <KeyRound className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg font-semibold tracking-tight">Enterprise SSO Handshake</h1>
            <p className="text-xs text-[var(--ubo-on-surface-variant)]">
              Authenticate via your organization&apos;s OIDC or SAML 2.0 Identity Provider
            </p>
          </div>
        </div>

        <form onSubmit={handleContinue} className="mt-6 space-y-4">
          <div>
            <label htmlFor="domain" className="block text-xs font-medium text-[var(--ubo-on-surface-variant)]">
              Organization Domain or Tenant Slug
            </label>
            <input
              id="domain"
              type="text"
              required
              value={domain}
              onChange={(e) => {
                setDomain(e.target.value);
                setStatus("idle");
              }}
              placeholder="corp.example.com"
              className="mt-1.5 w-full rounded-lg border border-[var(--ubo-outline)] bg-[var(--ubo-surface)] px-3 py-2 text-sm outline-none focus:border-[var(--ubo-primary)]"
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            {(["OIDC", "SAML2"] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setProtocol(mode)}
                className={`rounded-lg border px-3 py-2 text-xs font-medium ${
                  protocol === mode
                    ? "border-[var(--ubo-primary)] bg-[var(--ubo-primary-container)] text-[var(--ubo-primary)]"
                    : "border-[var(--ubo-outline)] bg-[var(--ubo-surface)] text-[var(--ubo-on-surface-variant)]"
                }`}
              >
                {mode === "OIDC" ? "OpenID Connect" : "SAML 2.0"}
              </button>
            ))}
          </div>

          {status === "redirecting" && (
            <div className="rounded-lg border border-[var(--ubo-risk-low)] bg-[var(--ubo-surface-container-low)] p-3 text-xs">
              <div className="flex items-center gap-1.5 font-semibold text-[var(--ubo-risk-low)]">
                <CheckCircle2 className="h-3.5 w-3.5" />
                IdP Discovery Ready ({protocol})
              </div>
              <p className="mt-1 text-[var(--ubo-on-surface-variant)]">
                Tenant <span className="font-mono-tabular">{domain}</span> mapped. Complete local
                session verification on{" "}
                <Link href="/login" className="font-medium text-[var(--ubo-primary)] underline">
                  Tenant Sign In
                </Link>
                .
              </p>
            </div>
          )}

          <button
            type="submit"
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-[var(--ubo-primary)] px-4 py-2.5 text-sm font-medium text-[var(--ubo-on-primary)]"
          >
            Continue to Identity Provider
            <ArrowRight className="h-4 w-4" />
          </button>
        </form>

        <div className="mt-5 border-t border-[var(--ubo-outline)] pt-4 text-center text-xs text-[var(--ubo-on-surface-variant)]">
          Using password + TOTP instead?{" "}
          <Link href="/login" className="font-medium text-[var(--ubo-primary)] hover:underline">
            Standard Sign In
          </Link>
        </div>
      </div>
    </PublicShell>
  );
}
