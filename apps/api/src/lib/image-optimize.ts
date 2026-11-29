import sharp from "sharp";

export type OptimizedImage = {
  buffer: Buffer;
  contentType: string;
  ext: string;
  converted: boolean;
};

function normalizeMime(contentType: string): string {
  return contentType.split(";")[0]?.trim().toLowerCase() ?? "application/octet-stream";
}

function defaultExtFromMime(mime: string): string {
  if (mime === "image/png") return "png";
  if (mime === "image/webp") return "webp";
  if (mime === "image/avif") return "avif";
  if (mime === "image/gif") return "gif";
  if (mime === "image/svg+xml") return "svg";
  if (mime === "image/jpeg" || mime === "image/jpg") return "jpg";
  return "bin";
}

/**
 * Converts PNG/JPEG uploads to WebP (quality 82) to cut payload sizes before storing on R2.
 * Falls back to the original buffer if conversion fails or produces a larger file.
 */
export async function optimizeImageForUpload(
  buffer: Buffer,
  contentType: string,
): Promise<OptimizedImage> {
  const mime = normalizeMime(contentType);
  const fallbackExt = defaultExtFromMime(mime);

  if (mime !== "image/png" && mime !== "image/jpeg" && mime !== "image/jpg") {
    return { buffer, contentType: mime, ext: fallbackExt, converted: false };
  }

  try {
    const webpBuf = await sharp(buffer)
      .rotate()
      .webp({ quality: 82, effort: 4 })
      .toBuffer();

    if (webpBuf.byteLength > 0 && webpBuf.byteLength < buffer.byteLength) {
      return {
        buffer: webpBuf,
        contentType: "image/webp",
        ext: "webp",
        converted: true,
      };
    }
  } catch {
    // Fall back safely to original buffer if sharp cannot decode the input.
  }

  return { buffer, contentType: mime, ext: fallbackExt, converted: false };
}
