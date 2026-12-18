import { req } from "./client";
import type {
  InventoryDocumentDetail,
  InventoryDocumentListItem,
  InventoryItem,
  InventoryMovement,
} from "./types";

export const inventoryApi = {
  inventory: () =>
    req<{ warehouse: { id: string; code: string; name: string } | null; items: InventoryItem[] }>(
      "/admin/inventory",
    ),
  inventoryDocuments: (params?: { status?: string; type?: string }) => {
    const q = new URLSearchParams();
    if (params?.status) q.set("status", params.status);
    if (params?.type) q.set("type", params.type);
    const qs = q.toString();
    return req<{ items: InventoryDocumentListItem[] }>(
      `/admin/inventory/documents${qs ? `?${qs}` : ""}`,
    );
  },
  inventoryDocument: (id: string) =>
    req<InventoryDocumentDetail>(`/admin/inventory/documents/${id}`),
  createDoc: (body: {
    type: "receipt" | "issue" | "adjustment";
    reason?: string;
    order_id?: string;
    lines: Array<{
      variant_id: string;
      qty: number;
      direction?: "in" | "out";
      unit_cost_vnd?: number;
    }>;
  }) =>
    req<{ id: string; code: string; status: string }>("/admin/inventory/documents", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  createInventoryDocument: (body: {
    type: "receipt" | "issue" | "adjustment";
    reason?: string;
    order_id?: string;
    lines: Array<{
      variant_id: string;
      qty: number;
      direction?: "in" | "out";
      unit_cost_vnd?: number;
    }>;
  }) =>
    req<{ id: string; code: string; status: string }>("/admin/inventory/documents", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  submitDoc: (id: string) =>
    req<{ id: string; status: string }>(`/admin/inventory/documents/${id}/submit`, {
      method: "POST",
    }),
  approveDoc: (id: string) =>
    req<{ id: string; status: string }>(`/admin/inventory/documents/${id}/approve`, {
      method: "POST",
    }),
  postDoc: (id: string, key: string) =>
    req<{ id: string; status: string }>(`/admin/inventory/documents/${id}/post`, {
      method: "POST",
      headers: { "Idempotency-Key": key },
    }),
  deleteDoc: (id: string) =>
    req<{ id: string; deleted: boolean; reversed_stock: boolean }>(
      `/admin/inventory/documents/${id}`,
      { method: "DELETE" },
    ),
  inventoryMovements: (params?: { productId?: string; variantId?: string; limit?: number }) => {
    const q = new URLSearchParams();
    if (params?.productId) q.set("product_id", params.productId);
    if (params?.variantId) q.set("variant_id", params.variantId);
    if (params?.limit) q.set("limit", String(params.limit));
    const qs = q.toString();
    return req<{ items: InventoryMovement[] }>(
      `/admin/inventory/movements${qs ? `?${qs}` : ""}`,
    );
  },
  updateReorderPoint: (variantId: string, reorderPoint: number) =>
    req<{ variant_id: string; reorder_point: number }>("/admin/inventory/reorder-point", {
      method: "PATCH",
      body: JSON.stringify({ variant_id: variantId, reorder_point: reorderPoint }),
    }),
};
