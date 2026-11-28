import test from "node:test";
import assert from "node:assert/strict";
import { mediaPublicUrl } from "./media-storage.js";
import { env } from "../env.js";

test("mediaPublicUrl builds public URL for configured provider", () => {
  const key = "abc/file.jpg";
  const url = mediaPublicUrl(key);
  if (env.mediaStorageProvider.toLowerCase() === "r2") {
    assert.equal(url, `${env.r2PublicBaseUrl}/${key}`);
  } else if (env.supabaseUrl) {
    assert.match(url, /\/storage\/v1\/object\/public\/products\/abc\/file\.jpg$/);
    assert.ok(!url.includes("/rest/v1"));
  } else {
    assert.equal(url, `/media/${key}`);
  }
});
