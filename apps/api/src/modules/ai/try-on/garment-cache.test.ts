import test from "node:test";
import assert from "node:assert/strict";
import { imageUrlExists, storeGarmentCache } from "./garment-cache.js";

const requestReturning = (response: Response) => (async () => response) as typeof fetch;

test("a missing cached object can be regenerated", async () => {
  assert.equal(await imageUrlExists("https://images.example/missing.png", requestReturning(new Response(null, { status: 404 }))), false);
});

test("a working image cache is reused", async () => {
  assert.equal(await imageUrlExists("https://images.example/image.png", requestReturning(new Response(null, { headers: { "content-type": "image/png" } }))), true);
});

test("local media URLs are checked through the API server", async () => {
  const request = (async (url) => {
    assert.match(String(url), /^http:\/\/127\.0\.0\.1:\d+\/media\/garment.png$/);
    return new Response(null, { headers: { "content-type": "image/png" } });
  }) as typeof fetch;
  assert.equal(await imageUrlExists("/media/garment.png", request), true);
});

test("storage authentication and server errors do not invalidate cache", async () => {
  for (const status of [403, 429, 500, 503]) {
    await assert.rejects(imageUrlExists("https://images.example/image.png", requestReturning(new Response(null, { status }))), /Không thể kiểm tra ảnh/);
  }
});

test("network failures remain errors instead of missing objects", async () => {
  const request = (async () => { throw new Error("network unavailable"); }) as typeof fetch;
  await assert.rejects(imageUrlExists("https://images.example/image.png", request), /network unavailable/);
});

test("HEAD not supported falls back to a range request", async () => {
  const methods: Array<RequestInit | undefined> = [];
  const request = (async (_url, options) => {
    methods.push(options);
    return methods.length === 1 ? new Response(null, { status: 405 }) : new Response("x", { status: 206, headers: { "content-type": "image/png" } });
  }) as typeof fetch;
  assert.equal(await imageUrlExists("https://images.example/image.png", request), true);
  assert.equal(methods[0]?.method, "HEAD");
  assert.deepEqual(methods[1]?.headers, { Range: "bytes=0-0" });
});

test("new garment bytes are uploaded rather than trusting an advertised storage key", async () => {
  let uploaded = false;
  const result = await storeGarmentCache("variant", {
    reused_cache: false, image_url: "https://provider.example/image", storage_key: "garments/not-uploaded.png",
  }, {
    request: requestReturning(new Response("test-image", { headers: { "content-type": "image/webp" } })),
    upload: async (key, body, mime) => {
      assert.match(key, /^try-on\/garments\/variant\/.+\.webp$/);
      assert.equal(body.toString(), "test-image");
      assert.equal(mime, "image/webp");
      uploaded = true;
    },
  });
  assert.equal(uploaded, true);
  assert.equal(result.bytes, 10);
  assert.notEqual(result.storageKey, "garments/not-uploaded.png");
});

test("failed uploads never produce a cache key", async () => {
  await assert.rejects(storeGarmentCache("variant", { reused_cache: false, image_url: "https://provider.example/image" }, {
    request: requestReturning(new Response("test-image", { headers: { "content-type": "image/png" } })),
    upload: async () => { throw new Error("storage unavailable"); },
  }), /storage unavailable/);
});

test("an advertised key without an actual image cannot be cached", async () => {
  await assert.rejects(storeGarmentCache("variant", { reused_cache: false, storage_key: "garments/fake.png" }), /Thiếu file ảnh/);
});

test("invalid image downloads are rejected before upload", async () => {
  for (const response of [new Response(null, { status: 404 }), new Response("error", { headers: { "content-type": "text/html" } }), new Response(null, { headers: { "content-type": "image/png" } })]) {
    await assert.rejects(storeGarmentCache("variant", { reused_cache: false, image_url: "https://provider.example/image" }, {
      request: requestReturning(response),
      upload: async () => assert.fail("Invalid images must not be uploaded"),
    }));
  }
});
