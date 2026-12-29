/**
 * Local-only synthetic storefront activity generator.
 * Uses reserved .test email addresses and refuses non-local API hosts.
 */
import { readFileSync } from "node:fs";

const API = new URL(process.env.BOT_API_URL ?? "http://localhost:3001");
const PREFIX = "/api/v1";
const customerCount = Number(process.env.BOT_COUNT ?? 150);
const batch = new Date().toISOString().replace(/[-:.TZ]/g, "").slice(0, 14);
const botMode = process.env.BOT_MODE ?? "new";
const reuseExisting = ["repeat", "review"].includes(botMode);
const existingBatch = process.env.BOT_BATCH ?? "";
const orderProductSkip = Number(process.env.BOT_ORDER_SKIP ?? 0);
const viewProductSkip = Number(process.env.BOT_VIEW_SKIP ?? 0);
const cookieJar = new Map();
const existingSessions = process.env.BOT_SESSION_FILE
  ? JSON.parse(readFileSync(process.env.BOT_SESSION_FILE, "utf8")) : null;

async function loginExisting(email, password) {
  if (existingSessions) {
    if (!existingSessions[email]) throw new Error("Khách không có trong danh sách phiên local đã chuẩn bị.");
    cookieJar.set("elane_customer_session", existingSessions[email]);
    return;
  }
  await request("/store/auth/login", { method: "POST", body: JSON.stringify({ email, password }) });
}

if (!["localhost", "127.0.0.1", "::1"].includes(API.hostname)) {
  throw new Error("Chỉ cho phép chạy bot với API local (localhost/127.0.0.1).");
}
if (reuseExisting && !/^\d{14}$/.test(existingBatch)) {
  throw new Error("Khi BOT_MODE=repeat/review, BOT_BATCH phải là batch 14 chữ số của khách thử nghiệm cũ.");
}
if (!Number.isInteger(customerCount) || customerCount < (reuseExisting ? 1 : 100) || customerCount > 200) {
  throw new Error(`BOT_COUNT phải là số nguyên từ ${reuseExisting ? 1 : 100} đến 200 (mặc định 150).`);
}
if (!Number.isInteger(orderProductSkip) || orderProductSkip < 0) {
  throw new Error("BOT_ORDER_SKIP phải là số nguyên không âm.");
}
if (!Number.isInteger(viewProductSkip) || viewProductSkip < 0) {
  throw new Error("BOT_VIEW_SKIP phải là số nguyên không âm.");
}

function saveCookies(response) {
  for (const cookie of response.headers.getSetCookie?.() ?? []) {
    const [pair] = cookie.split(";");
    const index = pair.indexOf("=");
    if (index > 0) cookieJar.set(pair.slice(0, index), pair.slice(index + 1));
  }
}

async function request(path, options = {}) {
  const headers = new Headers(options.headers);
  if (cookieJar.size) {
    headers.set("cookie", [...cookieJar].map(([key, value]) => `${key}=${value}`).join("; "));
  }
  if (options.body) headers.set("content-type", "application/json");
  const response = await fetch(new URL(`${PREFIX}${path}`, API), { ...options, headers });
  saveCookies(response);
  const text = await response.text();
  let body;
  try { body = text ? JSON.parse(text) : null; } catch { body = text; }
  if (!response.ok) {
    throw new Error(body?.message ?? body?.error ?? `HTTP ${response.status} at ${path}`);
  }
  return body;
}

function pick(values) { return values[Math.floor(Math.random() * values.length)]; }
function randomInt(min, max) { return Math.floor(Math.random() * (max - min + 1)) + min; }
function shuffled(values) { return [...values].sort(() => Math.random() - 0.5); }

async function fetchAllPublishedProducts() {
  const limit = 50;
  const firstPage = await request(`/products?page=1&limit=${limit}`);
  const products = [...(firstPage.items ?? [])];
  const pageCount = Math.ceil(Number(firstPage.total ?? products.length) / limit);
  for (let page = 2; page <= pageCount; page++) {
    const result = await request(`/products?page=${page}&limit=${limit}`);
    products.push(...(result.items ?? []));
  }
  return products;
}

function makeProfile(index) {
  const names = [
    "Nguyễn Minh Anh", "Trần Ngọc Mai", "Lê Thu Trang", "Phạm Khánh Linh",
    "Võ Bảo Ngọc", "Đặng Thanh Hà", "Hoàng Phương Thảo", "Bùi Hải Yến",
    "Đỗ Quỳnh Chi", "Phan Thảo Vy", "Ngô Mai Phương", "Dương Tú Anh",
    "Lý Ngọc Hân", "Vũ Thanh Tâm", "Cao Gia Hân", "Đinh Hà My",
  ];
  const places = [
    { city: "Hà Nội", district: "Cầu Giấy", wards: ["Dịch Vọng", "Mai Dịch", "Yên Hòa"], streets: ["Trần Thái Tông", "Xuân Thủy", "Duy Tân"] },
    { city: "Hà Nội", district: "Đống Đa", wards: ["Láng Hạ", "Trung Liệt", "Ô Chợ Dừa"], streets: ["Thái Hà", "Tây Sơn", "Chùa Láng"] },
    { city: "Hồ Chí Minh", district: "Quận 3", wards: ["Võ Thị Sáu", "Xuân Hòa", "Bàn Cờ"], streets: ["Võ Văn Tần", "Nguyễn Đình Chiểu", "Cách Mạng Tháng Tám"] },
    { city: "Đà Nẵng", district: "Hải Châu", wards: ["Hải Châu", "Thanh Bình", "Thạch Thang"], streets: ["Lê Duẩn", "Nguyễn Văn Linh", "Phan Châu Trinh"] },
  ];
  const prefixes = ["032", "033", "034", "035", "036", "037", "038", "039", "070", "076", "077", "078", "079", "081", "082", "083", "084", "085", "086", "088", "089", "090", "091", "093", "094", "096", "097", "098", "099"];
  const place = pick(places);
  const phone = `${pick(prefixes)}${String(randomInt(0, 9_999_999)).padStart(7, "0")}`;
  return {
    full_name: pick(names),
    phone,
    email: `elane.bot.${reuseExisting ? existingBatch : batch}.${String(index).padStart(3, "0")}@example.test`,
    address_line: `${randomInt(10, 198)} ${pick(place.streets)}, Phường ${pick(place.wards)}`,
    city: place.city,
    district: place.district,
  };
}

async function browse(profile, products, collections) {
  const productLimit = randomInt(3, Math.min(8, products.length));
  const productSample = shuffled(products).slice(0, productLimit);
  let productViews = 0;
  for (const product of productSample) {
    await request(`/products/${encodeURIComponent(product.slug)}`);
    await request(`/products/${encodeURIComponent(product.id)}/view`, { method: "POST" });
    productViews++;
  }

  const collectionLimit = Math.min(collections.length, randomInt(1, Math.min(3, collections.length)));
  const collectionSample = shuffled(collections).slice(0, collectionLimit);
  let collectionViews = 0;
  for (const collection of collectionSample) {
    await request(`/collections/${encodeURIComponent(collection.slug)}`);
    await request(`/collections/${encodeURIComponent(collection.slug)}/view`, { method: "POST" });
    collectionViews++;
  }
  return { productViews, collectionViews, productSample };
}

async function placeOrder(profile, productPool) {
  // Refresh stock from a random slice of the full catalog to avoid concentrating
  // orders on the API's first page while still using current availability.
  const sampleIds = shuffled(productPool).slice(0, Math.min(50, productPool.length)).map((product) => product.id);
  const currentCatalog = await request(`/products?ids=${sampleIds.map(encodeURIComponent).join(",")}&limit=50`);
  const candidates = (currentCatalog.items ?? [])
    .flatMap((product) => (product.variants ?? []).map((variant) => ({ product, variant })))
    .filter(({ variant }) => variant.status === "active" && Number(variant.available) > 0)
    .sort(() => Math.random() - 0.5);
  if (!candidates.length) return null;

  const targetLines = randomInt(2, 4);
  const chosen = [];
  const selectedProducts = new Set();
  for (const candidate of candidates) {
    if (selectedProducts.has(candidate.product.id)) continue;
    selectedProducts.add(candidate.product.id);
    const available = Number(candidate.variant.available);
    const qty = available >= 2 && Math.random() < 0.12 ? 2 : 1;
    chosen.push({ variant_id: candidate.variant.id, qty });
    if (chosen.length >= targetLines) break;
  }

  const shipping = {
    full_name: profile.full_name,
    phone: profile.phone,
    email: profile.email,
    address_line: profile.address_line,
    city: profile.city,
    district: profile.district,
  };
  // Mix VietQR bank transfer and COD to resemble different customer choices.
  let paymentMethod = Math.random() < 0.5 ? "bank" : "cod";
  const create = (method) => request("/me/orders", {
    method: "POST",
    body: JSON.stringify({
      items: chosen,
      shipping,
      payment_method: method,
      note: "Đơn thử nghiệm tự động trên local — cần admin xác nhận chuyển khoản; bot không tự ghi nhận thanh toán hoặc giao hàng.",
    }),
  });
  let result;
  try {
    result = await create(paymentMethod);
  } catch (error) {
    // If VietQR is disabled or missing bank settings, preserve activity by falling back to COD.
    if (paymentMethod !== "bank" || !(error instanceof Error) || !(error.message.includes("payment_method_unavailable") || error.message.includes("không khả dụng"))) throw error;
    paymentMethod = "cod";
    result = await create(paymentMethod);
  }
  return { orderNumber: result.order_number, paymentMethod };
}

async function runCustomer(index, catalog, collectionItems, orderProductPool) {
  cookieJar.clear();
  const profile = makeProfile(index);
  const password = `ElaneLocal${String(index).padStart(3, "0")}!`;
  if (reuseExisting) {
    profile.email = `elane.bot.${existingBatch}.${String(index).padStart(3, "0")}@example.test`;
  } else {
    await request("/store/auth/register", {
      method: "POST",
      body: JSON.stringify({
        full_name: profile.full_name,
        email: profile.email,
        phone: profile.phone,
        password,
      }),
    });
    await request("/store/auth/logout", { method: "POST" });
  }
  await loginExisting(profile.email, password);

  if (reuseExisting) {
    const account = await request("/store/auth/me");
    if (!account?.customer_id) throw new Error("Tài khoản thử nghiệm không đăng nhập được");
    profile.full_name = account.full_name || profile.full_name;
    profile.phone = account.phone || profile.phone;
    profile.email = account.email || profile.email;
  }

  const activity = await browse(profile, catalog, collectionItems);
  const priorWishlist = await request("/me/wishlist");
  const wished = new Set((priorWishlist.items ?? []).map((item) => item.product_id));
  const wishCandidates = activity.productSample.filter((product) => !wished.has(product.id));
  const wishlistAdds = [];
  for (const product of [...wishCandidates].sort(() => Math.random() - 0.5).slice(0, randomInt(1, 3))) {
    await request(`/me/wishlist/${encodeURIComponent(product.id)}`, { method: "PUT" });
    wishlistAdds.push(product.id);
  }

  // Returning shoppers convert more often; some place a second multi-item order.
  let orderCount = Math.random() < (reuseExisting ? 0.72 : 0.35) ? 1 : 0;
  if (orderCount && Math.random() < (reuseExisting ? 0.12 : 0.08)) orderCount++;
  const orderNumbers = [];
  const ordersByMethod = { bank: 0, cod: 0 };
  let ordersSkippedNoStock = 0;
  for (let i = 0; i < orderCount; i++) {
    const order = await placeOrder(profile, orderProductPool);
    if (!order) {
      ordersSkippedNoStock += orderCount - i;
      break;
    }
    orderNumbers.push(order.orderNumber);
    ordersByMethod[order.paymentMethod]++;
  }
  return { ...activity, wishlistAdds: wishlistAdds.length, orders: orderNumbers.length, ordersByMethod, ordersSkippedNoStock };
}

const reviewTitles = [
  "Form xinh ghê", "Màu ngoài đời mê hơn", "Ưng nha", "Chốt đơn không hối hận",
  "Đi làm mặc quá ổn", "Mặc cả ngày vẫn thoải mái", "Nhận hàng thử liền và ưng",
  "Nhìn đơn giản mà cuốn", "Đúng gu mình luôn", "Vải mềm, không bị bí",
  "Xứng đáng trong tầm giá", "Phối đồ dễ cực", "Lên ảnh cũng xinh",
  "Sẽ quay lại mua thêm", "Mẫu này đáng thử", "Mặc lên nhìn gọn gàng",
  "Xinh hơn tưởng tượng", "Lần đầu mua mà ưng", "Đỉnh hơn mong đợi",
  "Mặc lên có vibe hẳn", "Tủ đồ cần em này", "Mua về mặc liền mấy hôm",
  "Chất lượng ổn áp", "Nhìn vậy mà dễ phối",
];
const reviewComments = [
  "Vải sờ mềm, mặc lên nhẹ người. Form vừa vặn nên đi làm hay đi chơi đều hợp.",
  "Màu nhận được khá sát ảnh, lên đồ nhìn sáng da. Mình phối với quần jeans là xong outfit.",
  "Đường may gọn, không có chỉ thừa. Mặc cả buổi vẫn thoải mái, không bị cứng form.",
  "Ban đầu hơi phân vân nhưng nhận hàng thấy đáng tiền nha. Chắc sẽ xem thêm mẫu khác.",
  "Form lên người xinh hơn mình nghĩ, phần vai với eo nhìn cân đối. Bạn nào thích kiểu thanh lịch sẽ mê.",
  "Chất vải mặc mát, không mỏng tang. Thời tiết nóng vẫn thấy ổn áp.",
  "Đóng gói cẩn thận, mở ra không bị nhăn nhiều. Giặt thử rồi vải vẫn giữ dáng.",
  "Mặc đi làm được, cuối tuần phối thêm phụ kiện cũng xinh. Một món khá dễ dùng trong tủ đồ.",
  "Mình chọn đúng size theo bảng nên mặc vừa. Vai không bị rộng, phần thân cũng không bó quá.",
  "Ảnh shop chụp sao thì hàng gần như vậy. Màu ngoài ánh sáng tự nhiên nhìn còn xinh hơn.",
  "Chất liệu mềm, mặc không cọ da. Ngồi làm việc lâu vẫn dễ chịu.",
  "Mặc lên nhìn gọn gàng mà không bị già. Mix với giày bệt hay sneaker đều hợp.",
  "Kiểu dáng basic nhưng có điểm nhấn, mặc nhiều dịp được. Mình thấy giá vậy khá hợp lý.",
  "Nhận hàng đủ và đúng mẫu. Form không y chang người mẫu nhưng lên dáng mình vẫn đẹp.",
  "Mình thích nhất phần chất vải với màu. Đi cả ngày không thấy bí, chắc chắn sẽ mặc nhiều.",
  "Lần đầu mua ở shop, trải nghiệm ổn nha. Sản phẩm như mô tả, đóng gói cũng gọn gàng.",
  "Mẫu này phối đồ nhàn thật, sáng vội lấy mặc vẫn nhìn chỉn chu. Khá đáng để đầu tư.",
  "Vải có độ đứng vừa phải, lên form đẹp. Mình cao 1m58 mặc thấy chiều dài ổn.",
  "Màu hơi khác một chút dưới đèn trong nhà nhưng ra ngoài trời thì giống ảnh hơn. Tổng thể vẫn ưng.",
  "Phần tay/eo lên dáng đẹp, không bị vướng khi vận động. Mình mặc đi gặp bạn được khen.",
  "Hàng tới nguyên vẹn, không mùi khó chịu. Mặc thử thấy nhẹ và dễ cử động.",
  "Mình thường khó chọn size online mà mẫu này vừa khá chuẩn. Nên xem bảng size trước khi chốt nha.",
  "Thiết kế nhìn đơn giản nhưng mặc lên có gu. Thêm túi nhỏ là đi cà phê được luôn.",
  "Vải đẹp trong tầm giá, đường chỉ đều. Mình đã giặt nhẹ một lần và chưa thấy bai hay xù.",
  "Mặc lên tôn dáng nhưng không quá ôm. Mình thích kiểu vừa thoải mái vừa nhìn gọn này.",
  "Shop giao đúng mẫu, đúng size. Hơi chờ thêm một chút nhưng nhận hàng thấy ổn nên vẫn hài lòng.",
  "Màu này phối được nhiều đồ hơn mình nghĩ. Mặc với tông trung tính nhìn rất xinh.",
  "Sản phẩm đúng mô tả, chất vải không quá dày nên mặc trong nhà hay ngoài trời đều được.",
  "Form đẹp, mặc lên không cần chỉnh nhiều. Bạn nào thích style nhẹ nhàng có thể tham khảo.",
  "Mình mua để đi làm mà cuối cùng cuối tuần cũng mặc luôn. Dễ phối và không kén dịp.",
  "Có một chút chỉ thừa nhỏ nhưng xử lý được, còn lại form với chất vải đều ổn. Cho shop 4 sao nha.",
  "Màu đẹp, chất liệu ổn. Nếu thích mặc rộng thì cân nhắc lên một size, còn mình mặc vừa thì chọn đúng size.",
  "Outfit nhìn có điểm nhấn hơn hẳn. Mặc lên thấy tự tin, chắc sẽ săn thêm màu khác nếu có.",
  "Nhận hàng xong thử ngay, form vừa và không bị cấn. Khá bất ngờ vì mặc thoải mái vậy.",
  "Mẫu này nhìn ngoài đời không bị quá cầu kỳ, đúng kiểu mặc được lâu dài. Mình khá thích.",
];

function makeReview() {
  return { title: pick(reviewTitles), comment: pick(reviewComments) };
}

async function reviewDeliveredOrders(index) {
  cookieJar.clear();
  const email = `elane.bot.${existingBatch}.${String(index).padStart(3, "0")}@example.test`;
  const password = `ElaneLocal${String(index).padStart(3, "0")}!`;
  await loginExisting(email, password);
  const account = await request("/store/auth/me");
  if (!account?.customer_id) throw new Error("Tài khoản thử nghiệm không đăng nhập được");

  const orders = await request("/me/orders");
  const delivered = (orders.items ?? []).filter((order) =>
    order.status === "completed" || ["fulfilled", "delivered", "completed"].includes(String(order.fulfillment_status ?? "").toLowerCase()),
  );
  let reviewed = 0;
  for (const order of delivered) {
    const details = await request(`/me/orders/${encodeURIComponent(order.id)}`);
    const eligible = (details.items ?? []).filter((item) => !item.review);
    // Review up to two different line items per delivered order for natural activity volume.
    for (const item of eligible.sort(() => Math.random() - 0.5).slice(0, randomInt(1, 2))) {
      const text = makeReview();
      await request("/me/reviews", {
        method: "POST",
        body: JSON.stringify({ order_item_id: item.id, rating: Math.random() < 0.18 ? 4 : 5, ...text }),
      });
      reviewed++;
    }
  }
  return { deliveredOrders: delivered.length, reviews: reviewed };
}

async function main() {
  const health = await fetch(new URL("/health", API));
  if (!health.ok) throw new Error(`API local không khỏe: HTTP ${health.status}`);
  if (botMode === "review") {
    const summary = { users: 0, deliveredOrders: 0, reviews: 0, failed: 0 };
    console.log(`[bot] tạo đánh giá cho đơn đã giao của batch ${existingBatch} trên ${API.origin}`);
    for (let index = 1; index <= customerCount; index++) {
      try {
        const result = await reviewDeliveredOrders(index);
        summary.users++;
        summary.deliveredOrders += result.deliveredOrders;
        summary.reviews += result.reviews;
        if (index % 10 === 0 || index === customerCount) console.log(`[bot] ${index}/${customerCount} user · ${summary.deliveredOrders} đơn đã giao · ${summary.reviews} đánh giá mới`);
      } catch (error) {
        summary.failed++;
        console.error(`[bot] user #${index} lỗi: ${error instanceof Error ? error.message : error}`);
      }
    }
    console.log(JSON.stringify({ environment: API.origin, batch: existingBatch, ...summary, note: "Chỉ đánh giá mặt hàng trong đơn đã giao thành công; bỏ qua mục đã đánh giá." }, null, 2));
    return;
  }

  const [products, collections] = await Promise.all([
    fetchAllPublishedProducts(),
    request("/collections"),
  ]);
  const collectionItems = collections.items ?? [];
  if (!products.length || !collectionItems.length) {
    throw new Error("Cần có sản phẩm và bộ sưu tập đã xuất bản trước khi chạy bot.");
  }
  if (orderProductSkip >= products.length || viewProductSkip >= products.length) {
    throw new Error(`BOT_ORDER_SKIP/BOT_VIEW_SKIP vượt quá số sản phẩm đã tải (${products.length}).`);
  }
  const orderProductPool = products.slice(orderProductSkip);
  const viewProductPool = products.slice(viewProductSkip);

  const summary = { users: 0, productViews: 0, collectionViews: 0, wishlistAdds: 0, orders: 0, bankOrders: 0, codOrders: 0, ordersSkippedNoStock: 0, failed: 0 };
  console.log(`[bot] ${reuseExisting ? `chạy lại batch ${existingBatch}` : "tạo khách thử nghiệm mới"}: ${customerCount} khách, ${products.length} sản phẩm trong catalog; xem ${viewProductPool.length} SP từ vị trí ${viewProductSkip + 1}, đặt đơn ${orderProductPool.length} SP từ vị trí ${orderProductSkip + 1} trên ${API.origin}; email thuộc miền example.test`);
  for (let index = 1; index <= customerCount; index++) {
    try {
      const result = await runCustomer(index, viewProductPool, collectionItems, orderProductPool);
      summary.users++;
      summary.productViews += result.productViews;
      summary.collectionViews += result.collectionViews;
      summary.wishlistAdds += result.wishlistAdds;
      summary.orders += result.orders;
      summary.bankOrders += result.ordersByMethod.bank;
      summary.codOrders += result.ordersByMethod.cod;
      summary.ordersSkippedNoStock += result.ordersSkippedNoStock;
      if (index % 10 === 0 || index === customerCount) {
        console.log(`[bot] ${index}/${customerCount} user · ${summary.orders} đơn (QR ${summary.bankOrders}, COD ${summary.codOrders}) · ${summary.wishlistAdds} yêu thích mới · ${summary.productViews} lượt xem SP · ${summary.collectionViews} lượt xem BST`);
      }
    } catch (error) {
      summary.failed++;
      console.error(`[bot] user #${index} lỗi: ${error instanceof Error ? error.message : error}`);
    }
  }

  console.log(JSON.stringify({ environment: API.origin, batch: reuseExisting ? existingBatch : batch, ...summary, note: "Đơn QR ở trạng thái chờ admin xác nhận đã nhận tiền; COD vẫn thanh toán khi nhận hàng. Bot không tự xác nhận thanh toán hoặc giao hàng." }, null, 2));
}

main().catch((error) => {
  console.error(`[bot] thất bại: ${error instanceof Error ? error.message : error}`);
  process.exitCode = 1;
});
