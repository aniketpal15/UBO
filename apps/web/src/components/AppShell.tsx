"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import { SignOutConfirmModal } from "@/components/SignOutConfirmModal";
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
  Settings2,
  ShieldCheck,
  Sun,
  UserCircle2,
  X,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { AuthMe, uboApi } from "@/lib/api";

const TENANT_ROLES = ["TENANT_ADMIN", "MLRO", "ANALYST", "AUDITOR"];

const NAV_ITEMS = [
  { href: "/", label: "Command Center", icon: LayoutDashboard, roles: TENANT_ROLES },
  { href: "/entities", label: "Entity Registry", icon: Building2, roles: TENANT_ROLES },
  { href: "/entities/new", label: "New Verification", icon: PlusCircle, roles: TENANT_ROLES },
  { href: "/cases", label: "EDD & Case Queue", icon: ClipboardCheck, roles: TENANT_ROLES },
  { href: "/dossiers", label: "Dossiers & Reports", icon: FileText, roles: TENANT_ROLES },
  { href: "/monitoring", label: "Delta Monitoring", icon: Activity, roles: TENANT_ROLES },
  { href: "/audit", label: "Audit Trail", icon: FileSearch, roles: TENANT_ROLES },
  { href: "/admin", label: "Admin", icon: Settings2, roles: ["TENANT_ADMIN"] },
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

  if (isLoading || !session) {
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
    });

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
          {renderNavLinks()}
        </nav>
      </aside>

      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 flex md:hidden">
          <div
            aria-hidden="true"
            onClick={() => setMobileNavOpen(false)}
            className="fixed inset-0 bg-black/50 backdrop-blur-[1px]"
          />
          <aside
            id="mobile-nav-drawer"
            role="dialog"
            aria-modal="true"
            aria-label="Navigation menu"
            className="relative z-10 flex w-64 max-w-[80vw] flex-col border-r border-[var(--ubo-outline)] bg-[var(--ubo-surface-container)] shadow-xl"
          >
            <div className="flex h-16 items-center justify-between gap-2 border-b border-[var(--ubo-outline)] px-4">
              <div className="flex items-center gap-2.5">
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
              <button
                type="button"
                aria-label="Close navigation menu"
                onClick={() => setMobileNavOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--ubo-outline)] bg-[var(--ubo-surface)] text-[var(--ubo-on-surface-variant)] transition-colors hover:text-[var(--ubo-on-surface)]"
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

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-16 items-center justify-between gap-3 border-b border-[var(--ubo-outline)] bg-[var(--ubo-surface-container)] px-4 sm:gap-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              aria-label="Open navigation menu"
              aria-expanded={mobileNavOpen}
              aria-controls="mobile-nav-drawer"
              onClick={() => setMobileNavOpen(true)}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[var(--ubo-outline)] bg-[var(--ubo-surface)] text-[var(--ubo-on-surface-variant)] transition-colors hover:text-[var(--ubo-on-surface)] md:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>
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

            <div className="relative" ref={accountRef}>
              <button
                type="button"
                aria-haspopup="menu"
                aria-expanded={accountOpen}
                onClick={() => setAccountOpen((prev) => !prev)}
                className="flex h-9 items-center gap-2 rounded-lg border border-[var(--ubo-outline)] bg-[var(--ubo-surface)] px-2.5 text-xs font-medium text-[var(--ubo-on-surface)] transition-colors hover:bg-[var(--ubo-surface-container-low)]"
              >
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[var(--ubo-primary-container)] text-[11px] font-semibold text-[var(--ubo-primary)]">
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
                  className="absolute right-0 z-50 mt-2 w-72 rounded-xl border border-[var(--ubo-outline)] bg-[var(--ubo-surface-container)] p-3 shadow-lg"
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
                    <Link
                      href="/settings/profile#change-password"
                      onClick={() => setAccountOpen(false)}
                      className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-[var(--ubo-on-surface)] transition-colors hover:bg-[var(--ubo-surface-container-low)]"
                    >
                      <KeyRound className="h-4 w-4 text-[var(--ubo-primary)]" />
                      Change Password
                    </Link>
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
