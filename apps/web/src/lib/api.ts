export const API_BASE =
  process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

export interface AuthSession {
  access_token: string;
  refresh_token: string;
  token_type: string;
  role: string;
  tenant_id: string | null;
  email?: string;
}

export interface AuthMe {
  user_id: string;
  email: string;
  role: string;
  tenant_id: string | null;
  tenant_name?: string | null;
  full_name?: string;
  mfa_enabled?: boolean;
  is_active?: boolean;
  last_login_at?: string | null;
}

export interface MfaSetupResponse {
  secret: string;
  provisioning_uri: string;
}

export interface EntityItem {
  id: string;
  tenant_id: string;
  neo4j_node_id: string;
  legal_name: string;
  normalized_name: string;
  entity_type: string;
  jurisdiction_code: string;
  reg_number: string | null;
  lei_code: string | null;
  risk_tier: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
  shell_score: number;
  status: string;
}

export interface FuzzyMatch {
  entity_id: string;
  legal_name: string;
  normalized_name: string;
  jurisdiction_code: string;
  lei_code: string | null;
  similarity: number;
}

export interface EntityVerifyPayload {
  legal_name: string;
  entity_type: string;
  jurisdiction_code: string;
  reg_number?: string | null;
  lei_code?: string | null;
  risk_tier?: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
}

export interface EntityVerifyResponse {
  entity: EntityItem;
  fuzzy_matches: FuzzyMatch[];
  gleif_source: string | null;
  kafka_published: boolean;
}

export interface DocumentUploadResponse {
  document_id: string;
  entity_id: string;
  s3_object_key: string;
  sha256_checksum: string;
  ocr_status: string;
  extraction?: {
    entity_name?: string;
    doc_type?: string;
    extractor_engine?: string;
    holders?: Array<{
      holder_name: string;
      holder_type: "NATURAL_PERSON" | "LEGAL_ENTITY";
      ownership_pct: number;
      voting_pct: number | null;
      jurisdiction_code: string | null;
      confidence: number;
    }>;
    min_confidence?: number;
    raw_char_count?: number;
  } | null;
}

export interface GraphNode {
  id: string;
  label: string;
  node_type: "NATURAL_PERSON" | "LEGAL_ENTITY";
  jurisdiction_code?: string | null;
}

export interface GraphEdge {
  source_id: string;
  target_id: string;
  edge_type: string;
  weight_pct: number;
}

export interface EntityGraphResponse {
  entity_id: string;
  nodes: GraphNode[];
  edges: GraphEdge[];
}

export interface EdgeCreatePayload {
  source_id: string;
  source_label: string;
  source_type: "NATURAL_PERSON" | "LEGAL_ENTITY";
  source_jurisdiction?: string | null;
  target_id: string;
  edge_type: string;
  weight_pct: number;
}

export interface UboHolder {
  person_id: string;
  name: string;
  effective_equity_pct: number;
  is_ubo: boolean;
  prongs: string[];
  paths: string[][];
}

export interface ShellFlag {
  code: string;
  title: string;
  weight: number;
  detail: string;
}

export interface UboCalculateResponse {
  entity_id: string;
  threshold_pct: number;
  ubos: UboHolder[];
  circular_sccs_detected: number;
  singular_loop_detected: boolean;
  smo_fallback_used: boolean;
  max_depth: number;
  shell_score: number;
  risk_tier: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
  triggered_flags: ShellFlag[];
}

export interface VerificationCaseItem {
  id: string;
  entity_id: string;
  case_type: "ONBOARDING" | "DELTA_ALERT" | "EDD";
  status: string;
  maker_user_id: string | null;
  checker_user_id: string | null;
  decision_rationale: string | null;
  sla_due_at: string | null;
  created_at: string;
}

export interface ScreeningRunResponse {
  entity_id: string;
  aggregate_sanctioned_pct: number;
  ofac_50_rule_triggered: boolean;
  hits: Array<{
    id: string;
    subject_id: string;
    list_source: string;
    match_score: number;
    status: string;
  }>;
}

export interface RecommendationItem {
  id: string;
  rec_type: string;
  title: string;
  rationale: string;
  confidence: number;
  analyst_action: string | null;
}

export interface AuditLogItem {
  id: number;
  action: string;
  target_type: string;
  target_id: string;
  payload: Record<string, unknown>;
  prev_hash: string;
  entry_hash: string;
  created_at: string;
}

export interface AuditVerifyResponse {
  chain_valid: boolean;
  entries_checked: number;
  broken_entry_id: number | null;
}

export interface MonitoringSubscriptionItem {
  id: string;
  entity_id: string;
  webhook_url: string;
  sensitivity: "STANDARD" | "HIGH" | "CRITICAL";
  is_active: boolean;
  last_delivery_status: number | null;
}

export interface TeamMemberItem {
  id: string;
  email: string;
  full_name: string;
  role: string;
  mfa_enabled: boolean;
  is_active: boolean;
  created_at: string | null;
  created_by: TeamMemberActor | null;
  approved_at?: string | null;
  approved_by?: TeamMemberActor | null;
  deactivated_at: string | null;
  deactivated_by: TeamMemberActor | null;
  tenant_id?: string;
  tenant_name?: string;
  tenant_slug?: string;
}

export interface TeamMemberActor {
  id: string;
  full_name: string;
  email: string;
}

export interface TeamMemberSessionItem {
  id: string;
  login_at: string;
  logout_at: string | null;
  ended_reason: string | null;
}

export interface TeamMemberEventItem {
  id: string;
  type:
    | "ACCOUNT_CREATED"
    | "LOGGED_IN"
    | "LOGGED_OUT"
    | "ACCOUNT_DEACTIVATED"
    | "ACCOUNT_REACTIVATED";
  occurred_at: string;
  actor: TeamMemberActor | null;
}

export interface TeamMemberDetail extends TeamMemberItem {
  sessions: TeamMemberSessionItem[];
  events: TeamMemberEventItem[];
}

export interface CompliancePolicyItem {
  id: string;
  version: number;
  equity_threshold_pct: number;
  high_risk_threshold_pct: number;
  shell_edd_cutoff: number;
  auto_approve_conf: number;
  enable_smo_fallback: boolean;
  created_at?: string;
}

export interface ApiKeyItem {
  id: string;
  label: string;
  identifier?: string;
  raw_api_key?: string;
  is_active: boolean;
}

export interface TenantItem {
  id: string;
  name: string;
  slug: string;
  tier: "STARTER" | "GROWTH" | "ENTERPRISE";
  status: "ACTIVE" | "SUSPENDED" | "OFFBOARDED";
  residency_region: "EU" | "US" | "UK";
  policy_preset: string;
  monthly_api_quota: number;
  created_at: string;
}

export interface RegulatoryPresetItem {
  code: string;
  name: string;
  equity_threshold_pct: number;
  high_risk_threshold_pct: number;
  shell_edd_cutoff: number;
  enable_smo_fallback: boolean;
}

const SESSION_KEY = "ubo_auth_session";

export function getStoredSession(): AuthSession | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(SESSION_KEY);
    return raw ? (JSON.parse(raw) as AuthSession) : null;
  } catch {
    return null;
  }
}

export function setStoredSession(session: AuthSession | null): void {
  if (typeof window === "undefined") return;
  if (!session) {
    window.localStorage.removeItem(SESSION_KEY);
  } else {
    window.localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  }
}

export class ApiError extends Error {
  status: number;
  code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

async function parseError(res: Response): Promise<ApiError> {
  let msg = `Request failed (${res.status})`;
  let code: string | undefined;
  try {
    const data = await res.json();
    if (typeof data?.detail === "string") {
      msg = data.detail;
    } else if (data?.detail?.message) {
      msg = data.detail.message;
      code = data.detail.code;
    }
  } catch {
    // keep default status message
  }
  return new ApiError(msg, res.status, code);
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit = {},
  retryOn401 = true
): Promise<T> {
  const session = getStoredSession();
  const headers = new Headers(options.headers);
  if (session?.access_token && !headers.has("Authorization")) {
    headers.set("Authorization", `Bearer ${session.access_token}`);
  }
  if (
    options.body &&
    !(options.body instanceof FormData) &&
    !headers.has("Content-Type")
  ) {
    headers.set("Content-Type", "application/json");
  }

  const res = await fetch(`${API_BASE}${path}`, { ...options, headers });

  if (res.status === 401 && retryOn401 && session?.refresh_token) {
    const refreshRes = await fetch(`${API_BASE}/v1/auth/refresh`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refresh_token: session.refresh_token }),
    });
    if (refreshRes.ok) {
      const nextSession = (await refreshRes.json()) as AuthSession;
      setStoredSession({ ...nextSession, email: session.email });
      return apiFetch<T>(path, options, false);
    }
    setStoredSession(null);
    if (typeof window !== "undefined") {
      window.dispatchEvent(new Event("ubo-auth-invalidated"));
    }
  }

  if (!res.ok) {
    throw await parseError(res);
  }
  return (await res.json()) as T;
}

export const uboApi = {
  login: async (email: string, password: string, totp_code = "") => {
    const data = await apiFetch<AuthSession>(
      "/v1/auth/login",
      {
        method: "POST",
        body: JSON.stringify({ email, password, totp_code }),
      },
      false
    );
    const full = { ...data, email };
    setStoredSession(full);
    return full;
  },

  logout: () =>
    apiFetch<{ status: string }>("/v1/auth/logout", { method: "POST" }),

  me: () => apiFetch<AuthMe>("/v1/auth/me"),

  updateProfile: (full_name: string) =>
    apiFetch<AuthMe>("/v1/auth/me", {
      method: "PATCH",
      body: JSON.stringify({ full_name }),
    }),

  changePassword: (current_password: string, new_password: string) =>
    apiFetch<{ status: string }>("/v1/auth/change-password", {
      method: "POST",
      body: JSON.stringify({ current_password, new_password }),
    }),

  startMfaSetup: (current_password: string) =>
    apiFetch<MfaSetupResponse>("/v1/auth/mfa/setup", {
      method: "POST",
      body: JSON.stringify({ current_password }),
    }),

  confirmMfaSetup: (code: string) =>
    apiFetch<{ mfa_enabled: boolean }>("/v1/auth/mfa/confirm", {
      method: "POST",
      body: JSON.stringify({ code }),
    }),

  disableMfa: (current_password: string, code: string) =>
    apiFetch<{ status: string }>("/v1/auth/mfa/disable", {
      method: "POST",
      body: JSON.stringify({ current_password, code }),
    }),

  listEntities: (limit = 100) =>
    apiFetch<EntityItem[]>(`/v1/entities?limit=${limit}`),

  getEntity: (id: string) => apiFetch<EntityItem>(`/v1/entities/${id}`),

  verifyEntity: (payload: EntityVerifyPayload) =>
    apiFetch<EntityVerifyResponse>("/v1/entities/verify", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  uploadDocument: (entityId: string, file: File, docType = "CAP_TABLE") => {
    const form = new FormData();
    form.append("file", file);
    form.append("doc_type", docType);
    return apiFetch<DocumentUploadResponse>(
      `/v1/entities/${entityId}/documents`,
      {
        method: "POST",
        body: form,
      }
    );
  },

  getEntityGraph: (entityId: string) =>
    apiFetch<EntityGraphResponse>(`/v1/graph/entities/${entityId}`),

  createGraphEdge: (payload: EdgeCreatePayload) =>
    apiFetch<{ edge: GraphEdge }>("/v1/graph/edges", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  calculateUbo: (entityId: string) =>
    apiFetch<UboCalculateResponse>(`/v1/ubo/calculate/${entityId}`, {
      method: "POST",
    }),

  downloadDossier: async (entityId: string, format: "json" | "pdf") => {
    const session = getStoredSession();
    const res = await fetch(
      `${API_BASE}/v1/entities/${entityId}/dossier?format=${format}`,
      {
        headers: session?.access_token
          ? { Authorization: `Bearer ${session.access_token}` }
          : {},
      }
    );
    if (!res.ok) throw await parseError(res);
    return await res.blob();
  },

  listCases: (limit = 50) =>
    apiFetch<VerificationCaseItem[]>(`/v1/cases?limit=${limit}`),

  createCase: (entity_id: string, case_type: "ONBOARDING" | "DELTA_ALERT" | "EDD" = "EDD") =>
    apiFetch<{ id: string; status: string; case_type: string }>("/v1/cases", {
      method: "POST",
      body: JSON.stringify({ entity_id, case_type, sla_hours: 48 }),
    }),

  proposeCase: (caseId: string, decision_rationale: string) =>
    apiFetch<{ id: string; status: string }>(`/v1/cases/${caseId}/propose`, {
      method: "POST",
      body: JSON.stringify({ decision_rationale }),
    }),

  approveCase: (caseId: string, decision_rationale: string) =>
    apiFetch<{ id: string; status: string }>(`/v1/cases/${caseId}/approve`, {
      method: "POST",
      body: JSON.stringify({ decision_rationale }),
    }),

  rejectCase: (caseId: string, decision_rationale: string) =>
    apiFetch<{ id: string; status: string }>(`/v1/cases/${caseId}/reject`, {
      method: "POST",
      body: JSON.stringify({ decision_rationale }),
    }),

  runScreening: (entityId: string) =>
    apiFetch<ScreeningRunResponse>(`/v1/screening/run/${entityId}`, {
      method: "POST",
    }),

  suppressHit: (hitId: string, reason: string, days = 30) =>
    apiFetch<{ id: string; status: string }>(`/v1/screening/hits/${hitId}/suppress`, {
      method: "POST",
      body: JSON.stringify({ days, reason }),
    }),

  generateRecommendations: (entityId: string) =>
    apiFetch<{ recommendations: RecommendationItem[] }>(
      `/v1/recommendations/generate/${entityId}`,
      { method: "POST" }
    ),

  actRecommendation: (recId: string, action: "ACCEPT" | "DISMISS", dismiss_reason?: string) =>
    apiFetch<{ id: string; analyst_action: string }>(
      `/v1/recommendations/${recId}/action`,
      {
        method: "POST",
        body: JSON.stringify({ action, dismiss_reason }),
      }
    ),

  listAuditLogs: (limit = 50) =>
    apiFetch<AuditLogItem[]>(`/v1/audit/logs?limit=${limit}`),

  verifyAuditChain: () => apiFetch<AuditVerifyResponse>("/v1/audit/verify"),

  listSubscriptions: () =>
    apiFetch<MonitoringSubscriptionItem[]>("/v1/monitoring/subscriptions"),

  revokeSubscription: (subscriptionId: string) =>
    apiFetch<{ id: string; is_active: boolean }>(
      `/v1/monitoring/subscriptions/${subscriptionId}`,
      { method: "DELETE" }
    ),

  subscribeMonitoring: (payload: {
    entity_id: string;
    webhook_url: string;
    hmac_secret: string;
    sensitivity: "STANDARD" | "HIGH" | "CRITICAL";
  }) =>
    apiFetch<MonitoringSubscriptionItem>("/v1/monitoring/subscribe", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  triggerDeltaAlert: (entityId: string, delta_type: string, summary: string) =>
    apiFetch<{
      entity_id: string;
      subscriptions_notified: number;
      signature_header: string;
      kafka_published: boolean;
    }>(`/v1/monitoring/trigger/${entityId}`, {
      method: "POST",
      body: JSON.stringify({ delta_type, summary }),
    }),

  listTeam: () => apiFetch<TeamMemberItem[]>("/v1/admin/team"),

  getTeamMember: (memberId: string) =>
    apiFetch<TeamMemberDetail>(`/v1/admin/team/${memberId}`),

  deactivateTeamMember: (memberId: string) =>
    apiFetch<TeamMemberDetail>(`/v1/admin/team/${memberId}/deactivate`, {
      method: "POST",
    }),

  reactivateTeamMember: (memberId: string) =>
    apiFetch<TeamMemberDetail>(`/v1/admin/team/${memberId}/reactivate`, {
      method: "POST",
    }),

  inviteTeamMember: (payload: {
    email: string;
    full_name: string;
    role: string;
    password: string;
  }) =>
    apiFetch<TeamMemberItem>("/v1/admin/team", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  listAllTeamMembers: () =>
    apiFetch<TeamMemberItem[]>("/v1/super-admin/team"),

  getAnyTeamMember: (memberId: string) =>
    apiFetch<TeamMemberDetail>(`/v1/super-admin/team/${memberId}`),

  deactivateAnyTeamMember: (memberId: string) =>
    apiFetch<TeamMemberDetail>(`/v1/super-admin/team/${memberId}/deactivate`, {
      method: "POST",
    }),

  reactivateAnyTeamMember: (memberId: string) =>
    apiFetch<TeamMemberDetail>(`/v1/super-admin/team/${memberId}/reactivate`, {
      method: "POST",
    }),

  createAnyTeamMember: (payload: {
    tenant_id: string;
    email: string;
    full_name: string;
    role: string;
    password: string;
  }) =>
    apiFetch<TeamMemberItem>("/v1/super-admin/team", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  listPolicies: () => apiFetch<CompliancePolicyItem[]>("/v1/admin/policies"),

  publishPolicy: (payload: {
    equity_threshold_pct: number;
    high_risk_threshold_pct: number;
    shell_edd_cutoff: number;
    auto_approve_conf: number;
    enable_smo_fallback: boolean;
  }) =>
    apiFetch<CompliancePolicyItem>("/v1/admin/policies", {
      method: "POST",
      body: JSON.stringify({ ...payload, heuristic_weights: {} }),
    }),

  listApiKeys: () => apiFetch<ApiKeyItem[]>("/v1/admin/api-keys"),

  createApiKey: (label: string) =>
    apiFetch<ApiKeyItem>("/v1/admin/api-keys", {
      method: "POST",
      body: JSON.stringify({ label }),
    }),

  revokeApiKey: (keyId: string) =>
    apiFetch<{ id: string; is_active: boolean }>(`/v1/admin/api-keys/${keyId}`, {
      method: "DELETE",
    }),

  listTenants: () => apiFetch<TenantItem[]>("/v1/super-admin/tenants"),

  createTenant: (payload: {
    name: string;
    slug: string;
    tier: "STARTER" | "GROWTH" | "ENTERPRISE";
    residency_region: "EU" | "US" | "UK";
    policy_preset: string;
    monthly_api_quota: number;
  }) =>
    apiFetch<TenantItem>("/v1/super-admin/tenants", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  updateTenant: (
    tenantId: string,
    payload: Partial<Pick<TenantItem, "tier" | "status" | "policy_preset" | "monthly_api_quota">>
  ) =>
    apiFetch<TenantItem>(`/v1/super-admin/tenants/${tenantId}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),

  listPresets: () => apiFetch<RegulatoryPresetItem[]>("/v1/super-admin/presets"),

  getOnboardingOptions: async () => {
    const res = await fetch(`${API_BASE}/v1/onboarding/options`);
    if (!res.ok) throw new ApiError("Failed to load onboarding options", res.status);
    return res.json() as Promise<{
      roles: Array<{ code: string; description: string }>;
      tenants: Array<{ id: string; name: string; slug: string }>;
    }>;
  },

  submitOnboardingRequest: async (payload: {
    full_name: string;
    email: string;
    password: string;
    requested_role: string;
    note?: string;
    tenant_id?: string;
  }) => {
    const res = await fetch(`${API_BASE}/v1/onboarding/request`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const text = await res.text();
    const parsed = text ? JSON.parse(text) : null;
    if (!res.ok) {
      const detail = parsed?.detail;
      const msg =
        typeof detail === "string"
          ? detail
          : detail?.message || `Onboarding request failed (${res.status})`;
      throw new ApiError(msg, res.status, detail?.code);
    }
    return parsed as {
      id: string;
      email: string;
      full_name: string;
      requested_role: string;
      status: string;
      tenant_name: string;
      message: string;
    };
  },

  listOnboardingRequests: (isSuperAdmin = false) =>
    apiFetch<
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
    >(isSuperAdmin ? "/v1/super-admin/onboarding-requests" : "/v1/admin/onboarding-requests"),

  approveOnboardingRequest: (userId: string, isSuperAdmin = false) =>
    apiFetch<{ id: string; status: string }>(
      isSuperAdmin
        ? `/v1/super-admin/onboarding-requests/${userId}/approve`
        : `/v1/admin/onboarding-requests/${userId}/approve`,
      { method: "POST" }
    ),

  rejectOnboardingRequest: (userId: string, isSuperAdmin = false) =>
    apiFetch<{ id: string; status: string }>(
      isSuperAdmin
        ? `/v1/super-admin/onboarding-requests/${userId}/reject`
        : `/v1/admin/onboarding-requests/${userId}/reject`,
      { method: "POST" }
    ),
};
