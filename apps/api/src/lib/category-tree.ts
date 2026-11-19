export type CatNode = { id: string; parentId: string | null; additionalParentIds?: string[] };

export function withAdditionalParents<T extends CatNode>(
  nodes: T[],
  links: Array<{ parentId: string; childId: string }>,
) {
  const extras = new Map<string, string[]>();
  for (const { parentId, childId } of links) {
    const parents = extras.get(childId) ?? [];
    parents.push(parentId);
    extras.set(childId, parents);
  }
  return nodes.map((node) => ({
    ...node,
    additionalParentIds: (extras.get(node.id) ?? []).filter((id) => id !== node.parentId),
  }));
}

function parentIds(node: CatNode) {
  return new Set([node.parentId, ...(node.additionalParentIds ?? [])]);
}

export function collectDescendantIds(nodes: CatNode[], rootId: string): string[] {
  const byParent = new Map<string | null, string[]>();
  for (const n of nodes) {
    for (const parent of parentIds(n)) {
      const list = byParent.get(parent) ?? [];
      list.push(n.id);
      byParent.set(parent, list);
    }
  }
  const out: string[] = [];
  const seen = new Set([rootId]);
  const stack = [...(byParent.get(rootId) ?? [])];
  while (stack.length) {
    const id = stack.pop()!;
    if (seen.has(id)) continue;
    seen.add(id);
    out.push(id);
    for (const child of byParent.get(id) ?? []) stack.push(child);
  }
  return out;
}

export function wouldCreateCycle(nodes: CatNode[], nodeId: string, newParentId: string | null): boolean {
  if (newParentId === null) return false;
  if (newParentId === nodeId) return true;
  const descendants = new Set(collectDescendantIds(nodes, nodeId));
  return descendants.has(newParentId);
}

export function enrichTree<T extends CatNode>(
  nodes: T[],
): Array<T & { depth: number; child_count: number; is_leaf: boolean }> {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const childCount = new Map<string, number>();
  for (const n of nodes) {
    for (const parent of parentIds(n)) {
      if (parent) childCount.set(parent, (childCount.get(parent) ?? 0) + 1);
    }
  }
  function depthOf(id: string, seen = new Set<string>()): number {
    const n = byId.get(id);
    if (!n?.parentId) return 0;
    if (seen.has(id)) return 0; // ponytail: broken cycle → treat as root
    seen.add(id);
    return 1 + depthOf(n.parentId, seen);
  }
  return nodes.map((n) => {
    const cc = childCount.get(n.id) ?? 0;
    return { ...n, depth: depthOf(n.id), child_count: cc, is_leaf: cc === 0 };
  });
}

export function sortTreeOrder<T extends CatNode & { sortOrder?: number; name?: string }>(nodes: T[]): T[] {
  const byParent = new Map<string | null, T[]>();
  for (const n of nodes) {
    const list = byParent.get(n.parentId) ?? [];
    list.push(n);
    byParent.set(n.parentId, list);
  }
  for (const list of byParent.values()) {
    list.sort(
      (a, b) =>
        (a.sortOrder ?? 0) - (b.sortOrder ?? 0) ||
        (a.name ?? "").localeCompare(b.name ?? "", "vi"),
    );
  }
  const out: T[] = [];
  function walk(parentId: string | null) {
    for (const n of byParent.get(parentId) ?? []) {
      out.push(n);
      walk(n.id);
    }
  }
  walk(null);
  return out;
}

/**
 * Tính tổng số sản phẩm cho từng danh mục bao gồm cả sản phẩm của toàn bộ danh mục con.
 */
export function rollupProductCounts(
  nodes: CatNode[],
  productIdsByCat: Map<string, Iterable<string>>,
): Map<string, number> {
  const out = new Map<string, number>();
  for (const n of nodes) {
    const descendantIds = collectDescendantIds(nodes, n.id);
    const subtreeIds = [n.id, ...descendantIds];
    const uniqueProducts = new Set<string>();
    for (const id of subtreeIds) {
      const pids = productIdsByCat.get(id);
      if (pids) {
        for (const pid of pids) uniqueProducts.add(pid);
      }
    }
    out.set(n.id, uniqueProducts.size);
  }
  return out;
}
