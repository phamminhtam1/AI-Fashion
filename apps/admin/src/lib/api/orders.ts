import { API_URL, req } from "./client";
import type {
  AdminReviewsResponse,
  Customer,
  CustomerAddress,
  CustomerOverviewMetrics,
  CustomerSegment,
  DiscountCode,
  DiscountCodeInput,
} from "./types";

export const ordersApi = {
  customers: (params?: {
    segment?: string;
    status?: string;
    activity?: string;
    repeat_only?: boolean;
    q?: string;
    spent_min?: number;
    spent_max?: number;
    date_from?: string;
    date_to?: string;
    city?: string;
    sort_by?: string;
    page?: number;
    limit?: number;
  }) => {
    const q = new URLSearchParams();
    if (params?.segment) q.set("segment", params.segment);
    if (params?.status) q.set("status", params.status);
    if (params?.activity) q.set("activity", params.activity);
    if (params?.repeat_only) q.set("repeat_only", "true");
    if (params?.q) q.set("q", params.q);
    if (params?.spent_min != null) q.set("spent_min", String(params.spent_min));
    if (params?.spent_max != null) q.set("spent_max", String(params.spent_max));
    if (params?.date_from) q.set("date_from", params.date_from);
    if (params?.date_to) q.set("date_to", params.date_to);
    if (params?.city) q.set("city", params.city);
    if (params?.sort_by) q.set("sort_by", params.sort_by);
    if (params?.page) q.set("page", String(params.page));
    if (params?.limit) q.set("limit", String(params.limit));
    const qs = q.toString();
    return req<{
      items: Customer[];
      total: number;
      page: number;
      limit: number;
      segment_distribution: Record<string, number>;
      overview_metrics?: CustomerOverviewMetrics;
    }>(`/admin/customers${qs ? `?${qs}` : ""}`);
  },
  customer: (id: string) => req<Customer>(`/admin/customers/${id}`),
  createCustomer: (body: {
    full_name: string;
    email?: string | null;
    phone?: string | null;
    segment?: CustomerSegment;
    status?: "active" | "blocked";
    internal_note?: string;
    address?: {
      recipient_name?: string;
      phone?: string;
      address_line: string;
      city?: string;
      province?: string;
      postal_code?: string;
      country?: string;
      is_default?: boolean;
    };
  }) => req<Customer>("/admin/customers", { method: "POST", body: JSON.stringify(body) }),
  updateCustomer: (
    id: string,
    body: Partial<{
      full_name: string;
      email: string | null;
      phone: string | null;
      segment: CustomerSegment;
      status: "active" | "blocked";
      internal_note: string;
    }>,
  ) => req<Customer>(`/admin/customers/${id}`, { method: "PATCH", body: JSON.stringify(body) }),
  createAddress: (
    customerId: string,
    body: {
      recipient_name: string;
      phone: string;
      address_line: string;
      administrative_units?: Record<string, string>;
      is_default?: boolean;
    },
  ) =>
    req<CustomerAddress>(`/admin/customers/${customerId}/addresses`, {
      method: "POST",
      body: JSON.stringify(body),
    }),
  updateAddress: (
    customerId: string,
    addressId: string,
    body: Partial<{
      recipient_name: string;
      phone: string;
      address_line: string;
      administrative_units: Record<string, string>;
      is_default: boolean;
    }>,
  ) =>
    req<CustomerAddress>(`/admin/customers/${customerId}/addresses/${addressId}`, {
      method: "PATCH",
      body: JSON.stringify(body),
    }),
  deleteAddress: (customerId: string, addressId: string) =>
    req<{ ok: boolean }>(`/admin/customers/${customerId}/addresses/${addressId}`, {
      method: "DELETE",
    }),
  orders: (params?: { status?: string; q?: string; fulfillment_status?: string; analytics_days?: number; limit?: number }) => {
    const q = new URLSearchParams();
    if (params?.status) q.set("status", params.status);
    if (params?.q) q.set("q", params.q);
    if (params?.fulfillment_status) q.set("fulfillment_status", params.fulfillment_status);
    if (params?.analytics_days) q.set("analytics_days", String(params.analytics_days));
    if (params?.limit) q.set("limit", String(params.limit));
    const qs = q.toString();
    return req<{
      items: Array<{
        id: string;
        order_number: string;
        status: string;
        grand_total_vnd: number;
        payment_method: string;
        payment_status: string;
        paid_at: string | null;
        payment_ref: string | null;
        placed_at: string;
        customer_name: string;
        customer_location?: string;
        items_count?: number;
        item_images?: string[];
        extra_items?: number;
        fulfillment_status: "unfulfilled" | "fulfilled" | "partial" | string;
        fulfilled_at: string | null;
        inventory_doc_id: string | null;
        inventory_doc_code: string | null;
      }>;
      stats: {
        total: number;
        revenue_vnd: number;
        pending_payment: number;
        pending_warehouse: number;
        processing: number;
        shipping: number;
        delivered: number;
        cancelled: number;
        returned: number;
        today_orders: number;
        today_revenue_vnd: number;
        stage_distribution: Array<{ status: string; count: number }>;
        revenue_by_day: Array<{ date: string; revenue: number; orders: number }>;
      };
    }>(`/admin/orders${qs ? `?${qs}` : ""}`);
  },
  createOrder: (body: {
    customer_id?: string | null | undefined;
    customer_name: string;
    customer_email?: string | null | undefined;
    customer_phone?: string | null | undefined;
    shipping: {
      full_name: string;
      phone?: string | null | undefined;
      address_line: string;
      city: string;
      state?: string | null | undefined;
      postal_code?: string | null | undefined;
      country?: string | null | undefined;
      note?: string | null | undefined;
    };
    billing?:
      | {
          full_name?: string | null | undefined;
          address_line?: string | null | undefined;
          city?: string | null | undefined;
          country?: string | null | undefined;
        }
      | undefined;
    items: Array<{
      variant_id?: string | undefined;
      product_id?: string | undefined;
      sku: string;
      product_name: string;
      size_label?: string | null | undefined;
      color_label?: string | null | undefined;
      unit_price_vnd: number;
      qty: number;
      image_url?: string | null | undefined;
    }>;
    payment_method?: string | undefined;
    payment_status?: string | undefined;
    fulfillment_status?: string | undefined;
    fulfillment_location?: string | null | undefined;
    shipping_method?: string | null | undefined;
    shipping_vnd?: number | undefined;
    discount_vnd?: number | undefined;
    discount_code?: string | null | undefined;
    status?: string | undefined;
    notes?: string | null | undefined;
  }) =>
    req<{
      id: string;
      order_number: string;
      status: string;
      grand_total_vnd: number;
      payment_method: string;
      payment_status: string;
      customer_name: string;
      customer_location: string;
      items_count: number;
      fulfillment_status: string;
      placed_at: string;
    }>("/admin/orders", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  orderCustomerOptions: (params?: { q?: string; limit?: number }) => {
    const q = new URLSearchParams();
    if (params?.q) q.set("q", params.q);
    if (params?.limit) q.set("limit", String(params.limit));
    const qs = q.toString();
    return req<{
      items: Array<{
        id: string;
        full_name: string;
        email: string | null;
        phone: string | null;
        created_at: string;
      }>;
    }>(`/admin/orders/customer-options${qs ? `?${qs}` : ""}`);
  },
  orderDetail: (id: string) =>
    req<{
      id: string;
      order_number: string;
      status: string;
      customer: {
        id: string;
        full_name: string;
        email: string | null;
        phone: string | null;
        created_at?: string | null;
      } | null;
      subtotal_vnd: number;
      shipping_vnd: number;
      discount_vnd: number;
      discount_code: string | null;
      grand_total_vnd: number;
      payment_method: string;
      payment_status: string;
      paid_at: string | null;
      payment_ref: string | null;
      fulfillment_status: "unfulfilled" | "fulfilled" | "partial";
      fulfilled_at: string | null;
      inventory_doc_id: string | null;
      inventory_doc_code: string | null;
      recipient: Record<string, string> | null;
      shipping_address: Record<string, string> | null;
      placed_at: string;
      created_at?: string | null;
      updated_at?: string | null;
      sepay_transaction?: {
        id: string;
        sepayId: number;
        payload: Record<string, unknown>;
        createdAt: string;
      } | null;
      inventory_doc?: {
        id: string;
        code: string;
        status: string;
        postedAt: string | null;
        createdAt: string;
      } | null;
      items: Array<{
        id?: string;
        product_id?: string;
        variant_id?: string;
        sku: string;
        barcode?: string | null;
        product_name: string;
        size_label: string | null;
        color_label?: string | null;
        image_url?: string | null;
        qty: number;
        unit_price_vnd: number;
        line_total_vnd: number;
      }>;
    }>(`/admin/orders/${id}`),
  patchOrder: (
    id: string,
    body: {
      status?: "pending" | "confirmed" | "cancelled";
      fulfillment_status?: "unfulfilled" | "fulfilled" | "partial";
      inventory_doc_id?: string | null;
      inventory_doc_code?: string | null;
    },
  ) =>
    req<{
      id: string;
      order_number: string;
      status: string;
      fulfillment_status: string;
      fulfilled_at: string | null;
      inventory_doc_id: string | null;
      inventory_doc_code: string | null;
    }>(`/admin/orders/${id}`, {
      method: "PATCH",
      body: JSON.stringify(body),
    }),
  fulfillOrder: (
    id: string,
    body?: {
      status?: "unfulfilled" | "fulfilled" | "shipping" | "delivered";
      inventory_doc_id?: string | null;
      inventory_doc_code?: string | null;
    },
  ) =>
    req<{
      id: string;
      order_number: string;
      status: string;
      fulfillment_status: "unfulfilled" | "fulfilled" | "partial" | "shipping" | "delivered";
      fulfilled_at: string | null;
      inventory_doc_id: string | null;
      inventory_doc_code: string | null;
    }>(`/admin/orders/${id}/fulfill`, {
      method: "POST",
      body: JSON.stringify(body ?? {}),
    }),
  markOrderPaid: (id: string) =>
    req<{ id: string; order_number: string; status: string; payment_status: string; paid_at: string | null }>(
      `/admin/orders/${id}/mark-paid`,
      { method: "POST" },
    ),
  recordOrderRefund: (id: string) =>
    req<{ id: string; payment_status: "refunded" }>(`/admin/orders/${id}/record-refund`, { method: "POST" }),
  reviews: (params?: {
    q?: string;
    rating?: number;
    status?: "published" | "hidden";
    replied?: boolean;
    product_id?: string;
    date_from?: string;
    date_to?: string;
    page?: number;
    limit?: number;
  }) => {
    const query = new URLSearchParams();
    if (params?.q) query.set("q", params.q);
    if (params?.rating) query.set("rating", String(params.rating));
    if (params?.status) query.set("status", params.status);
    if (params?.replied !== undefined) query.set("replied", String(params.replied));
    if (params?.product_id) query.set("product_id", params.product_id);
    if (params?.date_from) query.set("date_from", params.date_from);
    if (params?.date_to) query.set("date_to", params.date_to);
    if (params?.page) query.set("page", String(params.page));
    if (params?.limit) query.set("limit", String(params.limit));
    return req<AdminReviewsResponse>(`/admin/reviews${query.size ? `?${query}` : ""}`);
  },
  updateReview: (id: string, body: { status?: "published" | "hidden"; reply?: string | null }) =>
    req<{ id: string; status: string; reply: string | null; replied_at: string | null; updated_at: string }>(
      `/admin/reviews/${id}`,
      { method: "PATCH", body: JSON.stringify(body) },
    ),
  discountCodes: (params?: {
    status?: string;
    q?: string;
    type?: string;
    timing?: string;
    usage?: string;
    date_from?: string;
    date_to?: string;
    sort_by?: string;
  }) => {
    const q = new URLSearchParams();
    if (params?.status) q.set("status", params.status);
    if (params?.q) q.set("q", params.q);
    if (params?.type) q.set("type", params.type);
    if (params?.timing) q.set("timing", params.timing);
    if (params?.usage) q.set("usage", params.usage);
    if (params?.date_from) q.set("date_from", params.date_from);
    if (params?.date_to) q.set("date_to", params.date_to);
    if (params?.sort_by) q.set("sort_by", params.sort_by);
    const qs = q.toString();
    return req<{ items: DiscountCode[]; total: number; stats: Record<string, number> }>(
      `/admin/discount-codes${qs ? `?${qs}` : ""}`,
    );
  },
  discountCode: (id: string) => req<DiscountCode>(`/admin/discount-codes/${id}`),
  createDiscountCode: (body: DiscountCodeInput) =>
    req<DiscountCode>("/admin/discount-codes", { method: "POST", body: JSON.stringify(body) }),
  patchDiscountCode: (id: string, body: Partial<DiscountCodeInput>) =>
    req<DiscountCode>(`/admin/discount-codes/${id}`, {
      method: "PATCH",
      body: JSON.stringify(body),
    }),
  deleteDiscountCode: (id: string, hard = true) =>
    req<{ id: string; success?: boolean; deleted?: boolean }>(
      `/admin/discount-codes/${id}${hard ? "?hard=1" : ""}`,
      { method: "DELETE" },
    ),
  uploadDiscountCodeImage: async (file: File) => {
    const fd = new FormData();
    fd.append("file", file);
    const res = await fetch(`${API_URL}/api/v1/admin/discount-codes/upload`, {
      method: "POST",
      credentials: "include",
      body: fd,
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || "Tải ảnh khuyến mãi thất bại");
    }
    return (await res.json()) as { url: string; object_key: string };
  },
};
