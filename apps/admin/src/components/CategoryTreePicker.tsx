import { Check, ChevronDown, ChevronRight, Folder, FolderOpen, Layers, Plus, Search, Tag } from "lucide-react";
import { useId, useMemo, useRef, useState, type ReactNode } from "react";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

export type TreeCategory = { id: string; name: string; slug: string; parent_id?: string | null; linked_child_ids?: string[] };
export type ProductCategoryNode<T extends TreeCategory = TreeCategory> = { category: T; children: ProductCategoryNode<T>[] };

export function buildCategoryTree<T extends TreeCategory>(
  categories: T[],
  includeLinks = false,
): ProductCategoryNode<T>[] {
  const nodes = new Map<string, ProductCategoryNode<T>>();
  for (const c of categories) {
    nodes.set(c.id, { category: c, children: [] });
  }
  const roots: ProductCategoryNode<T>[] = [];
  for (const c of categories) {
    const node = nodes.get(c.id)!;
    const parent = c.parent_id ? nodes.get(c.parent_id) : undefined;
    if (parent) {
      parent.children.push(node);
    } else {
      roots.push(node);
    }
  }
  if (includeLinks) {
    for (const node of nodes.values()) {
      const childIds = new Set(node.children.map(({ category }) => category.id));
      for (const id of node.category.linked_child_ids ?? []) {
        const child = nodes.get(id);
        if (!child || childIds.has(id)) continue;
        childIds.add(id);
        node.children.push(child);
      }
    }
  }
  return roots;
}

export function getCategoryPath(
  catId: string | undefined | null,
  categories: TreeCategory[],
): string {
  if (!catId) return "";
  const cat = categories.find((c) => c.id === catId || c.slug === catId);
  if (!cat) return "";
  const parts: string[] = [cat.name];
  let cur = cat;
  const visited = new Set<string>([cur.id]);
  while (cur.parent_id) {
    const parent = categories.find((c) => c.id === cur.parent_id);
    if (!parent || visited.has(parent.id)) break;
    visited.add(parent.id);
    parts.unshift(parent.name);
    cur = parent;
  }
  return parts.join(" > ");
}

function searchable(value: string) {
  return value.toLowerCase().normalize("NFD").replace(/\p{Diacritic}/gu, "").replace(/đ/g, "d");
}

export function CategoryTreePicker({
  label,
  categories,
  selectableIds,
  value,
  placeholder,
  emptyOption,
  disabled,
  onChange,
}: {
  label: string;
  categories: TreeCategory[];
  selectableIds: ReadonlySet<string>;
  value?: string;
  placeholder: string;
  emptyOption?: string;
  disabled?: boolean;
  onChange: (id: string) => void;
}) {
  const labelId = useId();
  const valueId = useId();
  const searchRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());
  const tree = useMemo(() => buildCategoryTree(categories), [categories]);
  const query = searchable(search.trim());
  const selectedPath = getCategoryPath(value, categories).replaceAll(" > ", " › ");

  function visibleNodes(nodes: ProductCategoryNode[], path = ""): ProductCategoryNode[] {
    return nodes.flatMap(({ category, children }) => {
      const nextPath = `${path} ${category.name}`;
      const visibleChildren = visibleNodes(children, nextPath);
      return visibleChildren.length || (selectableIds.has(category.id) && searchable(nextPath).includes(query))
        ? [{ category, children: visibleChildren }]
        : [];
    });
  }

  function changeOpen(next: boolean) {
    setOpen(next);
    if (!next) {
      setSearch("");
      return;
    }
    const ids = new Set(tree.map(({ category }) => category.id));
    const byId = new Map(categories.map((category) => [category.id, category]));
    let parent = value ? byId.get(value)?.parent_id : null;
    while (parent && !ids.has(parent)) {
      ids.add(parent);
      parent = byId.get(parent)?.parent_id;
    }
    setExpanded(ids);
  }

  function choose(id: string) {
    onChange(id);
    changeOpen(false);
  }

  function renderNodes(nodes: ProductCategoryNode[], nested = false): ReactNode {
    return (
      <ul className={cn("space-y-1", nested && "ml-4 mt-1 border-l border-border pl-2")}>
        {nodes.map(({ category, children }) => {
          const branch = children.length > 0;
          const isExpanded = branch && (Boolean(query) || expanded.has(category.id));
          const Icon = branch ? isExpanded ? FolderOpen : Folder : Tag;
          const selected = value === category.id;
          const selectable = selectableIds.has(category.id);
          return (
            <li key={category.id}>
              <div className={cn("flex items-center gap-1 rounded-md", selected && "bg-secondary")}>
                {branch ? (
                  <button type="button" aria-expanded={isExpanded}
                    aria-label={`${isExpanded ? "Thu gọn" : "Mở rộng"} ${category.name}`}
                    disabled={Boolean(query)}
                    onClick={() => setExpanded((previous) => {
                      const next = new Set(previous);
                      if (next.has(category.id)) next.delete(category.id);
                      else next.add(category.id);
                      return next;
                    })}
                    className="grid size-9 shrink-0 cursor-pointer place-items-center rounded-md text-muted-foreground hover:bg-secondary focus-visible:outline-2 focus-visible:outline-ring disabled:cursor-default">
                    <ChevronRight className={cn("size-4 transition-transform motion-reduce:transition-none", isExpanded && "rotate-90")} />
                  </button>
                ) : <span className="size-9 shrink-0" />}
                <button type="button" disabled={!selectable} aria-pressed={selected}
                  onClick={() => choose(category.id)}
                  className={cn("flex min-h-9 min-w-0 flex-1 items-center gap-2 rounded-md py-1.5 pr-2 text-left text-sm focus-visible:outline-2 focus-visible:outline-ring",
                    selected ? "font-semibold" : "enabled:hover:bg-secondary/60",
                    selectable ? "cursor-pointer" : "text-muted-foreground")}>
                  <Icon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
                  <span className="min-w-0 flex-1 wrap-anywhere">{category.name}</span>
                  {selected && <Check aria-hidden="true" className="size-4 shrink-0" />}
                </button>
              </div>
              {isExpanded && renderNodes(children, true)}
            </li>
          );
        })}
      </ul>
    );
  }

  const nodes = open ? visibleNodes(tree) : [];
  return (
    <>
      <span id={labelId} className="sr-only">{label}</span>
      <Popover open={open} onOpenChange={changeOpen}>
        <PopoverTrigger asChild>
          <button type="button" aria-labelledby={`${labelId} ${valueId}`} disabled={disabled}
            className="mt-2 flex h-10 w-full cursor-pointer items-center gap-2 rounded-md border border-input bg-background px-3 text-left text-sm hover:border-muted-foreground/70 focus-visible:outline-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-55">
            {emptyOption ? <Layers aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" /> : <Plus aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />}
            <span id={valueId} className={cn("min-w-0 flex-1 truncate", !selectedPath && !emptyOption && "text-muted-foreground")}>
              {selectedPath || (value === "" ? emptyOption : undefined) || placeholder}
            </span>
            <ChevronDown aria-hidden="true" className={cn("size-4 shrink-0 text-muted-foreground transition-transform motion-reduce:transition-none", open && "rotate-180")} />
          </button>
        </PopoverTrigger>
        <PopoverContent align="start" sideOffset={6} collisionPadding={12}
          onOpenAutoFocus={(event) => { event.preventDefault(); searchRef.current?.focus(); }}
          className="w-[min(var(--radix-popover-trigger-width),30rem)] max-w-[var(--radix-popover-content-available-width)] overflow-hidden rounded-lg p-0 shadow-md motion-reduce:animate-none">
          <div className="relative border-b border-border p-2.5">
            <Search aria-hidden="true" className="pointer-events-none absolute left-5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input ref={searchRef} value={search} onChange={(event) => setSearch(event.target.value)}
              aria-label={`Tìm trong ${label.toLocaleLowerCase("vi")}`} placeholder="Tìm danh mục" className="h-9 pl-8" />
          </div>
          <div className="max-h-[min(19rem,calc(var(--radix-popover-content-available-height)-4rem))] overflow-y-auto overscroll-contain p-2">
            {emptyOption && !query && (
              <button type="button" aria-pressed={value === ""} onClick={() => choose("")}
                className={cn("mb-1 flex min-h-9 w-full cursor-pointer items-center gap-2 rounded-md px-2 text-left text-sm hover:bg-secondary/60 focus-visible:outline-2 focus-visible:outline-ring", value === "" && "bg-secondary font-semibold")}>
                <Layers aria-hidden="true" className="size-4 text-muted-foreground" />
                <span className="flex-1">{emptyOption}</span>
                {value === "" && <Check aria-hidden="true" className="size-4" />}
              </button>
            )}
            {nodes.length > 0 ? renderNodes(nodes) : (
              <p role="status" className="px-2 py-3 text-sm text-muted-foreground">
                {query ? "Không tìm thấy danh mục phù hợp." : "Không có danh mục để chọn."}
              </p>
            )}
          </div>
        </PopoverContent>
      </Popover>
    </>
  );
}
