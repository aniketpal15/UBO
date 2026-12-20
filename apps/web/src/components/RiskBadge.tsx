"use client";

const TIER_STYLES: Record<string, string> = {
  LOW: "bg-emerald-600/15 text-emerald-800 border-emerald-700/35 dark:bg-emerald-500/10 dark:text-emerald-300 dark:border-emerald-500/30",
  MEDIUM: "bg-amber-600/15 text-amber-800 border-amber-700/35 dark:bg-amber-500/10 dark:text-amber-300 dark:border-amber-500/30",
  HIGH: "bg-orange-600/15 text-orange-800 border-orange-700/35 dark:bg-orange-500/10 dark:text-orange-300 dark:border-orange-500/30",
  CRITICAL: "bg-red-600/15 text-red-800 border-red-700/35 dark:bg-red-500/10 dark:text-red-300 dark:border-red-500/30",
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
