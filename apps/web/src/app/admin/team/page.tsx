"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  Clock3,
  Plus,
  RotateCcw,
  Search,
  Users,
  X,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useAuth } from "@/context/AuthContext";
import {
  ApiError,
  TeamMemberDetail,
  TeamMemberEventItem,
  TeamMemberItem,
  TenantItem,
  uboApi,
} from "@/lib/api";

const EMAIL_PATTERN = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

function editDistance(left: string, right: string) {
  const previous = Array.from({ length: right.length + 1 }, (_, index) => index);
  for (let leftIndex = 1; leftIndex <= left.length; leftIndex += 1) {
    const current = [leftIndex];
    for (let rightIndex = 1; rightIndex <= right.length; rightIndex += 1) {
      current[rightIndex] = Math.min(
        current[rightIndex - 1] + 1,
        previous[rightIndex] + 1,
        previous[rightIndex - 1] + (left[leftIndex - 1] === right[rightIndex - 1] ? 0 : 1)
      );
    }
    previous.splice(0, previous.length, ...current);
  }
  return previous[right.length];
}

function fuzzyDistanceLimit(length: number) {
  if (length < 3) return 0;
  if (length < 5) return 1;
  if (length < 8) return 2;
  return 3;
}

function formatTimestamp(value: string | null) {
  return value ? new Date(value).toLocaleString() : "Not recorded";
}

const MEMBER_EVENT_DISPLAY: Record<
  TeamMemberEventItem["type"],
  { label: string; className: string }
> = {
  ACCOUNT_CREATED: {
    label: "Account created",
    className: "text-emerald-700 dark:text-emerald-300",
  },
  LOGGED_IN: {
    label: "Logged in",
    className: "text-[var(--ubo-on-surface)]",
  },
  LOGGED_OUT: {
    label: "Logged out",
    className: "text-[var(--ubo-on-surface-variant)]",
  },
  ACCOUNT_DEACTIVATED: {
    label: "Account deactivated",
    className: "text-red-700 dark:text-red-300",
  },
  ACCOUNT_REACTIVATED: {
    label: "Account reactivated",
    className: "text-emerald-700 dark:text-emerald-300",
  },
};

export default function AdminTeamPage() {
  const { session } = useAuth();
  const isSuperAdmin =
    session?.role === "SUPER_ADMIN" || session?.role === "PLATFORM_SUPER_ADMIN";
  const [team, setTeam] = useState<TeamMemberItem[]>([]);
  const [pendingRequests, setPendingRequests] = useState<
    Array<{
      id: string;
      email: string;
      full_name: string;
      requested_role: string;
      status: string;
      note: string | null;
      created_at: string | null;
      tenant_id: string | null;
      tenant_name: string | null;
      tenant_slug: string | null;
    }>
  >([]);
  const [processingRequestId, setProcessingRequestId] = useState<string | null>(null);
  const [tenants, setTenants] = useState<TenantItem[]>([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [selectedMemberId, setSelectedMemberId] = useState<string | null>(null);
  const [memberDetail, setMemberDetail] = useState<TeamMemberDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [deactivateConfirmOpen, setDeactivateConfirmOpen] = useState(false);
  const [deactivating, setDeactivating] = useState(false);
  const [reactivating, setReactivating] = useState(false);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteName, setInviteName] = useState("");
  const [inviteRole, setInviteRole] = useState("ANALYST");
  const [inviteTenantId, setInviteTenantId] = useState("");
  const [invitePass, setInvitePass] = useState("");
  const [inviteConfirmPass, setInviteConfirmPass] = useState("");

  const inviteEmailInvalid =
    inviteEmail.length > 0 && !EMAIL_PATTERN.test(inviteEmail.trim());
  const passwordsMismatch =
    inviteConfirmPass.length > 0 && invitePass !== inviteConfirmPass;

  const { visibleTeam, showingNearMatches } = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();
    if (!query) return { visibleTeam: team, showingNearMatches: false };

    const exactMatches = team.filter((member) =>
      [member.full_name, member.email, member.role, member.tenant_name ?? "", member.tenant_slug ?? ""].some((value) =>
        value.toLowerCase().includes(query)
      )
    );
    if (exactMatches.length > 0) {
      return { visibleTeam: exactMatches, showingNearMatches: false };
    }

    const queryTokens = query.match(/[a-z0-9]+/g) ?? [];
    if (queryTokens.length === 0) {
      return { visibleTeam: [], showingNearMatches: false };
    }

    const nearMatches = team
      .flatMap((member) => {
        const memberTokens = [
          member.full_name,
          member.email,
          member.role,
          member.tenant_name ?? "",
          member.tenant_slug ?? "",
        ]
          .flatMap((value) => value.toLowerCase().match(/[a-z0-9]+/g) ?? []);
        let score = 0;

        for (const token of queryTokens) {
          const closestDistance = Math.min(
            ...memberTokens.map((memberToken) => editDistance(token, memberToken))
          );
          if (closestDistance > fuzzyDistanceLimit(token.length)) return [];
          score += closestDistance;
        }

        return [{ member, score }];
      })
      .sort((left, right) => left.score - right.score)
      .map(({ member }) => member);

    return { visibleTeam: nearMatches, showingNearMatches: nearMatches.length > 0 };
  }, [searchTerm, team]);

  const loadTeam = useCallback(async () => {
    try {
      const [teamRows, requestRows] = await Promise.all([
        isSuperAdmin ? uboApi.listAllTeamMembers() : uboApi.listTeam(),
        uboApi.listOnboardingRequests(isSuperAdmin),
      ]);
      setTeam(teamRows);
      setPendingRequests(requestRows);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to load team members");
    }
  }, [isSuperAdmin]);

  async function handleApproveRequest(userId: string) {
    setError(null);
    setProcessingRequestId(userId);
    try {
      await uboApi.approveOnboardingRequest(userId, isSuperAdmin);
      setSuccess("Onboarding request approved. User can now sign in.");
      await loadTeam();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to approve request");
    } finally {
      setProcessingRequestId(null);
    }
  }

  async function handleRejectRequest(userId: string) {
    setError(null);
    setProcessingRequestId(userId);
    try {
      await uboApi.rejectOnboardingRequest(userId, isSuperAdmin);
      setSuccess("Onboarding request declined.");
      await loadTeam();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to reject request");
    } finally {
      setProcessingRequestId(null);
    }
  }

  useEffect(() => {
    if (!session) return;
    loadTeam();
    if (isSuperAdmin) {
      uboApi
        .listTenants()
        .then((rows) => {
          setTenants(rows);
          setInviteTenantId((current) => current || rows[0]?.id || "");
        })
        .catch((err) => {
          setError(err instanceof ApiError ? err.message : "Failed to load tenants");
        });
    }
  }, [session, isSuperAdmin, loadTeam]);

  useEffect(() => {
    if (!success) return;
    const timeout = window.setTimeout(() => setSuccess(null), 6000);
    return () => window.clearTimeout(timeout);
  }, [success]);

  useEffect(() => {
    if (!createOpen) return;
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setCreateOpen(false);
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [createOpen]);

  useEffect(() => {
    if (!selectedMemberId) {
      setMemberDetail(null);
      setDetailError(null);
      return;
    }

    let cancelled = false;
    setMemberDetail(null);
    setDetailError(null);
    setDetailLoading(true);
    (isSuperAdmin
      ? uboApi.getAnyTeamMember(selectedMemberId)
      : uboApi.getTeamMember(selectedMemberId))
      .then((detail) => {
        if (!cancelled) setMemberDetail(detail);
      })
      .catch((err) => {
        if (!cancelled) {
          setDetailError(err instanceof ApiError ? err.message : "Failed to load member details");
        }
      })
      .finally(() => {
        if (!cancelled) setDetailLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isSuperAdmin, selectedMemberId]);

  useEffect(() => {
    if (!selectedMemberId) return;
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      if (deactivateConfirmOpen) {
        setDeactivateConfirmOpen(false);
      } else {
        setSelectedMemberId(null);
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [selectedMemberId, deactivateConfirmOpen]);

  async function handleInvite(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setSuccess(null);
    if (!EMAIL_PATTERN.test(inviteEmail.trim())) {
      setError("Enter a valid email address, such as name@company.com");
      return;
    }
    if (invitePass !== inviteConfirmPass) {
      setError("Passwords do not match");
      return;
    }
    if (isSuperAdmin && !inviteTenantId) {
      setError("Select a tenant for this team member");
      return;
    }

    try {
      const payload = {
        email: inviteEmail,
        full_name: inviteName,
        role: inviteRole,
        password: invitePass,
      };
      const created = isSuperAdmin
        ? await uboApi.createAnyTeamMember({
            ...payload,
            tenant_id: inviteTenantId,
          })
        : await uboApi.inviteTeamMember(payload);
      setSuccess(`${created.full_name} was created successfully as ${created.role}.`);
      setInviteEmail("");
      setInviteName("");
      setInvitePass("");
      setInviteConfirmPass("");
      setCreateOpen(false);
      await loadTeam();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Team member creation failed");
    }
  }

  async function handleDeactivateMember() {
    if (!memberDetail) return;
    setDeactivating(true);
    setDetailError(null);
    try {
      const updated = isSuperAdmin
        ? await uboApi.deactivateAnyTeamMember(memberDetail.id)
        : await uboApi.deactivateTeamMember(memberDetail.id);
      setTeam((current) => current.map((member) => (member.id === updated.id ? updated : member)));
      setMemberDetail(updated);
      setDeactivateConfirmOpen(false);
      setSuccess(`${updated.full_name} was deactivated.`);
    } catch (err) {
      setDetailError(err instanceof ApiError ? err.message : "Failed to deactivate team member");
    } finally {
      setDeactivating(false);
    }
  }

  async function handleReactivateMember() {
    if (!memberDetail) return;
    setReactivating(true);
    setDetailError(null);
    try {
      const updated = isSuperAdmin
        ? await uboApi.reactivateAnyTeamMember(memberDetail.id)
        : await uboApi.reactivateTeamMember(memberDetail.id);
      setTeam((current) => current.map((member) => (member.id === updated.id ? updated : member)));
      setMemberDetail(updated);
      setSuccess(`${updated.full_name} was reactivated.`);
    } catch (err) {
      setDetailError(err instanceof ApiError ? err.message : "Failed to reactivate team member");
    } finally {
      setReactivating(false);
    }
  }

  const canManageSelectedMember =
    isSuperAdmin || memberDetail?.role !== "TENANT_ADMIN";
  const isSelectedMemberSelf =
    memberDetail?.email.toLowerCase() === session?.email?.toLowerCase();

  return (
    <AppShell
      title="Admin: Team Members"
      subtitle={
        isSuperAdmin
          ? "View and manage members across all tenants"
          : "View tenant members and manage team access"
      }
    >
      {error && (
        <div
          role="alert"
          className="mb-4 rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-700 dark:text-red-300"
        >
          {error}
        </div>
      )}

      {success && (
        <div
          role="status"
          className="mb-4 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-700 dark:text-emerald-300"
        >
          {success}
        </div>
      )}

      <section className="mb-6 rounded-xl border border-[var(--ubo-outline)] bg-[var(--ubo-surface-container)] p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="flex items-center gap-2 text-sm font-semibold">
            <Clock3 className="h-4 w-4 text-[var(--ubo-primary)]" />
            Pending Onboarding Requests ({pendingRequests.length})
          </h2>
          <span className="text-[11px] text-[var(--ubo-on-surface-variant)]">
            Approve to activate account &amp; allow login
          </span>
        </div>

        {pendingRequests.length === 0 ? (
          <p className="mt-3 text-xs text-[var(--ubo-on-surface-variant)]">
            No pending onboarding requests at this time.
          </p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[var(--ubo-outline)] text-[var(--ubo-on-surface-variant)]">
                <tr>
                  <th className="py-2 pr-4 font-medium">Applicant</th>
                  <th className="py-2 pr-4 font-medium">Requested Role</th>
                  {isSuperAdmin && <th className="py-2 pr-4 font-medium">Workspace</th>}
                  <th className="py-2 pr-4 font-medium">Note</th>
                  <th className="py-2 pr-4 font-medium">Requested</th>
                  <th className="py-2 text-right font-medium">Decision</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--ubo-outline)]">
                {pendingRequests.map((req) => (
                  <tr key={req.id}>
                    <td className="py-2.5 pr-4">
                      <div className="font-medium">{req.full_name}</div>
                      <div className="text-[11px] text-[var(--ubo-on-surface-variant)]">
                        {req.email}
                      </div>
                    </td>
                    <td className="py-2.5 pr-4">
                      <span className="font-mono-tabular rounded-full border border-[var(--ubo-outline)] bg-[var(--ubo-primary-container)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--ubo-primary)]">
                        {req.requested_role}
                      </span>
                    </td>
                    {isSuperAdmin && (
                      <td className="py-2.5 pr-4 text-[var(--ubo-on-surface-variant)]">
                        {req.tenant_name ?? "—"}
                      </td>
                    )}
                    <td className="max-w-xs truncate py-2.5 pr-4 text-[var(--ubo-on-surface-variant)]">
                      {req.note || "—"}
                    </td>
                    <td className="font-mono-tabular py-2.5 pr-4 text-[11px] text-[var(--ubo-on-surface-variant)]">
                      {formatTimestamp(req.created_at)}
                    </td>
                    <td className="py-2.5 text-right">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          disabled={processingRequestId === req.id}
                          onClick={() => handleApproveRequest(req.id)}
                          className="rounded-md bg-[var(--ubo-primary)] px-2.5 py-1 text-[11px] font-semibold text-[var(--ubo-on-primary)] disabled:opacity-60"
                        >
                          Approve
                        </button>
                        <button
                          type="button"
                          disabled={processingRequestId === req.id}
                          onClick={() => handleRejectRequest(req.id)}
                          className="rounded-md border border-red-500/40 px-2.5 py-1 text-[11px] font-medium text-red-700 hover:bg-red-500/10 disabled:opacity-60 dark:text-red-300"
                        >
                          Reject
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="rounded-xl border border-[var(--ubo-outline)] bg-[var(--ubo-surface-container)] p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="flex items-center gap-2 text-sm font-semibold">
            <Users className="h-4 w-4 text-[var(--ubo-primary)]" />
            Team Members ({visibleTeam.length})
          </h2>
          <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row sm:items-center">
            <label className="relative w-full sm:w-64">
              <span className="sr-only">Search team members by name, email, or role</span>
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--ubo-on-surface-variant)]"
              />
              <input
                type="search"
                value={searchTerm}
                onChange={(event) => setSearchTerm(event.target.value)}
                placeholder="Search name, email, or role"
                className="w-full rounded-full border border-[var(--ubo-outline)] bg-[var(--ubo-surface)] py-2 pl-9 pr-3 text-xs outline-none transition-colors focus:border-[var(--ubo-primary)]"
              />
            </label>
            <button
              type="button"
              onClick={() => {
                setError(null);
                setCreateOpen(true);
              }}
              className="flex shrink-0 items-center justify-center gap-2 rounded-full bg-[var(--ubo-primary)] px-4 py-2 text-xs font-semibold text-[var(--ubo-on-primary)] transition-opacity hover:opacity-90"
            >
              <Plus className="h-4 w-4" />
              Add Team Member
            </button>
          </div>
        </div>
        {showingNearMatches && (
          <p className="mt-3 text-xs text-[var(--ubo-on-surface-variant)]">
            No exact matches. Showing close matches.
          </p>
        )}
        {visibleTeam.length > 0 ? (
          <ul className="mt-4 divide-y divide-[var(--ubo-outline)]">
            {visibleTeam.map((member) => (
              <li
                key={member.id}
                className="py-1"
              >
                <button
                  type="button"
                  aria-label={`View ${member.full_name} details`}
                  onClick={() => setSelectedMemberId(member.id)}
                  className="group flex w-full flex-wrap items-center justify-between gap-3 rounded-lg px-2 py-3 text-left transition-colors hover:bg-[var(--ubo-surface-container-low)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ubo-primary)]"
                >
                  <div className="min-w-0">
                    <div className="truncate text-sm font-medium">{member.full_name}</div>
                    <div className="truncate text-xs text-[var(--ubo-on-surface-variant)]">
                      {member.email}
                    </div>
                    {isSuperAdmin && member.tenant_name && (
                      <div className="mt-1 truncate text-[11px] text-[var(--ubo-on-surface-variant)]">
                        {member.tenant_name} ({member.tenant_slug})
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="rounded-full border border-[var(--ubo-outline)] px-2.5 py-1 text-[11px] font-medium">
                      {member.role}
                    </span>
                    <span
                      className={`text-[11px] font-medium ${
                        member.is_active
                          ? "text-emerald-700 dark:text-emerald-300"
                          : "text-red-700 dark:text-red-300"
                      }`}
                    >
                      {member.is_active ? "ACTIVE" : "INACTIVE"}
                    </span>
                  </div>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-4 text-sm text-[var(--ubo-on-surface-variant)]">
            {searchTerm.trim()
              ? `No team members found for "${searchTerm.trim()}".`
              : "No team members found."}
          </p>
        )}
      </section>

      {success && (
        <div
          role="status"
          aria-live="polite"
          className="fixed right-5 top-20 z-[100] flex max-w-sm items-start gap-3 rounded-xl border border-emerald-500/30 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800 shadow-xl dark:bg-emerald-950 dark:text-emerald-100"
        >
          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
          <p className="flex-1">{success}</p>
          <button
            type="button"
            aria-label="Dismiss success message"
            onClick={() => setSuccess(null)}
            className="rounded p-0.5 text-emerald-700 hover:bg-emerald-500/10 dark:text-emerald-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {createOpen && (
        <div
          className="fixed inset-0 z-[90] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setCreateOpen(false);
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="create-member-title"
            className="w-full max-w-md rounded-2xl border border-[var(--ubo-outline)] bg-[var(--ubo-surface-container)] p-5 shadow-2xl"
          >
            <div className="flex items-center justify-between gap-3">
              <h2 id="create-member-title" className="text-base font-semibold">
                Create Team Member
              </h2>
              <button
                type="button"
                aria-label="Close dialog"
                onClick={() => setCreateOpen(false)}
                className="rounded-lg p-2 text-[var(--ubo-on-surface-variant)] hover:bg-[var(--ubo-surface-container-low)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleInvite} className="mt-4 space-y-3">
              {isSuperAdmin && (
                <select
                  required
                  aria-label="Tenant"
                  value={inviteTenantId}
                  onChange={(event) => setInviteTenantId(event.target.value)}
                  className="w-full rounded-lg border border-[var(--ubo-outline)] bg-[var(--ubo-surface)] px-3 py-2 text-sm"
                >
                  <option value="" disabled>
                    Select tenant
                  </option>
                  {tenants.map((tenant) => (
                    <option key={tenant.id} value={tenant.id}>
                      {tenant.name} ({tenant.slug})
                    </option>
                  ))}
                </select>
              )}
              <input
                required
                autoFocus
                placeholder="Full Name"
                value={inviteName}
                onChange={(event) => setInviteName(event.target.value)}
                className="w-full rounded-lg border border-[var(--ubo-outline)] bg-[var(--ubo-surface)] px-3 py-2 text-sm"
              />
              <div>
                <input
                  required
                  type="email"
                  pattern={EMAIL_PATTERN.source}
                  title="Enter a valid email address, such as name@company.com"
                  aria-invalid={inviteEmailInvalid}
                  placeholder="name@company.com"
                  value={inviteEmail}
                  onChange={(event) => setInviteEmail(event.target.value)}
                  className={`w-full rounded-lg border px-3 py-2 text-sm ${
                    inviteEmailInvalid
                      ? "border-red-600 bg-red-600/10 text-red-900 dark:border-red-500 dark:bg-red-500/10 dark:text-red-200"
                      : "border-[var(--ubo-outline)] bg-[var(--ubo-surface)]"
                  }`}
                />
                {inviteEmailInvalid && (
                  <p className="mt-1 text-xs font-medium text-red-700 dark:text-red-400">
                    Enter a valid email address, such as name@company.com
                  </p>
                )}
              </div>
              <select
                value={inviteRole}
                onChange={(event) => setInviteRole(event.target.value)}
                className="w-full rounded-lg border border-[var(--ubo-outline)] bg-[var(--ubo-surface)] px-3 py-2 text-sm"
              >
                <option value="ANALYST">ANALYST</option>
                <option value="MLRO">MLRO</option>
                <option value="AUDITOR">AUDITOR</option>
                <option value="VIEWER">VIEWER</option>
                {isSuperAdmin && (
                  <option value="TENANT_ADMIN">TENANT_ADMIN</option>
                )}
              </select>
              <input
                required
                minLength={10}
                type="password"
                autoComplete="new-password"
                placeholder="Password"
                value={invitePass}
                onChange={(event) => setInvitePass(event.target.value)}
                className="w-full rounded-lg border border-[var(--ubo-outline)] bg-[var(--ubo-surface)] px-3 py-2 text-sm"
              />
              <div>
                <input
                  required
                  minLength={10}
                  type="password"
                  autoComplete="new-password"
                  placeholder="Confirm Password"
                  aria-invalid={passwordsMismatch}
                  value={inviteConfirmPass}
                  onChange={(event) => setInviteConfirmPass(event.target.value)}
                  className={`w-full rounded-lg border px-3 py-2 text-sm ${
                    passwordsMismatch
                      ? "border-red-600 bg-red-600/10 text-red-900 dark:border-red-500 dark:bg-red-500/10 dark:text-red-200"
                      : "border-[var(--ubo-outline)] bg-[var(--ubo-surface)]"
                  }`}
                />
                {passwordsMismatch && (
                  <p className="mt-1 text-xs font-medium text-red-700 dark:text-red-400">
                    Password does not match
                  </p>
                )}
              </div>
              {error && (
                <p role="alert" className="text-xs font-medium text-red-700 dark:text-red-400">
                  {error}
                </p>
              )}
              <button
                type="submit"
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-[var(--ubo-primary)] px-4 py-2.5 text-sm font-semibold text-[var(--ubo-on-primary)] transition-opacity hover:opacity-90"
              >
                <Plus className="h-4 w-4" />
                Create Team Member
              </button>
            </form>
          </section>
        </div>
      )}

      {selectedMemberId && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setSelectedMemberId(null);
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="team-member-details-title"
            className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-[var(--ubo-outline)] bg-[var(--ubo-surface-container)] p-5 shadow-2xl sm:p-6"
          >
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0">
                <h2 id="team-member-details-title" className="truncate text-lg font-semibold">
                  {memberDetail?.full_name ?? "Team Member Details"}
                </h2>
                {memberDetail && (
                  <p className="mt-1 truncate text-sm text-[var(--ubo-on-surface-variant)]">
                    {memberDetail.email}
                  </p>
                )}
                {isSuperAdmin && memberDetail?.tenant_name && (
                  <p className="mt-1 truncate text-xs text-[var(--ubo-on-surface-variant)]">
                    {memberDetail.tenant_name} ({memberDetail.tenant_slug})
                  </p>
                )}
              </div>
              <div className="flex shrink-0 items-center gap-2">
                {memberDetail?.is_active ? (
                  <button
                    type="button"
                    disabled={!canManageSelectedMember || isSelectedMemberSelf || deactivating}
                    onClick={() => setDeactivateConfirmOpen(true)}
                    className={`rounded-full border border-red-500/40 bg-red-500/10 px-3.5 py-2 text-xs font-semibold text-red-700 dark:text-red-300 ${
                      canManageSelectedMember && !isSelectedMemberSelf
                        ? "transition-colors hover:bg-red-500/20"
                        : "cursor-not-allowed opacity-50"
                    }`}
                  >
                    Deactivate
                  </button>
                ) : memberDetail ? (
                  <button
                    type="button"
                    disabled={!canManageSelectedMember || reactivating}
                    onClick={handleReactivateMember}
                    className={`flex items-center gap-2 rounded-full bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white ${
                      canManageSelectedMember
                        ? "transition-colors hover:bg-emerald-700"
                        : "cursor-not-allowed opacity-50"
                    }`}
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    {reactivating ? "Reactivating…" : "Reactivate"}
                  </button>
                ) : null}
                <button
                  type="button"
                  aria-label="Close member details"
                  onClick={() => setSelectedMemberId(null)}
                  className="rounded-lg p-2 text-[var(--ubo-on-surface-variant)] transition-colors hover:bg-[var(--ubo-surface-container-low)]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {detailError && (
              <p role="alert" className="mt-4 rounded-lg bg-red-500/10 px-3 py-2 text-xs text-red-700 dark:text-red-300">
                {detailError}
              </p>
            )}
            {detailLoading && (
              <p className="mt-5 text-sm text-[var(--ubo-on-surface-variant)]">
                Loading member details…
              </p>
            )}
            {memberDetail && !detailLoading && (
              <div className="mt-5 space-y-5">
                <div className="flex flex-wrap gap-2">
                  <span className="rounded-full border border-[var(--ubo-outline)] px-3 py-1 text-[11px] font-medium">
                    {memberDetail.role}
                  </span>
                  <span
                    className={`rounded-full px-3 py-1 text-[11px] font-medium ${
                      memberDetail.is_active
                        ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                        : "bg-red-500/10 text-red-700 dark:text-red-300"
                    }`}
                  >
                    {memberDetail.is_active ? "ACTIVE" : "INACTIVE"}
                  </span>
                </div>

                <dl className="grid gap-3 sm:grid-cols-2">
                  {memberDetail.approved_by || memberDetail.approved_at ? (
                    <>
                      <div className="rounded-lg border border-[var(--ubo-outline)] bg-[var(--ubo-surface-container-low)] p-3">
                        <dt className="text-[11px] text-[var(--ubo-on-surface-variant)]">Approved At</dt>
                        <dd className="mt-1 text-xs font-medium">
                          {formatTimestamp(memberDetail.approved_at ?? null)}
                        </dd>
                      </div>
                      <div className="rounded-lg border border-[var(--ubo-outline)] bg-[var(--ubo-surface-container-low)] p-3">
                        <dt className="text-[11px] text-[var(--ubo-on-surface-variant)]">Approved By</dt>
                        <dd className="mt-1 text-xs font-medium">
                          {memberDetail.approved_by
                            ? `${memberDetail.approved_by.full_name} (${memberDetail.approved_by.email})`
                            : "Not recorded"}
                        </dd>
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="rounded-lg border border-[var(--ubo-outline)] bg-[var(--ubo-surface-container-low)] p-3">
                        <dt className="text-[11px] text-[var(--ubo-on-surface-variant)]">Created At</dt>
                        <dd className="mt-1 text-xs font-medium">
                          {formatTimestamp(memberDetail.created_at)}
                        </dd>
                      </div>
                      <div className="rounded-lg border border-[var(--ubo-outline)] bg-[var(--ubo-surface-container-low)] p-3">
                        <dt className="text-[11px] text-[var(--ubo-on-surface-variant)]">Created By</dt>
                        <dd className="mt-1 text-xs font-medium">
                          {memberDetail.created_by
                            ? `${memberDetail.created_by.full_name} (${memberDetail.created_by.email})`
                            : "Not recorded"}
                        </dd>
                      </div>
                    </>
                  )}
                  {(memberDetail.deactivated_at || memberDetail.deactivated_by) && (
                    <>
                      <div className="rounded-lg border border-[var(--ubo-outline)] bg-[var(--ubo-surface-container-low)] p-3">
                        <dt className="text-[11px] text-[var(--ubo-on-surface-variant)]">Deactivated At</dt>
                        <dd className="mt-1 text-xs font-medium">
                          {formatTimestamp(memberDetail.deactivated_at)}
                        </dd>
                      </div>
                      <div className="rounded-lg border border-[var(--ubo-outline)] bg-[var(--ubo-surface-container-low)] p-3">
                        <dt className="text-[11px] text-[var(--ubo-on-surface-variant)]">Deactivated By</dt>
                        <dd className="mt-1 text-xs font-medium">
                          {memberDetail.deactivated_by
                            ? `${memberDetail.deactivated_by.full_name} (${memberDetail.deactivated_by.email})`
                            : "Not recorded"}
                        </dd>
                      </div>
                    </>
                  )}
                </dl>

                <section className="rounded-xl border border-[var(--ubo-outline)] p-4">
                  <div className="flex items-center gap-2">
                    <Clock3 className="h-4 w-4 text-[var(--ubo-primary)]" />
                    <h3 className="text-sm font-semibold">Login Info</h3>
                  </div>
                  {memberDetail.events.length > 0 ? (
                    <ul className="mt-3 max-h-72 divide-y divide-[var(--ubo-outline)] overflow-y-auto pr-2">
                      {memberDetail.events.map((event) => {
                        const display = MEMBER_EVENT_DISPLAY[event.type];
                        return (
                          <li key={event.id} className="flex items-start justify-between gap-3 py-3">
                            <div className="min-w-0">
                              <p className={`text-xs font-medium ${display.className}`}>
                                {display.label}
                              </p>
                              {event.actor && (
                                <p className="mt-1 truncate text-[11px] text-[var(--ubo-on-surface-variant)]">
                                  by {event.actor.full_name} ({event.actor.email})
                                </p>
                              )}
                            </div>
                            <time className="shrink-0 text-right text-[11px] text-[var(--ubo-on-surface-variant)]">
                              {formatTimestamp(event.occurred_at)}
                            </time>
                          </li>
                        );
                      })}
                    </ul>
                  ) : (
                    <p className="mt-3 text-xs text-[var(--ubo-on-surface-variant)]">
                      No login sessions have been recorded yet.
                    </p>
                  )}
                </section>
              </div>
            )}
          </section>
        </div>
      )}

      {deactivateConfirmOpen && memberDetail && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <section
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="deactivate-member-title"
            className="w-full max-w-sm rounded-2xl border border-[var(--ubo-outline)] bg-[var(--ubo-surface-container)] p-5 shadow-2xl"
          >
            <h2 id="deactivate-member-title" className="text-sm font-semibold">
              Deactivate this account?
            </h2>
            <p className="mt-2 text-xs text-[var(--ubo-on-surface-variant)]">
              {memberDetail.full_name} will lose access and will not be able to log in.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                disabled={deactivating}
                onClick={() => setDeactivateConfirmOpen(false)}
                className="rounded-lg border border-[var(--ubo-outline)] px-3.5 py-2 text-xs font-medium disabled:opacity-60"
              >
                No
              </button>
              <button
                type="button"
                disabled={deactivating}
                onClick={handleDeactivateMember}
                className="rounded-lg bg-red-600 px-3.5 py-2 text-xs font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-60"
              >
                {deactivating ? "Deactivating…" : "Yes, deactivate"}
              </button>
            </div>
          </section>
        </div>
      )}
    </AppShell>
  );
}
