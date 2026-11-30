import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { useLocation, useNavigate } from "@tanstack/react-router";
import {
  ArrowDown,
  ArrowUp,
  Calendar,
  CheckCircle2,
  ExternalLink,
  Eye,
  EyeOff,
  Image as ImageIcon,
  Layers,
  Loader2,
  Monitor,
  Pencil,
  Plus,
  Search,
  Smartphone,
  Sparkles,
  Trash2,
  Upload,
} from "lucide-react";
import { toast } from "sonner";
import { AdminPageHeader } from "@/components/AdminPageHeader";
import { useConfirmDialog } from "@/components/ConfirmDialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  API_URL,
  STOREFRONT_URL,
  adminApi,
  type AdminBanner,
  type BannerPlacement,
} from "@/lib/api";
import { adminErrorMessage } from "@/lib/admin-language";
import { resolveAdminPath } from "@/lib/routes";
import { cn } from "@/lib/utils";
import {
  DotPill,
  MetricCard,
  SelectBox,
  fmtDate,
  type Tone,
} from "./inventory/inventory-utils";

type PlacementMeta = {
  id: BannerPlacement;
  label: string;
  shortLabel: string;
  description: string;
  desktopRatio: string;
  mobileRatio: string;
  previewAspect: string;
};

const PLACEMENTS: PlacementMeta[] = [
  {
    id: "home_hero",
    label: "Hero đầu trang",
    shortLabel: "Hero đầu trang",
    description: "Carousel toàn màn hình ở đầu trang chủ Storefront (hỗ trợ nhiều slide).",
    desktopRatio: "8:3 (2400 × 900px)",
    mobileRatio: "3:4 (900 × 1200px)",
    previewAspect: "aspect-[8/3]",
  },
  {
    id: "home_mid_campaign",
    label: "Chiến dịch giữa trang",
    shortLabel: "Giữa trang",
    description: "Banner ngang nổi bật nằm dưới phần giới thiệu các Bộ sưu tập.",
    desktopRatio: "25:9 (2500 × 900px)",
    mobileRatio: "25:9 hoặc 4:3",
    previewAspect: "aspect-[25/9]",
  },
  {
    id: "home_editorial",
    label: "Thương hiệu cuối trang",
    shortLabel: "Cuối trang",
    description: "Banner câu chuyện thương hiệu / lookbook ở cuối trang chủ.",
    desktopRatio: "1:1 (1600 × 1600px)",
    mobileRatio: "1:1 (1080 × 1080px)",
    previewAspect: "aspect-[16/9]",
  },
];

const QUICK_TARGET_URLS = [
  { label: "Hàng mới", url: "/danh-muc/hang-moi" },
  { label: "Bán chạy", url: "/danh-muc/ban-chay" },
  { label: "Váy đầm", url: "/danh-muc/vay-dam" },
  { label: "Bộ sưu tập", url: "/bo-suu-tap" },
  { label: "Đang giảm giá", url: "/danh-muc/sale" },
];

type BannerFormState = {
  placement: BannerPlacement;
  title: string;
  cta_label: string;
  target_url: string;
  desktop_asset_id: string | null;
  desktop_image_url: string;
  mobile_asset_id: string | null;
  mobile_image_url: string;
  sort_order: string;
  starts_at: string;
  ends_at: string;
  status: "published" | "draft" | "archived";
};

const EMPTY_FORM: BannerFormState = {
  placement: "home_hero",
  title: "",
  cta_label: "",
  target_url: "/danh-muc/hang-moi",
  desktop_asset_id: null,
  desktop_image_url: "",
  mobile_asset_id: null,
  mobile_image_url: "",
  sort_order: "0",
  starts_at: "",
  ends_at: "",
  status: "published",
};

function resolvePreviewUrl(url: string | null | undefined): string {
  if (!url) return "";
  if (url.startsWith("http://") || url.startsWith("https://")) return url;
  if (url.startsWith("/media/")) return `${API_URL}${url}`;
  if (url.startsWith("/")) return `${STOREFRONT_URL.replace(/\/$/, "")}${url}`;
  return `${API_URL}/${url}`;
}

function toDatetimeLocalValue(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function getScheduleState(banner: AdminBanner): {
  activeNow: boolean;
  label: string;
  tone: Tone;
} {
  const now = Date.now();
  const startMs = banner.starts_at ? new Date(banner.starts_at).getTime() : null;
  const endMs = banner.ends_at ? new Date(banner.ends_at).getTime() : null;

  if (banner.status === "archived") {
    return { activeNow: false, label: "Đã lưu trữ", tone: "grey" };
  }
  if (banner.status !== "published") {
    return { activeNow: false, label: "Bản nháp", tone: "amber" };
  }
  if (startMs !== null && startMs > now) {
    return { activeNow: false, label: "Chờ lịch phát", tone: "violet" };
  }
  if (endMs !== null && endMs < now) {
    return { activeNow: false, label: "Đã hết hạn", tone: "red" };
  }
  return { activeNow: true, label: "Đang hiển thị", tone: "green" };
}

function getPlacementMeta(placement: string): PlacementMeta {
  return PLACEMENTS.find((p) => p.id === placement) ?? PLACEMENTS[0]!;
}

export function BannersManager({ permissions = [] }: { permissions?: string[] }) {
  const navigate = useNavigate();
  const location = useLocation();
  const route = resolveAdminPath(location.pathname);

  const canWrite = permissions.includes("*") || permissions.includes("content.write");

  const [items, setItems] = useState<AdminBanner[]>([]);
  const [loading, setLoading] = useState(true);
  const [placementFilter, setPlacementFilter] = useState<"all" | BannerPlacement>("all");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "draft" | "archived">("all");
  const [query, setQuery] = useState("");

  const [sheetOpen, setSheetOpen] = useState(false);
  const [editingBanner, setEditingBanner] = useState<AdminBanner | null>(null);
  const [form, setForm] = useState<BannerFormState>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [uploadingTarget, setUploadingTarget] = useState<"desktop" | "mobile" | null>(null);
  const [reorderingId, setReorderingId] = useState<string | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const desktopInputRef = useRef<HTMLInputElement | null>(null);
  const mobileInputRef = useRef<HTMLInputElement | null>(null);

  const { confirm, dialog: confirmDialog } = useConfirmDialog();

  const loadBanners = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminApi.banners();
      setItems(res.items ?? []);
    } catch (err) {
      toast.error(err instanceof Error ? adminErrorMessage(err) : "Không tải được danh sách banner");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadBanners();
  }, [loadBanners]);

  const openCreateSheet = useCallback(
    (defaultPlacement?: BannerPlacement) => {
      const targetPlacement =
        defaultPlacement ?? (placementFilter === "all" ? "home_hero" : placementFilter);
      const nextSort = items.filter((b) => b.placement === targetPlacement).length;
      setEditingBanner(null);
      setForm({
        ...EMPTY_FORM,
        placement: targetPlacement,
        sort_order: String(nextSort),
      });
      setSheetOpen(true);
    },
    [items, placementFilter],
  );

  useEffect(() => {
    if (route.tabId === "banners" && route.action === "create" && canWrite) {
      openCreateSheet();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [route.tabId, route.action]);

  const handleCloseSheet = (open: boolean) => {
    setSheetOpen(open);
    if (!open && route.tabId === "banners" && route.action === "create") {
      navigate({ to: "/banner" as unknown as "/" });
    }
  };

  const openEditSheet = (banner: AdminBanner) => {
    setEditingBanner(banner);
    setForm({
      placement: (PLACEMENTS.some((p) => p.id === banner.placement)
        ? banner.placement
        : "home_hero") as BannerPlacement,
      title: banner.title ?? "",
      cta_label: banner.cta_label ?? "",
      target_url: banner.target_url ?? "",
      desktop_asset_id: banner.desktop_asset_id,
      desktop_image_url: banner.desktop_image_url ?? "",
      mobile_asset_id: banner.mobile_asset_id,
      mobile_image_url: banner.mobile_image_url ?? "",
      sort_order: String(banner.sort_order ?? 0),
      starts_at: toDatetimeLocalValue(banner.starts_at),
      ends_at: toDatetimeLocalValue(banner.ends_at),
      status:
        banner.status === "draft" || banner.status === "archived" ? banner.status : "published",
    });
    setSheetOpen(true);
  };

  const metrics = useMemo(() => {
    let activeNow = 0;
    let draft = 0;
    let hero = 0;
    for (const item of items) {
      if (getScheduleState(item).activeNow) activeNow += 1;
      if (item.status === "draft") draft += 1;
      if (item.placement === "home_hero") hero += 1;
    }
    return { total: items.length, activeNow, draft, hero };
  }, [items]);

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((item) => {
      if (placementFilter !== "all" && item.placement !== placementFilter) return false;
      if (statusFilter === "active" && !getScheduleState(item).activeNow) return false;
      if (statusFilter === "draft" && item.status !== "draft") return false;
      if (statusFilter === "archived" && item.status !== "archived") return false;
      if (q) {
        const hay = `${item.title ?? ""} ${item.target_url ?? ""} ${item.cta_label ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [items, placementFilter, statusFilter, query]);

  const siblingIdsByPlacement = useMemo(() => {
    const map = new Map<string, AdminBanner[]>();
    for (const item of items) {
      const list = map.get(item.placement) ?? [];
      list.push(item);
      map.set(item.placement, list);
    }
    return map;
  }, [items]);

  const handleUpload = async (target: "desktop" | "mobile", file: File | undefined) => {
    if (!file) return;
    setUploadingTarget(target);
    try {
      const uploaded = await adminApi.uploadBannerImage(file);
      if (target === "desktop") {
        setForm((prev) => ({
          ...prev,
          desktop_asset_id: uploaded.asset_id,
          desktop_image_url: uploaded.url,
        }));
      } else {
        setForm((prev) => ({
          ...prev,
          mobile_asset_id: uploaded.asset_id,
          mobile_image_url: uploaded.url,
        }));
      }
      toast.success(
        target === "desktop" ? "Đã tải lên ảnh banner Desktop" : "Đã tải lên ảnh banner Mobile",
      );
    } catch (err) {
      toast.error(err instanceof Error ? adminErrorMessage(err) : "Tải ảnh banner thất bại");
    } finally {
      setUploadingTarget(null);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!canWrite) return;
    if (!form.desktop_image_url.trim() && !form.desktop_asset_id) {
      toast.error("Vui lòng chọn hoặc nhập URL ảnh banner Desktop");
      return;
    }

    const payload: Record<string, unknown> = {
      placement: form.placement,
      title: form.title.trim() || null,
      cta_label: form.cta_label.trim() || null,
      target_url: form.target_url.trim() || null,
      sort_order: Number.isFinite(Number(form.sort_order)) ? Math.trunc(Number(form.sort_order)) : 0,
      starts_at: form.starts_at ? new Date(form.starts_at).toISOString() : null,
      ends_at: form.ends_at ? new Date(form.ends_at).toISOString() : null,
      status: form.status,
    };

    if (form.desktop_asset_id) {
      payload["desktop_asset_id"] = form.desktop_asset_id;
    } else {
      payload["desktop_image_url"] = form.desktop_image_url.trim();
    }

    if (form.mobile_asset_id) {
      payload["mobile_asset_id"] = form.mobile_asset_id;
    } else if (form.mobile_image_url.trim()) {
      payload["mobile_image_url"] = form.mobile_image_url.trim();
    } else if (editingBanner) {
      payload["mobile_asset_id"] = null;
    }

    setSaving(true);
    try {
      if (editingBanner) {
        const updated = await adminApi.updateBanner(editingBanner.id, payload);
        setItems((prev) => prev.map((b) => (b.id === updated.id ? updated : b)));
        toast.success("Đã cập nhật banner Storefront");
      } else {
        const created = await adminApi.createBanner(payload);
        setItems((prev) => [...prev, created]);
        toast.success("Đã tạo banner mới cho Storefront");
      }
      handleCloseSheet(false);
    } catch (err) {
      toast.error(err instanceof Error ? adminErrorMessage(err) : "Không thể lưu banner");
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async (banner: AdminBanner) => {
    if (!canWrite) return;
    const nextStatus = banner.status === "published" ? "draft" : "published";
    setTogglingId(banner.id);
    try {
      const updated = await adminApi.updateBanner(banner.id, { status: nextStatus });
      setItems((prev) => prev.map((b) => (b.id === updated.id ? updated : b)));
      toast.success(
        nextStatus === "published" ? "Đã bật hiển thị banner trên Storefront" : "Đã tạm ẩn banner",
      );
    } catch (err) {
      toast.error(err instanceof Error ? adminErrorMessage(err) : "Không thể đổi trạng thái");
    } finally {
      setTogglingId(null);
    }
  };

  const handleMove = async (banner: AdminBanner, direction: -1 | 1) => {
    if (!canWrite) return;
    const siblings = siblingIdsByPlacement.get(banner.placement) ?? [];
    const idx = siblings.findIndex((b) => b.id === banner.id);
    const swapIdx = idx + direction;
    if (idx < 0 || swapIdx < 0 || swapIdx >= siblings.length) return;

    const nextSiblings = [...siblings];
    const [moved] = nextSiblings.splice(idx, 1);
    nextSiblings.splice(swapIdx, 0, moved!);

    const reorderPayload = nextSiblings.map((b, i) => ({ id: b.id, sort_order: i }));
    setReorderingId(banner.id);
    try {
      await adminApi.reorderBanners(reorderPayload);
      const orderMap = new Map(reorderPayload.map((r) => [r.id, r.sort_order]));
      setItems((prev) =>
        prev
          .map((b) => (orderMap.has(b.id) ? { ...b, sort_order: orderMap.get(b.id)! } : b))
          .sort((a, b) => a.placement.localeCompare(b.placement) || a.sort_order - b.sort_order),
      );
      toast.success("Đã cập nhật thứ tự hiển thị banner");
    } catch (err) {
      toast.error(err instanceof Error ? adminErrorMessage(err) : "Không thể đổi thứ tự");
    } finally {
      setReorderingId(null);
    }
  };

  const handleDelete = async (banner: AdminBanner) => {
    if (!canWrite) return;
    const ok = await confirm({
      title: "Xóa banner này?",
      description: `Banner "${banner.title || "Chưa đặt tiêu đề"}" tại vị trí ${getPlacementMeta(banner.placement).label} sẽ bị gỡ khỏi danh sách quản trị.`,
      confirmLabel: "Xóa banner",
      destructive: true,
    });
    if (!ok) return;

    try {
      await adminApi.deleteBanner(banner.id);
      setItems((prev) => prev.filter((b) => b.id !== banner.id));
      toast.success("Đã xóa banner");
    } catch (err) {
      toast.error(err instanceof Error ? adminErrorMessage(err) : "Không thể xóa banner");
    }
  };

  const selectedPlacementMeta = getPlacementMeta(form.placement);

  return (
    <div className="space-y-5">
      {confirmDialog}

      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <AdminPageHeader
          title="Banner Storefront"
          description="Quản lý ảnh hero đầu trang, banner chiến dịch và lookbook hiển thị trên trang chủ Storefront."
        />
        <div className="flex items-center gap-2.5 shrink-0">
          <Button
            variant="outline"
            asChild
            className="h-9 gap-1.5 rounded-xs border-slate-200 bg-white px-3.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <a href={STOREFRONT_URL} target="_blank" rel="noopener noreferrer">
              <ExternalLink className="size-3.5 text-slate-500" />
              <span>Xem Storefront</span>
            </a>
          </Button>
          {canWrite && (
            <Button
              onClick={() => openCreateSheet()}
              className="h-9 gap-1.5 rounded-xs bg-[#1d1d1f] px-4 text-sm font-semibold text-white hover:bg-[#323236] cursor-pointer"
            >
              <Plus className="size-4" />
              <span>Thêm banner</span>
            </Button>
          )}
        </div>
      </div>

      {/* KPI Metrics */}
      <section aria-label="Tổng quan banner" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard
          icon={<Layers className="size-4" />}
          label="Tổng banner"
          value={String(metrics.total)}
          note="Tất cả vị trí trang chủ"
          variant="tile"
          tone="brand"
          active={placementFilter === "all" && statusFilter === "all"}
          onClick={() => {
            setPlacementFilter("all");
            setStatusFilter("all");
          }}
        />
        <MetricCard
          icon={<CheckCircle2 className="size-4" />}
          label="Đang hiển thị"
          value={String(metrics.activeNow)}
          note="Đã xuất bản & trong lịch"
          variant="tile"
          tone="success"
          active={statusFilter === "active"}
          onClick={() => {
            setPlacementFilter("all");
            setStatusFilter("active");
          }}
        />
        <MetricCard
          icon={<Sparkles className="size-4" />}
          label="Bản nháp"
          value={String(metrics.draft)}
          note="Chưa xuất bản lên web"
          variant="tile"
          tone="warning"
          active={statusFilter === "draft"}
          onClick={() => {
            setPlacementFilter("all");
            setStatusFilter("draft");
          }}
        />
        <MetricCard
          icon={<Monitor className="size-4" />}
          label="Hero đầu trang"
          value={String(metrics.hero)}
          note="Slide carousel đầu trang"
          variant="tile"
          tone="neutral"
          active={placementFilter === "home_hero"}
          onClick={() => {
            setPlacementFilter("home_hero");
            setStatusFilter("all");
          }}
        />
      </section>

      {/* Filter & Toolbar */}
      <div className="glass-surface rounded-2xl">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-black/[0.06] px-4 py-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: "all", label: "Tất cả vị trí" },
                ...PLACEMENTS.map((p) => ({ id: p.id, label: p.label })),
              ] as const
            ).map((tab) => {
              const isSelected = placementFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setPlacementFilter(tab.id)}
                  className={cn(
                    "rounded-xs px-3 py-1.5 text-sm font-medium transition-colors cursor-pointer",
                    isSelected
                      ? "bg-[#1d1d1f] text-white"
                      : "bg-slate-100/80 text-slate-600 hover:bg-slate-200/70 hover:text-slate-900",
                  )}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-60">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-slate-400" />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Tìm tiêu đề, link đích…"
                className="h-9 rounded-xs border-slate-200 bg-white pl-8.5 text-sm font-medium"
              />
            </div>
            <SelectBox
              label="Trạng thái banner"
              value={statusFilter}
              onChange={(v) => setStatusFilter(v as typeof statusFilter)}
              className="w-44"
              options={[
                { value: "all", label: "Mọi trạng thái" },
                { value: "active", label: "Đang hiển thị" },
                { value: "draft", label: "Bản nháp" },
                { value: "archived", label: "Đã lưu trữ" },
              ]}
            />
          </div>
        </div>

        {/* List Content */}
        {loading ? (
          <div className="flex items-center justify-center gap-2 py-16 text-sm text-slate-500">
            <Loader2 className="size-4 animate-spin" />
            <span>Đang tải danh sách banner…</span>
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <div className="mx-auto mb-3 grid size-12 place-items-center rounded-full bg-slate-100 text-slate-500">
              <ImageIcon className="size-5" />
            </div>
            <p className="text-base font-semibold text-slate-900">
              {items.length === 0
                ? "Chưa có banner tùy chỉnh nào"
                : "Không có banner phù hợp bộ lọc"}
            </p>
            <p className="mx-auto mt-1.5 max-w-md text-sm text-slate-500">
              {items.length === 0
                ? "Khi chưa có banner đang xuất bản cho từng vị trí, Storefront sẽ tự động hiển thị bộ banner mặc định. Thêm banner mới để tùy biến nội dung trang chủ."
                : "Thử xóa từ khóa tìm kiếm hoặc chọn lại vị trí hiển thị."}
            </p>
            {items.length === 0 && canWrite && (
              <Button
                onClick={() => openCreateSheet()}
                className="mt-4 h-9 gap-1.5 rounded-xs bg-[#1d1d1f] px-4 text-sm font-semibold text-white hover:bg-[#323236] cursor-pointer"
              >
                <Plus className="size-4" />
                <span>Tạo banner đầu tiên</span>
              </Button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="admin-data-table w-full min-w-[920px] table-fixed border-collapse text-left text-sm">
              <colgroup>
                <col className="w-[38%]" />
                <col className="w-[18%]" />
                <col className="w-[18%]" />
                <col className="w-[12%]" />
                <col className="w-[14%]" />
              </colgroup>
              <thead>
                <tr className="border-b border-slate-200/80 bg-slate-50/70 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <th>Banner & Liên kết</th>
                  <th>Vị trí hiển thị</th>
                  <th>Lịch hiển thị</th>
                  <th>Trạng thái</th>
                  <th className="text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredItems.map((banner) => {
                  const placementMeta = getPlacementMeta(banner.placement);
                  const schedule = getScheduleState(banner);
                  const desktopSrc = resolvePreviewUrl(banner.desktop_image_url);
                  const siblings = siblingIdsByPlacement.get(banner.placement) ?? [];
                  const siblingIndex = siblings.findIndex((s) => s.id === banner.id);

                  return (
                    <tr
                      key={banner.id}
                      className="group transition-colors hover:bg-slate-50/70"
                    >
                      <td className="px-4 py-3.5 align-middle">
                        <div className="flex items-center gap-3.5 min-w-0">
                          <div className="relative h-16 w-28 shrink-0 overflow-hidden rounded-xs border border-slate-200 bg-slate-100">
                            {desktopSrc ? (
                              <img
                                src={desktopSrc}
                                alt={banner.title || placementMeta.label}
                                className="size-full object-cover"
                              />
                            ) : (
                              <div className="grid size-full place-items-center text-slate-400">
                                <ImageIcon className="size-5" />
                              </div>
                            )}
                            {banner.mobile_image_url && (
                              <span
                                title="Có ảnh riêng cho Mobile"
                                className="absolute bottom-1 right-1 inline-flex items-center gap-0.5 rounded-xs bg-slate-900/75 px-1.5 py-0.5 text-[10px] font-medium text-white"
                              >
                                <Smartphone className="size-2.5" />
                              </span>
                            )}
                          </div>
                          <div className="min-w-0 flex-1 space-y-1">
                            <p className="truncate font-semibold text-slate-900">
                              {banner.title || "Banner chưa đặt tiêu đề"}
                            </p>
                            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                              <span className="truncate font-mono">
                                {banner.target_url || "Không gắn liên kết"}
                              </span>
                              {banner.cta_label && (
                                <span className="rounded-xs bg-slate-100 px-1.5 py-0.5 font-medium text-slate-700">
                                  CTA: {banner.cta_label}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      </td>

                      <td className="px-4 py-3.5 align-middle">
                        <div className="space-y-0.5">
                          <span className="inline-block rounded-xs border border-slate-200 bg-slate-50 px-2 py-0.5 text-xs font-semibold text-slate-700">
                            {placementMeta.label}
                          </span>
                          <p className="text-xs text-slate-500 tabular-nums">
                            Thứ tự #{banner.sort_order + 1}
                          </p>
                        </div>
                      </td>

                      <td className="px-4 py-3.5 align-middle text-xs text-slate-600">
                        {!banner.starts_at && !banner.ends_at ? (
                          <span className="inline-flex items-center gap-1.5 text-slate-500">
                            <Calendar className="size-3.5 text-slate-400" />
                            Luôn hiển thị
                          </span>
                        ) : (
                          <div className="space-y-0.5 tabular-nums">
                            <p>Từ: {banner.starts_at ? fmtDate(banner.starts_at) : "Ngay lập tức"}</p>
                            <p>Đến: {banner.ends_at ? fmtDate(banner.ends_at) : "Không giới hạn"}</p>
                          </div>
                        )}
                      </td>

                      <td className="px-4 py-3.5 align-middle">
                        <DotPill tone={schedule.tone}>{schedule.label}</DotPill>
                      </td>

                      <td className="px-4 py-3.5 align-middle">
                        <div className="flex items-center justify-end gap-1">
                          {canWrite && (
                            <>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                disabled={siblingIndex <= 0 || reorderingId === banner.id}
                                onClick={() => void handleMove(banner, -1)}
                                title="Đưa lên trước"
                                className="size-8 rounded-xs text-slate-500 hover:text-slate-900"
                              >
                                <ArrowUp className="size-3.5" />
                              </Button>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                disabled={
                                  siblingIndex < 0 ||
                                  siblingIndex >= siblings.length - 1 ||
                                  reorderingId === banner.id
                                }
                                onClick={() => void handleMove(banner, 1)}
                                title="Đưa xuống sau"
                                className="size-8 rounded-xs text-slate-500 hover:text-slate-900"
                              >
                                <ArrowDown className="size-3.5" />
                              </Button>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                disabled={togglingId === banner.id}
                                onClick={() => void handleToggleStatus(banner)}
                                title={
                                  banner.status === "published" ? "Tạm ẩn banner" : "Xuất bản banner"
                                }
                                className="size-8 rounded-xs text-slate-500 hover:text-[#1d1d1f]"
                              >
                                {banner.status === "published" ? (
                                  <Eye className="size-3.5 text-emerald-600" />
                                ) : (
                                  <EyeOff className="size-3.5 text-slate-400" />
                                )}
                              </Button>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                onClick={() => openEditSheet(banner)}
                                title="Chỉnh sửa"
                                className="size-8 rounded-xs text-slate-500 hover:text-slate-900"
                              >
                                <Pencil className="size-3.5" />
                              </Button>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                onClick={() => void handleDelete(banner)}
                                title="Xóa banner"
                                className="size-8 rounded-xs text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                              >
                                <Trash2 className="size-3.5" />
                              </Button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Create / Edit Sheet */}
      <Sheet open={sheetOpen} onOpenChange={handleCloseSheet}>
        <SheetContent
          side="right"
          className="flex w-full flex-col overflow-hidden p-0 sm:max-w-xl"
        >
          <SheetHeader className="border-b border-slate-100 px-6 py-4 text-left">
            <SheetTitle className="text-lg font-semibold text-slate-900">
              {editingBanner ? "Chỉnh sửa banner Storefront" : "Thêm banner Storefront mới"}
            </SheetTitle>
            <SheetDescription className="text-sm text-slate-500">
              Tải ảnh banner hoặc dán đường dẫn ảnh và chọn vị trí hiển thị trên trang chủ.
            </SheetDescription>
          </SheetHeader>

          <form onSubmit={handleSubmit} className="flex flex-1 flex-col overflow-hidden">
            <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
              {/* Placement selector */}
              <div className="space-y-2">
                <label className="text-sm font-semibold text-slate-800">Vị trí hiển thị</label>
                <div className="grid gap-2">
                  {PLACEMENTS.map((p) => {
                    const selected = form.placement === p.id;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => setForm((prev) => ({ ...prev, placement: p.id }))}
                        className={cn(
                          "rounded-xs border px-3.5 py-2.5 text-left transition-colors cursor-pointer",
                          selected
                            ? "border-[#1d1d1f] bg-[#f2f2f5]/60"
                            : "border-slate-200 bg-white hover:bg-slate-50",
                        )}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-semibold text-slate-900">{p.label}</span>
                          <span className="text-xs font-medium text-slate-500">
                            Desktop {p.desktopRatio}
                          </span>
                        </div>
                        <p className="mt-0.5 text-xs text-slate-500">{p.description}</p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Desktop Image */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-sm font-semibold text-slate-800">
                    Ảnh Desktop <span className="text-rose-600">*</span>
                  </label>
                  <span className="text-xs text-slate-500">
                    Khuyến nghị {selectedPlacementMeta.desktopRatio}
                  </span>
                </div>
                <div
                  className={cn(
                    "relative w-full overflow-hidden rounded-xs border border-dashed border-slate-300 bg-slate-50",
                    selectedPlacementMeta.previewAspect,
                    "max-h-48",
                  )}
                >
                  {form.desktop_image_url ? (
                    <img
                      src={resolvePreviewUrl(form.desktop_image_url)}
                      alt="Xem trước desktop"
                      className="size-full object-cover"
                    />
                  ) : (
                    <div className="grid size-full place-items-center py-8 text-center text-slate-400">
                      <div className="space-y-1">
                        <Monitor className="mx-auto size-6" />
                        <p className="text-xs">Chưa có ảnh banner Desktop</p>
                      </div>
                    </div>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <Input
                    value={form.desktop_image_url}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        desktop_asset_id: null,
                        desktop_image_url: e.target.value,
                      }))
                    }
                    placeholder="/banners/banner-desktop-1.jpg hoặc https://..."
                    className="h-9 flex-1 rounded-xs text-sm"
                  />
                  <input
                    ref={desktopInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/gif"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      e.target.value = "";
                      void handleUpload("desktop", f);
                    }}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    disabled={uploadingTarget === "desktop"}
                    onClick={() => desktopInputRef.current?.click()}
                    className="h-9 gap-1.5 rounded-xs border-slate-200 px-3 text-sm cursor-pointer"
                  >
                    {uploadingTarget === "desktop" ? (
                      <Loader2 className="size-3.5 animate-spin" />
                    ) : (
                      <Upload className="size-3.5" />
                    )}
                    <span>Tải ảnh</span>
                  </Button>
                </div>
              </div>

              {/* Mobile Image */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-sm font-semibold text-slate-800">
                    Ảnh Mobile <span className="font-normal text-slate-400">(tùy chọn)</span>
                  </label>
                  <span className="text-xs text-slate-500">
                    Khuyến nghị {selectedPlacementMeta.mobileRatio}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <Input
                    value={form.mobile_image_url}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        mobile_asset_id: null,
                        mobile_image_url: e.target.value,
                      }))
                    }
                    placeholder="Bỏ trống sẽ tự dùng ảnh Desktop"
                    className="h-9 flex-1 rounded-xs text-sm"
                  />
                  <input
                    ref={mobileInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/gif"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      e.target.value = "";
                      void handleUpload("mobile", f);
                    }}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    disabled={uploadingTarget === "mobile"}
                    onClick={() => mobileInputRef.current?.click()}
                    className="h-9 gap-1.5 rounded-xs border-slate-200 px-3 text-sm cursor-pointer"
                  >
                    {uploadingTarget === "mobile" ? (
                      <Loader2 className="size-3.5 animate-spin" />
                    ) : (
                      <Upload className="size-3.5" />
                    )}
                    <span>Tải ảnh</span>
                  </Button>
                </div>
                {form.mobile_image_url && (
                  <div className="flex items-center gap-3 rounded-xs border border-slate-200 bg-slate-50 p-2">
                    <img
                      src={resolvePreviewUrl(form.mobile_image_url)}
                      alt="Xem trước mobile"
                      className="h-14 w-12 rounded-xs object-cover border border-slate-200"
                    />
                    <span className="flex-1 truncate text-xs text-slate-600">
                      {form.mobile_image_url}
                    </span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() =>
                        setForm((prev) => ({
                          ...prev,
                          mobile_asset_id: null,
                          mobile_image_url: "",
                        }))
                      }
                      className="h-7 px-2 text-xs text-rose-600 hover:bg-rose-50"
                    >
                      Gỡ
                    </Button>
                  </div>
                )}
              </div>

              {/* Metadata */}
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5 sm:col-span-2">
                  <label className="text-sm font-semibold text-slate-800">
                    Tiêu đề / Alt ảnh
                  </label>
                  <Input
                    value={form.title}
                    onChange={(e) => setForm((prev) => ({ ...prev, title: e.target.value }))}
                    placeholder="VD: Bộ sưu tập Thu Đông 2026"
                    className="h-9 rounded-xs text-sm"
                  />
                </div>

                <div className="space-y-1.5 sm:col-span-2">
                  <label className="text-sm font-semibold text-slate-800">
                    Đường dẫn khi nhấp banner
                  </label>
                  <Input
                    value={form.target_url}
                    onChange={(e) => setForm((prev) => ({ ...prev, target_url: e.target.value }))}
                    placeholder="/danh-muc/hang-moi hoặc https://..."
                    className="h-9 rounded-xs text-sm"
                  />
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {QUICK_TARGET_URLS.map((q) => (
                      <button
                        key={q.url}
                        type="button"
                        onClick={() => setForm((prev) => ({ ...prev, target_url: q.url }))}
                        className="rounded-xs border border-slate-200 bg-slate-50 px-2 py-0.5 text-xs text-slate-600 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
                      >
                        {q.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-sm font-semibold text-slate-800">
                    Nhãn nút CTA <span className="font-normal text-slate-400">(tùy chọn)</span>
                  </label>
                  <Input
                    value={form.cta_label}
                    onChange={(e) => setForm((prev) => ({ ...prev, cta_label: e.target.value }))}
                    placeholder="VD: Khám phá ngay"
                    className="h-9 rounded-xs text-sm"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-sm font-semibold text-slate-800">Thứ tự hiển thị</label>
                  <Input
                    type="number"
                    value={form.sort_order}
                    onChange={(e) => setForm((prev) => ({ ...prev, sort_order: e.target.value }))}
                    className="h-9 rounded-xs text-sm tabular-nums"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-sm font-semibold text-slate-800">
                    Bắt đầu hiển thị <span className="font-normal text-slate-400">(tùy chọn)</span>
                  </label>
                  <Input
                    type="datetime-local"
                    value={form.starts_at}
                    onChange={(e) => setForm((prev) => ({ ...prev, starts_at: e.target.value }))}
                    className="h-9 rounded-xs text-sm"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-sm font-semibold text-slate-800">
                    Kết thúc hiển thị <span className="font-normal text-slate-400">(tùy chọn)</span>
                  </label>
                  <Input
                    type="datetime-local"
                    value={form.ends_at}
                    onChange={(e) => setForm((prev) => ({ ...prev, ends_at: e.target.value }))}
                    className="h-9 rounded-xs text-sm"
                  />
                </div>

                <div className="space-y-1.5 sm:col-span-2">
                  <label className="text-sm font-semibold text-slate-800">Trạng thái</label>
                  <SelectBox
                    label="Trạng thái"
                    value={form.status}
                    onChange={(v) =>
                      setForm((prev) => ({
                        ...prev,
                        status: v as BannerFormState["status"],
                      }))
                    }
                    options={[
                      { value: "published", label: "Xuất bản lên Storefront" },
                      { value: "draft", label: "Lưu bản nháp" },
                      { value: "archived", label: "Đã lưu trữ" },
                    ]}
                  />
                </div>
              </div>
            </div>

            <SheetFooter className="border-t border-slate-100 bg-slate-50/60 px-6 py-4">
              <Button
                type="button"
                variant="outline"
                onClick={() => handleCloseSheet(false)}
                className="h-9 rounded-xs border-slate-200 bg-white px-4 text-sm cursor-pointer"
              >
                Hủy
              </Button>
              <Button
                type="submit"
                disabled={saving || Boolean(uploadingTarget)}
                className="h-9 gap-1.5 rounded-xs bg-[#1d1d1f] px-5 text-sm font-semibold text-white hover:bg-[#323236] cursor-pointer"
              >
                {saving && <Loader2 className="size-3.5 animate-spin" />}
                <span>{editingBanner ? "Lưu thay đổi" : "Tạo banner"}</span>
              </Button>
            </SheetFooter>
          </form>
        </SheetContent>
      </Sheet>
    </div>
  );
}
