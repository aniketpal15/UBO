"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import {
  Activity,
  Building2,
  ClipboardCheck,
  Crown,
  FileSearch,
  FileText,
  LayoutDashboard,
  LogOut,
  Moon,
  Network,
  PlusCircle,
  Settings2,
  ShieldCheck,
  Sun,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";

const NAV_ITEMS = [
  { href: "/", label: "Command Center", icon: LayoutDashboard },
  { href: "/entities", label: "Entity Registry", icon: Building2 },
  { href: "/entities/new", label: "New Verification", icon: PlusCircle },
  { href: "/cases", label: "EDD & Case Queue", icon: ClipboardCheck },
  { href: "/dossiers", label: "Dossiers & Reports", icon: FileText },
  { href: "/monitoring", label: "Delta Monitoring", icon: Activity },
  { href: "/audit", label: "Audit Trail", icon: FileSearch },
  { href: "/admin", label: "Tenant Admin", icon: Settings2, roles: ["TENANT_ADMIN"] },
  { href: "/super-admin", label: "Super Admin", icon: Crown, roles: ["PLATFORM_SUPER_ADMIN"] },
];

export function AppShell({
  title,
  subtitle,
  actions,
  children,
}: {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  const { session, isLoading, logout } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const { resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);

  useEffect(() => setMounted(true), []);

  useEffect(() => {
    if (!isLoading && !session) {
      router.replace("/login");
    }
  }, [isLoading, session, router]);

  if (isLoading || !session) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--ubo-surface)] text-sm text-[var(--ubo-on-surface-variant)]">
        Verifying session…
      </div>
    );
  }

  return (
    <div className="flex min-h-screen bg-[var(--ubo-surface)] text-[var(--ubo-on-surface)]">
      <aside className="hidden w-64 shrink-0 flex-col border-r border-[var(--ubo-outline)] bg-[var(--ubo-surface-container)] md:flex">
        <div className="flex h-16 items-center gap-2.5 border-b border-[var(--ubo-outline)] px-5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--ubo-primary)] text-[var(--ubo-on-primary)]">
            <ShieldCheck className="h-4 w-4" />
          </div>
          <div>
            <div className="text-sm font-semibold tracking-tight">UBO Registry</div>
            <div className="text-[11px] text-[var(--ubo-on-surface-variant)]">
              Continuous Verification
            </div>
          </div>
        </div>

        <nav className="flex-1 space-y-1 p-3" aria-label="Primary Navigation">
          {NAV_ITEMS.filter(
            (item) => !item.roles || item.roles.includes(session.role)
          ).map((item) => {
            const Icon = item.icon;
            const active =
              item.href === "/"
                ? pathname === "/"
                : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                  active
                    ? "bg-[var(--ubo-primary-container)] text-[var(--ubo-primary)]"
                    : "text-[var(--ubo-on-surface-variant)] hover:bg-[var(--ubo-surface-container-low)] hover:text-[var(--ubo-on-surface)]"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </Link>
            );
          })}
          {pathname.includes("/graph") && (
            <div className="flex items-center gap-2.5 rounded-lg bg-[var(--ubo-primary-container)] px-3 py-2 text-sm font-medium text-[var(--ubo-primary)]">
              <Network className="h-4 w-4 shrink-0" />
              <span>Graph Explorer</span>
            </div>
          )}
        </nav>

        <div className="border-t border-[var(--ubo-outline)] p-3">
          <div className="rounded-lg bg-[var(--ubo-surface-container-low)] p-3 text-xs">
            <div className="truncate font-medium text-[var(--ubo-on-surface)]">
              {session.email ?? "Authenticated User"}
            </div>
            <div className="mt-1 flex items-center justify-between text-[var(--ubo-on-surface-variant)]">
              <span className="font-mono-tabular">{session.role}</span>
              <span className="font-mono-tabular">
                {session.tenant_id ? session.tenant_id.slice(0, 8) : "GLOBAL"}
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={logout}
            className="mt-2 flex w-full items-center justify-center gap-2 rounded-lg border border-[var(--ubo-outline)] px-3 py-1.5 text-xs font-medium text-[var(--ubo-on-surface-variant)] transition-colors hover:bg-[var(--ubo-surface-container-low)] hover:text-[var(--ubo-on-surface)]"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign out
          </button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-16 items-center justify-between gap-4 border-b border-[var(--ubo-outline)] bg-[var(--ubo-surface-container)] px-6">
          <div className="min-w-0">
            <h1 className="truncate text-base font-semibold tracking-tight">
              {title}
            </h1>
            {subtitle && (
              <p className="truncate text-xs text-[var(--ubo-on-surface-variant)]">
                {subtitle}
              </p>
            )}
          </div>
          <div className="flex items-center gap-2.5">
            {actions}
            {mounted && (
              <button
                type="button"
                aria-label="Toggle color theme"
                onClick={() =>
                  setTheme(resolvedTheme === "dark" ? "light" : "dark")
                }
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--ubo-outline)] bg-[var(--ubo-surface)] text-[var(--ubo-on-surface-variant)] transition-colors hover:text-[var(--ubo-on-surface)]"
              >
                {resolvedTheme === "dark" ? (
                  <Sun className="h-4 w-4" />
                ) : (
                  <Moon className="h-4 w-4" />
                )}
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 p-6">{children}</main>
      </div>
    </div>
  );
}
