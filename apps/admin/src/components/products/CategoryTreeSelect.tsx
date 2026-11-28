import { useEffect, useMemo, useState, type MouseEvent, type ReactNode } from "react";
import { Check, ChevronDown, ChevronRight, Folder, Search, Tag, X } from "lucide-react";

import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { buildCategoryTree, getCategoryPath } from "@/components/CategoryTreePicker";
import type { ProductCategoryNode, ProductFilterCategory } from "./types";

export function CategoryTreeSelect({
  value,
  onChange,
  categories,
  placeholder = "Chọn danh mục",
  className,
}: {
  value: string;
  onChange: (id: string, path: string) => void;
  categories: ProductFilterCategory[];
  placeholder?: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => {
    return new Set(categories.filter((c) => !c.is_leaf || (c.child_count ?? 0) > 0).map((c) => c.id));
  });

  useEffect(() => {
    if (categories.length > 0) {
      setExpandedIds(new Set(categories.filter((c) => !c.is_leaf || (c.child_count ?? 0) > 0).map((c) => c.id)));
    }
  }, [categories]);

  const tree = useMemo(() => buildCategoryTree(categories), [categories]);

  const selectedCategory = useMemo(() => {
    return categories.find((c) => c.id === value || c.slug === value);
  }, [value, categories]);

  const selectedPath = useMemo(() => {
    return getCategoryPath(value, categories);
  }, [value, categories]);

  const searchResults = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return null;
    return categories.filter((c) => {
      const path = getCategoryPath(c.id, categories).toLowerCase();
      return path.includes(q) || c.name.toLowerCase().includes(q);
    });
  }, [search, categories]);

  const toggleExpand = (id: string, e: MouseEvent) => {
    e.stopPropagation();
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const expandAll = () => {
    setExpandedIds(new Set(categories.map((c) => c.id)));
  };

  const collapseAll = () => {
    setExpandedIds(new Set());
  };

  const handleSelect = (category: ProductFilterCategory) => {
    if (!category.is_leaf && (category.child_count ?? 0) > 0) {
      setExpandedIds((prev) => {
        const next = new Set(prev);
        next.add(category.id);
        return next;
      });
      return;
    }
    const path = getCategoryPath(category.id, categories);
    onChange(category.id, path);
    setOpen(false);
    setSearch("");
  };

  const renderTreeNodes = (nodes: ProductCategoryNode[], depth = 0): ReactNode => {
    return (
      <ul className={cn("space-y-0.5", depth > 0 && "ml-3.5 border-l border-slate-200/90 pl-2 mt-0.5")}>
        {nodes.map(({ category, children }) => {
          const hasChildren = children.length > 0 || (!category.is_leaf && (category.child_count ?? 0) > 0);
          const isExpanded = expandedIds.has(category.id);
          const isSelected = value === category.id || value === category.slug;

          return (
            <li key={category.id}>
              {hasChildren ? (
                <div
                  onClick={(e) => toggleExpand(category.id, e)}
                  className="group flex items-center justify-between gap-1.5 rounded-xs px-2 py-1.5 text-xs font-bold text-slate-800 hover:bg-slate-100 cursor-pointer select-none transition-colors"
                >
                  <div className="flex items-center gap-1.5 min-w-0">
                    <button
                      type="button"
                      aria-label={isExpanded ? "Thu gọn" : "Mở rộng"}
                      className="flex size-4 shrink-0 items-center justify-center rounded-xs text-slate-400 group-hover:text-slate-600 transition-colors"
                    >
                      <ChevronRight
                        className={cn("size-3.5 transition-transform duration-150", isExpanded && "rotate-90 text-slate-700")}
                      />
                    </button>
                    <Folder className="size-3.5 shrink-0 text-amber-600" />
                    <span className="truncate tracking-wide">{category.name}</span>
                  </div>
                  <span className="text-[11px] font-normal text-slate-400 shrink-0">
                    {children.length} mục con
                  </span>
                </div>
              ) : (
                <div
                  onClick={() => handleSelect(category)}
                  className={cn(
                    "flex items-center justify-between gap-2 rounded-xs px-2 py-1.5 text-xs font-semibold transition-colors cursor-pointer select-none",
                    isSelected
                      ? "bg-[#1d1d1f] text-white shadow-2xs"
                      : "text-slate-700 hover:bg-slate-100 hover:text-slate-900",
                  )}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <Tag className={cn("size-3 shrink-0", isSelected ? "text-white" : "text-slate-400")} />
                    <span className="truncate">{category.name}</span>
                  </div>
                  {isSelected && <Check className="size-3.5 shrink-0 text-white" />}
                </div>
              )}

              {hasChildren && isExpanded && children.length > 0 && (
                renderTreeNodes(children, depth + 1)
              )}
            </li>
          );
        })}
      </ul>
    );
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          className={cn(
            "flex h-9 w-full items-center justify-between rounded-xs border border-slate-200 bg-white px-2.5 text-sm font-semibold text-slate-900 outline-none transition-colors hover:border-slate-300 focus:border-[#1d1d1f] focus:ring-1 focus:ring-[#1d1d1f] cursor-pointer text-left",
            className,
          )}
        >
          <span className="flex items-center gap-2 min-w-0 truncate">
            {selectedCategory ? (
              <>
                <Tag className="size-3.5 shrink-0 text-slate-500" />
                <span className="truncate">{selectedPath || selectedCategory.name}</span>
              </>
            ) : (
              <span className="font-normal text-slate-400">{placeholder}</span>
            )}
          </span>
          <ChevronDown className="size-3.5 text-slate-400 shrink-0 ml-1.5" />
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className="w-[320px] sm:w-[360px] p-2.5 rounded-xs border border-slate-200 bg-white shadow-xl z-50"
      >
        <div className="relative mb-2">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-slate-400" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm kiếm danh mục..."
            className="h-8 rounded-xs pl-8 pr-7 text-xs font-semibold border-slate-200 focus:border-[#1d1d1f]"
            autoFocus
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch("")}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
            >
              <X className="size-3.5" />
            </button>
          )}
        </div>

        {!search && (
          <div className="flex items-center justify-between px-1 pb-1.5 mb-1.5 border-b border-slate-100 text-[11px] text-slate-500 font-medium">
            <span>Cây phân cấp danh mục</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={expandAll}
                className="hover:text-slate-900 transition-colors cursor-pointer"
              >
                Mở rộng
              </button>
              <span>•</span>
              <button
                type="button"
                onClick={collapseAll}
                className="hover:text-slate-900 transition-colors cursor-pointer"
              >
                Thu gọn
              </button>
            </div>
          </div>
        )}

        {searchResults ? (
          <div className="max-h-64 overflow-y-auto pr-1 space-y-0.5">
            {searchResults.length === 0 ? (
              <div className="py-6 text-center text-xs text-slate-500">
                Không tìm thấy danh mục phù hợp
              </div>
            ) : (
              searchResults.map((cat) => {
                const path = getCategoryPath(cat.id, categories);
                const isSelected = value === cat.id || value === cat.slug;
                const isLeaf = cat.is_leaf ?? true;
                return (
                  <div
                    key={cat.id}
                    onClick={() => isLeaf && handleSelect(cat)}
                    className={cn(
                      "flex items-center justify-between gap-2 rounded-xs px-2 py-1.5 text-xs transition-colors select-none",
                      !isLeaf ? "opacity-60 cursor-not-allowed bg-slate-50 text-slate-500" : "cursor-pointer",
                      isLeaf && isSelected && "bg-[#1d1d1f] text-white font-semibold",
                      isLeaf && !isSelected && "hover:bg-slate-100 text-slate-700",
                    )}
                  >
                    <div className="flex items-center gap-1.5 min-w-0">
                      {isLeaf ? (
                        <Tag className={cn("size-3 shrink-0", isSelected ? "text-white" : "text-slate-400")} />
                      ) : (
                        <Folder className="size-3.5 shrink-0 text-amber-600" />
                      )}
                      <span className="truncate">
                        {path}
                        {!isLeaf && " (Mục cha)"}
                      </span>
                    </div>
                    {isLeaf && isSelected && <Check className="size-3.5 shrink-0 text-white" />}
                  </div>
                );
              })
            )}
          </div>
        ) : (
          <div className="max-h-72 overflow-y-auto pr-1">
            {tree.length > 0 ? (
              renderTreeNodes(tree)
            ) : (
              <div className="py-6 text-center text-xs text-slate-500">
                Chưa có danh mục nào
              </div>
            )}
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}
