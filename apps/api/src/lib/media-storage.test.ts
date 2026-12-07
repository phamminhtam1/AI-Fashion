import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { mediaPublicUrl, resolveSafeLocalMediaPath } from "./media-storage.js";
import { env } from "../env.js";

test("mediaPublicUrl builds public URL for configured provider", () => {
  const key = "abc/file.jpg";
  const url = mediaPublicUrl(key);
  if (env.mediaStorageProvider.toLowerCase() === "r2") {
    assert.equal(url, `${env.r2PublicBaseUrl}/${key}`);
  } else {
    assert.equal(url, `/media/${key}`);
  }
});

test("resolveSafeLocalMediaPath blocks traversal and accepts valid nested keys", () => {
  const base = path.resolve("/tmp/elane-uploads");
  const valid = resolveSafeLocalMediaPath("products/123/photo.webp", base);
  assert.equal(valid, path.resolve(base, "products/123/photo.webp"));

  assert.throws(() => resolveSafeLocalMediaPath("../secret.txt", base));
  assert.throws(() => resolveSafeLocalMediaPath("a/../../secret.txt", base));
  assert.throws(() => resolveSafeLocalMediaPath("/etc/passwd", base));
  assert.throws(() => resolveSafeLocalMediaPath("bad\\key.jpg", base));
  assert.throws(() => resolveSafeLocalMediaPath("bad\0key.jpg", base));
});
