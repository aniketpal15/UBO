"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import { SignOutConfirmModal } from "@/components/SignOutConfirmModal";
import { ChangePasswordModal } from "@/components/ChangePasswordModal";
import {
  Activity,
  Building2,
  ChevronDown,
  ClipboardCheck,
  Crown,
  FileSearch,
  FileText,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  PlusCircle,
  ShieldCheck,
  Sliders,
  Sun,
  Users,
  UserCircle2,
  X,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { AuthMe, uboApi } from "@/lib/api";
import { PLATFORM_NAME } from "@/lib/branding";

const TENANT_ROLES = ["TENANT_ADMIN", "MLRO", "ANALYST", "AUDITOR"];
const TENANT_READ_ROLES = ["TENANT_ADMIN", "MLRO", "ANALYST", "AUDITOR", "VIEWER"];

const NAV_ITEMS = [
  { href: "/dashboard", label: "Command Center", icon: LayoutDashboard, roles: TENANT_READ_ROLES },
  { href: "/entities", label: "Entity Registry", icon: Building2, roles: TENANT_READ_ROLES },
  { href: "/entities/new", label: "New Verification", icon: PlusCircle, roles: TENANT_ROLES },
  { href: "/cases", label: "EDD & Case Queue", icon: ClipboardCheck, roles: TENANT_READ_ROLES },
  { href: "/dossiers", label: "Dossiers & Reports", icon: FileText, roles: TENANT_ROLES },
  { href: "/monitoring", label: "Delta Monitoring", icon: Activity, roles: TENANT_ROLES },
  {
    href: "/audit",
    label: "Audit Trail",
    icon: FileSearch,
    roles: ["TENANT_ADMIN", "MLRO", "AUDITOR"],
  },
  { href: "/admin/team", label: "Admin: Team Members", icon: Users, roles: ["TENANT_ADMIN"] },
  { href: "/admin/rules", label: "Admin: Rules & Threshold", icon: Sliders, roles: ["TENANT_ADMIN"] },
  { href: "/admin/api-keys", label: "Admin: API Keys", icon: KeyRound, roles: ["TENANT_ADMIN"] },
  { href: "/super-admin/team", label: "Admin: Team Members", icon: Users, roles: ["SUPER_ADMIN", "PLATFORM_SUPER_ADMIN"] },
  { href: "/super-admin", label: "Super Admin", icon: Crown, roles: ["SUPER_ADMIN", "PLATFORM_SUPER_ADMIN"] },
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
  const [accountOpen, setAccountOpen] = useState(false);
  const [signOutConfirmOpen, setSignOutConfirmOpen] = useState(false);
  const [changePasswordOpen, setChangePasswordOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [profile, setProfile] = useState<AuthMe | null>(null);
  const accountRef = useRef<HTMLDivElement>(null);

  useEffect(() => setMounted(true), []);

  useEffect(() => {
    setMobileNavOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!session) return;
    let cancelled = false;
    uboApi
      .me()
      .then((data) => {
        if (!cancelled) setProfile(data);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [session]);

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (accountRef.current && !accountRef.current.contains(e.target as Node)) {
        setAccountOpen(false);
      }
    }
    function handleEsc(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setAccountOpen(false);
        setMobileNavOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleEsc);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleEsc);
    };
  }, []);

  useEffect(() => {
    if (!isLoading && !session) {
      router.replace("/login");
    }
  }, [isLoading, session, router]);

  const isTenantAdminRoute = pathname === "/admin" || pathname.startsWith("/admin/");
  const isSuperAdminRoute = pathname === "/super-admin" || pathname.startsWith("/super-admin/");
  const isSuperAdmin = session?.role === "SUPER_ADMIN" || session?.role === "PLATFORM_SUPER_ADMIN";

  useEffect(() => {
    if (!isLoading && session && isTenantAdminRoute && session.role !== "TENANT_ADMIN") {
      router.replace("/forbidden");
    }
  }, [isLoading, session, isTenantAdminRoute, router]);

  useEffect(() => {
    if (!isLoading && session && isSuperAdminRoute && !isSuperAdmin) {
      router.replace("/forbidden");
    }
  }, [isLoading, session, isSuperAdminRoute, isSuperAdmin, router]);

  if (
    isLoading ||
    !session ||
    (isTenantAdminRoute && session.role !== "TENANT_ADMIN") ||
    (isSuperAdminRoute && !isSuperAdmin)
  ) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--ubo-surface)] text-sm text-[var(--ubo-on-surface-variant)]">
        Verifying session…
      </div>
    );
  }

  const visibleNavItems = NAV_ITEMS.filter(
    (item) => !item.roles || item.roles.includes(session.role)
  );

  const activeHref = visibleNavItems
    .filter((item) =>
      item.href === "/"
        ? pathname === "/"
        : pathname === item.href || pathname.startsWith(`${item.href}/`)
    )
    .sort((a, b) => b.href.length - a.href.length)[0]?.href;

  const renderNavLinks = (onNavigate?: () => void) =>
    visibleNavItems.map((item) => {
      const Icon = item.icon;
      const active = item.href === activeHref;
      return (
        <Link
          key={item.href}
          href={item.href}
          onClick={onNavigate}
          className={`group flex items-center gap-3 rounded-full border px-3.5 py-2.5 text-[13px] font-medium backdrop-blur-xl transition-all duration-200 ${
            active
              ? "border-white/25 bg-[var(--ubo-sidebar-active-bg)] text-[var(--ubo-sidebar-active-fg)] shadow-[0_8px_24px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.28)]"
              : "border-white/[0.09] bg-white/[0.05] text-[var(--ubo-sidebar-muted)] shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] hover:border-white/[0.20] hover:bg-[var(--ubo-sidebar-glass)] hover:text-[var(--ubo-sidebar-fg)]"
          }`}
        >
          <Icon className="h-4 w-4 shrink-0 transition-transform duration-200 group-hover:scale-105" />
          <span className="truncate">{item.label}</span>
          {active && (
            <span
              aria-hidden="true"
              className="ml-auto h-2 w-2 rounded-full bg-[var(--ubo-accent-lime)] shadow-[0_0_12px_rgba(212,242,83,0.95)] ring-2 ring-black/15"
            />
          )}
        </Link>
      );
    });

  return (
    <div className="relative isolate flex min-h-screen overflow-x-clip bg-[var(--ubo-surface)] text-[var(--ubo-on-surface)]">
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0 overflow-hidden dark:hidden">
        <div className="absolute -left-20 top-[8%] h-[360px] w-[360px] rounded-full bg-[#818CF8]/[0.18] blur-[110px]" />
        <div className="absolute left-[28%] bottom-[5%] h-[280px] w-[280px] rounded-full bg-[#C084FC]/[0.12] blur-[105px]" />
        <div className="absolute right-[6%] top-[10%] h-[340px] w-[340px] rounded-full bg-[#A78BFA]/[0.15] blur-[120px]" />
        <div className="absolute right-[24%] bottom-[12%] h-[260px] w-[260px] rounded-full bg-[#6366F1]/[0.10] blur-[100px]" />
      </div>

      {/* Luminous blurry ambient lighting in dark mode so glassy tabs & cards visibly refract light */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0 hidden overflow-hidden dark:block">
        <div className="absolute -left-16 top-[12%] h-[320px] w-[320px] rounded-full bg-[#A5A1FF]/[0.24] blur-[95px]" />
        <div className="absolute left-6 bottom-[10%] h-[260px] w-[260px] rounded-full bg-[#D4F253]/[0.16] blur-[105px]" />
        <div className="absolute right-[8%] top-[6%] h-[360px] w-[360px] rounded-full bg-[#D4F253]/[0.14] blur-[120px]" />
        <div className="absolute right-[26%] bottom-[4%] h-[380px] w-[380px] rounded-full bg-[#7C74E6]/[0.18] blur-[125px]" />
      </div>

      <aside className="sticky top-0 z-10 hidden h-screen w-64 shrink-0 flex-col border-r border-[var(--ubo-sidebar-border)] bg-[var(--ubo-sidebar-bg)] text-[var(--ubo-sidebar-fg)] backdrop-blur-2xl md:flex">
        <div className="flex h-16 items-center gap-3 border-b border-[var(--ubo-sidebar-border)] px-5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--ubo-accent-lime)] text-[#181A1C] shadow-sm">
            <ShieldCheck className="h-4 w-4" />
          </div>
          <div>
            <div className="text-sm font-bold tracking-tight text-white">{PLATFORM_NAME}</div>
            <div className="text-[11px] text-[var(--ubo-sidebar-muted)]">
              Continuous Verification
            </div>
          </div>
        </div>

        <nav className="min-h-0 flex-1 space-y-1.5 overflow-y-auto p-3.5" aria-label="Primary Navigation">
          {renderNavLinks()}
        </nav>
      </aside>

      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 flex md:hidden">
          <div
            aria-hidden="true"
            onClick={() => setMobileNavOpen(false)}
            className="fixed inset-0 bg-black/50 backdrop-blur-sm"
          />
          <aside
            id="mobile-nav-drawer"
            role="dialog"
            aria-modal="true"
            aria-label="Navigation menu"
            className="relative z-10 flex w-64 max-w-[80vw] flex-col border-r border-[var(--ubo-sidebar-border)] bg-[var(--ubo-sidebar-bg)] text-[var(--ubo-sidebar-fg)] shadow-2xl"
          >
            <div className="flex h-16 items-center justify-between gap-2 border-b border-[var(--ubo-sidebar-border)] px-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--ubo-accent-lime)] text-[#181A1C]">
                  <ShieldCheck className="h-4 w-4" />
                </div>
                <div>
                  <div className="text-sm font-bold tracking-tight text-white">{PLATFORM_NAME}</div>
                  <div className="text-[11px] text-[var(--ubo-sidebar-muted)]">
                    Continuous Verification
                  </div>
                </div>
              </div>
              <button
                type="button"
                aria-label="Close navigation menu"
                onClick={() => setMobileNavOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-full border border-white/15 bg-white/5 text-[var(--ubo-sidebar-muted)] transition-colors hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <nav className="flex-1 space-y-1 overflow-y-auto p-3" aria-label="Mobile Navigation">
              {renderNavLinks(() => setMobileNavOpen(false))}
            </nav>
          </aside>
        </div>
      )}

      <div className="relative z-10 flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-[var(--ubo-outline)] px-4 sm:gap-4 sm:px-6">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 -z-10 bg-[var(--ubo-glass-bg)] backdrop-blur-xl"
          />
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              aria-label="Open navigation menu"
              aria-expanded={mobileNavOpen}
              aria-controls="mobile-nav-drawer"
              onClick={() => setMobileNavOpen(true)}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[var(--ubo-outline)] bg-[var(--ubo-surface-container)] text-[var(--ubo-on-surface-variant)] shadow-xs transition-colors hover:text-[var(--ubo-on-surface)] md:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="min-w-0">
              <h1 className="truncate text-lg font-bold tracking-tight">
                {title}
              </h1>
              {subtitle && (
                <p className="truncate text-xs text-[var(--ubo-on-surface-variant)]">
                  {subtitle}
                </p>
              )}
            </div>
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
                className="flex h-9 w-9 items-center justify-center rounded-full border border-[var(--ubo-outline)] bg-[var(--ubo-surface-container)] text-[var(--ubo-on-surface-variant)] shadow-xs transition-colors hover:text-[var(--ubo-on-surface)]"
              >
                {resolvedTheme === "dark" ? (
                  <Sun className="h-4 w-4" />
                ) : (
                  <Moon className="h-4 w-4" />
                )}
              </button>
            )}

            <div className="relative" ref={accountRef}>
              <button
                type="button"
                aria-haspopup="menu"
                aria-expanded={accountOpen}
                onClick={() => setAccountOpen((prev) => !prev)}
                className="flex h-9 items-center gap-2 rounded-full border border-[var(--ubo-outline)] bg-[var(--ubo-surface-container)] px-2.5 text-xs font-medium text-[var(--ubo-on-surface)] shadow-xs transition-colors hover:bg-[var(--ubo-surface-container-low)]"
              >
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[var(--ubo-accent-lavender)]/35 text-[11px] font-bold text-[var(--ubo-on-surface)]">
                  {(profile?.full_name ?? session.email ?? "U")
                    .slice(0, 2)
                    .toUpperCase()}
                </span>
                <span className="hidden max-w-[130px] truncate sm:inline">
                  {profile?.full_name ?? session.email ?? "My Account"}
                </span>
                <ChevronDown className="h-3.5 w-3.5 text-[var(--ubo-on-surface-variant)]" />
              </button>

              {accountOpen && (
                <div
                  role="menu"
                  className="absolute right-0 z-50 mt-2 w-72 rounded-2xl border border-[#DCE0E5] bg-white/92 p-3 shadow-[0_20px_50px_rgba(15,17,20,0.16)] backdrop-blur-2xl dark:border-white/15 dark:bg-[#08090D]/88 dark:shadow-[0_24px_64px_rgba(0,0,0,0.92),inset_0_1px_0_rgba(255,255,255,0.12)] dark:backdrop-blur-[48px]"
                >
                  <div className="border-b border-[var(--ubo-outline)] pb-3">
                    <div className="truncate text-sm font-semibold text-[var(--ubo-on-surface)]">
                      {profile?.full_name ?? "Authenticated User"}
                    </div>
                    <div className="truncate text-xs text-[var(--ubo-on-surface-variant)]">
                      {profile?.email ?? session.email}
                    </div>
                    <div className="mt-2 grid grid-cols-2 gap-1.5 text-[11px]">
                      <div className="rounded-md bg-[var(--ubo-surface-container-low)] px-2 py-1">
                        <span className="text-[var(--ubo-on-surface-variant)]">Role: </span>
                        <span className="font-mono-tabular font-semibold">{session.role}</span>
                      </div>
                      <div className="rounded-md bg-[var(--ubo-surface-container-low)] px-2 py-1 truncate">
                        <span className="text-[var(--ubo-on-surface-variant)]">Scope: </span>
                        <span className="font-mono-tabular font-semibold">
                          {profile?.tenant_name ?? (session.tenant_id ? session.tenant_id.slice(0, 8) : "GLOBAL")}
                        </span>
                      </div>
                    </div>
                    <div className="mt-1.5 flex items-center justify-between text-[11px] text-[var(--ubo-on-surface-variant)]">
                      <span>MFA: {profile?.mfa_enabled ? "Enabled" : "Disabled"}</span>
                      <span>
                        {profile?.last_login_at
                          ? `Last login: ${new Date(profile.last_login_at).toLocaleDateString()}`
                          : "Active session"}
                      </span>
                    </div>
                  </div>

                  <div className="mt-2 space-y-1">
                    <Link
                      href="/settings/profile"
                      onClick={() => setAccountOpen(false)}
                      className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-[var(--ubo-on-surface)] transition-colors hover:bg-[var(--ubo-surface-container-low)]"
                    >
                      <UserCircle2 className="h-4 w-4 text-[var(--ubo-primary)]" />
                      My Account &amp; Details
                    </Link>
                    <button
                      type="button"
                      onClick={() => {
                        setAccountOpen(false);
                        setChangePasswordOpen(true);
                      }}
                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-[var(--ubo-on-surface)] transition-colors hover:bg-[var(--ubo-surface-container-low)]"
                    >
                      <KeyRound className="h-4 w-4 text-[var(--ubo-primary)]" />
                      Change Password
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAccountOpen(false);
                        setSignOutConfirmOpen(true);
                      }}
                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-[var(--ubo-risk-critical)] transition-colors hover:bg-[var(--ubo-surface-container-low)]"
                    >
                      <LogOut className="h-4 w-4" />
                      Sign out
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6">{children}</main>
      </div>

      {changePasswordOpen && (
        <ChangePasswordModal onClose={() => setChangePasswordOpen(false)} />
      )}

      <SignOutConfirmModal
        open={signOutConfirmOpen}
        onCancel={() => setSignOutConfirmOpen(false)}
        onConfirm={() => {
          setSignOutConfirmOpen(false);
          logout();
        }}
      />
    </div>
  );
}
