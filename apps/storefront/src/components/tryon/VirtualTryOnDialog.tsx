import { useState, useEffect, useRef, type ChangeEvent, type DragEvent } from "react";
import { Link } from "@tanstack/react-router";
import {
  AlertCircle,
  Camera,
  Check,
  Download,
  History,
  Maximize2,
  RefreshCw,
  ShoppingBag,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { type Product, formatVND } from "@/lib/products";
import { findVariant } from "@/lib/variant-stock";
import { storeApi, type StoreTryOnJob, ApiError } from "@/lib/api";
import { useStore } from "@/lib/store";
import { getCurrentReturnUrl, savePendingAuthAction } from "@/lib/pending-auth";
import { cn } from "@/lib/utils";
import { TryOnImageLightbox } from "./TryOnImageLightbox";
import { BeforeAfterSlider } from "./BeforeAfterSlider";
import {
  deleteTryOnRecord,
  fetchUnifiedTryOnHistory,
  getLocalTryOnHistory,
  saveTryOnRecord,
  subscribeTryOnHistory,
  type LocalTryOnRecord,
} from "@/lib/tryon-history";

interface VirtualTryOnDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  product: Product;
  selectedColorwayId: string;
  selectedSize: string | null;
  onSelectSize?: (size: string) => void;
}

export function VirtualTryOnDialog({
  open,
  onOpenChange,
  product,
  selectedColorwayId,
  selectedSize,
}: VirtualTryOnDialogProps) {
  const { user, addToCart } = useStore();

  const size = selectedSize;
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  // Job states
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [jobId, setJobId] = useState<string | null>(null);
  const [job, setJob] = useState<StoreTryOnJob | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Progress & Lightbox states
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [lightboxItem, setLightboxItem] = useState<{
    url: string;
    originalUrl?: string | null | undefined;
    name?: string | undefined;
    price?: number | undefined;
    slug?: string | undefined;
  } | null>(null);
  const [dialogMode, setDialogMode] = useState<"tryon" | "history">("tryon");
  const [historyList, setHistoryList] = useState<LocalTryOnRecord[]>(() => getLocalTryOnHistory());

  const pollIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const revokePreview = (url: string | null) => {
    if (url && url.startsWith("blob:")) {
      URL.revokeObjectURL(url);
    }
  };

  // Sync unified try-on history (Server API + LocalStorage)
  useEffect(() => {
    if (open) {
      void fetchUnifiedTryOnHistory(!!user).then((items) => setHistoryList(items));
    }
  }, [open, user, dialogMode]);

  useEffect(() => {
    return subscribeTryOnHistory(() => {
      setHistoryList(getLocalTryOnHistory());
    });
  }, []);

  // Timer effect for elapsed time and real percentage animation
  useEffect(() => {
    let interval: NodeJS.Timeout | null = null;
    if (isSubmitting || (jobId && job?.status !== "COMPLETED" && job?.status !== "FAILED")) {
      interval = setInterval(() => {
        setElapsedSeconds((s) => s + 1);
      }, 1000);
    } else if (job?.status !== "COMPLETED") {
      setElapsedSeconds(0);
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [isSubmitting, jobId, job?.status]);

  // Clean up object URLs and polling timers
  useEffect(() => {
    return () => {
      revokePreview(previewUrl);
      if (pollIntervalRef.current) clearInterval(pollIntervalRef.current);
    };
  }, [previewUrl]);

  // Reset state when modal is closed
  useEffect(() => {
    if (!open) {
      if (pollIntervalRef.current) clearInterval(pollIntervalRef.current);
      setJobId(null);
      setJob(null);
      setErrorMsg(null);
      setIsSubmitting(false);
      setElapsedSeconds(0);
    }
  }, [open]);

  const cw =
    product.colorways.find((c) => c.id === selectedColorwayId) ??
    product.colorways[0];
  const garmentImage = cw?.images?.[0] || cw?.thumbnail || product.images[0] || "";
  const variant =
    (size ? findVariant(product.variants, cw?.id ?? "", size) : null) ??
    product.variants.find((v) => v.colorwayId === cw?.id) ??
    product.variants[0];

  // Real Progress Calculation
  const getProgressData = (seconds: number, isCompleted: boolean) => {
    if (isCompleted) {
      return {
        percent: 100,
        title: "Hoàn tất xử lý",
        desc: "Bức ảnh thử đồ AI độ nét cao của bạn đã sẵn sàng.",
      };
    }

    let p = 5;
    if (seconds < 4) p = Math.min(18, 5 + seconds * 3);
    else if (seconds < 15) p = Math.min(42, 18 + Math.round((seconds - 4) * 2.2));
    else if (seconds < 35) p = Math.min(70, 42 + Math.round((seconds - 15) * 1.4));
    else if (seconds < 65) p = Math.min(93, 70 + Math.round((seconds - 35) * 0.77));
    else p = Math.min(98, 93 + Math.round((seconds - 65) * 0.12));

    let title = "Đang chuẩn bị khung hình";
    let desc = "Kiểm tra ánh sáng và tỷ lệ bức ảnh bạn tải lên.";

    if (p >= 18 && p < 42) {
      title = "Phân tích vóc dáng";
      desc = "Xác định tỷ lệ vai, eo và dáng đứng tự nhiên.";
    } else if (p >= 42 && p < 70) {
      title = "Bóc tách chất liệu trang phục";
      desc = "Giữ nguyên phom dáng, đường cắt và họa tiết thiết kế ÉLANE.";
    } else if (p >= 70 && p < 94) {
      title = "Mô phỏng mặc thử thực tế";
      desc = "Tái tạo độ rủ vải, nếp gấp và ánh sáng hài hòa với cơ thể.";
    } else if (p >= 94) {
      title = "Hoàn thiện độ nét cao";
      desc = "Khử nhiễu và xuất ảnh kết quả chân thực nhất.";
    }

    return { percent: p, title, desc };
  };

  const formatTime = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
  };

  const progressData = getProgressData(elapsedSeconds, job?.status === "COMPLETED");

  // Handle Image Selection
  const handleFileChange = (file: File) => {
    if (!file.type.startsWith("image/")) {
      toast.error("Vui lòng tải lên file ảnh hợp lệ (JPEG, PNG, WebP)");
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      toast.error("Ảnh quá lớn. Vui lòng chọn ảnh dưới 15MB");
      return;
    }

    revokePreview(previewUrl);
    setSelectedFile(file);
    setPreviewUrl(URL.createObjectURL(file));
    setErrorMsg(null);
  };

  const clearSelectedPhoto = () => {
    revokePreview(previewUrl);
    setSelectedFile(null);
    setPreviewUrl(null);
  };

  const onInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (f) handleFileChange(f);
  };

  const onDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const onDragLeave = () => setIsDragging(false);

  const onDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const f = e.dataTransfer.files?.[0];
    if (f) handleFileChange(f);
  };

  // Start polling when jobId is set
  const startPolling = (createdJobId: string) => {
    if (pollIntervalRef.current) clearInterval(pollIntervalRef.current);

    pollIntervalRef.current = setInterval(async () => {
      try {
        const data = await storeApi.getTryOn(createdJobId);
        setJob(data);

        if (data.status === "COMPLETED") {
          if (pollIntervalRef.current) clearInterval(pollIntervalRef.current);
          setIsSubmitting(false);
          toast.success("Thử đồ AI thành công!");

          if (data.result?.url) {
            saveTryOnRecord({
              id: data.id,
              createdAt: data.created_at || new Date().toISOString(),
              completedAt: data.completed_at || new Date().toISOString(),
              status: "COMPLETED",
              productId: product.id,
              productName: product.name,
              productSlug: product.slug,
              productPrice: product.price,
              ...(product.salePrice !== undefined ? { productSalePrice: product.salePrice } : {}),
              productImage: cw?.thumbnail || cw?.images?.[0] || product.images[0] || "",
              ...(variant?.id !== undefined ? { variantId: variant.id } : {}),
              ...(variant?.sku !== undefined ? { sku: variant.sku } : {}),
              size: size,
              colorwayId: selectedColorwayId,
              resultUrl: data.result.url,
              userImageUrl: data.user_image?.url || previewUrl,
            });
          }
        } else if (data.status === "FAILED") {
          if (pollIntervalRef.current) clearInterval(pollIntervalRef.current);
          setIsSubmitting(false);
          setErrorMsg(
            "Hệ thống AI hiện đang quá tải hoặc bận xử lý. Quý khách vui lòng thử lại sau ít phút.",
          );
        }
      } catch (err: unknown) {
        console.error("Polling try-on error:", err);
      }
    }, 2500);
  };

  // Submit Try-On
  const handleStartTryOn = async () => {
    if (!user) {
      toast.error("Vui lòng đăng nhập để trải nghiệm tính năng thử đồ ảo");
      return;
    }
    if (!variant) {
      toast.error("Không tìm thấy thông tin sản phẩm mẫu để thử");
      return;
    }
    if (!selectedFile) {
      toast.error("Vui lòng chọn ảnh của bạn để thử trang phục");
      return;
    }

    setIsSubmitting(true);
    setElapsedSeconds(0);
    setErrorMsg(null);
    setJob(null);

    try {
      const formData = new FormData();
      formData.append("image", selectedFile);
      formData.append("variant_id", variant.id);

      const res = await storeApi.createTryOn(formData);
      setJobId(res.id);
      startPolling(res.id);
    } catch (err: unknown) {
      setIsSubmitting(false);
      if (err instanceof ApiError && (err.code === "customer_not_logged_in" || err.status === 401)) {
        setErrorMsg("Vui lòng đăng nhập để trải nghiệm tính năng thử đồ ảo.");
      } else {
        setErrorMsg(
          "Hệ thống AI hiện đang quá tải hoặc bận xử lý. Quý khách vui lòng thử lại sau ít phút.",
        );
      }
    }
  };

  const handleAddToCart = () => {
    if (!variant) return;
    addToCart(product, variant.id, 1);
    toast.success("Đã thêm trang phục vừa thử vào giỏ hàng!");
    onOpenChange(false);
  };

  const isProcessing = isSubmitting || Boolean(jobId && job?.status !== "COMPLETED" && job?.status !== "FAILED");
  const isCompleted = Boolean(job?.status === "COMPLETED" && job.result?.url);

  return (
    <>
      <Dialog
        open={open}
        onOpenChange={(val) => {
          if (!val && lightboxOpen) return;
          onOpenChange(val);
        }}
      >
        <DialogContent
          overlayClassName="bg-black/40 backdrop-blur-xs"
          className="w-[calc(100vw-1rem)] max-w-[1080px] overflow-hidden border-0 bg-white/62 p-0 shadow-[0_32px_96px_rgba(0,0,0,0.32)] backdrop-blur-2xl backdrop-saturate-150 sm:w-[calc(100vw-2rem)] sm:rounded-[20px]"
          onPointerDownOutside={(e) => {
            if (lightboxOpen) e.preventDefault();
          }}
          onInteractOutside={(e) => {
            if (lightboxOpen) e.preventDefault();
          }}
          onEscapeKeyDown={(e) => {
            if (lightboxOpen) {
              e.preventDefault();
              setLightboxOpen(false);
            }
          }}
        >
          <DialogTitle className="sr-only">Phòng Thử Đồ ÉLANE</DialogTitle>
          <DialogDescription className="sr-only">
            Thử trang phục ÉLANE trên ảnh của bạn bằng công nghệ AI.
          </DialogDescription>

          <div className="grid h-[90dvh] grid-cols-1 overflow-hidden lg:h-[min(760px,90vh)] lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
            {/* LEFT — FULL-BLEED EDITORIAL FITTING MIRROR */}
            <aside className="relative hidden h-full min-h-0 min-w-0 overflow-hidden border-r border-black/[0.06] bg-white/15 lg:flex">
              {/* Top-left subtle brand pill (hidden during Completed comparison so "Ảnh Gốc" stays clear) */}
              {!isCompleted && (
                <div className="pointer-events-none absolute left-5 top-5 z-20">
                  <span className="inline-flex items-center whitespace-nowrap rounded-full border border-black/[0.08] bg-white/55 px-3 py-1.5 text-[10px] font-medium uppercase tracking-[0.2em] text-neutral-800 backdrop-blur-md">
                    ÉLANE · Atelier
                  </span>
                </div>
              )}

              {isCompleted && job?.result?.url ? (
                <div className="relative h-full w-full">
                  <BeforeAfterSlider
                    resultUrl={job.result.url}
                    originalUrl={job.user_image?.url || previewUrl}
                    alt={product.name}
                    className="h-full w-full aspect-auto rounded-none border-0 shadow-none"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setLightboxItem({
                        url: job.result!.url,
                        originalUrl: job.user_image?.url || previewUrl,
                        name: product.name,
                        price: product.salePrice ?? product.price,
                        slug: product.slug,
                      });
                      setLightboxOpen(true);
                    }}
                    title="Xem toàn màn hình"
                    aria-label="Xem toàn màn hình"
                    className="absolute bottom-3 right-3 z-20 flex size-8 cursor-pointer items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-md transition-colors hover:bg-black/80"
                  >
                    <Maximize2 className="size-3.5" />
                  </button>
                </div>
              ) : (
                <div className="relative h-full w-full">
                  <img
                    src={isProcessing && previewUrl ? previewUrl : garmentImage}
                    alt={isProcessing && previewUrl ? "Ảnh của bạn" : product.name}
                    className={cn(
                      "h-full w-full object-cover transition-all duration-500",
                      !(isProcessing && previewUrl) && "mix-blend-multiply",
                      isProcessing && "scale-[1.02] brightness-75",
                    )}
                  />

                  {/* Processing editorial overlay on the mirror */}
                  {isProcessing && (
                    <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-black/35 px-8 text-center text-white backdrop-blur-[2px]">
                      <p className="text-[10px] font-medium uppercase tracking-[0.24em] text-white/75">
                        Đang dựng fitting
                      </p>
                      <p className="mt-2 font-serif text-[64px] leading-none tracking-[-0.04em] tabular-nums">
                        {progressData.percent}
                        <span className="ml-1 text-[24px] text-white/75">%</span>
                      </p>
                      <div className="mt-5 h-[2px] w-48 overflow-hidden bg-white/25">
                        <div
                          className="h-full bg-white transition-all duration-700 ease-out"
                          style={{ width: `${progressData.percent}%` }}
                        />
                      </div>
                      <p className="mt-3 text-xs tracking-wide text-white/85 tabular-nums">
                        {formatTime(elapsedSeconds)}
                      </p>
                    </div>
                  )}

                  {/* Floating frosted-glass product caption card */}
                  <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 px-5 pb-5">
                    <div className="flex items-end justify-between gap-4 rounded-2xl border border-black/[0.08] bg-white/50 px-4 py-3.5 text-neutral-950 shadow-[0_12px_32px_rgba(0,0,0,0.08)] backdrop-blur-xl">
                      <div className="min-w-0">
                        <h3 className="truncate font-serif text-[20px] leading-tight text-neutral-950">
                          {product.name}
                        </h3>
                        <p className="mt-0.5 truncate text-xs text-neutral-600">
                          {cw?.name || "Màu mặc định"}
                          {size ? ` · Size ${size}` : ""}
                        </p>
                      </div>
                      <p className="shrink-0 text-sm font-semibold text-neutral-950 tabular-nums">
                        {formatVND(product.salePrice ?? product.price)}
                      </p>
                    </div>
                  </div>
                </div>
              )}
            </aside>

            {/* RIGHT — CLEAN GLASS ATELIER CONTROLS */}
            <section className="flex h-full min-h-0 min-w-0 flex-col bg-transparent">
              {/* Single-line Header */}
              <header className="flex items-center justify-between gap-4 border-b border-black/[0.06] px-5 py-4 pr-12 lg:px-6 lg:py-4 lg:pr-12">
                <h2 className="font-serif text-[22px] font-normal tracking-[-0.02em] text-neutral-950 sm:text-[25px]">
                  {dialogMode === "tryon" ? "Phòng thử đồ ảo" : "Lịch sử thử đồ"}
                </h2>

                <nav className="flex shrink-0 items-center gap-5">
                  <button
                    type="button"
                    onClick={() => setDialogMode("tryon")}
                    className={cn(
                      "relative cursor-pointer py-1 text-[11px] font-semibold uppercase tracking-[0.14em] transition-colors",
                      dialogMode === "tryon"
                        ? "text-neutral-950"
                        : "text-neutral-400 hover:text-neutral-800",
                    )}
                  >
                    Thử đồ
                    <span
                      className={cn(
                        "absolute inset-x-0 bottom-0 h-[1.5px] bg-neutral-950 transition-transform duration-300",
                        dialogMode === "tryon" ? "scale-x-100" : "scale-x-0",
                      )}
                    />
                  </button>

                  <button
                    type="button"
                    onClick={() => setDialogMode("history")}
                    className={cn(
                      "relative inline-flex cursor-pointer items-center gap-1.5 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] transition-colors",
                      dialogMode === "history"
                        ? "text-neutral-950"
                        : "text-neutral-400 hover:text-neutral-800",
                    )}
                  >
                    <span>Lịch sử</span>
                    {historyList.length > 0 && (
                      <span className="rounded-full bg-neutral-100 px-1.5 py-0.5 text-[10px] font-semibold leading-none text-neutral-700 tabular-nums">
                        {historyList.length}
                      </span>
                    )}
                    <span
                      className={cn(
                        "absolute inset-x-0 bottom-0 h-[1.5px] bg-neutral-950 transition-transform duration-300",
                        dialogMode === "history" ? "scale-x-100" : "scale-x-0",
                      )}
                    />
                  </button>
                </nav>
              </header>

              {/* Mobile-only compact garment strip (hidden on desktop because mirror shows it) */}
              {dialogMode === "tryon" && (
                <div className="flex items-center gap-3 border-b border-neutral-900/8 bg-white/45 px-5 py-3 backdrop-blur-md lg:hidden">
                  <img
                    src={garmentImage}
                    alt={product.name}
                    className="h-14 w-11 shrink-0 object-cover bg-neutral-200"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-serif text-base text-neutral-950">{product.name}</p>
                    <p className="text-xs text-neutral-500">
                      {formatVND(product.salePrice ?? product.price)}
                      {cw?.name ? ` · ${cw.name}` : ""}
                      {size ? ` · Size ${size}` : ""}
                    </p>
                  </div>
                </div>
              )}

              {/* Scrollable Body */}
              <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4 lg:px-6 lg:py-4">
                {dialogMode === "history" ? (
                  /* HISTORY TAB */
                  <div className="space-y-5">
                    {historyList.length > 0 && (
                      <div className="flex items-center justify-between border-b border-neutral-900/8 pb-3">
                        <p className="text-xs text-neutral-500">
                          Đã lưu {historyList.length} ảnh thử đồ trên tài khoản
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            if (
                              confirm("Bạn có chắc chắn muốn xóa toàn bộ lịch sử thử đồ?")
                            ) {
                              historyList.forEach((it) => deleteTryOnRecord(it.id));
                              setHistoryList([]);
                            }
                          }}
                          className="cursor-pointer text-xs font-medium text-neutral-500 transition-colors hover:text-destructive"
                        >
                          Xóa tất cả
                        </button>
                      </div>
                    )}

                    {historyList.length === 0 ? (
                      <div className="py-16 text-center">
                        <History className="mx-auto size-8 stroke-[1.2] text-neutral-300" />
                        <h4 className="mt-4 font-serif text-xl text-neutral-900">
                          Chưa có lịch sử thử đồ
                        </h4>
                        <p className="mx-auto mt-2 max-w-xs text-xs leading-5 text-neutral-500">
                          Tải lên một bức ảnh ở tab “Thử đồ” để bắt đầu lưu giữ các phối đồ yêu thích.
                        </p>
                        <button
                          type="button"
                          onClick={() => setDialogMode("tryon")}
                          className="mt-6 inline-flex cursor-pointer items-center gap-2 bg-neutral-950 px-5 py-2.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-white transition-opacity hover:opacity-85"
                        >
                          Bắt đầu thử đồ →
                        </button>
                      </div>
                    ) : (
                      <div className="grid gap-x-4 gap-y-6 sm:grid-cols-2">
                        {historyList.map((item) => (
                          <article key={item.id} className="group">
                            <button
                              type="button"
                              onClick={() => {
                                setLightboxItem({
                                  url: item.resultUrl,
                                  originalUrl: item.userImageUrl,
                                  name: item.productName,
                                  price: item.productSalePrice ?? item.productPrice,
                                  slug: item.productSlug,
                                });
                                setLightboxOpen(true);
                              }}
                              className="relative block w-full cursor-zoom-in overflow-hidden bg-neutral-100 text-left"
                            >
                              <div className="aspect-[3/4] overflow-hidden">
                                <img
                                  src={item.resultUrl}
                                  alt={item.productName}
                                  className="h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.03]"
                                />
                              </div>
                              <div className="absolute inset-0 flex items-center justify-center bg-black/15 opacity-0 transition-opacity duration-300 group-hover:opacity-100">
                                <span className="rounded-full bg-white/95 px-3.5 py-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-neutral-950">
                                  Xem fitting
                                </span>
                              </div>
                            </button>

                            <div className="pt-2.5">
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <Link
                                    to="/san-pham/$slug"
                                    params={{ slug: item.productSlug }}
                                    onClick={() => onOpenChange(false)}
                                    className="line-clamp-1 font-serif text-[16px] leading-tight text-neutral-950 hover:underline"
                                  >
                                    {item.productName}
                                  </Link>
                                  <p className="mt-1 text-xs text-neutral-500">
                                    {formatVND(item.productSalePrice ?? item.productPrice)}
                                    {item.size ? ` · Size ${item.size}` : ""}
                                  </p>
                                </div>

                                <button
                                  type="button"
                                  onClick={async () => {
                                    await deleteTryOnRecord(item.id, item.resultUrl);
                                    toast.success("Đã xóa ảnh thử đồ khỏi lịch sử");
                                  }}
                                  className="cursor-pointer p-1 text-neutral-400 transition-colors hover:text-destructive"
                                  title="Xóa khỏi lịch sử"
                                >
                                  <Trash2 className="size-3.5" />
                                </button>
                              </div>
                              <p className="mt-1 text-[11px] text-neutral-400">
                                {new Date(item.createdAt).toLocaleDateString("vi-VN")}
                              </p>
                            </div>
                          </article>
                        ))}
                      </div>
                    )}
                  </div>
                ) : !user ? (
                  /* AUTH GATE */
                  <div className="flex h-full flex-col justify-center py-8">
                    <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-neutral-400">
                      Private fitting
                    </p>
                    <h3 className="mt-2 font-serif text-[28px] leading-tight text-neutral-950">
                      Đăng nhập để trải nghiệm thử đồ ảo.
                    </h3>
                    <p className="mt-2.5 max-w-md text-sm leading-6 text-neutral-500">
                      Ảnh của bạn được xử lý riêng tư để dựng fitting thực tế và lưu lại trong tủ đồ ÉLANE cá nhân.
                    </p>

                    <div className="mt-7 flex flex-wrap items-center gap-4">
                      <Link
                        to="/dang-nhap"
                        search={{ next: getCurrentReturnUrl() }}
                        onClick={() =>
                          savePendingAuthAction({
                            type: "open_tryon",
                            returnTo: getCurrentReturnUrl(),
                            productId: product.id,
                            size,
                            colorwayId: selectedColorwayId,
                          })
                        }
                        className="bg-neutral-950 px-6 py-3 text-[11px] font-semibold uppercase tracking-[0.14em] text-white transition-opacity hover:opacity-85"
                      >
                        Đăng nhập
                      </Link>
                      <Link
                        to="/dang-ky"
                        search={{ next: getCurrentReturnUrl() }}
                        onClick={() =>
                          savePendingAuthAction({
                            type: "open_tryon",
                            returnTo: getCurrentReturnUrl(),
                            productId: product.id,
                            size,
                            colorwayId: selectedColorwayId,
                          })
                        }
                        className="inline-flex items-center gap-2 border border-neutral-300 px-5 py-3 text-[11px] font-semibold uppercase tracking-[0.14em] text-neutral-900 transition-colors hover:border-neutral-950"
                      >
                        Tạo tài khoản →
                      </Link>
                    </div>
                  </div>
                ) : isCompleted && job?.result?.url ? (
                  /* COMPLETED TAB */
                  <div className="flex h-full min-h-0 flex-col justify-between gap-4">
                    <div className="flex min-h-0 flex-1 flex-col gap-4">
                      {/* Mobile inline BeforeAfterSlider */}
                      <div className="lg:hidden">
                        <BeforeAfterSlider
                          resultUrl={job.result.url}
                          originalUrl={job.user_image?.url || previewUrl}
                          alt={product.name}
                          className="mx-auto max-w-[360px]"
                        />
                      </div>

                      <div className="shrink-0">
                        <h3 className="font-serif text-[23px] leading-snug text-neutral-950">
                          Trang phục đã sẵn sàng trên dáng của bạn.
                        </h3>
                      </div>

                      {/* Desktop Frosted-glass Garment Showcase Card */}
                      <div className="hidden min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-white/70 bg-white/55 shadow-[0_12px_32px_rgba(0,0,0,0.06)] backdrop-blur-xl lg:flex">
                        <div className="flex min-h-[180px] flex-1 items-center justify-center overflow-hidden bg-white p-5">
                          <img
                            src={garmentImage}
                            alt={product.name}
                            className="h-full w-full object-contain mix-blend-multiply"
                          />
                        </div>
                        <div className="flex shrink-0 items-end justify-between gap-3 border-t border-black/[0.06] bg-white/65 px-5 py-3.5 backdrop-blur-xl">
                          <div className="min-w-0">
                            <p className="truncate font-serif text-[18px] leading-snug text-neutral-950">
                              {product.name}
                            </p>
                            <p className="mt-0.5 truncate text-xs text-neutral-600">
                              {cw?.name || "Màu mặc định"}
                              {size ? ` · Size ${size}` : ""}
                            </p>
                          </div>
                          <p className="shrink-0 text-sm font-semibold text-neutral-950 tabular-nums">
                            {formatVND(product.salePrice ?? product.price)}
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="shrink-0 space-y-2.5 border-t border-black/[0.06] pt-4">
                      <button
                        type="button"
                        onClick={handleAddToCart}
                        className="flex w-full cursor-pointer items-center justify-center gap-2.5 rounded-xl bg-neutral-950 py-3.5 text-xs font-semibold uppercase tracking-[0.14em] text-white transition-opacity hover:opacity-85"
                      >
                        <ShoppingBag className="size-4 stroke-[1.5]" />
                        <span>Thêm vào giỏ hàng</span>
                      </button>

                      <div className="grid grid-cols-3 gap-2">
                        <a
                          href={job.result.url}
                          download={`elane_tryon_${product.slug}.png`}
                          target="_blank"
                          rel="noreferrer"
                          className="flex items-center justify-center gap-1.5 rounded-xl border border-black/[0.08] bg-white/50 py-2.5 text-[11px] font-medium text-neutral-700 backdrop-blur-xl transition-all hover:border-neutral-900/30 hover:bg-white/75 hover:text-neutral-950"
                        >
                          <Download className="size-3.5" />
                          <span>Tải ảnh</span>
                        </a>
                        <button
                          type="button"
                          onClick={() => {
                            setLightboxItem({
                              url: job.result!.url,
                              originalUrl: job.user_image?.url || previewUrl,
                              name: product.name,
                              price: product.salePrice ?? product.price,
                              slug: product.slug,
                            });
                            setLightboxOpen(true);
                          }}
                          className="flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-black/[0.08] bg-white/50 py-2.5 text-[11px] font-medium text-neutral-700 backdrop-blur-xl transition-all hover:border-neutral-900/30 hover:bg-white/75 hover:text-neutral-950"
                        >
                          <Maximize2 className="size-3.5" />
                          <span>Phóng to</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setJob(null);
                            setJobId(null);
                            clearSelectedPhoto();
                            setElapsedSeconds(0);
                          }}
                          className="flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-black/[0.08] bg-white/50 py-2.5 text-[11px] font-medium text-neutral-700 backdrop-blur-xl transition-all hover:border-neutral-900/30 hover:bg-white/75 hover:text-neutral-950"
                        >
                          <RefreshCw className="size-3.5" />
                          <span>Thử ảnh khác</span>
                        </button>
                      </div>
                    </div>
                  </div>
                ) : isProcessing ? (
                  /* PROCESSING TAB */
                  <div className="flex h-full flex-col justify-center space-y-6 py-4">
                    <div>
                      <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-neutral-400">
                        {formatTime(elapsedSeconds)} · Đang xử lý
                      </p>
                      <h3 className="mt-1.5 font-serif text-[26px] leading-tight text-neutral-950">
                        {progressData.title}
                      </h3>
                      <p className="mt-1.5 text-sm leading-6 text-neutral-500">
                        {progressData.desc}
                      </p>
                    </div>

                    <div className="space-y-3 border-y border-neutral-900/8 py-5">
                      {[
                        ["01", "Phân tích dáng người & ánh sáng", progressData.percent >= 18],
                        ["02", "Bóc tách chất liệu & phom trang phục", progressData.percent >= 42],
                        ["03", "Mô phỏng nếp gấp & xuất ảnh HD", progressData.percent >= 70],
                      ].map(([stepNo, label, reached]) => (
                        <div key={String(stepNo)} className="flex items-center gap-3 text-sm">
                          <span
                            className={cn(
                              "grid size-6 shrink-0 place-items-center rounded-full border text-[10px] font-semibold tabular-nums transition-colors",
                              reached
                                ? "border-neutral-950 bg-neutral-950 text-white"
                                : "border-neutral-200 text-neutral-400",
                            )}
                          >
                            {reached ? <Check className="size-3" /> : stepNo}
                          </span>
                          <span
                            className={cn(
                              reached ? "font-medium text-neutral-950" : "text-neutral-400",
                            )}
                          >
                            {label}
                          </span>
                        </div>
                      ))}
                    </div>

                    <p className="text-xs leading-5 text-neutral-400">
                      Vui lòng giữ cửa sổ này mở trong khi ÉLANE hoàn thiện fitting cho bạn.
                    </p>
                  </div>
                ) : (
                  /* UPLOAD TAB */
                  <div className="flex h-full min-h-0 flex-col justify-between gap-4">
                    <div className="flex min-h-0 flex-1 flex-col gap-4">
                      {(errorMsg || job?.status === "FAILED") && (
                        <div className="flex shrink-0 items-start justify-between gap-3 border border-destructive/25 bg-destructive/5 px-3.5 py-3 text-xs text-destructive">
                          <div className="flex items-start gap-2">
                            <AlertCircle className="mt-0.5 size-4 shrink-0" />
                            <span className="leading-5">
                              {(() => {
                                const raw = errorMsg || job?.error_message;
                                if (
                                  !raw ||
                                  raw.includes("{") ||
                                  raw.includes("code:") ||
                                  raw.includes("Kie") ||
                                  raw.includes("Krea") ||
                                  raw.includes("HTTP") ||
                                  raw.includes("当前服务繁忙")
                                ) {
                                  return "Hệ thống AI hiện đang quá tải hoặc bận xử lý. Quý khách vui lòng thử lại sau ít phút.";
                                }
                                return raw;
                              })()}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setErrorMsg(null);
                              setJob(null);
                              setJobId(null);
                              if (selectedFile) void handleStartTryOn();
                            }}
                            className="shrink-0 cursor-pointer font-semibold underline underline-offset-4"
                          >
                            Thử lại
                          </button>
                        </div>
                      )}

                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={onInputChange}
                        className="hidden"
                        id="tryon-photo-input"
                      />

                      <div className="min-h-[240px] flex-1">
                        {!previewUrl ? (
                          <div
                            onDragOver={onDragOver}
                            onDragLeave={onDragLeave}
                            onDrop={onDrop}
                            onClick={() => fileInputRef.current?.click()}
                            className={cn(
                              "group flex h-full w-full cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed px-6 text-center backdrop-blur-xl transition-all duration-300",
                              isDragging
                                ? "border-neutral-950 bg-white/75"
                                : "border-black/[0.12] bg-white/50 hover:border-neutral-900/40 hover:bg-white/75",
                            )}
                          >
                            <div className="flex size-12 items-center justify-center rounded-full border border-black/[0.1] bg-white/75 backdrop-blur-md transition-transform duration-300 group-hover:scale-105">
                              <Camera className="size-4.5 stroke-[1.4] text-neutral-700" />
                            </div>
                            <h3 className="mt-4 font-serif text-[22px] text-neutral-950">
                              Tải ảnh của bạn
                            </h3>
                            <p className="mt-1.5 text-xs leading-5 text-neutral-500">
                              Kéo thả hoặc chọn ảnh từ thiết bị
                            </p>
                            <p className="mt-4 text-[10px] uppercase tracking-[0.14em] text-neutral-400">
                              JPG · PNG · WebP · ≤ 15MB
                            </p>
                          </div>
                        ) : (
                          <div className="relative h-full w-full overflow-hidden rounded-xl border border-black/[0.08] bg-white/30 shadow-[0_14px_40px_rgba(0,0,0,0.08)]">
                            <img
                              src={previewUrl}
                              alt="Ảnh của bạn"
                              className="h-full w-full object-cover"
                            />
                            <button
                              type="button"
                              onClick={clearSelectedPhoto}
                              className="absolute right-3 top-3 flex size-8 cursor-pointer items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-md transition-colors hover:bg-black/80"
                              aria-label="Xóa ảnh"
                            >
                              <X className="size-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => fileInputRef.current?.click()}
                              className="absolute bottom-3 left-1/2 -translate-x-1/2 cursor-pointer whitespace-nowrap rounded-full border border-black/[0.08] bg-white/80 px-4 py-1.5 text-[11px] font-medium text-neutral-950 shadow-sm backdrop-blur-md transition-colors hover:bg-white"
                            >
                              Đổi ảnh khác
                            </button>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Footer Action */}
                    <div className="flex shrink-0 items-center justify-between gap-4 border-t border-neutral-900/8 pt-4">
                      <button
                        type="button"
                        onClick={() => onOpenChange(false)}
                        className="cursor-pointer text-xs font-medium uppercase tracking-[0.12em] text-neutral-500 transition-colors hover:text-neutral-950"
                      >
                        Hủy
                      </button>

                      <button
                        type="button"
                        disabled={!selectedFile || isSubmitting}
                        onClick={() => void handleStartTryOn()}
                        className={cn(
                          "inline-flex items-center justify-center gap-2 rounded-xl px-6 py-3.5 text-xs font-semibold uppercase tracking-[0.14em] transition-all",
                          selectedFile && !isSubmitting
                            ? "cursor-pointer bg-neutral-950 text-white hover:opacity-85 active:scale-[0.99]"
                            : "cursor-not-allowed bg-neutral-900/8 text-neutral-400",
                        )}
                      >
                        <span>Bắt đầu thử đồ</span>
                        <span>→</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </section>
          </div>
        </DialogContent>
      </Dialog>

      <TryOnImageLightbox
        open={lightboxOpen}
        onOpenChange={setLightboxOpen}
        imageUrl={lightboxItem?.url || (job?.result?.url ?? "")}
        originalUrl={lightboxItem?.originalUrl ?? job?.user_image?.url ?? previewUrl}
        productName={lightboxItem?.name ?? product.name}
        productPrice={lightboxItem?.price ?? (product.salePrice ?? product.price)}
        productSlug={lightboxItem?.slug ?? product.slug}
        onAddToCart={handleAddToCart}
      />
    </>
  );
}
