import { adminErrorMessage } from "@/lib/admin-language";
import { AdminPageHeader } from "@/components/AdminPageHeader";
import {
  AlertCircle,
  Bot,
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  Trash2,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate } from "@tanstack/react-router";
import { resolveAdminPath } from "@/lib/routes";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { AnimatedValue } from "@/components/ui/AnimatedValue";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useConfirmDialog } from "@/components/ConfirmDialog";
import { adminApi, type AiApiKey, type CreateAiKeyInput } from "@/lib/api";
import { cn } from "@/lib/utils";

export function AiKeysManager() {
  const { confirm, dialog: confirmDialog } = useConfirmDialog();
  const [keys, setKeys] = useState<AiApiKey[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshingAll, setRefreshingAll] = useState(false);
  const [refreshingId, setRefreshingId] = useState<string | null>(null);
  const [copyingId, setCopyingId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [providerFilter, setProviderFilter] = useState("all");

  // Create Modal State
  const [createOpen, setCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState<CreateAiKeyInput>({
    provider: "kie",
    label: "",
    rawKey: "",
    priority: 1,
  });
  const [showRawKey, setShowRawKey] = useState(false);
  const [testingKey, setTestingKey] = useState(false);
  const [testResult, setTestResult] = useState<{
    tested: boolean;
    ok: boolean;
    credits?: number;
    error?: string;
  } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const location = useLocation();
  const navigate = useNavigate();

  const openCreateModal = useCallback(() => {
    setCreateForm({ provider: "kie", label: "", rawKey: "", priority: 1 });
    setTestResult(null);
    setCreateOpen(true);
    if (location.pathname !== "/ai-keys/them") {
      navigate({ to: "/ai-keys/them" as unknown as "/" });
    }
  }, [location.pathname, navigate]);

  const closeCreateModal = useCallback(() => {
    setCreateOpen(false);
    if (location.pathname !== "/ai-keys") {
      navigate({ to: "/ai-keys" as unknown as "/" });
    }
  }, [location.pathname, navigate]);

  useEffect(() => {
    const route = resolveAdminPath(location.pathname);
    if (route.tabId !== "ai_keys") return;

    if (route.action === "create") {
      setCreateOpen(true);
    } else {
      setCreateOpen(false);
    }
  }, [location.pathname]);

  const fetchKeys = useCallback(async () => {
    try {
      setLoading(true);
      const res = await adminApi.aiKeys();
      setKeys(res.items);
    } catch (err: unknown) {
      const msg = err instanceof Error ? adminErrorMessage(err) : String(err);
      toast.error("Không thể tải danh sách khóa AI: " + msg);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchKeys();
  }, [fetchKeys]);

  // Handle Refresh Credits for single key
  const handleRefreshKey = async (id: string) => {
    try {
      setRefreshingId(id);
      const updated = await adminApi.refreshAiKeyCredits(id);
      setKeys((prev) => prev.map((k) => (k.id === id ? { ...k, ...updated } : k)));
      if (updated.lastErrorMessage) {
        toast.error(adminErrorMessage(updated.lastErrorMessage));
        return;
      }
      const unit = updated.provider === "openai" ? "đơn vị xử lý" : "điểm sử dụng";
      const count =
        updated.creditsRemaining !== null && updated.creditsRemaining !== undefined
          ? updated.creditsRemaining.toLocaleString("vi-VN")
          : "0";
      toast.success(
        `Đã cập nhật số dư cho '${updated.label}': ${count} ${unit}`,
      );
    } catch (err: unknown) {
      const msg = err instanceof Error ? adminErrorMessage(err) : String(err);
      toast.error("Không thể kiểm tra số dư: " + msg);
    } finally {
      setRefreshingId(null);
    }
  };

  // Handle Refresh All Credits
  const handleRefreshAll = async () => {
    try {
      setRefreshingAll(true);
      const res = await adminApi.refreshAllAiKeyCredits();
      if (res.items) {
        setKeys(res.items);
      } else {
        await fetchKeys();
      }
      if (res.items?.some((key) => key.lastErrorMessage)) {
        toast.error("Một số khóa chưa thể kiểm tra số dư. Vui lòng xem thông báo tại từng khóa.");
      } else {
        toast.success("Đã đồng bộ số dư tất cả khóa AI!");
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? adminErrorMessage(err) : String(err);
      toast.error("Không thể đồng bộ số dư: " + msg);
    } finally {
      setRefreshingAll(false);
    }
  };

  // Handle Quick Status Toggle
  const handleToggleStatus = async (key: AiApiKey) => {
    const nextStatus = key.status === "ACTIVE" ? "DISABLED" : "ACTIVE";
    try {
      const updated = await adminApi.updateAiKey(key.id, { status: nextStatus });
      setKeys((prev) => prev.map((k) => (k.id === key.id ? { ...k, ...updated } : k)));
      toast.success(
        nextStatus === "ACTIVE"
          ? `Đã kích hoạt khóa '${key.label}'`
          : `Đã tạm dừng khóa '${key.label}'`,
      );
    } catch (err: unknown) {
      const msg = err instanceof Error ? adminErrorMessage(err) : String(err);
      toast.error("Không thể đổi trạng thái: " + msg);
    }
  };

  // Handle Test Key inside Modal
  const handleTestRawKey = async () => {
    if (!createForm.rawKey.trim()) {
      toast.error("Vui lòng dán chuỗi khóa API vào ô trước khi kiểm tra");
      return;
    }
    try {
      setTestingKey(true);
      setTestResult(null);
      const provider = createForm.provider || "kie";
      const res = await adminApi.testAiKey(createForm.rawKey.trim(), provider);
      setTestResult({
        tested: true,
        ok: res.ok,
        credits: res.credits,
        error: res.error,
      });
      if (res.ok) {
        const unit = provider === "openai" ? "đơn vị xử lý" : "điểm sử dụng";
        const count =
          res.credits !== undefined && res.credits !== null
            ? res.credits.toLocaleString("vi-VN")
            : "Khả dụng";
        toast.success(`Khóa hợp lệ! Số dư hiện tại: ${count} ${unit}`);
      } else {
        toast.error(res.error || "Khóa không hợp lệ");
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? adminErrorMessage(err) : String(err);
      setTestResult({
        tested: true,
        ok: false,
        error: msg,
      });
      toast.error("Lỗi kiểm tra khóa: " + msg);
    } finally {
      setTestingKey(false);
    }
  };

  // Handle Create Key
  const handleCreateKey = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!createForm.label.trim()) {
      toast.error("Vui lòng nhập tên/nhãn gợi nhớ cho Khóa");
      return;
    }
    if (!createForm.rawKey.trim()) {
      toast.error("Vui lòng nhập chuỗi khóa API");
      return;
    }

    try {
      setSubmitting(true);
      const created = await adminApi.createAiKey({
        provider: createForm.provider,
        label: createForm.label.trim(),
        rawKey: createForm.rawKey.trim(),
        priority: Number(createForm.priority || 1),
      });

      setKeys((prev) => [created, ...prev]);
      toast.success(`Thêm khóa '${created.label}' thành công!`);
      closeCreateModal();
      setCreateForm({ provider: "kie", label: "", rawKey: "", priority: 1 });
      setTestResult(null);
    } catch (err: unknown) {
      const msg = err instanceof Error ? adminErrorMessage(err) : String(err);
      toast.error("Lỗi khi thêm khóa: " + msg);
    } finally {
      setSubmitting(false);
    }
  };

  // Handle Delete Key with confirm dialog
  const handleDeleteKey = async (id: string, label: string) => {
    const ok = await confirm({
      title: "Xác nhận xóa khóa API",
      description: `Bạn có chắc chắn muốn xóa khóa API "${label}" khỏi hệ thống? Khóa này sẽ không thể dùng để xoay vòng nữa.`,
      destructive: true,
      confirmLabel: "Xóa khóa",
      cancelLabel: "Hủy",
    });
    if (!ok) return;

    try {
      await adminApi.deleteAiKey(id);
      setKeys((prev) => prev.filter((k) => k.id !== id));
      toast.success("Đã xóa khóa API");
    } catch (err: unknown) {
      const msg = err instanceof Error ? adminErrorMessage(err) : String(err);
      toast.error("Không thể xóa khóa: " + msg);
    }
  };

  // Metrics calculation
  const metrics = useMemo(() => {
    const total = keys.length;
    const active = keys.filter((k) => k.status === "ACTIVE").length;
    const exhausted = keys.filter((k) => k.status === "EXHAUSTED").length;
    const rateLimited = keys.filter((k) => k.status === "RATE_LIMITED").length;

    const kieCredits = keys
      .filter((k) => k.status === "ACTIVE" && k.provider === "kie")
      .reduce((sum, k) => sum + (k.creditsRemaining ?? 0), 0);

    const gptTokens = keys
      .filter((k) => k.status === "ACTIVE" && k.provider === "openai")
      .reduce((sum, k) => sum + (k.creditsRemaining ?? 0), 0);

    const gptFormatted =
      gptTokens >= 1_000_000
        ? `${(gptTokens / 1_000_000).toFixed(2)}M`
        : gptTokens >= 1_000
          ? `${(gptTokens / 1_000).toFixed(1)}k`
          : gptTokens.toLocaleString("vi-VN");

    return {
      total,
      active,
      exhausted,
      rateLimited,
      kieCredits,
      gptTokens,
      gptFormatted,
    };
  }, [keys]);

  // Filtered keys
  const filteredKeys = useMemo(() => {
    return keys.filter((k) => {
      const matchSearch =
        k.label.toLowerCase().includes(search.toLowerCase()) ||
        k.maskedKey.toLowerCase().includes(search.toLowerCase()) ||
        k.provider.toLowerCase().includes(search.toLowerCase());

      const matchStatus = statusFilter === "all" || k.status === statusFilter;
      const matchProvider =
        providerFilter === "all" || k.provider.toLowerCase() === providerFilter.toLowerCase();

      return matchSearch && matchStatus && matchProvider;
    });
  }, [keys, search, statusFilter, providerFilter]);

  const copyApiKey = async (id: string) => {
    try {
      setCopyingId(id);
      const { rawKey } = await adminApi.copyAiKey(id);
      await navigator.clipboard.writeText(rawKey);
      toast.success("Đã sao chép API key");
    } catch (error) {
      toast.error("Không thể sao chép API key: " + adminErrorMessage(error));
    } finally {
      setCopyingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Quản lý khóa AI"
        description="Quản lý khóa kết nối, hạn mức sử dụng và trạng thái các dịch vụ AI."
      />

      {/* Metric Cards */}
      <section className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
        {[
          {
            label: "Tổng số khóa",
            value: String(metrics.total),
            note: `${metrics.active} khóa đang hoạt động`,
            accent: true,
          },
          {
            label: "Hạn mức Kie.ai (Thử đồ)",
            value: metrics.kieCredits.toLocaleString("vi-VN"),
            note: "Điểm sử dụng để ghép đồ và tách nền",
            accent: false,
          },
          {
            label: "Hạn mức xử lý GPT (Nhận diện ảnh)",
            value: metrics.gptFormatted,
            note: `${metrics.gptTokens.toLocaleString("vi-VN")} đơn vị xử lý khả dụng`,
            accent: false,
          },
          {
            label: "Đang hoạt động",
            value: String(metrics.active),
            note: "Sẵn sàng phục vụ khách",
            accent: false,
          },
          {
            label: "Hết lượt / Cần nạp",
            value: String(metrics.exhausted),
            note: metrics.exhausted > 0 ? "Cần nạp hoặc thay khóa" : "Tất cả đều ổn",
            accent: false,
          },
        ].map((m, i) => (
          <div
            key={m.label}
            className={cn(
              "rounded-2xl p-5",
              m.accent || i === 0 ? "liquid-glass-tile-active text-white" : "liquid-glass-tile text-[#1d1d1f]",
            )}
          >
            <p className={cn("text-xs font-medium", m.accent || i === 0 ? "text-white/75" : "text-[#6e6e73]")}>{m.label}</p>
            <p className={cn("mt-3 admin-metric", m.accent || i === 0 ? "text-white" : "text-[#1d1d1f]")}><AnimatedValue value={m.value} /></p>
            <p
              className={cn(
                "mt-1 text-sm truncate",
                m.accent || i === 0 ? "text-white/75" : "text-[#6e6e73]",
              )}
              title={m.note}
            >
              {m.note}
            </p>
          </div>
        ))}
      </section>

      {/* Action Bar & Filters */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-1 items-center gap-2 flex-wrap">
          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <Search className="absolute left-2.5 top-2.5 size-4 text-muted-foreground" />
            <Input
              placeholder="Tìm theo tên tài khoản hoặc khóa..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9 h-9 text-sm"
            />
          </div>

          <Select value={providerFilter} onValueChange={setProviderFilter}>
            <SelectTrigger className="w-[145px] h-9 text-sm">
              <SelectValue placeholder="Nhà cung cấp" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Tất cả Provider</SelectItem>
              <SelectItem value="kie">Kie.ai (Thử đồ)</SelectItem>
              <SelectItem value="openai">OpenAI / GPT</SelectItem>
            </SelectContent>
          </Select>

          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="w-[150px] h-9 text-sm">
              <SelectValue placeholder="Lọc trạng thái" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Tất cả trạng thái</SelectItem>
              <SelectItem value="ACTIVE">Hoạt động (Active)</SelectItem>
              <SelectItem value="RATE_LIMITED">Nghẽn (429)</SelectItem>
              <SelectItem value="EXHAUSTED">Hết điểm sử dụng</SelectItem>
              <SelectItem value="REVOKED">Khóa sai / Lỗi</SelectItem>
              <SelectItem value="DISABLED">Đã tắt</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={handleRefreshAll}
            disabled={refreshingAll || loading}
            className="h-9 gap-1.5 text-sm"
          >
            <RefreshCw className={cn("size-3.5", refreshingAll && "animate-spin")} />
            Đồng bộ số dư tất cả
          </Button>

          <Button
            asChild
            size="sm"
            className="h-9 gap-1.5 text-sm"
          >
            <a
              href="/ai-keys/them"
              onClick={(e) => {
                e.preventDefault();
                openCreateModal();
              }}
            >
              <Plus className="size-3.5" />
              Thêm khóa API mới
            </a>
          </Button>
        </div>
      </div>

      {/* Table Content */}
      <div className="admin-table-frame overflow-hidden rounded-2xl">
        {loading ? (
          <div className="flex flex-col items-center justify-center p-12 text-sm text-muted-foreground gap-3">
            <Loader2 className="size-6 animate-spin text-primary" />
            <span>Đang tải danh sách khóa AI từ cơ sở dữ liệu...</span>
          </div>
        ) : filteredKeys.length === 0 ? (
          <div className="flex flex-col items-center justify-center p-12 text-center text-sm text-muted-foreground gap-2">
            <Bot className="size-8 text-muted-foreground/60 mb-1" />
            <p className="font-medium text-foreground">Chưa có khóa API nào</p>
            <p className="text-sm max-w-sm">
              Bạn có thể thêm các khóa API Kie.ai (hoặc AI Provider khác) để hệ thống tự động xoay
              vòng phục vụ tính năng Thử đồ ảo.
            </p>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setCreateOpen(true)}
              className="mt-3 gap-1.5 text-sm"
            >
              <Plus className="size-3.5" />
              Thêm khóa đầu tiên
            </Button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="border-b border-border/60 bg-muted/40 text-xs font-medium text-muted-foreground uppercase tracking-wider">
                <tr>
                  <th className="py-3 px-4">Tài khoản / Nhà cung cấp</th>
                  <th className="py-3 px-4">Khóa API</th>
                  <th className="py-3 px-4">Trạng thái</th>
                  <th className="py-3 px-4 text-center">Hạn mức còn lại</th>
                  <th className="py-3 px-4 text-center">Ưu tiên</th>
                  <th className="py-3 px-4 text-center">Thành công</th>
                  <th className="py-3 px-4">Lần cuối dùng</th>
                  <th className="py-3 px-4 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/40">
                {filteredKeys.map((key) => {
                  const isRefreshing = refreshingId === key.id;
                  const isExhausted = key.status === "EXHAUSTED" || (key.creditsRemaining ?? 1) <= 0;

                  return (
                    <tr
                      key={key.id}
                      className={cn(
                        "hover:bg-muted/30 transition-colors",
                        key.status === "DISABLED" && "opacity-60",
                      )}
                    >
                      {/* Name & Provider */}
                      <td className="py-3 px-4">
                        <div className="font-medium text-foreground flex items-center gap-1.5">
                          <span>{key.label}</span>
                        </div>
                        <div className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
                          <span className="uppercase font-semibold tracking-wider text-primary">
                            {key.provider}
                          </span>
                          <span>•</span>
                          <span>{new Date(key.createdAt).toLocaleDateString("vi-VN")}</span>
                        </div>
                      </td>

                      {/* Masked Key */}
                      <td className="py-3 px-4 tabular-nums text-xs">
                        <div className="inline-flex items-center gap-1 rounded bg-muted/60 px-2 py-0.5 border border-border/40">
                          <span>{key.maskedKey}</span>
                          <button
                            type="button"
                            onClick={() => copyApiKey(key.id)}
                            title="Sao chép API key"
                            aria-label="Sao chép API key"
                            disabled={copyingId !== null}
                            className="text-muted-foreground hover:text-foreground transition-colors ml-1"
                          >
                            {copyingId === key.id ? <Loader2 className="size-3 animate-spin" /> : <Copy className="size-3" />}
                          </button>
                        </div>
                        {key.lastErrorMessage && (
                          <p
                            className="mt-1 text-xs text-rose-500 max-w-xs truncate"
                            title={adminErrorMessage(key.lastErrorMessage)}
                          >
                            Lỗi: {adminErrorMessage(key.lastErrorMessage)}
                          </p>
                        )}
                      </td>

                      {/* Status */}
                      <td className="py-3 px-4">
                        {key.status === "ACTIVE" ? (
                          <span className="liquid-badge liquid-badge-green">
                            <span className="liquid-badge-dot animate-pulse" />
                            Đang dùng
                          </span>
                        ) : key.status === "RATE_LIMITED" ? (
                          <span className="liquid-badge liquid-badge-amber">
                            <span className="liquid-badge-dot" />
                            Nghẽn 429 (Chờ)
                          </span>
                        ) : key.status === "EXHAUSTED" ? (
                          <span className="liquid-badge liquid-badge-red">
                            <span className="liquid-badge-dot" />
                            Hết điểm sử dụng (0)
                          </span>
                        ) : key.status === "REVOKED" ? (
                          <span className="liquid-badge liquid-badge-red">
                            <span className="liquid-badge-dot" />
                            Khóa bị sai / Khóa
                          </span>
                        ) : (
                          <span className="liquid-badge liquid-badge-neutral">
                            <span className="liquid-badge-dot" />
                            Tạm tắt
                          </span>
                        )}
                      </td>

                      {/* Credits Remaining with quick refresh */}
                      <td className="py-3 px-4 text-center">
                        <div className="inline-flex items-center justify-center gap-2">
                          {key.creditsRemaining !== null ? (
                            <span
                              className={cn(
                                "liquid-badge min-w-[5.25rem] justify-center tabular-nums font-semibold",
                                isExhausted
                                  ? "liquid-badge-red"
                                  : key.creditsRemaining < (key.provider === "openai" ? 50000 : 15)
                                    ? "liquid-badge-amber"
                                    : "liquid-badge-green",
                              )}
                              title={
                                key.provider === "openai"
                                  ? `${key.creditsRemaining.toLocaleString("vi-VN")} đơn vị xử lý`
                                  : `${key.creditsRemaining} điểm sử dụng`
                              }
                            >
                              <span className="liquid-badge-dot" />
                              {key.provider === "openai"
                                ? key.creditsRemaining >= 1000000
                                  ? `${(key.creditsRemaining / 1000000).toFixed(2)}M`
                                  : key.creditsRemaining >= 1000
                                    ? `${(key.creditsRemaining / 1000).toFixed(1)}k`
                                    : key.creditsRemaining
                                : key.creditsRemaining}
                            </span>
                          ) : (
                            <span className="min-w-[5.25rem] text-center text-[#86868b]">—</span>
                          )}

                          <button
                            type="button"
                            onClick={() => handleRefreshKey(key.id)}
                            disabled={isRefreshing}
                            title={`Kiểm tra lại số dư từ ${key.provider === "openai" ? "OpenAI / Codex" : "Kie.ai"}`}
                            className="grid size-7 shrink-0 place-items-center rounded-full border border-black/[0.07] bg-white/70 text-[#6e6e73] shadow-[inset_0_1px_0_rgba(255,255,255,0.9)] transition-all hover:bg-white hover:text-[#1d1d1f] active:scale-95 disabled:opacity-50"
                          >
                            <RefreshCw
                              className={cn("size-3.5", isRefreshing && "animate-spin text-[#1d1d1f]")}
                            />
                          </button>
                        </div>
                      </td>

                      {/* Priority */}
                      <td className="py-3 px-4 text-center">
                        <span className="tabular-nums text-muted-foreground">P{key.priority}</span>
                      </td>

                      {/* Success Count */}
                      <td className="py-3 px-4 text-center tabular-nums">
                        <span className="text-foreground">{key.successCount}</span>
                        {key.errorCount > 0 && (
                          <span className="text-xs text-rose-500 ml-1">
                            ({key.errorCount} lỗi)
                          </span>
                        )}
                      </td>

                      {/* Last Used At */}
                      <td className="py-3 px-4 text-muted-foreground text-xs">
                        {key.lastUsedAt
                          ? new Date(key.lastUsedAt).toLocaleString("vi-VN", {
                            hour: "2-digit",
                            minute: "2-digit",
                            day: "2-digit",
                            month: "2-digit",
                          })
                          : "Chưa dùng"}
                      </td>

                      {/* Actions */}
                      <td className="py-3 px-4 text-right">
                        <div className="flex items-center justify-end gap-1">
                          {/* Reset to ACTIVE if EXHAUSTED */}
                          {key.status !== "ACTIVE" && (
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => handleToggleStatus(key)}
                              className="h-7 px-2 text-xs text-emerald-600 hover:text-emerald-700 hover:bg-emerald-50"
                            >
                              Bật lại
                            </Button>
                          )}

                          {key.status === "ACTIVE" && (
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => handleToggleStatus(key)}
                              className="h-7 px-2 text-xs text-muted-foreground hover:text-foreground"
                            >
                              Tắt
                            </Button>
                          )}

                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => handleDeleteKey(key.id, key.label)}
                            className="h-7 w-7 text-muted-foreground hover:text-rose-600 hover:bg-rose-50"
                            title="Xóa Khóa này"
                          >
                            <Trash2 className="size-3.5" />
                          </Button>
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

      {/* Security Best Practices Callout */}


      {/* Modal: Thêm API Key Mới */}
      <Dialog
        open={createOpen}
        onOpenChange={(open) => {
          setCreateOpen(open);
          if (!open) closeCreateModal();
        }}
      >
        <DialogContent className="sm:max-w-[480px]">
          <form onSubmit={handleCreateKey}>
            <DialogHeader>
              <DialogTitle className="font-sans admin-section-title">Thêm AI khóa API Mới</DialogTitle>
              <DialogDescription className="text-sm">
                Khóa sẽ được kiểm tra kết nối với {createForm.provider === "openai" ? "OpenAI / TuongTacGPT" : "Kie.ai"} trước khi lưu.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4 py-4">
              {/* Provider */}
              <div className="space-y-1.5">
                <Label htmlFor="provider" className="text-sm font-medium">
                  Nhà cung cấp AI
                </Label>
                <Select
                  value={createForm.provider}
                  onValueChange={(val) => {
                    setCreateForm((prev) => ({ ...prev, provider: val }));
                    setTestResult(null);
                  }}
                >
                  <SelectTrigger id="provider" className="h-9 text-sm">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="kie">Kie.ai (GPT Image 2.5 Sunburst – Thử đồ)</SelectItem>
                    <SelectItem value="openai">OpenAI / TuongTacGPT (Phân loại hình ảnh)</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {/* Label */}
              <div className="space-y-1.5">
                <Label htmlFor="label" className="text-sm font-medium">
                  Tên gợi nhớ / Tài khoản
                </Label>
                <Input
                  id="label"
                  placeholder={
                    createForm.provider === "openai"
                      ? "Ví dụ: TuongTacGPT Vision 01 (sk-codex-...)"
                      : "Ví dụ: Kie Free 01 (tam@gmail.com)"
                  }
                  value={createForm.label}
                  onChange={(e) => setCreateForm((prev) => ({ ...prev, label: e.target.value }))}
                  required
                  className="h-9 text-sm"
                />
              </div>

              {/* Raw API Key */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label htmlFor="rawKey" className="text-sm font-medium">
                    Chuỗi khóa API
                  </Label>
                  <button
                    type="button"
                    onClick={() => setShowRawKey(!showRawKey)}
                    className="text-xs text-muted-foreground hover:text-foreground flex items-center gap-1"
                  >
                    {showRawKey ? <EyeOff className="size-3" /> : <Eye className="size-3" />}
                    <span>{showRawKey ? "Ẩn" : "Hiện"}</span>
                  </button>
                </div>
                <div className="relative">
                  <Input
                    id="rawKey"
                    type={showRawKey ? "text" : "password"}
                    placeholder={
                      createForm.provider === "openai"
                        ? "Dán sk-codex-... hoặc sk-... vào đây"
                        : "Dán khóa API từ Kie.ai vào đây..."
                    }
                    value={createForm.rawKey}
                    onChange={(e) => {
                      setCreateForm((prev) => ({ ...prev, rawKey: e.target.value }));
                      setTestResult(null);
                    }}
                    required
                    className="h-9 text-sm tabular-nums pr-20"
                  />
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={handleTestRawKey}
                    disabled={testingKey || !createForm.rawKey.trim()}
                    className="absolute right-1 top-1 h-7 text-xs px-2"
                  >
                    {testingKey ? (
                      <Loader2 className="size-3 animate-spin" />
                    ) : (
                      "Check số dư"
                    )}
                  </Button>
                </div>

                {/* Inline Test Result Box */}
                {testResult?.tested && (
                  <div
                    className={cn(
                      "mt-2 rounded p-2.5 text-sm flex items-start gap-2 border",
                      testResult.ok
                        ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300"
                        : "bg-rose-500/10 border-rose-500/30 text-rose-700 dark:text-rose-300",
                    )}
                  >
                    {testResult.ok ? (
                      <>
                        <CheckCircle2 className="size-4 shrink-0 text-emerald-600 mt-0.5" />
                        <div>
                          <p className="font-medium">Khóa API hợp lệ!</p>
                          <p className="text-xs mt-0.5 opacity-90">
                            Số dư khả dụng hiện tại:{" "}
                            <strong>
                              {testResult.credits !== undefined && testResult.credits !== null
                                ? testResult.credits.toLocaleString("vi-VN")
                                : "Khả dụng"}{" "}
                              {createForm.provider === "openai" ? "đơn vị xử lý" : "điểm sử dụng"}
                            </strong>
                            . Hệ thống sẽ kích hoạt khóa này ngay sau khi lưu.
                          </p>
                        </div>
                      </>
                    ) : (
                      <>
                        <AlertCircle className="size-4 shrink-0 text-rose-600 mt-0.5" />
                        <div>
                          <p className="font-medium">Kiểm tra thất bại</p>
                          <p className="text-xs mt-0.5 opacity-90">
                            {testResult.error ? adminErrorMessage(testResult.error) : "Khóa không hợp lệ hoặc đã bị khóa."}
                          </p>
                        </div>
                      </>
                    )}
                  </div>
                )}
              </div>

              {/* Priority */}
              <div className="space-y-1.5">
                <Label htmlFor="priority" className="text-sm font-medium">
                  Độ ưu tiên (Priority)
                </Label>
                <Input
                  id="priority"
                  type="number"
                  min="1"
                  max="10"
                  value={createForm.priority}
                  onChange={(e) =>
                    setCreateForm((prev) => ({ ...prev, priority: Number(e.target.value) }))
                  }
                  className="h-9 text-sm"
                />
                <p className="text-xs text-muted-foreground">
                  Số càng lớn càng được ưu tiên bốc ra sử dụng trước (Mặc định: 1).
                </p>
              </div>
            </div>

            <DialogFooter className="gap-2 sm:gap-0">
              <Button
                asChild
                type="button"
                variant="outline"
                className="h-9 text-sm"
              >
                <a
                  href="/ai-keys"
                  onClick={(e) => {
                    e.preventDefault();
                    closeCreateModal();
                  }}
                >
                  Hủy
                </a>
              </Button>
              <Button type="submit" disabled={submitting} className="h-9 text-sm gap-1.5">
                {submitting && <Loader2 className="size-3.5 animate-spin" />}
                Lưu và Kích hoạt
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Confirm Delete Dialog */}
      {confirmDialog}
    </div>
  );
}
