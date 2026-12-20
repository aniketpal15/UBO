"use client";

import React, { useCallback, useEffect, useState } from "react";
import { KeyRound, Trash2 } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useAuth } from "@/context/AuthContext";
import { ApiError, ApiKeyItem, uboApi } from "@/lib/api";

export default function AdminApiKeysPage() {
  const { session } = useAuth();
  const [apiKeys, setApiKeys] = useState<ApiKeyItem[]>([]);
  const [keyLabel, setKeyLabel] = useState("");
  const [newRawKey, setNewRawKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadKeys = useCallback(async () => {
    try {
      setApiKeys(await uboApi.listApiKeys());
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to load API keys");
    }
  }, []);

  useEffect(() => {
    if (session) loadKeys();
  }, [session, loadKeys]);

  async function handleCreateKey(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    try {
      const created = await uboApi.createApiKey(keyLabel);
      setNewRawKey(created.raw_api_key ?? null);
      setKeyLabel("");
      await loadKeys();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "API key creation failed");
    }
  }

  async function handleRevoke(id: string) {
    setError(null);
    try {
      await uboApi.revokeApiKey(id);
      await loadKeys();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to revoke key");
    }
  }

  return (
    <AppShell
      title="Admin: API Keys"
      subtitle="Issue and revoke tenant integration credentials"
    >
      {error && (
        <div role="alert" className="mb-4 rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      <section className="rounded-xl border border-[var(--ubo-outline)] bg-[var(--ubo-surface-container)] p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h2 className="flex items-center gap-2 text-sm font-semibold">
            <KeyRound className="h-4 w-4 text-[var(--ubo-primary)]" />
            Tenant API Keys ({apiKeys.length})
          </h2>
          <form onSubmit={handleCreateKey} className="flex w-full gap-2 sm:w-auto">
            <input
              required
              placeholder="ERP Integration Key"
              value={keyLabel}
              onChange={(event) => setKeyLabel(event.target.value)}
              className="min-w-0 flex-1 rounded-lg border border-[var(--ubo-outline)] bg-[var(--ubo-surface)] px-3 py-2 text-xs sm:w-64"
            />
            <button
              type="submit"
              className="rounded-lg bg-[var(--ubo-primary)] px-4 py-2 text-xs font-semibold text-[var(--ubo-on-primary)]"
            >
              Issue
            </button>
          </form>
        </div>

        {newRawKey && (
          <div className="mt-4 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs">
            <div className="font-semibold">Copy this key now; it is shown only once:</div>
            <div className="font-mono-tabular mt-1 break-all">{newRawKey}</div>
          </div>
        )}

        {apiKeys.length > 0 ? (
          <ul className="mt-4 divide-y divide-[var(--ubo-outline)]">
            {apiKeys.map((key) => (
              <li key={key.id} className="flex items-center justify-between gap-4 py-3">
                <div className="min-w-0">
                  <div className="truncate text-sm font-medium">{key.label}</div>
                  <div className="text-xs text-[var(--ubo-on-surface-variant)]">
                    {key.is_active ? "ACTIVE" : "REVOKED"}
                  </div>
                </div>
                {key.is_active && (
                  <button
                    type="button"
                    onClick={() => handleRevoke(key.id)}
                    className="rounded-lg p-2 text-red-600 hover:bg-red-500/10 dark:text-red-400"
                    aria-label={`Revoke ${key.label}`}
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-4 text-sm text-[var(--ubo-on-surface-variant)]">
            No API keys have been issued.
          </p>
        )}
      </section>
    </AppShell>
  );
}
