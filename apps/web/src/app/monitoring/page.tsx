"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Activity, BellRing, Plus, Trash2 } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useAuth } from "@/context/AuthContext";
import {
  ApiError,
  EntityItem,
  MonitoringSubscriptionItem,
  uboApi,
} from "@/lib/api";

export default function MonitoringPage() {
  const { session } = useAuth();
  const [subs, setSubs] = useState<MonitoringSubscriptionItem[]>([]);
  const [entities, setEntities] = useState<EntityItem[]>([]);
  const [entityId, setEntityId] = useState("");
  const [webhookUrl, setWebhookUrl] = useState("https://hooks.example.com/ubo-delta");
  const [hmacSecret, setHmacSecret] = useState("supersecret-hmac-key-2026");
  const [sensitivity, setSensitivity] = useState<"STANDARD" | "HIGH" | "CRITICAL">("HIGH");
  const [deltaType, setDeltaType] = useState("SHAREHOLDER_CHANGE");
  const [summary, setSummary] = useState("Detected >5% beneficial ownership shift");
  const [lastAlert, setLastAlert] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [sRows, eRows] = await Promise.all([
        uboApi.listSubscriptions(),
        uboApi.listEntities(100),
      ]);
      setSubs(sRows);
      setEntities(eRows);
      if (!entityId && eRows.length > 0) setEntityId(eRows[0].id);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to load monitoring");
    }
  }, [entityId]);

  useEffect(() => {
    if (session) load();
  }, [session, load]);

  async function handleSubscribe(e: React.FormEvent) {
    e.preventDefault();
    if (!entityId) return;
    setError(null);
    try {
      await uboApi.subscribeMonitoring({
        entity_id: entityId,
        webhook_url: webhookUrl.trim(),
        hmac_secret: hmacSecret,
        sensitivity,
      });
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Subscription failed");
    }
  }

  async function handleTrigger(targetEntityId: string) {
    setError(null);
    try {
      const res = await uboApi.triggerDeltaAlert(targetEntityId, deltaType, summary);
      setLastAlert(
        `Notified ${res.subscriptions_notified} webhook(s) · Kafka=${res.kafka_published} · Sig=${res.signature_header.slice(0, 24)}…`
      );
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Delta trigger failed");
    }
  }

  async function handleRevoke(subscriptionId: string) {
    setError(null);
    try {
      await uboApi.revokeSubscription(subscriptionId);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Revoke subscription failed");
    }
  }

  return (
    <AppShell
      title="Continuous Monitoring & Delta Alerts"
      subtitle="AES-256-GCM encrypted webhook subscriptions & Kafka delta.alerts stream"
    >
      {error && (
        <div className="mb-4 rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-700 dark:text-red-300">
          {error}
        </div>
      )}
      {lastAlert && (
        <div className="mb-4 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-700 dark:text-emerald-300">
          {lastAlert}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <section className="rounded-xl border border-[var(--ubo-outline)] bg-[var(--ubo-surface-container)] p-5">
          <h2 className="text-sm font-semibold">Register Webhook Subscription</h2>
          <form onSubmit={handleSubscribe} className="mt-4 space-y-3">
            <div>
              <label className="block text-xs font-medium text-[var(--ubo-on-surface-variant)]">
                Entity
              </label>
              <select
                value={entityId}
                onChange={(e) => setEntityId(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[var(--ubo-outline)] bg-[var(--ubo-surface)] px-3 py-2 text-xs"
              >
                {entities.map((ent) => (
                  <option key={ent.id} value={ent.id}>
                    {ent.legal_name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--ubo-on-surface-variant)]">
                HTTPS Webhook URL
              </label>
              <input
                required
                value={webhookUrl}
                onChange={(e) => setWebhookUrl(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[var(--ubo-outline)] bg-[var(--ubo-surface)] px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--ubo-on-surface-variant)]">
                HMAC Signing Secret
              </label>
              <input
                required
                minLength={12}
                value={hmacSecret}
                onChange={(e) => setHmacSecret(e.target.value)}
                className="font-mono-tabular mt-1 w-full rounded-lg border border-[var(--ubo-outline)] bg-[var(--ubo-surface)] px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--ubo-on-surface-variant)]">
                Sensitivity
              </label>
              <select
                value={sensitivity}
                onChange={(e) =>
                  setSensitivity(e.target.value as "STANDARD" | "HIGH" | "CRITICAL")
                }
                className="mt-1 w-full rounded-lg border border-[var(--ubo-outline)] bg-[var(--ubo-surface)] px-3 py-2 text-xs"
              >
                <option value="STANDARD">STANDARD</option>
                <option value="HIGH">HIGH</option>
                <option value="CRITICAL">CRITICAL</option>
              </select>
            </div>
            <button
              type="submit"
              disabled={!entityId}
              className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-[var(--ubo-primary)] px-4 py-2 text-xs font-medium text-[var(--ubo-on-primary)]"
            >
              <Plus className="h-3.5 w-3.5" />
              Subscribe Webhook
            </button>
          </form>

          <div className="mt-5 border-t border-[var(--ubo-outline)] pt-4 space-y-2">
            <div className="text-xs font-semibold">Simulate Delta Trigger</div>
            <input
              value={deltaType}
              onChange={(e) => setDeltaType(e.target.value)}
              className="font-mono-tabular w-full rounded-lg border border-[var(--ubo-outline)] bg-[var(--ubo-surface)] px-3 py-1.5 text-xs"
            />
            <input
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              className="w-full rounded-lg border border-[var(--ubo-outline)] bg-[var(--ubo-surface)] px-3 py-1.5 text-xs"
            />
          </div>
        </section>

        <section className="rounded-xl border border-[var(--ubo-outline)] bg-[var(--ubo-surface-container)] lg:col-span-2">
          <div className="flex items-center gap-2 border-b border-[var(--ubo-outline)] px-5 py-4">
            <Activity className="h-4 w-4 text-[var(--ubo-primary)]" />
            <h2 className="text-sm font-semibold">
              Active Subscriptions ({subs.length})
            </h2>
          </div>
          <div className="divide-y divide-[var(--ubo-outline)]">
            {subs.map((s) => (
              <div
                key={s.id}
                className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 text-xs"
              >
                <div className="min-w-0">
                  <div className="truncate font-medium">{s.webhook_url}</div>
                  <div className="font-mono-tabular mt-0.5 text-[11px] text-[var(--ubo-on-surface-variant)]">
                    Sensitivity: {s.sensitivity} · Last HTTP: {s.last_delivery_status ?? "—"}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleTrigger(s.entity_id)}
                    className="inline-flex items-center gap-1 rounded-md border border-[var(--ubo-outline)] px-2.5 py-1 font-medium hover:border-[var(--ubo-primary)]"
                  >
                    <BellRing className="h-3.5 w-3.5" />
                    Trigger Delta
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRevoke(s.id)}
                    className="inline-flex items-center gap-1 rounded-md border border-red-500/30 bg-red-500/10 px-2.5 py-1 font-medium text-red-700 hover:bg-red-500/20 dark:text-red-300"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Revoke
                  </button>
                </div>
              </div>
            ))}
            {subs.length === 0 && (
              <div className="p-8 text-center text-xs text-[var(--ubo-on-surface-variant)]">
                No monitoring subscriptions registered yet.
              </div>
            )}
          </div>
        </section>
      </div>
    </AppShell>
  );
}
