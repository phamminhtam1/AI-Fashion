import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "@tanstack/react-router";
import { resolveAdminPath } from "@/lib/routes";
import {
  AlertTriangle,
  ArrowRightLeft,
  Ban,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Copy,
  Download,
  Eye,
  FileText,
  History,
  Layers,
  LayoutGrid,
  List,
  Loader2,
  Lock,
  MoreHorizontal,
  Package,
  PackageMinus,
  PackagePlus,
  Plus,
  Search,
  SlidersHorizontal,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { adminApi } from "@/lib/api";
import { adminErrorMessage } from "@/lib/admin-language";
import { Button } from "@/components/ui/button";
import { AnimatedPanel } from "@/components/ui/AnimatedPanel";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { AdminPagination } from "@/components/AdminPagination";
import { useConfirmDialog } from "@/components/ConfirmDialog";
import { cn } from "@/lib/utils";
import type {
  AdminProduct,
  InventoryDocumentDetail,
  InventoryDocumentListItem,
  InventoryItem,
} from "@/lib/api";
import {
  DotPill,
  MenuItem,
  MetricCard,
  STOCK_COLS,
  STATUS_LABEL,
  SelectBox,
  TYPE_LABEL,
  copyText,
  downloadCsv,
  fmtDate,
  fmtDateParts,
  fmtVND,
  groupStockByProduct,
  isLow,
  isOut,
  mapAdminProductsToCatalog,
  resolveImageUrl,
  stockStatus,
  toLocalDateInput,
  type CatalogProduct,
  type DocRow,
  type DocStatusTab,
  type DocType,
  type LineDraft,
  type MainView,
  type StockColKey,
  type StockFilter,
  type StockRow,
  type StockViewMode,
  type Tone,
} from "./inventory/inventory-utils";
import { PrintInventoryDocModal } from "./inventory/PrintInventoryDocModal";
import { ProductStockDrawer } from "./inventory/ProductStockDrawer";
import { InventoryDocDetailView } from "./inventory/InventoryDocDetailView";
import { InventoryDocFormView } from "./inventory/InventoryDocFormView";

const PAGE_SIZE = 10;

export type InventorySeed = {
  productId?: string | undefined;
  productName?: string | undefined;
  docType?: "receipt" | "issue" | "adjustment" | undefined;
  orderId?: string | undefined;
  orderNumber?: string | undefined;
  reason?: string | undefined;
  lines?:
    | Array<{
        product_id: string;
        variant_id: string;
        qty: number;
        direction?: "in" | "out" | undefined;
        sku?: string | undefined;
        product_name?: string | undefined;
        color_label?: string | null | undefined;
        size_label?: string | null | undefined;
        unit_cost_vnd?: number | undefined;
        image_url?: string | null | undefined;
      }>
    | undefined;
};

export function InventoryManager({
  seedProduct,
  seed,
  onSeedConsumed,
  permissions = [],
}: {
  seedProduct?: { productId: string; productName?: string } | null;
  seed?: InventorySeed | null;
  onSeedConsumed?: () => void;
  permissions?: string[];
} = {}) {
  const navigate = useNavigate();
  const location = useLocation();
  const route = resolveAdminPath(location.pathname);
  const activeDocParam = route.tabId === "inventory" ? route.subParam : null;

  const hasPermission = (permission: string) =>
    permissions.includes("*") || permissions.includes(permission);
  const canReceive = hasPermission("inventory.receive");
  const canIssue = hasPermission("inventory.issue");
  const canAdjustRequest = hasPermission("inventory.adjust.request");
  const canApprove = hasPermission("inventory.adjust.approve");
  const canEditReorder = canReceive || canAdjustRequest || canApprove;
  const canCreateAnyDocument = canReceive || canIssue || canAdjustRequest;
  const canCreateDocumentType = (type: DocType) =>
    type === "receipt" ? canReceive : type === "issue" ? canIssue : canAdjustRequest;
  const canDeleteDocument = (type: string, status: string) =>
    status === "posted" ? canApprove : canCreateDocumentType(type as DocType);

  const initialSubSlug = activeDocParam?.toLowerCase() ?? "";
  const [view, setView] = useState<MainView>(
    route.tabId === "inventory" && route.action === "create"
      ? "form"
      : route.tabId === "inventory" &&
          (initialSubSlug === "phieukho" || initialSubSlug === "docs")
        ? "docs"
        : route.tabId === "inventory" &&
            activeDocParam &&
            initialSubSlug !== "tonkho" &&
            initialSubSlug !== "stock"
          ? "doc_detail"
          : "stock",
  );
  const [stockViewMode, setStockViewMode] = useState<StockViewMode>("grouped");

  // Stock list filters
  const [stockTab, setStockTab] = useState<StockFilter>("all");
  const [stockQuery, setStockQuery] = useState("");
  const [whFilter, setWhFilter] = useState("all");
  const [catFilter, setCatFilter] = useState("all");
  const [onlyReserved, setOnlyReserved] = useState(false);
  const [stockSort, setStockSort] = useState<"available_asc" | "available_desc" | "name" | "sku">(
    "available_asc",
  );
  const [visibleCols, setVisibleCols] = useState<Set<StockColKey>>(
    new Set(STOCK_COLS.map((c) => c.key)),
  );
  const [stockPage, setStockPage] = useState(1);
  const [stockPageSize, setStockPageSize] = useState(PAGE_SIZE);
  const [stockSelected, setStockSelected] = useState<Set<string>>(new Set());
  const [rowMenu, setRowMenu] = useState<string | null>(null);

  // Product drawer & inline expandable matrix
  const [drawerProductId, setDrawerProductId] = useState<string | null>(null);
  const [expandedProductIds, setExpandedProductIds] = useState<Set<string>>(new Set());
  const [groupMenuId, setGroupMenuId] = useState<string | null>(null);

  function toggleExpandProduct(productId: string) {
    setExpandedProductIds((prev) => {
      const next = new Set(prev);
      if (next.has(productId)) next.delete(productId);
      else next.add(productId);
      return next;
    });
  }

  // Docs list filters
  const [docTab, setDocTab] = useState<DocStatusTab>("all");
  const [docTypeFilter, setDocTypeFilter] = useState<"all" | DocType>("all");
  const [docWhFilter, setDocWhFilter] = useState("all");
  const [docQuery, setDocQuery] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [postedTodayOnly, setPostedTodayOnly] = useState(false);
  const [docPage, setDocPage] = useState(1);
  const [docPageSize, setDocPageSize] = useState(PAGE_SIZE);
  const [docSelected, setDocSelected] = useState<Set<string>>(new Set());
  const [docMenu, setDocMenu] = useState<string | null>(null);

  const [items, setItems] = useState<InventoryItem[]>([]);
  const [docs, setDocs] = useState<InventoryDocumentListItem[]>([]);
  const [warehouseLabel, setWarehouseLabel] = useState("MAIN");
  const [loading, setLoading] = useState(true);

  // Document Detail State
  const [selectedDocId, setSelectedDocId] = useState<string | null>(null);
  const [docDetail, setDocDetail] = useState<InventoryDocumentDetail | null>(null);
  const [loadingDoc, setLoadingDoc] = useState(false);
  const [postingDoc, setPostingDoc] = useState(false);
  const [printDocModalOpen, setPrintDocModalOpen] = useState(false);

  // Compose State
  const [formType, setFormType] = useState<DocType>("receipt");
  const [reason, setReason] = useState("");
  const [lines, setLines] = useState<LineDraft[]>([]);
  const [catalog, setCatalog] = useState<CatalogProduct[]>([]);
  const [catalogLoading, setCatalogLoading] = useState(false);
  const [productQuery, setProductQuery] = useState("");
  const isInitialFormSearch = useRef(true);
  const [matrixProductId, setMatrixProductId] = useState("");
  const [linkedOrderId, setLinkedOrderId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const { confirm, dialog: confirmDialog } = useConfirmDialog();

  // Debounced product search when compose form is active
  useEffect(() => {
    if (view !== "form") {
      isInitialFormSearch.current = true;
      return;
    }
    if (isInitialFormSearch.current) {
      isInitialFormSearch.current = false;
      return;
    }
    const q = productQuery.trim();
    const timer = setTimeout(async () => {
      setCatalogLoading(true);
      try {
        const invByVariant = new Map(items.map((row) => [row.variant_id, row]));
        const res = await adminApi.products(q ? { q, limit: 30 } : { limit: 30 });
        const list = mapAdminProductsToCatalog(res.items, invByVariant);
        setCatalog((prev) => {
          if (matrixProductId && !list.some((p) => p.id === matrixProductId)) {
            const currentSelected = prev.find((p) => p.id === matrixProductId);
            if (currentSelected) return [currentSelected, ...list];
          }
          return list;
        });
      } catch (err) {
        console.error("Lỗi tìm kiếm sản phẩm cho kho:", err);
      } finally {
        setCatalogLoading(false);
      }
    }, 350);

    return () => clearTimeout(timer);
  }, [productQuery, view, items, matrixProductId]);

  const loadStock = useCallback(async () => {
    const res = await adminApi.inventory();
    setItems(res.items);
    setWarehouseLabel(res.warehouse?.code ?? "Chưa có kho");
  }, []);

  const loadDocs = useCallback(async () => {
    const res = await adminApi.inventoryDocuments();
    setDocs(res.items);
  }, []);

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      await Promise.all([loadStock(), loadDocs()]);
    } catch (e) {
      toast.error(e instanceof Error ? adminErrorMessage(e) : "Tải dữ liệu kho thất bại");
    } finally {
      setLoading(false);
    }
  }, [loadStock, loadDocs]);

  useEffect(() => {
    void reload();
  }, [reload]);

  useEffect(() => {
    const refreshWhenVisible = () => {
      if (document.visibilityState === "visible") void reload();
    };
    window.addEventListener("focus", refreshWhenVisible);
    document.addEventListener("visibilitychange", refreshWhenVisible);
    return () => {
      window.removeEventListener("focus", refreshWhenVisible);
      document.removeEventListener("visibilitychange", refreshWhenVisible);
    };
  }, [reload]);

  useEffect(() => {
    if (docs.length > 0 && docs.some((d) => d.total_amount_vnd === undefined)) {
      void loadDocs();
    }
  }, [docs, loadDocs]);

  const openDocDetailInternal = useCallback(
    async (id: string) => {
      setSelectedDocId(id);
      setLoadingDoc(true);
      setView("doc_detail");
      try {
        const d = await adminApi.inventoryDocument(id);
        const enhancedLines = d.lines.map((l) => {
          if (l.unit_cost_vnd != null && Number(l.unit_cost_vnd) > 0) return l;
          const match = items.find((it) => it.variant_id === l.variant_id || it.sku === l.sku);
          const fallbackCost =
            d.type === "issue"
              ? (match?.price_vnd ?? null)
              : (match?.cost_vnd ?? (match?.price_vnd ? Math.round(match.price_vnd * 0.45) : null));
          return { ...l, unit_cost_vnd: fallbackCost ?? l.unit_cost_vnd };
        });
        setDocDetail({ ...d, lines: enhancedLines });
      } catch (e) {
        toast.error(e instanceof Error ? adminErrorMessage(e) : "Không tải được phiếu kho");
      } finally {
        setLoadingDoc(false);
      }
    },
    [items],
  );

  const openDocDetail = (id: string, code?: string) => {
    void openDocDetailInternal(id);
    navigate({ to: `/khohang/${code || id}` as unknown as "/" });
  };

  const handleBackToList = (targetView: "stock" | "docs" = "docs") => {
    setView(targetView);
    setSelectedDocId(null);
    setDocDetail(null);
    navigate({ to: (targetView === "docs" ? "/khohang/phieukho" : "/khohang") as unknown as "/" });
  };

  const openCreateForm = async (opts?: InventorySeed) => {
    const targetType = opts?.docType ?? "receipt";
    if (!canCreateDocumentType(targetType)) {
      toast.error("Bạn không có quyền tạo loại phiếu kho này");
      return;
    }
    setFormType(targetType);
    setLinkedOrderId(opts?.orderId ?? null);
    setReason(
      opts?.reason
        ? opts.reason
        : opts?.productName
          ? `${targetType === "issue" ? "Xuất kho" : targetType === "adjustment" ? "Kiểm kê" : "Nhập kho"} · ${opts.productName}`
          : "",
    );
    setProductQuery(opts?.productName ?? "");
    setView("form");
    if (route.action !== "create") {
      navigate({ to: "/khohang/taophieu" as unknown as "/" });
    }
    isInitialFormSearch.current = true;
    setCatalogLoading(true);
    try {
      const invByVariant = new Map(items.map((row) => [row.variant_id, row]));
      const neededProductIds = new Set<string>();
      if (opts?.productId) neededProductIds.add(opts.productId);
      if (opts?.lines?.length) {
        opts.lines.forEach((l) => neededProductIds.add(l.product_id));
      }

      const res = await adminApi.products(
        opts?.productName ? { q: opts.productName, limit: 30 } : { limit: 30 },
      );

      const fetchedProducts: AdminProduct[] = [...res.items];
      for (const pId of neededProductIds) {
        if (!fetchedProducts.some((p) => p.id === pId)) {
          try {
            const extra = await adminApi.product(pId);
            if (extra) fetchedProducts.push(extra);
          } catch {}
        }
      }

      const list = mapAdminProductsToCatalog(fetchedProducts, invByVariant);
      setCatalog(list);

      if (opts?.lines && opts.lines.length > 0) {
        const prefilledLines: LineDraft[] = opts.lines.map((l) => {
          const catP = list.find((p) => p.id === l.product_id);
          const catV = catP?.variants.find((v) => v.id === l.variant_id);
          const inv = invByVariant.get(l.variant_id);
          const img = l.image_url || catV?.image_url || inv?.image_url || catP?.image_url || null;
          const unitCost =
            l.unit_cost_vnd != null
              ? l.unit_cost_vnd
              : targetType === "issue"
                ? (catV?.price_vnd ?? inv?.price_vnd ?? 0)
                : (catV?.cost_vnd ??
                  inv?.cost_vnd ??
                  (catV?.price_vnd ? Math.round(catV.price_vnd * 0.3) : 0));
          return {
            product_id: l.product_id,
            variant_id: l.variant_id,
            qty: String(l.qty),
            direction: l.direction ?? (targetType === "issue" ? "out" : "in"),
            sku: l.sku || catV?.sku || inv?.sku,
            product_name: l.product_name || catP?.name || inv?.product_name,
            color_label: l.color_label || catV?.color || inv?.color_name,
            size_label: l.size_label || catV?.size || inv?.size_label,
            image_url: img,
            unit_cost_vnd: unitCost > 0 ? unitCost : undefined,
            cost_input: unitCost > 0 ? String(unitCost) : "",
          };
        });
        setLines(prefilledLines);

        const firstProductId = opts.lines[0]?.product_id || opts.productId;
        if (firstProductId) {
          const target = list.find((p) => p.id === firstProductId);
          if (target) setMatrixProductId(target.id);
        }

        if (opts.orderNumber) {
          toast.success(
            `Đã chuyển sang Kho và điền ${opts.lines.length} sản phẩm của đơn #${opts.orderNumber} vào phiếu xuất!`,
          );
        }
      } else if (opts?.productId) {
        const target = list.find((p) => p.id === opts.productId);
        if (target) {
          setMatrixProductId(target.id);
          setLines([]);
        } else {
          setMatrixProductId("");
          setLines([]);
        }
      } else {
        setMatrixProductId("");
        setLines([]);
      }
    } catch (e) {
      toast.error(e instanceof Error ? adminErrorMessage(e) : "Không tải được danh mục sản phẩm");
      setLines([]);
    } finally {
      setCatalogLoading(false);
    }
  };

  useEffect(() => {
    const activeSeed =
      seed ||
      (seedProduct
        ? {
            productId: seedProduct.productId,
            productName: seedProduct.productName,
            docType: "receipt" as const,
          }
        : null);
    if (!activeSeed || loading) return;
    void openCreateForm(activeSeed).finally(() => onSeedConsumed?.());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seed, seedProduct, loading]);

  // Sync state with URL location
  useEffect(() => {
    if (route.tabId === "inventory") {
      if (seed || seedProduct) return;

      if (route.action === "create") {
        if (view !== "form") setView("form");
      } else if (activeDocParam) {
        const slug = activeDocParam.toLowerCase();
        if (slug === "phieukho" || slug === "docs") {
          if (view !== "docs") setView("docs");
          if (selectedDocId !== null) setSelectedDocId(null);
          if (docDetail !== null) setDocDetail(null);
        } else if (slug === "tonkho" || slug === "stock") {
          if (view !== "stock") setView("stock");
          if (selectedDocId !== null) setSelectedDocId(null);
          if (docDetail !== null) setDocDetail(null);
        } else if (slug !== "taophieu") {
          const match = docs.find(
            (d) => d.id === activeDocParam || d.code.toLowerCase() === slug,
          );
          if (!match && loading) return;
          const targetId = match?.id ?? activeDocParam;
          const routeMatchesDetail =
            docDetail &&
            (docDetail.id === targetId || docDetail.code.toLowerCase() === slug);

          if (!routeMatchesDetail && !loadingDoc && selectedDocId !== targetId) {
            void openDocDetailInternal(targetId);
          }
        }
      } else {
        if (view !== "stock") setView("stock");
        if (selectedDocId !== null) setSelectedDocId(null);
        if (docDetail !== null) setDocDetail(null);
      }
    }
  }, [
    route.tabId,
    route.action,
    activeDocParam,
    docs,
    loading,
    selectedDocId,
    docDetail,
    loadingDoc,
    view,
    openDocDetailInternal,
    seed,
    seedProduct,
  ]);

  const handleSubmitDoc = async (id: string) => {
    setPostingDoc(true);
    try {
      await adminApi.submitDoc(id);
      toast.success("Đã gửi phiếu chờ duyệt");
      await Promise.all([reload(), openDocDetail(id)]);
    } catch (e) {
      toast.error(e instanceof Error ? adminErrorMessage(e) : "Gửi duyệt thất bại");
    } finally {
      setPostingDoc(false);
    }
  };

  const handleApproveDoc = async (id: string) => {
    if (!canApprove) {
      toast.error("Bạn không có quyền duyệt phiếu kho");
      return;
    }
    setPostingDoc(true);
    try {
      await adminApi.approveDoc(id);
      toast.success("Đã duyệt phiếu kho");
      await Promise.all([reload(), openDocDetail(id)]);
    } catch (e) {
      toast.error(e instanceof Error ? adminErrorMessage(e) : "Duyệt phiếu thất bại");
    } finally {
      setPostingDoc(false);
    }
  };

  const handlePostDoc = async (id: string) => {
    if (!canApprove) {
      toast.error("Bạn không có quyền ghi sổ phiếu kho");
      return;
    }
    const ok = await confirm({
      title: "Ghi sổ phiếu kho?",
      description: "Ghi sổ sẽ chính thức cập nhật tồn kho tức thì. Không thể hoàn tác trực tiếp.",
      confirmLabel: "Ghi sổ ngay",
    });
    if (!ok) return;

    setPostingDoc(true);
    try {
      const key = `post-${id}-${Date.now()}`;
      await adminApi.postDoc(id, key);
      toast.success("Đã ghi sổ phiếu kho thành công!");
      await Promise.all([reload(), openDocDetail(id)]);
    } catch (e) {
      toast.error(e instanceof Error ? adminErrorMessage(e) : "Ghi sổ thất bại");
    } finally {
      setPostingDoc(false);
    }
  };

  const handleApproveAndPostDoc = async (id: string) => {
    if (!canApprove) {
      toast.error("Bạn không có quyền duyệt và ghi sổ phiếu kho");
      return;
    }
    const ok = await confirm({
      title: "Duyệt & Ghi sổ phiếu kho?",
      description: "Phiếu sẽ được duyệt và cộng/trừ tồn kho ngay lập tức.",
      confirmLabel: "Duyệt & Ghi sổ",
    });
    if (!ok) return;

    setPostingDoc(true);
    try {
      await adminApi.approveDoc(id);
      const key = `post-${id}-${Date.now()}`;
      await adminApi.postDoc(id, key);
      toast.success("Đã duyệt và ghi sổ phiếu kho!");
      await Promise.all([reload(), openDocDetailInternal(id)]);
    } catch (e) {
      toast.error(e instanceof Error ? adminErrorMessage(e) : "Duyệt & ghi sổ thất bại");
    } finally {
      setPostingDoc(false);
    }
  };

  const handleDeleteDoc = async (id: string) => {
    const target = docs.find((doc) => doc.id === id) ?? (docDetail?.id === id ? docDetail : null);
    if (target && !canDeleteDocument(target.type, target.status)) {
      toast.error("Bạn không có quyền xóa phiếu kho này");
      return;
    }
    const ok = await confirm({
      title: "Hủy phiếu kho?",
      description:
        "Phiếu này sẽ bị xóa khỏi hệ thống. Nếu đã ghi sổ, tồn kho sẽ được đảo ngược lại.",
      confirmLabel: "Xác nhận xóa",
      destructive: true,
    });
    if (!ok) return;

    try {
      await adminApi.deleteDoc(id);
      toast.success("Đã xóa phiếu kho!");
      setSelectedDocId(null);
      setDocDetail(null);
      setView("docs");
      setDocSelected((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
      await reload();
    } catch (e) {
      toast.error(e instanceof Error ? adminErrorMessage(e) : "Không xóa được phiếu");
    }
  };

  async function handleSaveDoc(action: "draft" | "submit" | "post" = "draft") {
    if (!canCreateDocumentType(formType)) {
      toast.error("Bạn không có quyền tạo loại phiếu kho này");
      return;
    }
    if (action === "post" && !canApprove) {
      toast.error("Bạn chỉ có thể lưu nháp hoặc gửi duyệt; không có quyền ghi sổ");
      return;
    }
    const bodyLines = lines
      .filter((l) => l.variant_id && Number(l.qty) > 0)
      .map((l) => {
        const direction: "in" | "out" =
          formType === "receipt" ? "in" : formType === "issue" ? "out" : l.direction;
        const hasCost =
          l.unit_cost_vnd !== undefined &&
          l.unit_cost_vnd !== null &&
          !Number.isNaN(Number(l.unit_cost_vnd));
        return {
          variant_id: l.variant_id,
          qty: Number(l.qty),
          direction,
          ...(hasCost ? { unit_cost_vnd: Math.round(Number(l.unit_cost_vnd)) } : {}),
        };
      });
    if (!bodyLines.length) {
      toast.error("Phiếu cần ít nhất một dòng sản phẩm với số lượng > 0");
      return;
    }
    setSaving(true);
    try {
      const trimmedReason = reason.trim();
      const res = await adminApi.createInventoryDocument({
        type: formType,
        ...(trimmedReason ? { reason: trimmedReason } : {}),
        ...(linkedOrderId ? { order_id: linkedOrderId } : {}),
        lines: bodyLines,
      });
      if (action === "draft") {
        toast.success(`Đã lưu phiếu nháp ${res.code}`);
      } else if (action === "submit") {
        await adminApi.submitDoc(res.id);
        toast.success(`Đã tạo phiếu ${res.code}, đang chờ duyệt`);
      } else if (action === "post") {
        await adminApi.approveDoc(res.id);
        const key = `post-${res.id}-${Date.now()}`;
        await adminApi.postDoc(res.id, key);
        toast.success(`Đã ghi sổ phiếu ${res.code} cập nhật tồn kho!`);
      }

      await reload();
      await openDocDetail(res.id, res.code);
    } catch (e) {
      toast.error(e instanceof Error ? adminErrorMessage(e) : "Tạo phiếu kho thất bại");
    } finally {
      setSaving(false);
    }
  }

  // ─── Metrics ───────────────────────────────────────────────────────────────

  const stockMetrics = useMemo(() => {
    const rows = items as StockRow[];
    return {
      onHand: rows.reduce((s, it) => s + (Number(it.on_hand) || 0), 0),
      reserved: rows.reduce((s, it) => s + (Number(it.reserved) || 0), 0),
      reservedSkus: rows.filter((it) => (it.reserved ?? 0) > 0).length,
      low: rows.filter(isLow).length,
      out: rows.filter(isOut).length,
      safe: rows.filter((it) => it.available > it.reorder_point).length,
    };
  }, [items]);

  const docStatusCounts = useMemo(() => {
    const today = new Date().toDateString();
    return {
      all: docs.length,
      receipt: docs.filter((d) => d.type === "receipt").length,
      issue: docs.filter((d) => d.type === "issue").length,
      adjustment: docs.filter((d) => d.type === "adjustment").length,
      draft: docs.filter((d) => d.status === "draft").length,
      submitted: docs.filter((d) => d.status === "submitted").length,
      approved: docs.filter((d) => d.status === "approved").length,
      posted: docs.filter((d) => d.status === "posted").length,
      void: docs.filter((d) => d.status === "void").length,
      postedToday: docs.filter(
        (d) =>
          d.status === "posted" && d.posted_at && new Date(d.posted_at).toDateString() === today,
      ).length,
    };
  }, [docs]);

  // ─── Filtered Stock Items & Groups ─────────────────────────────────────────

  const warehouseOptions = useMemo(() => {
    const codes = new Set<string>([warehouseLabel]);
    for (const it of items as StockRow[]) if (it.warehouse_code) codes.add(it.warehouse_code);
    return Array.from(codes);
  }, [items, warehouseLabel]);
  const showWarehouseControl = warehouseOptions.length > 1;

  const categoryOptions = useMemo(() => {
    const set = new Set<string>();
    for (const it of items as StockRow[]) if (it.category_name) set.add(it.category_name);
    return Array.from(set).sort((a, b) => a.localeCompare(b, "vi"));
  }, [items]);

  const filteredStock = useMemo(() => {
    let rows = items as StockRow[];
    if (stockTab === "low") rows = rows.filter(isLow);
    if (stockTab === "out") rows = rows.filter(isOut);
    if (stockTab === "safe") rows = rows.filter((it) => it.available > it.reorder_point);
    if (whFilter !== "all")
      rows = rows.filter((r) => (r.warehouse_code ?? warehouseLabel) === whFilter);
    if (catFilter !== "all") rows = rows.filter((r) => r.category_name === catFilter);
    if (onlyReserved) rows = rows.filter((r) => (r.reserved ?? 0) > 0);

    const q = stockQuery.trim().toLowerCase();
    if (q) {
      rows = rows.filter(
        (r) =>
          r.product_name.toLowerCase().includes(q) ||
          r.sku.toLowerCase().includes(q) ||
          r.barcode?.toLowerCase().includes(q) ||
          r.color_name.toLowerCase().includes(q) ||
          r.size_label.toLowerCase().includes(q),
      );
    }

    return [...rows].sort((a, b) => {
      if (stockSort === "available_asc") return a.available - b.available;
      if (stockSort === "available_desc") return b.available - a.available;
      if (stockSort === "sku") return a.sku.localeCompare(b.sku);
      return a.product_name.localeCompare(b.product_name, "vi");
    });
  }, [items, stockTab, stockQuery, whFilter, catFilter, onlyReserved, stockSort, warehouseLabel]);

  const groupedProducts = useMemo(() => {
    const groups = groupStockByProduct(filteredStock);
    return groups.sort((a, b) => {
      if (stockSort === "available_asc") {
        // Put products with out-of-stock / low-stock issues first, then lowest available
        const scoreA = a.outCount * 100 + a.lowCount;
        const scoreB = b.outCount * 100 + b.lowCount;
        if (scoreA !== scoreB) return scoreB - scoreA;
        return a.totalAvailable - b.totalAvailable;
      }
      if (stockSort === "available_desc") return b.totalAvailable - a.totalAvailable;
      return a.productName.localeCompare(b.productName, "vi");
    });
  }, [filteredStock, stockSort]);

  const allProductGroups = useMemo(() => groupStockByProduct(items as StockRow[]), [items]);
  const activeDrawerGroup = useMemo(
    () => allProductGroups.find((g) => g.productId === drawerProductId) ?? null,
    [allProductGroups, drawerProductId],
  );

  // ─── Filtered Documents ────────────────────────────────────────────────────

  const filteredDocs = useMemo(() => {
    let list = docs as DocRow[];
    if (docTab !== "all") list = list.filter((d) => d.status === docTab);
    if (docTypeFilter !== "all") list = list.filter((d) => d.type === docTypeFilter);
    if (docWhFilter !== "all")
      list = list.filter((d) => (d.warehouse_code ?? warehouseLabel) === docWhFilter);
    if (dateFrom) {
      const from = new Date(`${dateFrom}T00:00:00`).getTime();
      list = list.filter((d) => new Date(d.created_at).getTime() >= from);
    }
    if (dateTo) {
      const to = new Date(`${dateTo}T23:59:59.999`).getTime();
      list = list.filter((d) => new Date(d.created_at).getTime() <= to);
    }
    if (postedTodayOnly) {
      const today = toLocalDateInput(new Date());
      list = list.filter(
        (d) =>
          d.status === "posted" && d.posted_at && toLocalDateInput(new Date(d.posted_at)) === today,
      );
    }

    const q = docQuery.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (d) =>
          d.code.toLowerCase().includes(q) ||
          d.reason?.toLowerCase().includes(q) ||
          d.requested_by_name?.toLowerCase().includes(q) ||
          d.approved_by_name?.toLowerCase().includes(q) ||
          d.type.toLowerCase().includes(q),
      );
    }
    return list;
  }, [
    docs,
    docTab,
    docTypeFilter,
    docWhFilter,
    dateFrom,
    dateTo,
    postedTodayOnly,
    docQuery,
    warehouseLabel,
  ]);

  useEffect(() => {
    setStockPage(1);
    setStockSelected(new Set());
  }, [stockTab, stockQuery, whFilter, catFilter, onlyReserved, stockSort, stockViewMode]);

  useEffect(() => {
    setDocPage(1);
    setDocSelected(new Set());
  }, [docTab, docTypeFilter, docWhFilter, dateFrom, dateTo, postedTodayOnly, docQuery]);

  const pagedStock = useMemo(
    () => filteredStock.slice((stockPage - 1) * stockPageSize, stockPage * stockPageSize),
    [filteredStock, stockPage, stockPageSize],
  );

  const pagedGroups = useMemo(
    () => groupedProducts.slice((stockPage - 1) * stockPageSize, stockPage * stockPageSize),
    [groupedProducts, stockPage, stockPageSize],
  );

  const pagedDocs = useMemo(
    () => filteredDocs.slice((docPage - 1) * docPageSize, docPage * docPageSize),
    [filteredDocs, docPage, docPageSize],
  );

  const allStockPageSelected =
    pagedStock.length > 0 && pagedStock.every((r) => stockSelected.has(r.variant_id));
  const someStockPageSelected = pagedStock.some((r) => stockSelected.has(r.variant_id));
  const allDocPageSelected = pagedDocs.length > 0 && pagedDocs.every((d) => docSelected.has(d.id));
  const someDocPageSelected = pagedDocs.some((d) => docSelected.has(d.id));

  function toggleStockPage() {
    setStockSelected((prev) => {
      const next = new Set(prev);
      for (const r of pagedStock) {
        if (allStockPageSelected) next.delete(r.variant_id);
        else next.add(r.variant_id);
      }
      return next;
    });
  }

  function toggleDocPage() {
    setDocSelected((prev) => {
      const next = new Set(prev);
      for (const d of pagedDocs) {
        if (allDocPageSelected) next.delete(d.id);
        else next.add(d.id);
      }
      return next;
    });
  }

  function toggleSet(setter: React.Dispatch<React.SetStateAction<Set<string>>>, id: string) {
    setter((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function seedLine(row: InventoryItem, direction: "in" | "out", qty = 1) {
    return {
      product_id: row.product_id,
      variant_id: row.variant_id,
      qty,
      direction,
      sku: row.sku,
      product_name: row.product_name,
      color_label: row.color_name,
      size_label: row.size_label,
      image_url: row.image_url ?? null,
    };
  }

  function createSlipForRows(rows: InventoryItem[], type: DocType) {
    if (!rows.length) return;
    void openCreateForm({
      docType: type,
      ...(rows[0]?.product_id ? { productId: rows[0].product_id } : {}),
      reason:
        type === "receipt"
          ? "Nhập bổ sung tồn kho"
          : type === "issue"
            ? "Xuất kho"
            : "Kiểm kê điều chỉnh tồn kho",
      lines: rows.map((r) => seedLine(r, type === "issue" ? "out" : "in")),
    });
  }

  function createRestockSlipForAlert() {
    const alertRows = (items as StockRow[]).filter((r) => isOut(r) || isLow(r));
    if (!alertRows.length) return;
    void openCreateForm({
      docType: "receipt",
      reason: "Nhập bù hàng sắp hết & hết hàng",
      lines: alertRows.map((r) => {
        const targetQty = Math.max(1, r.reorder_point * 2 - r.available);
        return seedLine(r, "in", targetQty);
      }),
    });
  }

  function exportStock() {
    const rows = stockSelected.size
      ? filteredStock.filter((r) => stockSelected.has(r.variant_id))
      : filteredStock;
    downloadCsv("ton-kho.csv", [
      [
        "SKU",
        "Sản phẩm",
        "Danh mục",
        "Phân loại",
        "Kho",
        "Thực tế",
        "Giữ chỗ",
        "Khả dụng",
        "Mức đặt lại",
        "Trạng thái",
      ],
      ...rows.map((r) => [
        r.sku,
        r.product_name,
        r.category_name ?? "",
        `${r.size_label} / ${r.color_name}`,
        r.warehouse_code ?? warehouseLabel,
        r.on_hand,
        r.reserved ?? 0,
        r.available,
        r.reorder_point,
        stockStatus(r).label,
      ]),
    ]);
  }

  function exportDocs() {
    const rows = docSelected.size
      ? filteredDocs.filter((d) => docSelected.has(d.id))
      : filteredDocs;
    downloadCsv("phieu-kho.csv", [
      [
        "Mã phiếu",
        "Loại",
        "Kho",
        "Người yêu cầu",
        "Người duyệt",
        "Số lượng",
        "Trạng thái",
        "Ngày tạo",
      ],
      ...rows.map((d) => [
        d.code,
        TYPE_LABEL[d.type as DocType] ?? d.type,
        d.warehouse_code ?? warehouseLabel,
        d.requested_by_name ?? "",
        d.approved_by_name ?? "",
        Number(d.total_qty) || 0,
        STATUS_LABEL[d.status] ?? d.status,
        fmtDate(d.created_at),
      ]),
    ]);
  }

  function applyStockMetricFilter(filter: "all" | "reserved" | "low" | "out") {
    setStockTab(filter === "low" || filter === "out" ? filter : "all");
    setOnlyReserved(filter === "reserved");
    setStockQuery("");
    setWhFilter("all");
    setCatFilter("all");
    setStockPage(1);
    setStockSelected(new Set());
  }

  function applyDocMetricFilter(status: DocStatusTab, postedToday = false) {
    setDocTab(status);
    setDocTypeFilter("all");
    setDocWhFilter("all");
    setDocQuery("");
    setPostedTodayOnly(postedToday);
    setDateFrom("");
    setDateTo("");
    setDocPage(1);
    setDocSelected(new Set());
  }

  const isListView = view === "stock" || view === "docs";

  return (
    <div className="inventory-manager space-y-5 font-sans pb-12">
      <style>{`
        .inventory-manager table thead { background: #f8fafc; color: #64748b; }
        .inventory-manager table th { color: #64748b; font-size: 13px; font-weight: 500; text-transform: none; }
        .inventory-manager table tbody tr { border-color: #f1f5f9; }
        .inventory-manager table tbody tr:hover { background: #f8fafc; }
        .inventory-manager .admin-subsection-title { text-transform: none; letter-spacing: 0; }
        .inventory-manager .shadow-2xs, .inventory-manager .shadow-xs { box-shadow: none; }
      `}</style>
      {confirmDialog}

      <PrintInventoryDocModal
        doc={docDetail}
        open={printDocModalOpen}
        onClose={() => setPrintDocModalOpen(false)}
      />

      <ProductStockDrawer
        group={activeDrawerGroup}
        open={Boolean(drawerProductId && activeDrawerGroup)}
        onOpenChange={(open) => {
          if (!open) setDrawerProductId(null);
        }}
        canReceive={canReceive}
        canIssue={canIssue}
        canAdjust={canAdjustRequest}
        canEditReorder={canEditReorder}
        onQuickAction={(group, type) => {
          setDrawerProductId(null);
          if (type === "adjustment") {
            void openCreateForm({
              docType: "adjustment",
              productId: group.productId,
              productName: group.productName,
              reason: `Kiểm kê · ${group.productName}`,
            });
          } else {
            createSlipForRows(group.rows, type);
          }
        }}
        onReorderUpdated={(variantId, nextReorderPoint) => {
          setItems((prev) =>
            prev.map((it) =>
              it.variant_id === variantId ? { ...it, reorder_point: nextReorderPoint } : it,
            ),
          );
        }}
        onOpenDocument={(id, code) => openDocDetail(id, code)}
        onOpenProductPage={(productId) =>
          navigate({ to: `/sanpham/chitiet/${productId}` as unknown as "/" })
        }
      />

      {/* ── Page Header ─────────────────────────────────────────────────────── */}
      {isListView && (
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-slate-950 admin-page-title">
              {view === "stock" ? "Tồn kho" : "Phiếu kho"}
            </h1>
            <p className="mt-1 text-sm font-medium text-slate-600">
              {view === "stock"
                ? "Theo dõi tồn kho theo mẫu & phân loại size, mức đặt lại và thẻ kho."
                : "Quản lý phiếu nhập, xuất và kiểm kê điều chỉnh tồn kho."}
            </p>
          </div>
          <div className="flex items-center gap-2.5">
            {view === "stock" && canReceive && stockMetrics.low + stockMetrics.out > 0 && (
              <Button
                variant="outline"
                onClick={createRestockSlipForAlert}
                className="h-9 gap-2 rounded-xs border-slate-200 bg-white px-3.5 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                <span className="size-1.5 rounded-full bg-amber-500" />
                <span className="tabular-nums">
                  Nhập bù ({stockMetrics.low + stockMetrics.out})
                </span>
              </Button>
            )}
            <Button
              variant="outline"
              className="h-9 gap-1.5 rounded-xs border-slate-200 bg-white px-3.5 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              onClick={view === "stock" ? exportStock : exportDocs}
            >
              <Download className="size-3.5 text-slate-500" />
              <span>Xuất CSV</span>
            </Button>
            {canCreateAnyDocument && (
              <Button
                asChild
                className="h-9 gap-1.5 rounded-xs bg-[#1d1d1f] px-4 text-sm font-semibold text-white hover:bg-[#323236] cursor-pointer"
              >
                <a
                  href="/khohang/taophieu"
                  onClick={(e) => {
                    e.preventDefault();
                    void openCreateForm();
                  }}
                >
                  <Plus className="size-3.5" />
                  <span>{view === "stock" ? "Tạo phiếu kho" : "Tạo phiếu"}</span>
                </a>
              </Button>
            )}
          </div>
        </div>
      )}

      {isListView && (
        <AnimatedPanel transitionKey={view} className="min-w-0">
          <div className="space-y-4">
            {/* ── VIEW 1: TỒN KHO ─────────────────────────────────────────────────── */}
            {view === "stock" && (
              <>
                <section
                  aria-label="Lọc nhanh tồn kho"
                  className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"
                >
                  <MetricCard
                    icon={<Package className="size-4" />}
                    label="Tổng tồn thực tế"
                    value={stockMetrics.onHand.toLocaleString("vi-VN")}
                    note={`${allProductGroups.length} mẫu · ${items.length} SKU`}
                    extra={`Kho ${warehouseLabel}`}
                    variant="tile"
                    tone="brand"
                    active={stockTab === "all" && !onlyReserved}
                    onClick={() => applyStockMetricFilter("all")}
                  />
                  <MetricCard
                    icon={<Lock className="size-4" />}
                    label="Đang giữ chỗ"
                    value={stockMetrics.reserved.toLocaleString("vi-VN")}
                    note={`${stockMetrics.reservedSkus} SKU chờ xuất đơn`}
                    variant="tile"
                    tone="neutral"
                    active={stockTab === "all" && onlyReserved}
                    onClick={() => applyStockMetricFilter("reserved")}
                  />
                  <MetricCard
                    icon={<AlertTriangle className="size-4" />}
                    label="SKU sắp hết hàng"
                    value={String(stockMetrics.low)}
                    note={stockMetrics.low > 0 ? "Dưới mức đặt lại" : "Trong mức an toàn"}
                    variant="tile"
                    tone="warning"
                    active={stockTab === "low"}
                    onClick={() => applyStockMetricFilter("low")}
                  />
                  <MetricCard
                    icon={<Ban className="size-4" />}
                    label="Hết hàng"
                    value={String(stockMetrics.out)}
                    note={stockMetrics.out > 0 ? "Đang ngừng bán" : "Không có SKU hết hàng"}
                    variant="tile"
                    tone={stockMetrics.out > 0 ? "danger" : "neutral"}
                    active={stockTab === "out"}
                    onClick={() => applyStockMetricFilter("out")}
                  />
                </section>

                {/* Toolbar */}
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative min-w-[230px] flex-1">
                    <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-slate-400" />
                    <Input
                      value={stockQuery}
                      onChange={(e) => setStockQuery(e.target.value)}
                      className="h-9 rounded-xs border-slate-200 bg-white pl-8.5 text-sm font-semibold text-slate-900 placeholder:text-slate-400 focus:border-[#1d1d1f] focus:ring-1 focus:ring-[#1d1d1f]"
                      placeholder="Tìm theo tên sản phẩm, SKU, màu hoặc size…"
                    />
                  </div>

                  {showWarehouseControl && (
                    <SelectBox
                      label="Kho"
                      value={whFilter}
                      onChange={setWhFilter}
                      className="w-36"
                      options={[
                        { value: "all", label: "Tất cả kho" },
                        ...warehouseOptions.map((w) => ({ value: w, label: `Kho ${w}` })),
                      ]}
                    />
                  )}

                  <SelectBox
                    label="Trạng thái"
                    value={stockTab}
                    onChange={(v) => setStockTab(v as StockFilter)}
                    className="w-44"
                    options={[
                      { value: "all", label: "Mọi trạng thái" },
                      { value: "safe", label: `Còn hàng (${stockMetrics.safe})` },
                      { value: "low", label: `Sắp hết (${stockMetrics.low})` },
                      { value: "out", label: `Hết hàng (${stockMetrics.out})` },
                    ]}
                  />

                  {categoryOptions.length > 0 && (
                    <SelectBox
                      label="Danh mục"
                      value={catFilter}
                      onChange={setCatFilter}
                      className="w-44"
                      options={[
                        { value: "all", label: "Mọi danh mục" },
                        ...categoryOptions.map((c) => ({ value: c, label: c })),
                      ]}
                    />
                  )}

                  <Popover>
                    <PopoverTrigger asChild>
                      <Button
                        variant="outline"
                        className={cn(
                          "h-9 gap-1.5 rounded-xs border-slate-200 bg-white px-3 text-sm font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer",
                          onlyReserved && "border-[#1d1d1f] bg-[#f2f2f5]",
                        )}
                      >
                        <SlidersHorizontal className="size-3.5 text-slate-500" />
                        <span>Lọc thêm</span>
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent align="start" className="w-56 p-3 rounded-xs shadow-xl text-sm">
                      <label className="flex cursor-pointer items-center gap-2.5 font-semibold text-slate-800">
                        <input
                          type="checkbox"
                          className="size-3.5 rounded-xs border-slate-300 text-[#1d1d1f]"
                          checked={onlyReserved}
                          onChange={(e) => setOnlyReserved(e.target.checked)}
                        />
                        <span>Chỉ SKU đang giữ chỗ</span>
                      </label>
                    </PopoverContent>
                  </Popover>

                  <div className="ml-auto flex flex-wrap items-center gap-2">
                    {stockViewMode === "sku" && (
                      <Popover>
                        <PopoverTrigger asChild>
                          <Button
                            variant="outline"
                            className="h-9 gap-1.5 rounded-xs border-slate-200 bg-white px-3 text-sm font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
                          >
                            <LayoutGrid className="size-3.5 text-slate-500" />
                            <span>Cột</span>
                          </Button>
                        </PopoverTrigger>
                        <PopoverContent align="end" className="w-52 p-2 rounded-xs shadow-xl text-sm">
                          {STOCK_COLS.filter((c) => showWarehouseControl || c.key !== "warehouse").map(
                            (c) => (
                              <label
                                key={c.key}
                                className="flex cursor-pointer items-center gap-2.5 rounded-xs px-2.5 py-1.5 font-semibold text-slate-800 hover:bg-slate-100"
                              >
                                <input
                                  type="checkbox"
                                  className="size-3.5 rounded-xs border-slate-300 text-[#1d1d1f]"
                                  checked={visibleCols.has(c.key)}
                                  onChange={() =>
                                    setVisibleCols((prev) => {
                                      const next = new Set(prev);
                                      if (next.has(c.key)) next.delete(c.key);
                                      else next.add(c.key);
                                      return next;
                                    })
                                  }
                                />
                                <span>{c.label}</span>
                              </label>
                            ),
                          )}
                        </PopoverContent>
                      </Popover>
                    )}

                    <SelectBox
                      label="Sắp xếp"
                      value={stockSort}
                      onChange={(v) => setStockSort(v as typeof stockSort)}
                      className="w-44"
                      options={[
                        { value: "available_asc", label: "Ưu tiên cần nhập" },
                        { value: "available_desc", label: "Tồn nhiều nhất" },
                        { value: "name", label: "Tên sản phẩm A→Z" },
                        ...(stockViewMode === "sku" ? [{ value: "sku", label: "Mã SKU" }] : []),
                      ]}
                    />

                    {/* View Mode Toggle: Theo sản phẩm | Danh sách SKU */}
                    <div className="inline-flex items-center rounded-xl border border-black/[0.08] bg-black/[0.04] p-0.5">
                      <button
                        type="button"
                        onClick={() => setStockViewMode("grouped")}
                        className={cn(
                          "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-semibold transition-all cursor-pointer",
                          stockViewMode === "grouped"
                            ? "bg-white text-[#1d1d1f] shadow-xs"
                            : "text-[#6e6e73] hover:text-[#1d1d1f]",
                        )}
                      >
                        <Layers className="size-3.5" />
                        Theo sản phẩm
                      </button>
                      <button
                        type="button"
                        onClick={() => setStockViewMode("sku")}
                        className={cn(
                          "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-semibold transition-all cursor-pointer",
                          stockViewMode === "sku"
                            ? "bg-white text-[#1d1d1f] shadow-xs"
                            : "text-[#6e6e73] hover:text-[#1d1d1f]",
                        )}
                      >
                        <List className="size-3.5" />
                        Danh sách SKU
                      </button>
                    </div>
                  </div>
                </div>

                {/* GROUPED PRODUCT VIEW */}
                {stockViewMode === "grouped" && (
                  <>
                    <section className="admin-table-frame overflow-hidden rounded-sm border border-slate-200/90 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
                      <div className="overflow-x-auto">
                        <table className="admin-data-table w-full min-w-[860px] table-fixed text-left text-sm">
                          <colgroup>
                            <col className="w-[4%]" />
                            <col className="w-[28%]" />
                            <col className="w-[14%]" />
                            <col className="w-[17%]" />
                            <col className="w-[9%]" />
                            <col className="w-[11%]" />
                            <col className="w-[9%]" />
                            <col className="w-[8%]" />
                          </colgroup>
                          <thead className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                            <tr>
                              <th className="py-2.5 pl-3 pr-1" />
                              <th className="px-3 py-2.5 font-medium text-slate-500">Sản phẩm</th>
                              <th className="px-3 py-2.5 font-medium text-slate-500">Phân loại</th>
                              <th className="px-3 py-2.5 font-medium text-slate-500">
                                Sức khỏe tồn kho
                              </th>
                              <th className="px-3 py-2.5 text-right font-medium text-slate-500">
                                Khả dụng
                              </th>
                              <th className="py-2.5 pl-3 pr-6 text-right font-medium text-slate-500">
                                Giá trị tồn
                              </th>
                              <th className="py-2.5 pl-4 pr-3 font-medium text-slate-500">
                                Trạng thái
                              </th>
                              <th className="py-2.5 pl-2 pr-4 text-right font-medium text-slate-500 whitespace-nowrap">
                                Thao tác
                              </th>
                            </tr>
                          </thead>
                          <tbody>
                            {loading && items.length === 0 ? (
                              <tr>
                                <td colSpan={8} className="py-14 text-center text-sm text-slate-500">
                                  <div className="flex flex-col items-center gap-2">
                                    <Loader2 className="size-5 animate-spin text-[#1d1d1f]" />
                                    <span className="font-medium text-slate-700">
                                      Đang tải số liệu tồn kho…
                                    </span>
                                  </div>
                                </td>
                              </tr>
                            ) : groupedProducts.length === 0 ? (
                              <tr>
                                <td
                                  colSpan={8}
                                  className="py-14 text-center text-sm font-medium text-slate-500"
                                >
                                  Không tìm thấy sản phẩm nào phù hợp với bộ lọc.
                                </td>
                              </tr>
                            ) : (
                              pagedGroups.map((group) => {
                                const imgUrl = resolveImageUrl(group.imageUrl);
                                const isExpanded = expandedProductIds.has(group.productId);
                                const subMeta = group.categoryName
                                  ? group.categoryName
                                  : `${group.skuCount} biến thể`;

                                const totalSkus = Math.max(1, group.skuCount);
                                const safePct = (group.safeCount / totalSkus) * 100;
                                const lowPct = (group.lowCount / totalSkus) * 100;
                                const outPct = (group.outCount / totalSkus) * 100;

                                const healthCaption =
                                  group.lowCount === 0 && group.outCount === 0
                                    ? `${group.skuCount}/${group.skuCount} đủ hàng`
                                    : [
                                        `${group.safeCount}/${group.skuCount} đủ hàng`,
                                        group.lowCount > 0 ? `${group.lowCount} cần nhập` : null,
                                        group.outCount > 0 ? `${group.outCount} hết` : null,
                                      ]
                                        .filter(Boolean)
                                        .join(" · ");

                                const statusPill: { tone: Tone; label: string } =
                                  group.outCount > 0
                                    ? { tone: "red", label: `${group.outCount} hết hàng` }
                                    : group.lowCount > 0
                                      ? { tone: "amber", label: `${group.lowCount} sắp hết` }
                                      : { tone: "green", label: "Ổn định" };

                                const variantByColorSize = new Map(
                                  group.rows.map((r) => [`${r.color_name}||${r.size_label}`, r]),
                                );

                                return (
                                  <Fragment key={group.productId}>
                                    <tr
                                      onClick={(e) => {
                                        if (
                                          (e.target as HTMLElement).closest(
                                            "button, a, [role='menuitem']",
                                          )
                                        )
                                          return;
                                        toggleExpandProduct(group.productId);
                                      }}
                                      className={cn(
                                        "cursor-pointer border-b border-slate-100 transition-colors hover:bg-slate-50/70",
                                        isExpanded &&
                                          "border-l-2 border-l-[#1d1d1f] bg-slate-50/70",
                                      )}
                                    >
                                      {/* Chevron */}
                                      <td className="py-3 pl-3 pr-1 align-middle text-center">
                                        <button
                                          type="button"
                                          aria-label={
                                            isExpanded
                                              ? `Thu gọn ${group.productName}`
                                              : `Mở ma trận ${group.productName}`
                                          }
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            toggleExpandProduct(group.productId);
                                          }}
                                          className="inline-flex size-7 items-center justify-center rounded-xs text-slate-400 hover:bg-slate-200/60 hover:text-slate-800 cursor-pointer transition-colors"
                                        >
                                          <ChevronRight
                                            className={cn(
                                              "size-4 transition-transform duration-150",
                                              isExpanded && "rotate-90 text-slate-800",
                                            )}
                                          />
                                        </button>
                                      </td>

                                      {/* Sản phẩm */}
                                      <td className="px-3 py-3 align-middle">
                                        <div className="flex items-center gap-3 min-w-0">
                                          <div className="relative size-11 shrink-0 overflow-hidden rounded-sm border border-slate-200/80 bg-slate-100">
                                            {imgUrl ? (
                                              <img
                                                src={imgUrl}
                                                alt={group.productName}
                                                className="size-full object-cover"
                                              />
                                            ) : (
                                              <div className="flex size-full items-center justify-center text-slate-400">
                                                <Package className="size-4 stroke-[1.5]" />
                                              </div>
                                            )}
                                          </div>
                                          <div className="min-w-0 flex-1">
                                            <p
                                              className="truncate text-sm font-semibold text-slate-900"
                                              title={group.productName}
                                            >
                                              {group.productName}
                                            </p>
                                            <p className="mt-0.5 truncate text-sm text-slate-500">
                                              {subMeta}
                                            </p>
                                          </div>
                                        </div>
                                      </td>

                                      {/* Phân loại */}
                                      <td className="px-3 py-3 align-middle">
                                        <p className="truncate text-sm font-medium text-slate-800">
                                          {group.colors.length} màu · {group.sizeRangeLabel}
                                        </p>
                                        <p className="mt-0.5 text-sm text-slate-500 tabular-nums">
                                          {group.skuCount} SKU
                                        </p>
                                      </td>

                                      {/* Sức khỏe tồn kho */}
                                      <td className="px-3 py-3 align-middle">
                                        <div className="space-y-1.5">
                                          <div className="flex h-2 w-full gap-0.5 overflow-hidden rounded-full bg-slate-100">
                                            {safePct > 0 && (
                                              <div
                                                className="bg-emerald-500 rounded-l-full last:rounded-r-full"
                                                style={{ width: `${safePct}%` }}
                                              />
                                            )}
                                            {lowPct > 0 && (
                                              <div
                                                className="bg-amber-400 first:rounded-l-full last:rounded-r-full"
                                                style={{ width: `${lowPct}%` }}
                                              />
                                            )}
                                            {outPct > 0 && (
                                              <div
                                                className="bg-rose-500 first:rounded-l-full rounded-r-full"
                                                style={{ width: `${outPct}%` }}
                                              />
                                            )}
                                          </div>
                                          <p className="truncate text-sm text-slate-600 tabular-nums">
                                            {healthCaption}
                                          </p>
                                        </div>
                                      </td>

                                      {/* Khả dụng */}
                                      <td className="px-3 py-3 text-right align-middle tabular-nums">
                                        <p className="text-base font-semibold text-slate-950">
                                          {group.totalAvailable.toLocaleString("vi-VN")}
                                        </p>
                                        {group.totalReserved > 0 && (
                                          <p className="mt-0.5 text-sm font-medium text-amber-700">
                                            +{group.totalReserved.toLocaleString("vi-VN")} giữ chỗ
                                          </p>
                                        )}
                                      </td>

                                      {/* Giá trị tồn */}
                                      <td className="py-3 pl-3 pr-6 text-right align-middle tabular-nums text-sm font-medium text-slate-700">
                                        {group.totalStockValueVnd > 0
                                          ? fmtVND(group.totalStockValueVnd)
                                          : "—"}
                                      </td>

                                      {/* Trạng thái */}
                                      <td className="py-3 pl-4 pr-3 align-middle">
                                        <DotPill tone={statusPill.tone}>{statusPill.label}</DotPill>
                                      </td>

                                      {/* Thao tác */}
                                      <td
                                        className="py-3 pl-2 pr-4 text-right align-middle"
                                        onClick={(e) => e.stopPropagation()}
                                      >
                                        <Popover
                                          open={groupMenuId === group.productId}
                                          onOpenChange={(o) =>
                                            setGroupMenuId(o ? group.productId : null)
                                          }
                                        >
                                          <PopoverTrigger asChild>
                                            <Button
                                              variant="ghost"
                                              size="icon"
                                              className="size-8 rounded-xs text-slate-500 hover:text-slate-900 cursor-pointer"
                                              aria-label={`Thao tác ${group.productName}`}
                                            >
                                              <MoreHorizontal className="size-4" />
                                            </Button>
                                          </PopoverTrigger>
                                          <PopoverContent
                                            align="end"
                                            className="w-52 p-1 rounded-xs shadow-xl"
                                          >
                                            <MenuItem
                                              icon={<History className="size-3.5" />}
                                              label="Xem ma trận & thẻ kho"
                                              onClick={() => {
                                                setGroupMenuId(null);
                                                setDrawerProductId(group.productId);
                                              }}
                                            />
                                            {canReceive && (
                                              <MenuItem
                                                icon={<PackagePlus className="size-3.5" />}
                                                label="Nhập kho mẫu này"
                                                onClick={() => {
                                                  setGroupMenuId(null);
                                                  createSlipForRows(group.rows, "receipt");
                                                }}
                                              />
                                            )}
                                            {canIssue && (
                                              <MenuItem
                                                icon={<PackageMinus className="size-3.5" />}
                                                label="Xuất kho mẫu này"
                                                onClick={() => {
                                                  setGroupMenuId(null);
                                                  createSlipForRows(group.rows, "issue");
                                                }}
                                              />
                                            )}
                                            {canAdjustRequest && (
                                              <MenuItem
                                                icon={<ArrowRightLeft className="size-3.5" />}
                                                label="Kiểm kê mẫu này"
                                                onClick={() => {
                                                  setGroupMenuId(null);
                                                  void openCreateForm({
                                                    docType: "adjustment",
                                                    productId: group.productId,
                                                    productName: group.productName,
                                                    reason: `Kiểm kê · ${group.productName}`,
                                                  });
                                                }}
                                              />
                                            )}
                                          </PopoverContent>
                                        </Popover>
                                      </td>
                                    </tr>

                                    {/* Expanded Inline Matrix Sub-Row (2-Column Balanced Split) */}
                                    {isExpanded && (
                                      <tr className="border-b border-slate-200 border-l-2 border-l-[#1d1d1f] bg-slate-50/70 hover:bg-slate-50/70">
                                        <td colSpan={8} className="px-5 py-4 pl-13">
                                          <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_272px]">
                                            {/* Left: Compact Color × Size Matrix */}
                                            <div className="overflow-hidden rounded-sm border border-slate-200/90 bg-white">
                                              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50/60 px-4 py-2.5">
                                                <span className="text-sm font-medium text-slate-700">
                                                  Ma trận tồn khả dụng theo Màu × Size
                                                </span>
                                                <div className="flex items-center gap-3 text-xs text-slate-500">
                                                  <span className="inline-flex items-center gap-1">
                                                    <span className="size-2 rounded-full bg-emerald-500" />
                                                    Đủ hàng
                                                  </span>
                                                  <span className="inline-flex items-center gap-1">
                                                    <span className="size-2 rounded-full bg-amber-400" />
                                                    Cần nhập
                                                  </span>
                                                  <span className="inline-flex items-center gap-1">
                                                    <span className="size-2 rounded-full bg-rose-500" />
                                                    Hết hàng
                                                  </span>
                                                </div>
                                              </div>

                                              <div className="overflow-x-auto">
                                                <table className="w-full text-left text-sm">
                                                  <thead className="border-b border-slate-200 bg-slate-50/40 text-slate-500">
                                                    <tr>
                                                      <th className="min-w-[140px] px-4 py-2.5 font-medium">
                                                        Màu sắc
                                                      </th>
                                                      {group.sizes.map((sz) => (
                                                        <th
                                                          key={sz}
                                                          className="w-24 px-2 py-2.5 text-center font-medium tabular-nums"
                                                        >
                                                          Size {sz}
                                                        </th>
                                                      ))}
                                                      <th className="w-20 px-4 py-2.5 text-right font-medium tabular-nums">
                                                        Tổng
                                                      </th>
                                                    </tr>
                                                  </thead>
                                                  <tbody className="divide-y divide-slate-100">
                                                    {group.colors.map((cg) => {
                                                      const rowSum = cg.variants.reduce(
                                                        (s, v) => s + v.available,
                                                        0,
                                                      );
                                                      return (
                                                        <tr key={cg.colorName}>
                                                          <td className="px-4 py-2.5 font-medium text-slate-800">
                                                            <div className="flex items-center gap-2">
                                                              {cg.colorHex && (
                                                                <span
                                                                  className="size-2.5 shrink-0 rounded-full border border-slate-300"
                                                                  style={{
                                                                    backgroundColor: cg.colorHex,
                                                                  }}
                                                                />
                                                              )}
                                                              <span>{cg.colorName}</span>
                                                            </div>
                                                          </td>
                                                          {group.sizes.map((sz) => {
                                                            const cell = variantByColorSize.get(
                                                              `${cg.colorName}||${sz}`,
                                                            );
                                                            if (!cell) {
                                                              return (
                                                                <td
                                                                  key={sz}
                                                                  className="px-2 py-2.5 text-center text-slate-300"
                                                                >
                                                                  —
                                                                </td>
                                                              );
                                                            }
                                                            const out = isOut(cell);
                                                            const low = isLow(cell);
                                                            return (
                                                              <td
                                                                key={sz}
                                                                title={`SKU ${cell.sku} · Thực tế ${cell.on_hand} · Giữ chỗ ${cell.reserved} · Mức đặt lại ${cell.reorder_point}`}
                                                                className="px-2 py-2 text-center tabular-nums"
                                                              >
                                                                <span
                                                                  className={cn(
                                                                    "inline-flex min-w-8 items-center justify-center rounded-xs px-2 py-0.5 text-sm font-semibold tabular-nums",
                                                                    out
                                                                      ? "bg-rose-50 text-rose-700 ring-1 ring-rose-200/80"
                                                                      : low
                                                                        ? "bg-amber-50 text-amber-800 ring-1 ring-amber-200/80"
                                                                        : "text-slate-900",
                                                                  )}
                                                                >
                                                                  {cell.available}
                                                                </span>
                                                              </td>
                                                            );
                                                          })}
                                                          <td className="px-4 py-2.5 text-right tabular-nums font-semibold text-slate-900">
                                                            {rowSum}
                                                          </td>
                                                        </tr>
                                                      );
                                                    })}
                                                  </tbody>
                                                  <tfoot className="border-t border-slate-200 bg-slate-50/50 text-sm">
                                                    <tr>
                                                      <td className="px-4 py-2.5 font-medium text-slate-500">
                                                        Tổng theo size
                                                      </td>
                                                      {group.sizes.map((sz) => {
                                                        const colSum = group.rows
                                                          .filter((r) => r.size_label === sz)
                                                          .reduce((s, r) => s + r.available, 0);
                                                        return (
                                                          <td
                                                            key={sz}
                                                            className="px-2 py-2.5 text-center font-semibold text-slate-700 tabular-nums"
                                                          >
                                                            {colSum}
                                                          </td>
                                                        );
                                                      })}
                                                      <td className="px-4 py-2.5 text-right font-bold text-slate-950 tabular-nums">
                                                        {group.totalAvailable}
                                                      </td>
                                                    </tr>
                                                  </tfoot>
                                                </table>
                                              </div>
                                            </div>

                                            {/* Right: Quick-Insight & Actions Card */}
                                            <div className="glass-surface rounded-2xl p-4 space-y-3">
                                              <p className="text-sm font-semibold text-slate-900">
                                                Tóm tắt & thao tác
                                              </p>
                                              <div className="space-y-2 border-y border-slate-100 py-2.5 text-sm">
                                                <div className="flex items-center justify-between">
                                                  <span className="text-slate-500">Tồn thực tế</span>
                                                  <span className="font-semibold text-slate-900 tabular-nums">
                                                    {group.totalOnHand.toLocaleString("vi-VN")} cái
                                                  </span>
                                                </div>
                                                <div className="flex items-center justify-between">
                                                  <span className="text-slate-500">Khả dụng</span>
                                                  <span className="font-semibold text-emerald-700 tabular-nums">
                                                    {group.totalAvailable.toLocaleString("vi-VN")}{" "}
                                                    cái
                                                  </span>
                                                </div>
                                                <div className="flex items-center justify-between">
                                                  <span className="text-slate-500">Đang giữ chỗ</span>
                                                  <span
                                                    className={cn(
                                                      "font-semibold tabular-nums",
                                                      group.totalReserved > 0
                                                        ? "text-amber-700"
                                                        : "text-slate-500",
                                                    )}
                                                  >
                                                    {group.totalReserved.toLocaleString("vi-VN")}{" "}
                                                    cái
                                                  </span>
                                                </div>
                                                <div className="flex items-center justify-between">
                                                  <span className="text-slate-500">Giá trị tồn</span>
                                                  <span className="font-semibold text-slate-900 tabular-nums">
                                                    {group.totalStockValueVnd > 0
                                                      ? fmtVND(group.totalStockValueVnd)
                                                      : "—"}
                                                  </span>
                                                </div>
                                              </div>

                                              <div className="space-y-2 pt-0.5">
                                                {canReceive && (
                                                  <Button
                                                    size="sm"
                                                    onClick={() =>
                                                      createSlipForRows(group.rows, "receipt")
                                                    }
                                                    className="h-9 w-full gap-1.5 rounded-xs bg-[#1d1d1f] text-sm font-semibold text-white hover:bg-[#323236] cursor-pointer"
                                                  >
                                                    <PackagePlus className="size-3.5" />
                                                    Lập phiếu nhập mẫu này
                                                  </Button>
                                                )}
                                                <Button
                                                  size="sm"
                                                  variant="outline"
                                                  onClick={() =>
                                                    setDrawerProductId(group.productId)
                                                  }
                                                  className="h-9 w-full gap-1.5 rounded-xs border-slate-200 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                                                >
                                                  <History className="size-3.5 text-slate-500" />
                                                  Xem thẻ kho & sửa mức đặt lại
                                                </Button>
                                              </div>
                                            </div>
                                          </div>
                                        </td>
                                      </tr>
                                    )}
                                  </Fragment>
                                );
                              })
                            )}
                          </tbody>
                        </table>
                      </div>
                    </section>
                    <AdminPagination
                      count={groupedProducts.length}
                      page={stockPage}
                      pageSize={stockPageSize}
                      noun="mẫu sản phẩm"
                      onPageChange={setStockPage}
                      onPageSizeChange={(size) => {
                        setStockPageSize(size);
                        setStockPage(1);
                      }}
                    />
                  </>
                )}

                {/* FLAT SKU VIEW */}
                {stockViewMode === "sku" && (
                  <>
                    {stockSelected.size > 0 && (
                      <div className="flex flex-wrap items-center gap-2.5 rounded-xs border border-slate-200 bg-[#f2f2f5]/40 px-3.5 py-2 text-sm">
                        <span className="font-semibold text-slate-950">
                          Đã chọn {stockSelected.size} SKU
                        </span>
                        {canReceive && (
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-8 gap-1 rounded-xs bg-white px-3 text-sm font-semibold text-slate-800 hover:bg-slate-50"
                            onClick={() =>
                              createSlipForRows(
                                filteredStock.filter((r) => stockSelected.has(r.variant_id)),
                                "receipt",
                              )
                            }
                          >
                            <PackagePlus className="size-3.5 text-slate-600" />
                            <span>Lập phiếu nhập</span>
                          </Button>
                        )}
                        {canIssue && (
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-8 gap-1 rounded-xs bg-white px-3 text-sm font-semibold text-slate-800 hover:bg-slate-50"
                            onClick={() =>
                              createSlipForRows(
                                filteredStock.filter((r) => stockSelected.has(r.variant_id)),
                                "issue",
                              )
                            }
                          >
                            <PackageMinus className="size-3.5 text-slate-600" />
                            <span>Lập phiếu xuất</span>
                          </Button>
                        )}
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-8 px-2.5 text-sm font-semibold text-slate-600 hover:text-slate-900 rounded-xs"
                          onClick={() => setStockSelected(new Set())}
                        >
                          Bỏ chọn
                        </Button>
                      </div>
                    )}

                    <section className="admin-table-frame overflow-hidden rounded-xs border border-slate-200 bg-white">
                      <div className="overflow-x-auto">
                        <table className="admin-data-table w-full min-w-[960px] text-left text-sm">
                          <thead className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                            <tr>
                              <th className="w-12 px-3 py-2.5">
                                <input
                                  type="checkbox"
                                  aria-label="Chọn tất cả"
                                  className="size-3.5 rounded-xs border-slate-300 text-[#1d1d1f]"
                                  checked={allStockPageSelected}
                                  ref={(el) => {
                                    if (el)
                                      el.indeterminate =
                                        someStockPageSelected && !allStockPageSelected;
                                  }}
                                  onChange={toggleStockPage}
                                />
                              </th>
                              <th className="px-3 py-2.5 font-semibold text-slate-700">SKU</th>
                              {visibleCols.has("product") && (
                                <th className="px-3 py-2.5 font-semibold text-slate-700">
                                  Sản phẩm
                                </th>
                              )}
                              {visibleCols.has("variant") && (
                                <th className="px-3 py-2.5 font-semibold text-slate-700">
                                  Phân loại
                                </th>
                              )}
                              {showWarehouseControl && visibleCols.has("warehouse") && (
                                <th className="px-3 py-2.5 font-semibold text-slate-700">Kho</th>
                              )}
                              {visibleCols.has("available") && (
                                <th className="px-3 py-2.5 text-center font-semibold text-slate-700">
                                  Khả dụng
                                </th>
                              )}
                              {visibleCols.has("reserved") && (
                                <th className="px-3 py-2.5 text-center font-semibold text-slate-700">
                                  Giữ chỗ
                                </th>
                              )}
                              {visibleCols.has("incoming") && (
                                <th className="px-3 py-2.5 text-center font-semibold text-slate-700">
                                  Thực tế
                                </th>
                              )}
                              {visibleCols.has("reorder") && (
                                <th className="px-3 py-2.5 text-center font-semibold text-slate-700">
                                  Mức đặt lại
                                </th>
                              )}
                              {visibleCols.has("status") && (
                                <th className="px-3 py-2.5 font-semibold text-slate-700">
                                  Trạng thái
                                </th>
                              )}
                              <th className="w-20 px-3 py-2.5 text-center font-semibold text-slate-700">
                                Thao tác
                              </th>
                            </tr>
                          </thead>
                          <tbody>
                            {loading && items.length === 0 ? (
                              <tr>
                                <td colSpan={11} className="py-14 text-center text-sm text-slate-500">
                                  <div className="flex flex-col items-center gap-2">
                                    <Loader2 className="size-5 animate-spin text-[#1d1d1f]" />
                                    <span className="font-semibold text-slate-700">
                                      Đang tải số liệu tồn kho…
                                    </span>
                                  </div>
                                </td>
                              </tr>
                            ) : filteredStock.length === 0 ? (
                              <tr>
                                <td
                                  colSpan={11}
                                  className="py-14 text-center text-sm font-medium text-slate-500"
                                >
                                  Không tìm thấy SKU nào phù hợp với bộ lọc.
                                </td>
                              </tr>
                            ) : (
                              pagedStock.map((row) => {
                                const imgUrl = resolveImageUrl(row.image_url);
                                const st = stockStatus(row);
                                const checked = stockSelected.has(row.variant_id);
                                return (
                                  <tr
                                    key={row.variant_id}
                                    onClick={(event) => {
                                      if (
                                        (event.target as HTMLElement).closest(
                                          "button, input, a, [role='menuitem']",
                                        )
                                      )
                                        return;
                                      setDrawerProductId(row.product_id);
                                    }}
                                    className={cn(
                                      "cursor-pointer border-b border-slate-100 transition-colors last:border-b-0 hover:bg-slate-50/80",
                                      checked && "bg-[#f2f2f5]/30",
                                    )}
                                  >
                                    <td className="px-3 py-2">
                                      <input
                                        type="checkbox"
                                        aria-label={`Chọn ${row.sku}`}
                                        className="size-3.5 rounded-xs border-slate-300 text-[#1d1d1f]"
                                        checked={checked}
                                        onChange={() => toggleSet(setStockSelected, row.variant_id)}
                                      />
                                    </td>
                                    <td className="px-3 py-2">
                                      <div className="flex items-center gap-2.5">
                                        <div className="relative size-9 shrink-0 overflow-hidden rounded-xs border border-slate-200 bg-slate-100">
                                          {imgUrl ? (
                                            <img
                                              src={imgUrl}
                                              alt={row.product_name}
                                              className="size-full object-cover"
                                            />
                                          ) : (
                                            <div className="flex size-full items-center justify-center text-slate-400">
                                              <Package className="size-3.5 stroke-[1.5]" />
                                            </div>
                                          )}
                                        </div>
                                        <span className="max-w-[140px] break-all tabular-nums text-sm font-semibold leading-tight text-slate-950">
                                          {row.sku}
                                        </span>
                                      </div>
                                    </td>
                                    {visibleCols.has("product") && (
                                      <td className="px-3 py-2">
                                        <p className="max-w-[200px] truncate text-sm font-semibold text-slate-950">
                                          {row.product_name}
                                        </p>
                                        {row.category_name && (
                                          <p className="text-xs font-medium text-slate-500 mt-0.5">
                                            {row.category_name}
                                          </p>
                                        )}
                                      </td>
                                    )}
                                    {visibleCols.has("variant") && (
                                      <td className="px-3 py-2 text-sm font-semibold text-slate-800">
                                        <span className="inline-flex items-center gap-1.5">
                                          {row.color_hex && (
                                            <span
                                              className="size-2.5 rounded-full border border-slate-300"
                                              style={{ backgroundColor: row.color_hex }}
                                            />
                                          )}
                                          {row.size_label} / {row.color_name}
                                        </span>
                                      </td>
                                    )}
                                    {showWarehouseControl && visibleCols.has("warehouse") && (
                                      <td className="px-3 py-2 text-sm font-semibold text-slate-700">
                                        {row.warehouse_code ?? warehouseLabel}
                                      </td>
                                    )}
                                    {visibleCols.has("available") && (
                                      <td className="px-3 py-2 text-center tabular-nums font-semibold text-slate-950 text-sm">
                                        {row.available}
                                      </td>
                                    )}
                                    {visibleCols.has("reserved") && (
                                      <td className="px-3 py-2 text-center tabular-nums text-sm font-semibold text-slate-700">
                                        {row.reserved ?? 0}
                                      </td>
                                    )}
                                    {visibleCols.has("incoming") && (
                                      <td className="px-3 py-2 text-center tabular-nums text-sm font-semibold text-slate-700">
                                        {row.on_hand}
                                      </td>
                                    )}
                                    {visibleCols.has("reorder") && (
                                      <td className="px-3 py-2 text-center tabular-nums text-sm font-semibold text-slate-700">
                                        {row.reorder_point}
                                      </td>
                                    )}
                                    {visibleCols.has("status") && (
                                      <td className="px-3 py-2">
                                        <DotPill tone={st.tone}>{st.label}</DotPill>
                                      </td>
                                    )}
                                    <td className="px-3 py-2 text-center">
                                      <Popover
                                        open={rowMenu === row.variant_id}
                                        onOpenChange={(o) => setRowMenu(o ? row.variant_id : null)}
                                      >
                                        <PopoverTrigger asChild>
                                          <Button
                                            variant="ghost"
                                            size="icon"
                                            className="size-7 rounded-xs text-slate-500 hover:text-slate-800"
                                            aria-label={`Thao tác với ${row.sku}`}
                                          >
                                            <MoreHorizontal className="size-3.5" />
                                          </Button>
                                        </PopoverTrigger>
                                        <PopoverContent
                                          align="end"
                                          className="w-48 p-1 rounded-xs shadow-xl"
                                        >
                                          <MenuItem
                                            icon={<Eye className="size-3.5" />}
                                            label="Xem ma trận & thẻ kho"
                                            onClick={() => {
                                              setRowMenu(null);
                                              setDrawerProductId(row.product_id);
                                            }}
                                          />
                                          {canReceive && (
                                            <MenuItem
                                              icon={<PackagePlus className="size-3.5" />}
                                              label="Lập phiếu nhập"
                                              onClick={() => {
                                                setRowMenu(null);
                                                createSlipForRows([row], "receipt");
                                              }}
                                            />
                                          )}
                                          {canIssue && (
                                            <MenuItem
                                              icon={<PackageMinus className="size-3.5" />}
                                              label="Lập phiếu xuất"
                                              onClick={() => {
                                                setRowMenu(null);
                                                createSlipForRows([row], "issue");
                                              }}
                                            />
                                          )}
                                          <MenuItem
                                            icon={<Copy className="size-3.5" />}
                                            label="Sao chép SKU"
                                            onClick={() => {
                                              setRowMenu(null);
                                              copyText("mã SKU", row.sku);
                                            }}
                                          />
                                        </PopoverContent>
                                      </Popover>
                                    </td>
                                  </tr>
                                );
                              })
                            )}
                          </tbody>
                        </table>
                      </div>
                    </section>
                    <AdminPagination
                      count={filteredStock.length}
                      page={stockPage}
                      pageSize={stockPageSize}
                      noun="SKU tồn kho"
                      onPageChange={setStockPage}
                      onPageSizeChange={(size) => {
                        setStockPageSize(size);
                        setStockPage(1);
                      }}
                    />
                  </>
                )}
              </>
            )}

            {/* ── VIEW 2: PHIẾU KHO ───────────────────────────────────────────────── */}
            {view === "docs" && (
              <>
                {/* 4 interactive MetricCard tiles matching Tồn kho */}
                <section
                  aria-label="Lọc nhanh phiếu kho"
                  className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"
                >
                  <MetricCard
                    icon={<FileText className="size-4" />}
                    label="Tổng phiếu kho"
                    value={String(docStatusCounts.all)}
                    note={`${docStatusCounts.receipt} nhập · ${docStatusCounts.issue} xuất · ${docStatusCounts.adjustment} kiểm kê`}
                    extra={`Kho ${warehouseLabel}`}
                    variant="tile"
                    tone="brand"
                    active={docTab === "all" && !postedTodayOnly}
                    onClick={() => applyDocMetricFilter("all")}
                  />
                  <MetricCard
                    icon={<Clock className="size-4" />}
                    label="Chờ duyệt"
                    value={String(docStatusCounts.submitted)}
                    note={
                      docStatusCounts.submitted > 0
                        ? "Đang chờ xác nhận"
                        : `${docStatusCounts.draft} phiếu nháp`
                    }
                    variant="tile"
                    tone={docStatusCounts.submitted > 0 ? "warning" : "neutral"}
                    active={docTab === "submitted"}
                    onClick={() => applyDocMetricFilter("submitted")}
                  />
                  <MetricCard
                    icon={<Package className="size-4" />}
                    label="Chờ ghi sổ"
                    value={String(docStatusCounts.approved)}
                    note={
                      docStatusCounts.approved > 0
                        ? "Đã duyệt, chưa cập nhật kho"
                        : "Không có phiếu tồn đọng"
                    }
                    variant="tile"
                    tone={docStatusCounts.approved > 0 ? "brand" : "neutral"}
                    active={docTab === "approved"}
                    onClick={() => applyDocMetricFilter("approved")}
                  />
                  <MetricCard
                    icon={<CheckCircle2 className="size-4" />}
                    label="Ghi sổ hôm nay"
                    value={String(docStatusCounts.postedToday)}
                    note={`${docStatusCounts.posted} phiếu đã ghi sổ`}
                    variant="tile"
                    tone={docStatusCounts.postedToday > 0 ? "success" : "neutral"}
                    active={docTab === "posted" && postedTodayOnly}
                    onClick={() => applyDocMetricFilter("posted", true)}
                  />
                </section>

                {/* Single clean filter toolbar */}
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative min-w-[240px] flex-1">
                    <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-slate-400" />
                    <Input
                      value={docQuery}
                      onChange={(e) => setDocQuery(e.target.value)}
                      className="h-9 rounded-xs border-slate-200 bg-white pl-8.5 text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:border-[#1d1d1f] focus:ring-1 focus:ring-[#1d1d1f]"
                      placeholder="Tìm số phiếu, lý do hoặc người lập…"
                    />
                  </div>
                  <SelectBox
                    label="Loại phiếu"
                    value={docTypeFilter}
                    onChange={(v) => setDocTypeFilter(v as "all" | DocType)}
                    className="w-40"
                    options={[
                      { value: "all", label: "Mọi loại phiếu" },
                      { value: "receipt", label: `Nhập kho (${docStatusCounts.receipt})` },
                      { value: "issue", label: `Xuất kho (${docStatusCounts.issue})` },
                      { value: "adjustment", label: `Kiểm kê (${docStatusCounts.adjustment})` },
                    ]}
                  />
                  <SelectBox
                    label="Trạng thái"
                    value={docTab}
                    onChange={(v) => {
                      setPostedTodayOnly(false);
                      setDocTab(v as DocStatusTab);
                    }}
                    className="w-44"
                    options={[
                      { value: "all", label: `Mọi trạng thái (${docStatusCounts.all})` },
                      { value: "draft", label: `Nháp (${docStatusCounts.draft})` },
                      { value: "submitted", label: `Chờ duyệt (${docStatusCounts.submitted})` },
                      { value: "approved", label: `Chờ ghi sổ (${docStatusCounts.approved})` },
                      { value: "posted", label: `Đã ghi sổ (${docStatusCounts.posted})` },
                      { value: "void", label: `Đã hủy (${docStatusCounts.void})` },
                    ]}
                  />
                  {showWarehouseControl && (
                    <SelectBox
                      label="Kho"
                      value={docWhFilter}
                      onChange={setDocWhFilter}
                      className="w-36"
                      options={[
                        { value: "all", label: "Tất cả kho" },
                        ...warehouseOptions.map((w) => ({ value: w, label: `Kho ${w}` })),
                      ]}
                    />
                  )}
                  <Popover>
                    <PopoverTrigger asChild>
                      <Button
                        variant="outline"
                        className={cn(
                          "h-9 gap-1.5 rounded-xs border-slate-200 bg-white px-3.5 text-sm font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer",
                          (dateFrom || dateTo || postedTodayOnly) &&
                            "border-[#1d1d1f] bg-[#f2f2f5]",
                        )}
                      >
                        <Calendar className="size-3.5 text-slate-500" />
                        <span>
                          {postedTodayOnly
                            ? "Ghi sổ hôm nay"
                            : dateFrom || dateTo
                              ? `${dateFrom ? new Date(dateFrom).toLocaleDateString("vi-VN") : "…"} – ${dateTo ? new Date(dateTo).toLocaleDateString("vi-VN") : "…"}`
                              : "Khoảng ngày"}
                        </span>
                        <ChevronDown className="size-3.5 text-slate-400" />
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent
                      align="end"
                      className="w-64 space-y-2.5 p-3 rounded-xs shadow-xl text-sm"
                    >
                      <label className="block font-semibold text-slate-700">
                        <span>Từ ngày</span>
                        <Input
                          type="date"
                          className="mt-1 h-8.5 rounded-xs text-sm font-medium text-slate-900"
                          value={dateFrom}
                          onChange={(e) => {
                            setPostedTodayOnly(false);
                            setDateFrom(e.target.value);
                          }}
                        />
                      </label>
                      <label className="block font-semibold text-slate-700">
                        <span>Đến ngày</span>
                        <Input
                          type="date"
                          className="mt-1 h-8.5 rounded-xs text-sm font-medium text-slate-900"
                          value={dateTo}
                          onChange={(e) => {
                            setPostedTodayOnly(false);
                            setDateTo(e.target.value);
                          }}
                        />
                      </label>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-8 text-sm font-medium rounded-xs w-full text-slate-500 hover:text-slate-800 cursor-pointer"
                        onClick={() => {
                          setDateFrom("");
                          setDateTo("");
                          setPostedTodayOnly(false);
                        }}
                      >
                        Xóa khoảng ngày
                      </Button>
                    </PopoverContent>
                  </Popover>
                </div>

                {docSelected.size > 0 && (
                  <div className="flex flex-wrap items-center gap-2.5 rounded-xs border border-slate-200 bg-[#f2f2f5]/40 px-3.5 py-2 text-sm">
                    <span className="font-semibold text-slate-950">Đã chọn {docSelected.size}</span>
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-8 gap-1 rounded-xs bg-white px-3 text-sm font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
                      onClick={exportDocs}
                    >
                      <Download className="size-3.5 text-slate-600" />
                      <span>Xuất CSV</span>
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-8 px-2.5 text-sm font-semibold text-slate-600 hover:text-slate-900 rounded-xs cursor-pointer"
                      onClick={() => setDocSelected(new Set())}
                    >
                      Bỏ chọn
                    </Button>
                  </div>
                )}

                <section className="admin-table-frame overflow-hidden rounded-sm border border-slate-200/90 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
                  <div className="overflow-x-auto">
                    <table className="admin-data-table w-full min-w-[820px] table-fixed text-left text-sm">
                      <colgroup>
                        <col className="w-[4%]" />
                        <col className="w-[30%]" />
                        <col className="w-[15%]" />
                        <col className="w-[9%]" />
                        <col className="w-[13%]" />
                        <col className="w-[12%]" />
                        <col className="w-[9%]" />
                        <col className="w-[8%]" />
                      </colgroup>
                      <thead className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                        <tr>
                          <th className="py-2.5 pl-4 pr-1">
                            <input
                              type="checkbox"
                              aria-label="Chọn tất cả"
                              className="size-3.5 rounded-xs border-slate-300 text-[#1d1d1f]"
                              checked={allDocPageSelected}
                              ref={(el) => {
                                if (el)
                                  el.indeterminate = someDocPageSelected && !allDocPageSelected;
                              }}
                              onChange={toggleDocPage}
                            />
                          </th>
                          <th className="px-3 py-2.5 font-medium text-slate-500">Chứng từ</th>
                          <th className="px-3 py-2.5 font-medium text-slate-500">
                            Người thực hiện
                          </th>
                          <th className="px-3 py-2.5 text-right font-medium text-slate-500">
                            Số lượng
                          </th>
                          <th className="py-2.5 pl-3 pr-6 text-right font-medium text-slate-500">
                            Giá trị
                          </th>
                          <th className="py-2.5 pl-4 pr-3 font-medium text-slate-500">Trạng thái</th>
                          <th className="px-3 py-2.5 font-medium text-slate-500">Thời gian</th>
                          <th className="py-2.5 pl-2 pr-4 text-right font-medium text-slate-500 whitespace-nowrap">
                            Thao tác
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {loading && docs.length === 0 ? (
                          <tr>
                            <td colSpan={8} className="py-14 text-center text-sm text-slate-500">
                              <div className="flex flex-col items-center gap-2">
                                <Loader2 className="size-5 animate-spin text-[#1d1d1f]" />
                                <span className="font-medium text-slate-700">
                                  Đang tải danh sách phiếu kho…
                                </span>
                              </div>
                            </td>
                          </tr>
                        ) : filteredDocs.length === 0 ? (
                          <tr>
                            <td
                              colSpan={8}
                              className="py-14 text-center text-sm font-medium text-slate-500"
                            >
                              Chưa có phiếu kho nào phù hợp.
                            </td>
                          </tr>
                        ) : (
                          pagedDocs.map((doc) => {
                            const checked = docSelected.has(doc.id);
                            const isReceipt = doc.type === "receipt";
                            const isIssue = doc.type === "issue";
                            const DocIcon = isReceipt
                              ? PackagePlus
                              : isIssue
                                ? PackageMinus
                                : ArrowRightLeft;
                            const statusTone: Tone =
                              doc.status === "posted"
                                ? "green"
                                : doc.status === "submitted" || doc.status === "approved"
                                  ? "amber"
                                  : doc.status === "void"
                                    ? "red"
                                    : "grey";
                            const statusDisplayLabel =
                              doc.status === "approved"
                                ? "Chờ ghi sổ"
                                : (STATUS_LABEL[doc.status] ?? doc.status);
                            const dp = fmtDateParts(doc.created_at);
                            const totalQtyNum = Number(doc.total_qty) || 0;

                            return (
                              <tr
                                key={doc.id}
                                onClick={() => openDocDetail(doc.id, doc.code)}
                                className={cn(
                                  "cursor-pointer border-b border-slate-100 transition-colors last:border-b-0 hover:bg-slate-50/70",
                                  checked && "bg-[#f2f2f5]/30",
                                )}
                              >
                                {/* Checkbox */}
                                <td
                                  className="py-3 pl-4 pr-1 align-middle"
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  <input
                                    type="checkbox"
                                    aria-label={`Chọn ${doc.code}`}
                                    className="size-3.5 rounded-xs border-slate-300 text-[#1d1d1f]"
                                    checked={checked}
                                    onChange={() => toggleSet(setDocSelected, doc.id)}
                                  />
                                </td>

                                {/* Chứng từ: icon + code + type + reason */}
                                <td className="px-3 py-3 align-middle">
                                  <div className="flex items-center gap-3 min-w-0">
                                    <div
                                      className={cn(
                                        "flex size-9 shrink-0 items-center justify-center rounded-sm border",
                                        isReceipt
                                          ? "border-emerald-200/80 bg-emerald-50 text-emerald-700"
                                          : isIssue
                                            ? "border-rose-200/80 bg-rose-50 text-rose-700"
                                            : "border-slate-200 bg-slate-100 text-[#1d1d1f]",
                                      )}
                                    >
                                      <DocIcon className="size-4" />
                                    </div>
                                    <div className="min-w-0 flex-1">
                                      <div className="flex items-center gap-1.5 truncate">
                                        <a
                                          href={`/khohang/${doc.code}`}
                                          onClick={(e) => {
                                            e.preventDefault();
                                            e.stopPropagation();
                                            openDocDetail(doc.id, doc.code);
                                          }}
                                          className="tabular-nums text-sm font-semibold text-slate-950 hover:text-[#1d1d1f] hover:underline"
                                        >
                                          #{doc.code}
                                        </a>
                                        <span className="text-slate-300">·</span>
                                        <span
                                          className={cn(
                                            "text-sm font-medium",
                                            isReceipt
                                              ? "text-emerald-700"
                                              : isIssue
                                                ? "text-rose-700"
                                                : "text-[#1d1d1f]",
                                          )}
                                        >
                                          {TYPE_LABEL[doc.type as DocType] ?? doc.type}
                                        </span>
                                      </div>
                                      <p
                                        className="mt-0.5 truncate text-sm text-slate-500"
                                        title={doc.reason || "Vận hành kho"}
                                      >
                                        {doc.reason || "Vận hành kho"}
                                      </p>
                                    </div>
                                  </div>
                                </td>

                                {/* Người thực hiện */}
                                <td className="px-3 py-3 align-middle">
                                  <p className="truncate text-sm font-medium text-slate-900">
                                    {doc.requested_by_name || "—"}
                                  </p>
                                  {doc.approved_by_name && (
                                    <p className="mt-0.5 truncate text-xs text-slate-500">
                                      Duyệt: {doc.approved_by_name}
                                    </p>
                                  )}
                                </td>

                                {/* Số lượng */}
                                <td className="px-3 py-3 text-right align-middle tabular-nums">
                                  <p
                                    className={cn(
                                      "text-sm font-semibold",
                                      totalQtyNum <= 0
                                        ? "text-slate-400"
                                        : isReceipt
                                          ? "text-emerald-700"
                                          : isIssue
                                            ? "text-rose-700"
                                            : "text-slate-950",
                                    )}
                                  >
                                    {totalQtyNum > 0
                                      ? `${isReceipt ? "+" : isIssue ? "-" : ""}${totalQtyNum.toLocaleString("vi-VN")}`
                                      : "—"}
                                  </p>
                                  {doc.line_count > 0 && (
                                    <p className="mt-0.5 text-xs text-slate-500">
                                      {doc.line_count} dòng
                                    </p>
                                  )}
                                </td>

                                {/* Giá trị */}
                                <td className="py-3 pl-3 pr-6 text-right align-middle tabular-nums text-sm font-medium text-slate-700 whitespace-nowrap">
                                  {doc.total_amount_vnd ? fmtVND(doc.total_amount_vnd) : "—"}
                                </td>

                                {/* Trạng thái */}
                                <td className="py-3 pl-4 pr-3 align-middle">
                                  <DotPill tone={statusTone}>{statusDisplayLabel}</DotPill>
                                </td>

                                {/* Thời gian */}
                                <td className="px-3 py-3 align-middle">
                                  <p className="text-sm font-medium text-slate-800">{dp.date}</p>
                                  <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
                                    {dp.time}
                                  </p>
                                </td>

                                {/* Thao tác */}
                                <td
                                  className="py-3 pl-2 pr-4 text-right align-middle"
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  <Popover
                                    open={docMenu === doc.id}
                                    onOpenChange={(o) => setDocMenu(o ? doc.id : null)}
                                  >
                                    <PopoverTrigger asChild>
                                      <Button
                                        variant="ghost"
                                        size="icon"
                                        className="size-8 rounded-xs text-slate-500 hover:text-slate-900 cursor-pointer"
                                        aria-label={`Thao tác với ${doc.code}`}
                                      >
                                        <MoreHorizontal className="size-4" />
                                      </Button>
                                    </PopoverTrigger>
                                    <PopoverContent
                                      align="end"
                                      className="w-48 p-1 rounded-xs shadow-xl"
                                    >
                                      <MenuItem
                                        icon={<Eye className="size-3.5" />}
                                        label="Xem chi tiết"
                                        onClick={() => {
                                          setDocMenu(null);
                                          openDocDetail(doc.id, doc.code);
                                        }}
                                      />
                                      {canApprove &&
                                        (doc.status === "draft" || doc.status === "submitted") && (
                                          <MenuItem
                                            icon={<CheckCircle2 className="size-3.5 text-emerald-600" />}
                                            label="Duyệt & Ghi sổ"
                                            onClick={() => {
                                              setDocMenu(null);
                                              void handleApproveAndPostDoc(doc.id);
                                            }}
                                          />
                                        )}
                                      {canApprove && doc.status === "approved" && (
                                        <MenuItem
                                          icon={<CheckCircle2 className="size-3.5 text-emerald-600" />}
                                          label="Ghi sổ ngay"
                                          onClick={() => {
                                            setDocMenu(null);
                                            void handlePostDoc(doc.id);
                                          }}
                                        />
                                      )}
                                      {canDeleteDocument(doc.type, doc.status) && (
                                        <MenuItem
                                          icon={<Trash2 className="size-3.5" />}
                                          label="Xóa phiếu"
                                          destructive
                                          onClick={() => {
                                            setDocMenu(null);
                                            void handleDeleteDoc(doc.id);
                                          }}
                                        />
                                      )}
                                    </PopoverContent>
                                  </Popover>
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                </section>
                <AdminPagination
                  count={filteredDocs.length}
                  page={docPage}
                  pageSize={docPageSize}
                  noun="phiếu kho"
                  onPageChange={setDocPage}
                  onPageSizeChange={(size) => {
                    setDocPageSize(size);
                    setDocPage(1);
                  }}
                />
              </>
            )}
          </div>
        </AnimatedPanel>
      )}

      {/* ── VIEW 3: DOC DETAIL ────────────────────────────────────────────────── */}
      {view === "doc_detail" && (
        <InventoryDocDetailView
          docDetail={docDetail}
          loadingDoc={loadingDoc}
          postingDoc={postingDoc}
          items={items}
          canApprove={canApprove}
          canDelete={
            docDetail ? canDeleteDocument(docDetail.type, docDetail.status) : false
          }
          onBack={() => handleBackToList("docs")}
          onPrint={() => setPrintDocModalOpen(true)}
          onSubmit={(id) => void handleSubmitDoc(id)}
          onApprove={(id) => void handleApproveDoc(id)}
          onPost={(id) => void handlePostDoc(id)}
          onApproveAndPost={(id) => void handleApproveAndPostDoc(id)}
          onDelete={(id) => void handleDeleteDoc(id)}
        />
      )}

      {/* ── VIEW 4: COMPOSE FORM ──────────────────────────────────────────────── */}
      {view === "form" && (
        <InventoryDocFormView
          warehouseLabel={warehouseLabel}
          formType={formType}
          setFormType={setFormType}
          reason={reason}
          setReason={setReason}
          linkedOrderId={linkedOrderId}
          lines={lines}
          setLines={setLines}
          catalog={catalog}
          catalogLoading={catalogLoading}
          productQuery={productQuery}
          setProductQuery={setProductQuery}
          matrixProductId={matrixProductId}
          setMatrixProductId={setMatrixProductId}
          saving={saving}
          canCreateDocumentType={canCreateDocumentType}
          canApprove={canApprove}
          onBack={() => handleBackToList("docs")}
          onSaveDoc={(action) => void handleSaveDoc(action)}
        />
      )}
    </div>
  );
}
