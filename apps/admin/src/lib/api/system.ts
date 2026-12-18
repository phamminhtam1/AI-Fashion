import { API_URL, req } from "./client";
import type {
  AdminNotification,
  AdminStoreSettings,
  AiApiKey,
  CreateAiKeyInput,
  Overview,
} from "./types";

export const systemApi = {
  login: (email: string, password: string) =>
    req<{ ok: boolean }>("/admin/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    }),
  logout: () => req<{ ok: boolean }>("/admin/auth/logout", { method: "POST" }),
  me: () =>
    req<{
      account_id: string;
      email: string;
      full_name: string;
      employee_code: string | null;
      avatar_url: string | null;
      job_title: string | null;
      role_name: string | null;
      permissions: string[];
    }>("/admin/auth/me"),
  overview: (params?: { from?: string; to?: string }) => {
    const q = new URLSearchParams();
    if (params?.from) q.set("from", params.from);
    if (params?.to) q.set("to", params.to);
    const qs = q.toString();
    return req<Overview>(`/admin/overview${qs ? `?${qs}` : ""}`);
  },
  uploadStaffAvatar: async (file: File) => {
    const fd = new FormData();
    fd.append("file", file);
    const res = await fetch(`${API_URL}/api/v1/admin/staff/avatar-upload`, {
      method: "POST",
      credentials: "include",
      body: fd,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error((data as { message?: string }).message ?? `API ${res.status}`);
    return data as { url: string; object_key: string };
  },
  staff: () =>
    req<{
      items: Array<{
        id: string;
        employee_code: string;
        full_name: string;
        avatar_url: string | null;
        work_email: string | null;
        phone: string | null;
        job_title: string | null;
        notes: string | null;
        joined_on: string;
        status: string;
        account_status: string | null;
        last_login_at: string | null;
        role: { role_id: string; role_code: string; role_name: string; scope_type: string } | null;
        roles: Array<{ role_id: string; role_code: string; role_name: string; scope_type: string }>;
      }>;
    }>("/admin/staff"),
  createStaff: (body: {
    full_name: string;
    work_email: string;
    phone?: string;
    job_title?: string;
    notes?: string;
    avatar_url?: string | null;
    role_code: string;
    password?: string;
  }) =>
    req<{ id: string; employee_code: string }>("/admin/staff", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  updateStaff: (id: string, status: "active" | "locked" | "left") =>
    req<{ ok: boolean }>(`/admin/staff/${id}`, {
      method: "PATCH",
      body: JSON.stringify({ status }),
    }),
  updateStaffProfile: (
    id: string,
    body: {
      full_name: string;
      work_email: string;
      phone?: string | null;
      job_title?: string | null;
      notes?: string | null;
      avatar_url?: string | null;
    },
  ) =>
    req<{ ok: boolean; employee_id: string }>(`/admin/staff/${id}/profile`, {
      method: "PATCH",
      body: JSON.stringify(body),
    }),
  resetStaffPassword: (id: string, password: string) =>
    req<{ ok: boolean; employee_id: string }>(`/admin/staff/${id}/reset-password`, {
      method: "POST",
      body: JSON.stringify({ password }),
    }),
  permissions: () =>
    req<{ items: Array<{ id: string; code: string; description: string }> }>("/admin/permissions"),
  roles: () =>
    req<{
      items: Array<{
        id: string;
        code: string;
        name: string;
        description: string;
        is_system: boolean;
        members: number;
        permission_count: number;
        created_at: string;
        updated_at: string;
      }>;
    }>("/admin/roles"),
  role: (id: string) =>
    req<{
      role: {
        id: string;
        code: string;
        name: string;
        description: string;
        is_system: boolean;
        created_at: string;
        updated_at: string;
      };
      permissions: Array<{ id: string; code: string; description: string }>;
      members: Array<Record<string, unknown>>;
    }>(`/admin/roles/${id}`),
  roleAvailableMembers: (id: string) =>
    req<{
      items: Array<{
        id: string;
        full_name: string;
        avatar_url: string | null;
        work_email: string | null;
        status: string;
        roles: Array<{ role_id: string; role_code: string; role_name: string }>;
      }>;
    }>(`/admin/roles/${id}/available-members`),
  addRoleMembers: (roleId: string, employeeIds: string[], scopeType = "all") =>
    req<{ ok: boolean; role_id: string; employee_ids: string[]; added_count: number }>(
      `/admin/roles/${roleId}/members`,
      {
        method: "POST",
        body: JSON.stringify({ employee_ids: employeeIds, scope_type: scopeType }),
      },
    ),
  createRole: (body: {
    code: string;
    name: string;
    description?: string;
    permission_codes?: string[];
  }) =>
    req<{
      id: string;
      code: string;
      name: string;
      description: string;
      is_system: boolean;
      created_at: string;
      updated_at: string;
    }>("/admin/roles", { method: "POST", body: JSON.stringify(body) }),
  updateRole: (id: string, body: { name: string; description: string }) =>
    req<{
      ok: boolean;
      role: {
        id: string;
        code: string;
        name: string;
        description: string;
        is_system: boolean;
        created_at: string;
        updated_at: string;
      };
    }>(`/admin/roles/${id}`, { method: "PATCH", body: JSON.stringify(body) }),
  deleteRole: (id: string) =>
    req<{ ok: boolean; role_id: string }>(`/admin/roles/${id}`, { method: "DELETE" }),
  updateRolePermissions: (id: string, permission_codes: string[]) =>
    req<{ ok: boolean; role_id: string; permission_codes: string[] }>(
      `/admin/roles/${id}/permissions`,
      { method: "PATCH", body: JSON.stringify({ permission_codes }) },
    ),
  updateStaffRoles: (id: string, role_codes: string[], scope_type = "all") =>
    req<{ ok: boolean; employee_id: string; role_codes: string[]; scope_type: string }>(
      `/admin/staff/${id}/roles`,
      { method: "PATCH", body: JSON.stringify({ role_codes, scope_type }) },
    ),
  audit: () => req<{ items: Array<Record<string, unknown>> }>("/admin/audit-logs"),
  brand: () => req<{ value: Record<string, unknown> }>("/admin/settings/brand"),
  storeSettings: () => req<{ value: AdminStoreSettings }>("/admin/settings/storefront"),
  updateStoreSettings: (body: Omit<AdminStoreSettings, "bankTransferConfigured" | "updatedAt">) =>
    req<{ ok: boolean; value: AdminStoreSettings }>("/admin/settings/storefront", {
      method: "PATCH",
      body: JSON.stringify(body),
    }),
  notifications: () => req<{ items: AdminNotification[] }>("/admin/notifications"),
  aiKeys: () => req<{ items: AiApiKey[] }>("/admin/ai-keys"),
  copyAiKey: (id: string) => req<{ rawKey: string }>(`/admin/ai-keys/${id}/copy`, { method: "POST" }),
  testAiKey: (rawKey: string, provider: string = "kie") =>
    req<{ ok: boolean; credits?: number; error?: string; statusCode?: number }>(
      "/admin/ai-keys/test",
      {
        method: "POST",
        body: JSON.stringify({ rawKey, provider }),
      },
    ),
  createAiKey: (body: CreateAiKeyInput) =>
    req<AiApiKey>("/admin/ai-keys", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  updateAiKey: (
    id: string,
    body: Partial<{ label: string; priority: number; status: string; rawKey: string }>,
  ) =>
    req<AiApiKey>(`/admin/ai-keys/${id}`, {
      method: "PATCH",
      body: JSON.stringify(body),
    }),
  refreshAiKeyCredits: (id: string) =>
    req<AiApiKey>(`/admin/ai-keys/${id}/refresh`, {
      method: "POST",
    }),
  refreshAllAiKeyCredits: () =>
    req<{ items: AiApiKey[] }>("/admin/ai-keys/refresh-all", {
      method: "POST",
    }),
  deleteAiKey: (id: string) =>
    req<{ success: boolean; id: string }>(`/admin/ai-keys/${id}`, {
      method: "DELETE",
    }),
};
