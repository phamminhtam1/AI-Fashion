import { catalogApi } from "./catalog";
import { inventoryApi } from "./inventory";
import { ordersApi } from "./orders";
import { socialApi } from "./social";
import { systemApi } from "./system";

export { API_URL, STOREFRONT_URL, clearAdminApiCache } from "./client";
export * from "./types";

export const adminApi = {
  ...systemApi,
  ...catalogApi,
  ...ordersApi,
  ...inventoryApi,
  ...socialApi,
};
