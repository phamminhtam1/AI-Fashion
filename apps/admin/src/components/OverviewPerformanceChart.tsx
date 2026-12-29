import { useId, useEffect, useMemo, useState } from "react";
import { Area, Bar, CartesianGrid, ComposedChart, Line, ReferenceDot, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { adminApi } from "@/lib/api";
import type { OverviewExt } from "./overview-shared";
import { cn } from "@/lib/utils";

type Metric = "revenue" | "orders" | "items";
type Row = { label: string; revenue: number; orders: number; items: number; date?: string; hour?: string };
type PlotRow = Row & { previous: number | null; previousLabel: string };
const INK = "var(--ink)";
const LABELS: Record<Metric, string> = { revenue: "Doanh thu", orders: "Đơn hàng", items: "Sản phẩm bán" };
const dateLabel = (date: string) => date.slice(8, 10) + "/" + date.slice(5, 7);
const formatValue = (value: number, metric: Metric, average = false) =>
  value.toLocaleString("vi-VN", { maximumFractionDigits: average && metric !== "revenue" ? 1 : 0 }) + (metric === "revenue" ? " ₫" : metric === "orders" ? " đơn" : " sản phẩm");

export function OverviewPerformanceChart({ data, metric, onMetricChange, from, to, loading, hasData }: {
  data: Row[]; metric: Metric; onMetricChange: (metric: Metric) => void;
  from: string; to: string; loading: boolean; hasData: boolean;
}) {
  const paint = useId().replace(/:/g, "");
  const [view, setView] = useState<"line" | "bar">("line");
  const [compare, setCompare] = useState(true);
  const [comparison, setComparison] = useState<{ key: string; data: OverviewExt } | null>(null);
  const [comparisonError, setComparisonError] = useState("");
  const singleDay = from === to;
  const rangeKey = `${from}/${to}`;
  const priorRange = useMemo(() => {
    const first = new Date(`${from}T00:00:00Z`);
    const days = Math.round((Date.parse(`${to}T00:00:00Z`) - first.getTime()) / 86400000) + 1;
    return {
      from: new Date(first.getTime() - days * 86400000).toISOString().slice(0, 10),
      to: new Date(first.getTime() - 86400000).toISOString().slice(0, 10),
    };
  }, [from, to]);

  useEffect(() => {
    if (!compare) return;
    let cancelled = false;
    setComparisonError("");
    adminApi.overview(priorRange).then((response) => {
      if (!cancelled) setComparison({ key: rangeKey, data: response as OverviewExt });
    }).catch(() => { if (!cancelled) setComparisonError(rangeKey); });
    return () => { cancelled = true; };
  }, [compare, rangeKey, priorRange]);

  const prior = comparison?.key === rangeKey ? comparison.data : null;
  const rows: PlotRow[] = useMemo(() => {
    const days = new Map((prior?.revenue_by_day ?? []).map((row) => [row.date, row]));
    const items = new Map((prior?.items_sold_by_day ?? []).map((row) => [row.date, row.sold]));
    const hours = new Map((prior?.revenue_by_hour ?? []).map((row) => [row.hour, row]));
    return data.map((row, index) => {
      const priorDate = new Date(`${priorRange.from}T00:00:00Z`);
      priorDate.setUTCDate(priorDate.getUTCDate() + index);
      const key = priorDate.toISOString().slice(0, 10);
      const previous = singleDay ? hours.get(row.hour ?? "")?.[metric] ?? 0
        : metric === "items" ? items.get(key) ?? 0 : days.get(key)?.[metric] ?? 0;
      return { ...row, previous: compare && prior ? Number(previous) : null, previousLabel: singleDay ? `${dateLabel(priorRange.from)} · ${row.label}` : dateLabel(key) };
    });
  }, [data, prior, priorRange, singleDay, metric, compare]);
  const total = rows.reduce((sum, row) => sum + Number(row[metric]), 0);
  const average = rows.length ? total / rows.length : 0;
  const peak = rows.reduce<PlotRow | null>((best, row) => !best || row[metric] > best[metric] ? row : best, null);
  const previousTotal = prior ? rows.reduce((sum, row) => sum + (row.previous ?? 0), 0) : null;
  const delta = previousTotal && previousTotal > 0 ? (total - previousTotal) / previousTotal * 100 : null;
  const showComparison = compare && prior !== null;

  return <>
    <div className="flex flex-wrap items-center justify-between gap-3 px-5 pt-5 sm:px-7">
      <div><h2 className="admin-section-title text-[#1d1d1f]">{singleDay ? "Hiệu quả theo giờ" : "Hiệu quả theo ngày"}</h2><p className="mt-1 text-xs text-[var(--muted-foreground)]">{dateLabel(from)} – {dateLabel(to)}</p></div>
      <div role="tablist" aria-label="Chỉ số biểu đồ" className="glass-selector inline-flex max-w-full">
        {(Object.keys(LABELS) as Metric[]).map((key) => <button key={key} role="tab" aria-selected={metric === key} onClick={() => onMetricChange(key)} className={cn("min-h-8 rounded-lg px-3 text-xs font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2", metric === key ? "bg-white text-[#1d1d1f] shadow-xs" : "text-[var(--muted-foreground)] hover:text-black")}>{LABELS[key]}</button>)}
      </div>
    </div>

    <div className="grid grid-cols-2 gap-x-5 gap-y-4 px-5 py-6 sm:px-7 sm:items-center sm:grid-cols-[1.5fr_1fr_1fr]">
      <div className="col-span-2 sm:col-span-1">
        <p className="text-xs text-[var(--muted-foreground)]">{LABELS[metric]} trong kỳ</p>
        <p className="mt-1 text-[clamp(1.5rem,2.3vw,2.125rem)] leading-tight font-semibold tracking-tight tabular-nums text-[#1d1d1f]">{loading ? "…" : formatValue(total, metric)}</p>
        {compare && prior && !loading && <p className="mt-1 text-xs text-[var(--muted-foreground)]">
          {delta !== null ? <><span className={cn("font-medium", delta > 0 ? "text-[var(--ink)]" : delta < 0 ? "text-[#b54739]" : "")}>{delta > 0 ? "+" : ""}{delta.toLocaleString("vi-VN", { maximumFractionDigits: 1 })}%</span> so với kỳ trước</> : previousTotal === 0 && total > 0 ? "Kỳ trước chưa phát sinh" : "Không thay đổi so với kỳ trước"}
        </p>}
      </div>
      <div className="sm:border-l sm:border-black/[0.07] sm:pl-5"><p className="text-xs text-[var(--muted-foreground)]">Trung bình / {singleDay ? "giờ" : "ngày"}</p><p className="mt-1.5 text-base sm:text-xl font-semibold tabular-nums text-[#1d1d1f]">{loading ? "…" : formatValue(average, metric, true)}</p></div>
      <div className="border-l border-black/[0.07] pl-5"><p className="text-xs text-[var(--muted-foreground)]">{singleDay ? "Giờ" : "Ngày"} cao nhất{peak && peak[metric] > 0 ? ` · ${peak.label}` : ""}</p><p className="mt-1.5 text-base sm:text-xl font-semibold tabular-nums text-[#1d1d1f]">{loading ? "…" : peak ? formatValue(peak[metric], metric) : "—"}</p></div>
    </div>

    <div className="flex flex-wrap items-center justify-between gap-3 px-5 pb-3 sm:px-7">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-[var(--muted-foreground)]">
        <span className="inline-flex items-center gap-2"><span className="h-0.5 w-4 bg-[var(--ink)]" />Kỳ hiện tại</span>
        {showComparison && <span className="inline-flex items-center gap-2"><span className="w-4 border-t-2 border-dashed border-[var(--muted-foreground)]" />Kỳ trước · {dateLabel(priorRange.from)}–{dateLabel(priorRange.to)}</span>}
        {compare && !prior && <span aria-live="polite">{comparisonError === rangeKey ? "Chưa tải được kỳ trước" : "Đang tải kỳ trước…"}</span>}
      </div>
      <div className="flex items-center gap-3">
        <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-[#50555a]"><input type="checkbox" checked={compare} onChange={(event) => setCompare(event.target.checked)} className="glass-switch" />So sánh kỳ trước</label>
        <div className="glass-selector inline-flex" aria-label="Kiểu biểu đồ">
          {(["line", "bar"] as const).map((style) => <button key={style} type="button" aria-pressed={view === style} onClick={() => setView(style)} className={cn("min-h-7 rounded-md px-2.5 text-xs transition-colors", view === style ? "bg-[#ededee] font-medium text-[#1d1d1f]" : "text-[var(--muted-foreground)] hover:text-black")}>{style === "line" ? "Đường" : "Cột"}</button>)}
        </div>
      </div>
    </div>

    <div className="h-[220px] w-full px-2 pb-2 sm:h-[250px] sm:px-3" role="img" aria-label={`${LABELS[metric]} từ ${from} đến ${to}; ${showComparison ? "có so sánh kỳ trước" : "kỳ hiện tại"}`}>
      {loading && !hasData ? <div className="flex h-full items-center justify-center text-sm text-[var(--muted-foreground)]">Đang tải dữ liệu…</div> : <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={rows} margin={{ top: 14, right: 18, left: 0, bottom: 4 }}>
          <defs>
            <linearGradient id={paint + "stroke"}>
              <stop stopColor="var(--detail)" />
              <stop offset="55%" stopColor="var(--ink)" />
              <stop offset="100%" stopColor="var(--detail)" />
            </linearGradient>
            <linearGradient id={paint + "water"} x2="0" y2="1">
              <stop stopColor="var(--detail)" stopOpacity={view === "line" ? 0.34 : 0.95} />
              <stop offset="100%" stopColor="var(--tint)" stopOpacity={view === "line" ? 0 : 0.35} />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} stroke="#888888" strokeOpacity={0.2} strokeDasharray="2 5" />
          <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fill: "var(--muted-foreground)", fontSize: 11 }} minTickGap={48} tickMargin={10} />
          <YAxis axisLine={false} tickLine={false} tick={{ fill: "var(--muted-foreground)", fontSize: 11 }} tickCount={5} allowDecimals={false} width={metric === "revenue" ? 55 : 38} domain={[0, "auto"]} tickFormatter={(value: number) => metric !== "revenue" ? value.toLocaleString("vi-VN") : value >= 1e9 ? `${+(value / 1e9).toFixed(1)} tỷ` : value >= 1e6 ? `${+(value / 1e6).toFixed(1)}tr` : value >= 1e3 ? `${+(value / 1e3).toFixed(1)}k` : String(value)} />
          <Tooltip cursor={{ stroke: "#a9afb4", strokeDasharray: "3 3", strokeWidth: 1 }} content={({ active, payload }) => {
            const row = payload?.[0]?.payload as PlotRow | undefined;
            if (!active || !row) return null;
            return <div className="glass-readout p-3 text-xs">
              <p className="mb-2 font-medium text-[var(--muted-foreground)]">{singleDay ? `Khung giờ ${row.label}` : `Ngày ${row.label}`}</p>
              <div className="flex items-center justify-between gap-5"><span className="text-[var(--ink)]">{LABELS[metric]}</span><strong className="tabular-nums text-[#1d1d1f]">{formatValue(Number(row[metric]), metric)}</strong></div>
              {showComparison && <div className="mt-2 flex justify-between gap-5 text-[var(--muted-foreground)]"><span>Kỳ trước · {row.previousLabel}</span><span className="tabular-nums">{formatValue(row.previous ?? 0, metric)}</span></div>}
              {metric === "revenue" && <p className="mt-2 border-t border-[#eceeef] pt-2 text-[var(--muted-foreground)]">{row.orders.toLocaleString("vi-VN")} đơn · {row.items.toLocaleString("vi-VN")} sản phẩm đã bán</p>}
            </div>;
          }} />
          {showComparison && <Line name="Kỳ trước" type="monotone" dataKey="previous" stroke="var(--muted-foreground)" strokeWidth={2} strokeDasharray="5 5" dot={false} activeDot={false} isAnimationActive={false} />}
          {view === "line" ? <Area name="Kỳ hiện tại" type="monotone" dataKey={metric} stroke={`url(#${paint}stroke) ${INK}`} strokeWidth={3} fill={`url(#${paint}water)`} fillOpacity={1} dot={false} activeDot={{ r: 5, fill: INK, stroke: "white", strokeWidth: 2 }} isAnimationActive={false} /> : <Bar name="Kỳ hiện tại" dataKey={metric} fill={`url(#${paint}water)`} radius={[9, 9, 3, 3]} maxBarSize={22} isAnimationActive={false} />}
          {hasData && peak && peak[metric] > 0 && <ReferenceDot x={peak.label} y={peak[metric]} r={6} fill={INK} stroke="white" strokeWidth={3} />}
        </ComposedChart>
      </ResponsiveContainer>}
    </div>
    {!loading && !hasData && <p className="px-5 pb-4 text-xs text-[var(--muted-foreground)]">Chưa có dữ liệu trong khoảng thời gian này.</p>}
  </>;
}
