"use client";

const TIER_STYLES: Record<string, string> = {
  LOW: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30",
  MEDIUM: "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/30",
  HIGH: "bg-orange-500/10 text-orange-700 dark:text-orange-300 border-orange-500/30",
  CRITICAL: "bg-red-500/10 text-red-700 dark:text-red-300 border-red-500/30",
};

export function RiskBadge({
  tier,
  score,
}: {
  tier: string;
  score?: number;
}) {
  const cls = TIER_STYLES[tier] ?? TIER_STYLES.MEDIUM;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs font-medium ${cls}`}
    >
      <span>{tier}</span>
      {typeof score === "number" && (
        <span className="font-mono-tabular opacity-80">· {score}</span>
      )}
    </span>
  );
}
