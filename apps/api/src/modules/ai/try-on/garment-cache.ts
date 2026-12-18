import fs from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { ApiError } from "../../../lib/errors.js";
import { uploadMediaObject } from "../../../lib/media-storage.js";
import { env } from "../../../env.js";
import type { AiWorkerGenerateResponse } from "./try-on.types.js";

export async function imageUrlExists(url: string, request = fetch): Promise<boolean> {
  if (url.startsWith("/media/")) url = `http://127.0.0.1:${env.apiPort}${url}`;
  if (!/^https?:\/\//i.test(url)) return false;
  let response = await request(url, { method: "HEAD", signal: AbortSignal.timeout(15000) });
  if (response.status === 405) {
    response = await request(url, { headers: { Range: "bytes=0-0" }, signal: AbortSignal.timeout(15000) });
  }
  if (response.body) await response.body.cancel();
  if (response.status === 404 || response.status === 410) return false;
  if (!response.ok) {
    throw new ApiError(502, "image_storage_unavailable", `Không thể kiểm tra ảnh (HTTP ${response.status}). Vui lòng thử lại sau.`);
  }
  const type = response.headers.get("content-type");
  if (type && !type.startsWith("image/")) {
    throw new ApiError(502, "invalid_image_response", "Máy chủ lưu trữ không trả về ảnh hợp lệ.");
  }
  return true;
}

export async function storeGarmentCache(
  variantId: string,
  garment: NonNullable<AiWorkerGenerateResponse["garment"]>,
  dependencies = { request: fetch, upload: uploadMediaObject },
) {
  let bytes: Buffer;
  let mimeType = "image/png";
  if (garment.output_path) {
    bytes = await fs.readFile(garment.output_path);
  } else if (garment.image_url && /^https?:\/\//i.test(garment.image_url)) {
    const response = await dependencies.request(garment.image_url, { signal: AbortSignal.timeout(60000) });
    if (!response.ok) throw new ApiError(502, "garment_download_failed", "Không tải được ảnh quần áo đã tách để lưu cache.");
    mimeType = response.headers.get("content-type")?.split(";")[0] ?? "";
    if (!mimeType.startsWith("image/")) {
      await response.body?.cancel();
      throw new ApiError(502, "invalid_garment_image", "Kết quả tách quần áo không phải ảnh hợp lệ.");
    }
    bytes = Buffer.from(await response.arrayBuffer());
  } else {
    throw new ApiError(502, "missing_garment_image", "Thiếu file ảnh quần áo đã tách để lưu cache.");
  }
  if (!bytes.length) throw new ApiError(502, "empty_garment_image", "Ảnh quần áo đã tách bị rỗng.");
  const extension = mimeType === "image/jpeg" ? "jpg" : mimeType === "image/webp" ? "webp" : "png";
  const storageKey = `try-on/garments/${variantId}/${randomUUID()}.${extension}`;
  await dependencies.upload(storageKey, bytes, mimeType);
  return { storageKey, bytes: bytes.length, mimeType };
}
