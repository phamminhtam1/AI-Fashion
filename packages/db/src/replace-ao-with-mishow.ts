import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import postgres from "postgres";

const topsCategories = [
  ["blouses", "Blouses", 221],
  ["jackets-and-coats", "Jackets & Coats", 115],
  ["knit-shirt", "Knit Shirt", 234],
  ["puffer-jacket", "Puffer Jacket", 23],
  ["shirts", "Shirts", 128],
  ["suit-sets", "Suit Sets", 113],
  ["sweatshirts-and-hoodies", "Sweatshirts & Hoodies", 6],
  ["t-shirts", "T-shirts", 132],
  ["ao-khoac-dai", "Áo khoác dài", 3],
  ["ao-khoac-trench", "Áo khoác Trench", 11],
  ["tank-tops", "Tank Tops", 4],
  ["vests", "Vests", 7],
  ["ao-khoac-len", "Áo khoác len", 6],
] as const;

type Variant = {
  id: number; sku: string | null; title: string; color: string; size: string; price: number;
  compareAtPrice: number | null; available: boolean; image: string | null;
};
type SourceProduct = {
  code: string; handle: string; title: string; categorySlug: string; categorySlugs?: string[];
  publishedAt: string; images: string[]; variants: Variant[];
};
type Row = Record<string, string | number | boolean | null>;

const args = process.argv.slice(2);
const apply = args.includes("--apply");
const dresses = args.includes("--dresses");
const pants = args.includes("--pants");
const removeAccessories = args.includes("--remove-accessories");
const replaceDresses = args.includes("--replace-dresses");
if ([dresses, pants, removeAccessories].filter(Boolean).length > 1) {
  throw new Error("Chỉ chọn một nhánh catalog mỗi lần chạy");
}
if (replaceDresses && !dresses) throw new Error("Dùng --replace-dresses cùng --dresses");
const rate = Number(args.find((arg) => arg.startsWith("--usd-vnd="))?.split("=")[1] ?? 26000);
if (args.some((arg) => !["--apply", "--dresses", "--replace-dresses", "--pants", "--remove-accessories"].includes(arg) &&
  !arg.startsWith("--usd-vnd="))) {
  throw new Error("Tùy chọn không hợp lệ");
}
if (!Number.isFinite(rate) || rate <= 0) throw new Error("Tỷ giá quy đổi phải lớn hơn 0");

const sourceFile = pants ? "mishow-pants-products.json" : dresses ? "mishow-dresses-products.json" : "mishow-tops-products.json";
const data: {
  total: number; products: SourceProduct[]; categories: Array<{ categorySlug: string; name: string; count: number }>;
} = removeAccessories ? { total: 0, products: [], categories: [] }
  : JSON.parse((await readFile(new URL(`./data/${sourceFile}`, import.meta.url), "utf8")).replace(/^\uFEFF/, ""));
const categories: ReadonlyArray<readonly [string, string, number?]> = removeAccessories ? [] : dresses
  ? [...data.categories.map(({ categorySlug, name }) => [categorySlug, categorySlug === "ao-dai-tay" ? "Váy dài tay" : name] as const),
    ["set-vay-dam", "Set váy đầm"]]
  : pants ? data.categories.map(({ categorySlug, name, count }) => [categorySlug, name, count]) : topsCategories;
const formatSize = (size: string) => size === "F" ? "ONE_SIZE" : size;
const categoryBySlug = new Map<string, string>(categories.map(([slug]) => [slug, randomUUID()]));
const counts = new Map<string, number>();
const products: Row[] = [];
const productCategories: Row[] = [];
const colorways: Row[] = [];
const variants: Row[] = [];
const assets = new Map<string, Row>();
const media: Row[] = [];
const sizeCodes = new Set<string>();
const skus = new Set<string>();
const productSlugs = new Set<string>();
let duplicateSkus = 0;
let generatedSkus = 0;

function assetId(url: string) {
  const image = new URL(url);
  if (image.protocol !== "https:" || image.hostname !== "cdn.shopify.com") {
    throw new Error(`Nguồn ảnh không hợp lệ: ${image.hostname}`);
  }
  const existing = assets.get(url);
  if (existing) return existing.id;
  const type = image.pathname.split(".").pop()?.toLowerCase();
  const id = randomUUID();
  assets.set(url, {
    id, object_key: url, bytes: 0,
    mime_type: type === "jpg" || type === "jpeg" ? "image/jpeg" : `image/${type}`,
  });
  return id;
}

const COLOR_MAP_VI: Record<string, string> = {
  red: "Màu đỏ", yellow: "Màu vàng", pink: "Màu hồng", blue: "Màu xanh dương", brown: "Màu nâu",
  green: "Màu xanh lá", khaki: "Màu kaki", orange: "Màu cam", white: "Màu trắng", purple: "Màu tím",
  grey: "Màu xám", gray: "Màu xám", black: "Màu đen", beige: "Màu be", apricot: "Màu quả mơ",
  coffee: "Màu cà phê", navy: "Màu xanh navy", cream: "Màu kem", burgundy: "Màu đỏ đô",
};

function formatColorVi(c?: string): string {
  if (!c) return "Màu tiêu chuẩn";
  const clean = c.trim().toLowerCase();
  if (COLOR_MAP_VI[clean]) return COLOR_MAP_VI[clean];
  if (clean.startsWith("màu ")) {
    return "Màu " + clean.slice(4);
  }
  return `Màu ${clean}`;
}

function inferMaterial(title: string, category: string): string {
  const t = title.toLowerCase();
  const c = category.toLowerCase();
  if (t.includes("len") || t.includes("dệt kim") || c.includes("knit")) return "46,8% Acrylic+ 30,8% Polyester + 22,4% Nylon";
  if (t.includes("thun") || t.includes("phông") || c.includes("t-shirt")) return "95% Cotton + 5% Spandex";
  if (t.includes("sơ mi") || t.includes("cánh") || c.includes("blouse") || c.includes("shirt")) return "65% Cotton + 35% Polyester";
  if (t.includes("jean") || t.includes("denim")) return "98% Cotton + 2% Spandex";
  if (t.includes("phao") || c.includes("puffer")) return "100% Polyester, Lớp lót bông sinh học";
  if (t.includes("khoác") || t.includes("vest") || c.includes("coat") || c.includes("jacket") || c.includes("vest")) return "70% Polyester + 30% Wool";
  if (t.includes("quần") || c.includes("pant") || c.includes("short")) return "68% Polyester + 28% Rayon + 4% Spandex";
  if (t.includes("váy") || t.includes("đầm") || c.includes("dress") || c.includes("skirt")) return "100% Polyester cao cấp";
  return "46,8% Acrylic+ 30,8% Polyester + 22,4% Nylon";
}

function inferStretch(title: string, category: string): string {
  const t = title.toLowerCase();
  const c = category.toLowerCase();
  if (t.includes("len") || t.includes("dệt kim") || t.includes("thun") || c.includes("knit") || c.includes("t-shirt")) return "Căng trung bình";
  if (t.includes("jean") || t.includes("kaki") || t.includes("khoác") || t.includes("vest") || t.includes("sơ mi")) return "Không co giãn";
  if (t.includes("đầm") || t.includes("váy") || t.includes("quần")) return "Co giãn nhẹ";
  return "Căng trung bình";
}

function generateMishowSpecTable(spu: string, colorsVi: string, material: string, stretch: string): string {
  return `<table width="100%" style="font-size: 0.875rem; height: 134.062px;">
<tbody>
<tr style="height: 19.5703px;">
<td style="width: 25.2747%; height: 19.5703px;">Tên thương hiệu</td>
<td style="width: 74.5421%; height: 19.5703px;">ÉLANE</td>
</tr>
<tr style="height: 20.5547px;">
<td style="width: 25.2747%; height: 20.5547px;">SPU</td>
<td style="width: 74.5421%; height: 20.5547px;">${spu}</td>
</tr>
<tr style="height: 21.5391px;">
<td style="width: 25.2747%; height: 21.5391px;">Màu sắc</td>
<td style="width: 74.5421%; height: 21.5391px;">${colorsVi}</td>
</tr>
<tr style="height: 13.6875px;">
<td style="width: 25.2747%; height: 13.6875px;">Chất liệu</td>
<td style="width: 74.5421%; height: 13.6875px;">${material}</td>
</tr>
<tr style="height: 19.5703px;">
<td style="width: 25.2747%; height: 19.5703px;">Căng ra</td>
<td style="width: 74.5421%; height: 19.5703px;">${stretch}</td>
</tr>
<tr style="height: 19.5703px;">
<td style="width: 25.2747%; height: 19.5703px;">Phù hợp</td>
<td style="width: 74.5421%; height: 19.5703px;">Phù hợp với kích thước thật, lấy kích thước bình thường của bạn</td>
</tr>
<tr style="height: 19.5703px;">
<td style="width: 25.2747%; height: 19.5703px;">Độ dày</td>
<td style="width: 74.5421%; height: 19.5703px;">Cơ bản</td>
</tr>
</tbody>
</table>`;
}

for (const product of data.products) {
  const slug = product.handle;
  const category = product.categorySlug;
  const categoryId = categoryBySlug.get(category);
  if (!categoryId || !slug || productSlugs.has(slug) || !product.title || !product.images.length || !product.variants.length) {
    throw new Error(`Sản phẩm nguồn không hợp lệ: ${product.code}`);
  }
  productSlugs.add(slug);
  counts.set(category, (counts.get(category) ?? 0) + 1);
  const productId = randomUUID();
  const rawColors = [...new Set(product.variants.map((v) => v.color).filter(Boolean))];
  const colorsVi = rawColors.map(formatColorVi).join(", ") || "màu tiêu chuẩn";
  const spu = product.code || slug.toUpperCase();
  const material = inferMaterial(product.title, category);
  const stretch = inferStretch(product.title, category);
  const description = generateMishowSpecTable(spu, colorsVi, material, stretch);

  products.push({
    id: productId, name: product.title, slug, primary_category_id: categoryId,
    status: "published", published_at: new Date(product.publishedAt).toISOString(),
    material, description,
  });
  for (const categorySlug of new Set([category, ...(dresses ? product.categorySlugs ?? [] : [])])) {
    const linkedCategoryId = categoryBySlug.get(categorySlug);
    if (!linkedCategoryId) throw new Error(`Danh mục nguồn không hợp lệ: ${categorySlug}`);
    productCategories.push({ product_id: productId, category_id: linkedCategoryId });
  }

  const byColor = new Map<string, Map<string, Variant>>();
  for (const variant of product.variants) {
    if (!variant.color || !variant.size || (!variant.sku && (!dresses || !Number.isSafeInteger(variant.id))) ||
      !Number.isFinite(variant.price) || variant.price <= 0) {
      throw new Error(`Biến thể không hợp lệ: ${product.code}`);
    }
    const size = formatSize(variant.size);
    const [sourceColor, sourceSize, thirdOption] = variant.title.split(" / ");
    // MiShow has sets where the first option is the piece, and the third is the color.
    const colorway = thirdOption && sourceColor === variant.color && sourceSize === variant.size
      ? `${thirdOption} · ${sourceColor}`
      : variant.color;
    const options = byColor.get(colorway) ?? new Map<string, Variant>();
    if (options.has(size)) throw new Error(`Trùng tổ hợp biến thể: ${product.code} · ${colorway} · ${size}`);
    options.set(size, variant);
    byColor.set(colorway, options);
  }
  let sort = 0;
  for (const [color, options] of byColor) {
    const colorwayId = randomUUID();
    colorways.push({ id: colorwayId, product_id: productId, name: color, sort_order: sort++ });
    const colorImages = new Set<string>();
    for (const [size, variant] of options) {
      const baseSku = variant.sku ?? `MS-${variant.id}`;
      if (!variant.sku) generatedSkus++;
      const sku = skus.has(baseSku) ? `${baseSku}-${variant.id}` : baseSku;
      if (sku !== baseSku) duplicateSkus++;
      if (skus.has(sku)) throw new Error(`SKU trùng: ${sku}`);
      skus.add(sku);
      sizeCodes.add(size);
      variants.push({
        id: randomUUID(), product_id: productId, sku, colorway_id: colorwayId, size_code: size,
        price_vnd: Math.round(variant.price * rate),
        compare_at_price_vnd: variant.compareAtPrice && variant.compareAtPrice > variant.price
          ? Math.round(variant.compareAtPrice * rate) : null,
      });
      if (variant.image) colorImages.add(variant.image);
    }
    for (const [index, url] of [...colorImages].entries()) {
      media.push({ product_id: productId, asset_id: assetId(url), colorway_id: colorwayId, sort_order: index, is_cover: false });
    }
  }
  const gallery = [...new Set(product.images.filter(Boolean))];
  for (const [index, url] of gallery.entries()) {
    media.push({ product_id: productId, asset_id: assetId(url), colorway_id: null, sort_order: index, is_cover: index === 0 });
  }
}

if (products.length !== data.total || data.total !== (removeAccessories ? 0 : pants ? 76 : dresses ? 224 : 1003)) {
  throw new Error("Số sản phẩm nguồn không khớp");
}
for (const [slug, , expected] of categories) {
  if (expected !== undefined && (counts.get(slug) ?? 0) !== expected) throw new Error(`Số sản phẩm không khớp ở ${slug}`);
}

const url = process.env.DATABASE_URL;
if (!url || !["localhost", "127.0.0.1", "[::1]"].includes(new URL(url).hostname)) {
  throw new Error("Lệnh này dùng cho database local");
}
const db = postgres(url, { max: 1, connect_timeout: 5 });
const rollback = new Error("dry-run rollback");

async function insertCatalog(tx: postgres.TransactionSql, rootId: string, existing = new Map<string, string>()) {
    await tx`insert into sizes ${tx([...sizeCodes].map((code) => ({ code, label: code === "ONE_SIZE" ? "Free size" : code, sort_order: code === "ONE_SIZE" ? 99 : 5 })))} on conflict (code) do nothing`;
    await tx`insert into categories ${tx(categories.map(([slug, name], sortOrder) => (
      { id: categoryBySlug.get(slug)!, name, slug, parent_id: rootId, sort_order: sortOrder }
    )))} on conflict (slug) do nothing`;
    const sizeIds = new Map((await tx<{ id: string; code: string }[]>`select id, code from sizes`).map(({ id, code }) => [code, id]));
    const categoryRows = await tx<{ id: string; slug: string; parent_id: string }[]>`
      select id, slug, parent_id from categories
      where slug in (select jsonb_array_elements_text(${tx.json(categories.map(([slug]) => slug))}))
    `;
    if (categoryRows.length !== categories.length || categoryRows.some((row) => row.parent_id !== rootId)) {
      throw new Error("Slug danh mục đã được dùng ở nhánh khác");
    }
    const categoryIds = new Map(categoryRows.map(({ id, slug }) => [categoryBySlug.get(slug), id]));
    const newProducts = products.filter((product) => !existing.has(String(product.slug)));
    const reusedBySourceId = new Map(products.filter((product) => existing.has(String(product.slug)))
      .map((product) => [product.id, existing.get(String(product.slug))!]));
    const newIds = new Set(newProducts.map((product) => product.id));
    if (newProducts.length) {
      await tx`insert into products ${tx(newProducts.map((product) => ({
        ...product, primary_category_id: categoryIds.get(String(product.primary_category_id))!,
      })))}`;
    }
    const links = productCategories.map(({ product_id, category_id }) => ({
      product_id: reusedBySourceId.get(product_id) ?? product_id,
      category_id: categoryIds.get(String(category_id))!,
    }));
    await tx`insert into product_categories ${tx(links)} on conflict do nothing`;
    if (!newIds.size) return { inserted: 0, reused: existing.size, variants: 0 };
    await tx`insert into product_colorways ${tx(colorways.filter((row) => newIds.has(row.product_id)))}`;
    const newVariants = variants.filter((row) => newIds.has(row.product_id));
    const usedSkus = await tx<{ sku: string }[]>`
      select sku from product_variants where sku in (select jsonb_array_elements_text(${tx.json(newVariants.map((row) => String(row.sku)))}))
    `;
    const conflicts = new Set(usedSkus.map((row) => row.sku));
    await tx`insert into product_variants ${tx(newVariants.map(({ size_code, ...variant }) => ({
      ...variant,
      sku: conflicts.has(String(variant.sku)) ? `${variant.sku}-MS-${variant.id}` : variant.sku,
      size_id: sizeIds.get(String(size_code))!,
    })))}`;
    const newMedia = media.filter((row) => newIds.has(row.product_id));
    const requiredAssets = new Set(newMedia.map((row) => row.asset_id));
    const assetRows = [...assets.values()].filter((row) => requiredAssets.has(row.id));
    for (let offset = 0; offset < assetRows.length; offset += 1000) {
      const inserted = await tx<{ id: string; object_key: string }[]>`insert into media_assets ${tx(assetRows.slice(offset, offset + 1000))}
        on conflict (object_key) do update set object_key = excluded.object_key returning id, object_key`;
      for (const row of inserted) assets.get(row.object_key)!.resolved_id = row.id;
    }
    const resolved = new Map(assetRows.map((asset) => [asset.id, asset.resolved_id]));
    for (let offset = 0; offset < newMedia.length; offset += 1000) {
      await tx`insert into product_media ${tx(newMedia.slice(offset, offset + 1000).map((row) => (
        { ...row, asset_id: resolved.get(row.asset_id)! }
      )))}`;
    }
    return { inserted: newProducts.length, reused: existing.size, variants: newVariants.length };
}

async function deleteCatalogRows(tx: postgres.TransactionSql) {
    await tx`create temporary table replace_ao_media on commit drop as
      select distinct asset_id as id from product_media where product_id in (select id from replace_ao_products)`;
    await tx`create temporary table replace_ao_documents on commit drop as
      select distinct document_id as id from inventory_document_lines where variant_id in (select id from replace_ao_variants)`;
    await tx`update discount_codes d set
      applied_products = coalesce((select jsonb_agg(item) from jsonb_array_elements(d.applied_products) item
        where item->>'id' not in (select id::text from replace_ao_products)), '[]'::jsonb),
      applied_category_ids = coalesce((select jsonb_agg(item) from jsonb_array_elements_text(d.applied_category_ids) item
        where item not in (select id::text from replace_ao_categories)), '[]'::jsonb)
      where exists (select 1 from jsonb_array_elements(d.applied_products) item where item->>'id' in (select id::text from replace_ao_products))
         or exists (select 1 from jsonb_array_elements_text(d.applied_category_ids) item where item in (select id::text from replace_ao_categories))`;
    await tx`delete from product_reviews where product_id in (select id from replace_ao_products)`;
    await tx`delete from collection_products where product_id in (select id from replace_ao_products)`;
    await tx`delete from stock_movements where variant_id in (select id from replace_ao_variants)
      or document_line_id in (select id from inventory_document_lines where variant_id in (select id from replace_ao_variants))`;
    await tx`delete from inventory_document_lines where variant_id in (select id from replace_ao_variants)`;
    await tx`delete from inventory_documents d where id in (select id from replace_ao_documents)
      and not exists (select 1 from inventory_document_lines l where l.document_id = d.id)
      and not exists (select 1 from orders o where o.inventory_doc_id = d.id)`;
    await tx`delete from inventory_balances where variant_id in (select id from replace_ao_variants)`;
    await tx`delete from ai_tryon_jobs where product_id in (select id from replace_ao_products) or variant_id in (select id from replace_ao_variants)`;
    await tx`delete from wishlist_items where product_id in (select id from replace_ao_products)`;
    await tx`delete from product_occasions where product_id in (select id from replace_ao_products)`;
    await tx`delete from product_categories where product_id in (select id from replace_ao_products) or category_id in (select id from replace_ao_categories)`;
    await tx`delete from product_media where product_id in (select id from replace_ao_products)`;
    await tx`delete from media_assets a where id in (select id from replace_ao_media)
      and not exists (select 1 from product_media p where p.asset_id = a.id)
      and not exists (select 1 from collections c where c.cover_asset_id = a.id)
      and not exists (select 1 from banners b where b.desktop_asset_id = a.id or b.mobile_asset_id = a.id)`;
    await tx`delete from product_variants where id in (select id from replace_ao_variants)`;
    await tx`delete from product_colorways where product_id in (select id from replace_ao_products)`;
    await tx`delete from products where id in (select id from replace_ao_products)`;
    await tx`delete from categories where id in (select id from replace_ao_categories)`;

}

try {
  await db.begin(async (tx) => {
    await tx`set local lock_timeout = '5s'`;
    if (pants || removeAccessories) {
      const scope = removeAccessories
        ? { slug: "phu-kien", name: "Phụ kiện", products: 11, categories: 9, collectionLinks: 0 }
        : { slug: "quan", name: "Quần", products: 105, categories: 5, collectionLinks: 1 };
      await tx`lock table categories, category_parents, products, product_categories, product_variants,
        collection_products, orders, order_items, inventory_balances in share row exclusive mode`;
      const [root] = await tx<{ id: string }[]>`select id from categories where slug = ${scope.slug} and parent_id is null`;
      if (!root) throw new Error(`Thiếu danh mục cha ${scope.name}`);

      await tx`create temporary table replace_ao_categories on commit drop as
        with recursive branch as (
          select id from categories where parent_id = ${root.id}
             or (${removeAccessories} and id = ${root.id})
          union select c.id from categories c join branch b on c.parent_id = b.id
        ) select id from branch`;
      await tx`create temporary table replace_ao_products on commit drop as
        select id from products where primary_category_id = ${root.id}
          or primary_category_id in (select id from replace_ao_categories)`;
      await tx`create temporary table replace_ao_variants on commit drop as
        select id from product_variants where product_id in (select id from replace_ao_products)`;
      const [old] = await tx`select
        (select count(*)::int from replace_ao_categories) as categories,
        (select count(*)::int from replace_ao_products) as products,
        (select count(*)::int from order_items where product_id in (select id from replace_ao_products)) as order_lines,
        (select count(*)::int from collection_products where product_id in (select id from replace_ao_products)) as collection_links,
        (select count(*)::int from product_categories where
          (product_id in (select id from replace_ao_products)) <>
          (category_id = ${root.id} or category_id in (select id from replace_ao_categories))) as external_links,
        (select count(*)::int from category_parents
          where child_id in (select id from replace_ao_categories)
             or parent_id in (select id from replace_ao_categories) or parent_id = ${root.id}) as shared_categories,
        (select count(*)::int from products where slug in
          (select jsonb_array_elements_text(${tx.json([...productSlugs])}))) as source_matches`;
      console.log({ mode: apply ? "apply" : "dry-run", category: scope.name, before: old });
      if (!old || old.products !== scope.products || old.categories !== scope.categories || old.collection_links !== scope.collectionLinks ||
        old.order_lines || old.external_links || old.shared_categories || old.source_matches) {
        throw new Error(`Phạm vi xóa nhánh ${scope.name} đã thay đổi so với kết quả kiểm tra`);
      }
      await deleteCatalogRows(tx);
      if (removeAccessories) {
        const [remaining] = await tx`select
          (select count(*)::int from categories where id in (select id from replace_ao_categories)) as categories,
          (select count(*)::int from products where id in (select id from replace_ao_products)) as products`;
        if (remaining?.categories !== 0 || remaining.products !== 0) throw new Error("Nhánh Phụ kiện chưa được xóa hết");
        console.log({ remaining });
        if (!apply) throw rollback;
        return;
      }
      const result = await insertCatalog(tx, root.id);
      const [verified] = await tx`select
        (select count(*)::int from categories where parent_id = ${root.id}) as categories,
        (select count(*)::int from products p join categories c
          on c.id = p.primary_category_id and c.parent_id = ${root.id}) as products,
        (select count(*)::int from product_variants v join products p on p.id = v.product_id
          join categories c on c.id = p.primary_category_id and c.parent_id = ${root.id}) as variants`;
      if (verified?.categories !== categories.length || verified.products !== products.length ||
        verified.variants !== variants.length) throw new Error("Kết quả nhập nhánh Quần không khớp");
      console.log({ ...result, ...verified, stock: 0 });
      if (!apply) throw rollback;
      return;
    }
    if (dresses) {
      await tx`lock table categories, products, product_categories, product_variants in share row exclusive mode`;
      const roots = await tx<{ id: string; slug: string }[]>`
        select id, slug from categories where slug in ('dam', 'chan-vay') and parent_id is null
      `;
      const dressRoot = roots.find((row) => row.slug === "dam");
      const skirtRoot = roots.find((row) => row.slug === "chan-vay");
      if (!dressRoot || !skirtRoot) throw new Error("Thiếu danh mục cha Đầm hoặc Chân váy");

      await tx`update categories set name = 'Váy đầm', updated_at = now() where id = ${dressRoot.id}`;
      await tx`update categories set parent_id = ${dressRoot.id}, updated_at = now() where parent_id = ${skirtRoot.id}`;
      await tx`update products set primary_category_id = ${dressRoot.id}, updated_at = now() where primary_category_id = ${skirtRoot.id}`;
      await tx`insert into product_categories (product_id, category_id)
        select product_id, ${dressRoot.id}::uuid from product_categories where category_id = ${skirtRoot.id}
        on conflict do nothing`;
      await tx`update categories set status = 'archived', updated_at = now() where id = ${skirtRoot.id}`;

      const existing = await tx<{ id: string; slug: string }[]>`
        select id, slug from products where slug in (select jsonb_array_elements_text(${tx.json([...productSlugs])}))
      `;
      const result = await insertCatalog(tx, dressRoot.id, new Map(existing.map(({ id, slug }) => [slug, id])));
      if (replaceDresses) {
        await tx`lock table orders, order_items, inventory_balances in share row exclusive mode`;
        await tx`create temporary table replace_ao_categories on commit drop as
          with recursive legacy as (
            select id from categories where
              (parent_id = ${dressRoot.id} and slug not in (select jsonb_array_elements_text(${tx.json(categories.map(([slug]) => slug))})))
              or id = ${skirtRoot.id}
            union select c.id from categories c join legacy l on c.parent_id = l.id
          ) select id from legacy`;
        await tx`create temporary table replace_ao_products on commit drop as
          select id from products where
            (primary_category_id = ${dressRoot.id} or primary_category_id in (select id from replace_ao_categories))
            and slug not in (select jsonb_array_elements_text(${tx.json([...productSlugs])}))`;
        await tx`create temporary table replace_ao_variants on commit drop as
          select id from product_variants where product_id in (select id from replace_ao_products)`;
        const [legacy] = await tx`select
          (select count(*)::int from replace_ao_products) as products,
          (select count(*)::int from replace_ao_categories) as categories,
          (select count(*)::int from order_items where product_id in (select id from replace_ao_products)) as order_lines,
          (select count(*)::int from collection_products where product_id in (select id from replace_ao_products)) as collection_links,
          (select count(*)::int from products where primary_category_id in (select id from replace_ao_categories)
            and id not in (select id from replace_ao_products)) as retained_products_in_removed_categories`;
        console.log({ legacy });
        if (!legacy || legacy.order_lines || legacy.retained_products_in_removed_categories) {
          throw new Error("Dữ liệu cũ còn gắn đơn hàng hoặc danh mục của sản phẩm cần giữ");
        }
        await deleteCatalogRows(tx);
        const [listing] = await tx`select count(distinct id)::int as total from (
          select p.id from products p join categories c on c.id = p.primary_category_id
            where c.id = ${dressRoot.id} or c.parent_id = ${dressRoot.id}
          union select pc.product_id from product_categories pc join categories c on c.id = pc.category_id
            where c.id = ${dressRoot.id} or c.parent_id = ${dressRoot.id}
        ) listed`;
        if (listing?.total !== data.total) throw new Error("Danh mục còn sản phẩm ngoài file nguồn");
      }
      const [verified] = await tx`select count(distinct p.id)::int as source_products
        from products p join product_categories pc on p.id = pc.product_id
        join categories c on c.id = pc.category_id and c.parent_id = ${dressRoot.id}
        where p.slug in (select jsonb_array_elements_text(${tx.json([...productSlugs])}))`;
      if (verified?.source_products !== data.total) throw new Error("Số sản phẩm mới trong danh mục Váy đầm không khớp");
      console.log({ mode: apply ? "apply" : "dry-run", category: "Váy đầm", ...result, generatedSkus, sourceProducts: verified.source_products, sourceCategories: categories.length });
      if (!apply) throw rollback;
      return;
    }
    // Lock the catalog while determining the exact deletion set.
    await tx`lock table categories, products, product_categories, product_variants, orders, order_items, inventory_balances in share row exclusive mode`;
    const [root] = await tx<{ id: string }[]>`select id from categories where slug = 'ao' and parent_id is null`;
    if (!root) throw new Error("Thiếu danh mục cha Áo");
    if ((await tx`select 1 from products where slug = any(${tx.array([...productSlugs])}::text[]) limit 1`).length) {
      throw new Error("Catalog hiện tại đã chứa slug MiShow. Dừng để tránh xóa dữ liệu đã nhập.");
    }

    await tx`create temporary table replace_ao_categories on commit drop as
      with recursive branch as (
        select id from categories where parent_id = ${root.id}
        union select c.id from categories c join branch b on c.parent_id = b.id
      ) select id from branch`;
    await tx`create temporary table replace_ao_products on commit drop as
      select id from products where primary_category_id = ${root.id} or primary_category_id in (select id from replace_ao_categories)
      union select product_id from product_categories where category_id = ${root.id} or category_id in (select id from replace_ao_categories)`;
    await tx`create temporary table replace_ao_variants on commit drop as
      select id from product_variants where product_id in (select id from replace_ao_products)`;
    const [old] = await tx`select
      (select count(*)::int from replace_ao_categories) as categories,
      (select count(*)::int from replace_ao_products) as products,
      (select count(*)::int from products
        where id in (select id from replace_ao_products) and primary_category_id <> ${root.id}
          and primary_category_id not in (select id from replace_ao_categories)) as outside_primary_categories,
      (select count(*)::int from orders) as orders_to_delete,
      (select count(*)::int from order_items) as order_lines_to_delete,
      (select count(*)::int from collection_products where product_id in (select id from replace_ao_products)) as collection_links`;
    console.log({ mode: apply ? "apply" : "dry-run", before: old, rate });
    if (!old || old.categories !== 12 || old.products !== 410 || old.collection_links !== 0 ||
      old.outside_primary_categories !== 0) {
      throw new Error("Phạm vi xóa đã khác kết quả kiểm tra trước. Transaction dừng.");
    }

    await tx`update discount_codes d set usage_count = greatest(0, usage_count - used.total)
      from (select discount_code_id, count(*)::int as total from orders
        where discount_code_id is not null group by discount_code_id) used where d.id = used.discount_code_id`;
    await tx`delete from product_reviews`;
    await tx`update sepay_webhook_events set matched_order_id = null where matched_order_id is not null`;
    await tx`delete from order_items`;
    await tx`delete from orders`;
    await tx`update inventory_balances set reserved = 0, updated_at = now() where reserved > 0`;
    await deleteCatalogRows(tx);

    await insertCatalog(tx, root.id);
    const [verified] = await tx`select
      (select count(*)::int from categories where parent_id = ${root.id}) as categories,
      (select count(*)::int from products p join categories c on c.id = p.primary_category_id where c.parent_id = ${root.id}) as products,
      (select count(*)::int from product_variants where product_id = any(${tx.array(products.map((p) => p.id))}::uuid[])) as variants,
      (select count(*)::int from products where id in (select id from replace_ao_products)) as old_products,
      (select count(*)::int from orders) as orders_remaining,
      (select count(*)::int from order_items) as order_lines_remaining`;
    if (!verified || verified.categories !== categories.length || verified.products !== products.length ||
      verified.variants !== variants.length || verified.old_products !== 0 ||
      verified.orders_remaining !== 0 || verified.order_lines_remaining !== 0) {
      throw new Error("Kết quả sau nhập không khớp. Transaction dừng.");
    }
    console.table(categories.map(([slug, name]) => ({ name, products: counts.get(slug) ?? 0 })));
    console.log({ products: products.length, variants: variants.length, duplicateSkus, assets: assets.size, stock: 0 });
    if (!apply) throw rollback;
  });
  console.log(removeAccessories ? "Đã xóa nhánh Phụ kiện." : pants ? "Đã thay catalog nhánh Quần." : dresses ? "Đã gộp và nhập danh mục Váy đầm." : "Đã thay catalog nhánh Áo.");
} catch (error) {
  if (error !== rollback) throw error;
  console.log("Dry-run hoàn tất, transaction đã rollback.");
} finally {
  await db.end();
}
