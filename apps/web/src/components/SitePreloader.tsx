"use client";

import { useEffect, useState } from "react";
import { ShieldCheck } from "lucide-react";
import { PLATFORM_NAME } from "@/lib/branding";

const DISPLAY_DURATION_MS = 1000;
const FADE_DURATION_MS = 300;

export function SitePreloader() {
  const [phase, setPhase] = useState<"visible" | "fading" | "gone">("visible");

  useEffect(() => {
    const fadeTimer = window.setTimeout(() => {
      setPhase("fading");
    }, DISPLAY_DURATION_MS);

    const removeTimer = window.setTimeout(() => {
      setPhase("gone");
    }, DISPLAY_DURATION_MS + FADE_DURATION_MS);

    return () => {
      window.clearTimeout(fadeTimer);
      window.clearTimeout(removeTimer);
    };
  }, []);

  if (phase === "gone") return null;

  const isFading = phase === "fading";

  return (
    <div
      role="status"
      aria-label={`Loading ${PLATFORM_NAME}`}
      className={`fixed inset-0 z-[9999] flex items-center justify-center transition-all duration-300 ease-out ${
        isFading ? "pointer-events-none opacity-0 scale-[0.985]" : "opacity-100 scale-100"
      } bg-[#E8EAED] dark:bg-black`}
    >
      {/* Light-theme soft Neo-Bento ambient accents */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden dark:hidden"
      >
        <div className="absolute -top-28 -left-24 h-80 w-80 rounded-full bg-[#B8B5F6]/35 blur-[96px]" />
        <div className="absolute -bottom-28 -right-24 h-80 w-80 rounded-full bg-[#D4F253]/30 blur-[96px]" />
      </div>

      {/* Dark-theme luminous OLED ambient glow orbs */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 hidden overflow-hidden dark:block"
      >
        <div className="absolute -top-24 -left-20 h-96 w-96 rounded-full bg-[#A5A1FF]/22 blur-[120px]" />
        <div className="absolute -bottom-24 -right-20 h-96 w-96 rounded-full bg-[#D4F253]/18 blur-[120px]" />
      </div>

      {/* Center Card — Neo-Bento crisp white (Light) vs Frosted Pitch-Black Glass (Dark) */}
      <div className="relative flex flex-col items-center gap-5 rounded-3xl border border-[#DCE0E5] bg-white px-9 py-8 shadow-[0_20px_50px_rgba(15,17,20,0.08)] dark:border-white/15 dark:bg-[#0E0F14]/60 dark:shadow-[0_24px_64px_rgba(0,0,0,0.9),inset_0_1px_0_rgba(255,255,255,0.12)] dark:backdrop-blur-2xl">
        {/* Dual Orbital Loader */}
        <div className="relative flex h-20 w-20 items-center justify-center">
          {/* Outer ring: Lavender (#7C74E6) in Light, Electric Lime (#D4F253) in Dark */}
          <span className="ubo-preloader-spin absolute inset-0 rounded-full border-[2.5px] border-transparent border-t-[#7C74E6] border-r-[#7C74E6]/35 dark:border-t-[#D4F253] dark:border-r-[#D4F253]/40" />

          {/* Inner counter-rotating ring: Obsidian (#0F1114) in Light, Luminous Lavender (#A5A1FF) in Dark */}
          <span className="ubo-preloader-spin-reverse absolute inset-2 rounded-full border-[2.5px] border-transparent border-b-[#0F1114] border-l-[#0F1114]/30 dark:border-b-[#A5A1FF] dark:border-l-[#A5A1FF]/35" />

          {/* Center Shield Badge */}
          <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#D4F253] text-[#0F1114] shadow-sm dark:border dark:border-white/20 dark:bg-white/10 dark:text-[#D4F253] dark:shadow-[0_0_20px_rgba(212,242,83,0.28)]">
            <ShieldCheck className="h-5 w-5" />
          </div>
        </div>

        {/* Brand Title */}
        <div className="flex flex-col items-center text-center">
          <span className="text-base font-bold tracking-tight text-[#0F1114] dark:text-[#F5F6F8]">
            {PLATFORM_NAME}
          </span>
          <span className="mt-0.5 text-xs font-medium text-[#646973] dark:text-[#9CA3AF]">
            Continuous Verification
          </span>
        </div>

        {/* 1-Second Progress Track */}
        <div className="h-1.5 w-44 overflow-hidden rounded-full bg-[#E8EAED] dark:bg-white/10">
          <div className="ubo-preloader-progress h-full rounded-full bg-gradient-to-r from-[#0F1114] via-[#7C74E6] to-[#D4F253] dark:from-[#A5A1FF] dark:to-[#D4F253]" />
        </div>
      </div>
    </div>
  );
}
