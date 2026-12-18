import { describe, it } from "node:test";
import assert from "node:assert/strict";
import type { Db, aiApiKeys } from "@elane/db";
import { AiKeyManagerService } from "./ai-key-manager.service.js";

type KeyRow = typeof aiApiKeys.$inferSelect;

function keyRow(overrides: Partial<KeyRow> = {}): KeyRow {
  return {
    id: "test-key",
    provider: "kie",
    label: "Test key",
    apiKey: "test-plain-api-key",
    maskedKey: "test••••••••-key",
    status: "ACTIVE",
    creditsRemaining: 10,
    cooldownUntil: null,
    priority: 1,
    successCount: 0,
    errorCount: 0,
    lastErrorMessage: null,
    lastUsedAt: null,
    lastCheckedAt: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  };
}

// In-memory query results keep tests independent of a running database or provider.
function setup(initialRows: KeyRow[] = []) {
  const rows = [...initialRows];
  const writes: Partial<KeyRow>[] = [];

  function project(result: KeyRow[], fields?: Record<string, unknown>) {
    return fields
      ? result.map((row) => Object.fromEntries(Object.keys(fields).map((field) => [field, row[field as keyof KeyRow]])))
      : result;
  }

  function query(result: object[]) {
    const builder = Object.assign(Promise.resolve(result), {
      from: () => builder,
      where: () => builder,
      orderBy: () => builder,
      limit: () => builder,
      returning: (fields?: Record<string, unknown>) => Promise.resolve(project(result as KeyRow[], fields)),
    });
    return builder;
  }

  const db = {
    select: (fields?: Record<string, unknown>) => query(project(rows, fields)),
    insert: () => ({
      values: (value: Partial<KeyRow>) => {
        writes.push(value);
        const created = keyRow(value);
        rows.push(created);
        return query([created]);
      },
    }),
    update: () => ({
      set: (value: Partial<KeyRow>) => {
        writes.push(value);
        rows[0] = { ...rows[0], ...value };
        return query([rows[0]]);
      },
    }),
  } as unknown as Db;

  const service = new AiKeyManagerService(db);
  const checkedKeys: string[] = [];
  service.checkKieCredits = async (rawKey) => {
    checkedKeys.push(rawKey);
    return { ok: true, credits: 25 };
  };
  service.checkOpenAiCredits = service.checkKieCredits;
  return { service, writes, rows, checkedKeys };
}

function assertNoStoredKey(value: object) {
  assert.equal("apiKey" in value, false);
  assert.equal("encryptedKey" in value, false);
  assert.equal(JSON.stringify(value).includes("test-plain-api-key"), false);
}

const legacyKey = `${"a".repeat(24)}:${"b".repeat(32)}:${"c".repeat(48)}`;

describe("AI API keys without encryption", () => {
  it("preserves fractional provider credits when refreshing", async () => {
    const { service, writes } = setup([keyRow()]);
    service.checkKieCredits = async () => ({ ok: true, credits: 24.96 });
    const result = await service.refreshKeyCredits("test-key");
    assert.equal(writes[0].creditsRemaining, 24.96);
    assert.equal(result.creditsRemaining, 24.96);
    assertNoStoredKey(result);
  });

  it("keeps failed keys in bulk refresh results and continues with other keys", async () => {
    const { service } = setup([keyRow({ id: "failed" }), keyRow({ id: "working" })]);
    service.refreshKeyCredits = async (id) => {
      if (id === "failed") throw new Error("Simulated database write failure");
      const { apiKey: _secret, ...visible } = keyRow({ id, creditsRemaining: 24.96 });
      return visible;
    };
    const results = await service.refreshAllKeys();
    assert.deepEqual(results.map((key) => key.id), ["failed", "working"]);
    assert.equal(results[0].creditsRemaining, 10);
    assert.match(results[0].lastErrorMessage ?? "", /Không thể đồng bộ/);
    assert.equal(results[1].creditsRemaining, 24.96);
    for (const result of results) assertNoStoredKey(result);
  });
  it("returns the complete key for an explicit copy request", async () => {
    const { service } = setup([keyRow()]);
    assert.deepEqual(await service.getKeyForCopy("test-key"), { rawKey: "test-plain-api-key" });
  });

  it("copy reports missing and legacy keys without returning ciphertext", async () => {
    await assert.rejects(setup().service.getKeyForCopy("missing"), /Không tìm thấy API Key/);
    await assert.rejects(setup([keyRow({ apiKey: legacyKey })]).service.getKeyForCopy("test-key"), /thêm lại API key gốc/);
  });
  it("stores new keys directly and only returns the masked preview", async () => {
    const { service, writes, checkedKeys } = setup();
    const result = await service.createKey({ label: "Test key", rawKey: "  test-plain-api-key  " });
    assert.deepEqual(checkedKeys, ["test-plain-api-key"]);
    assert.equal(writes[0].apiKey, "test-plain-api-key");
    assertNoStoredKey(result);
  });

  it("replaces a legacy key directly and clears its prior error", async () => {
    const { service, writes } = setup([keyRow({
      apiKey: legacyKey,
      status: "DISABLED",
      lastErrorMessage: "Old encryption error",
      cooldownUntil: new Date(),
      errorCount: 2,
    })]);
    const result = await service.updateKey("test-key", { rawKey: "  test-plain-api-key  " });
    assert.equal(writes[0].apiKey, "test-plain-api-key");
    assert.equal(writes[0].status, "ACTIVE");
    assert.equal(writes[0].lastErrorMessage, null);
    assert.equal(writes[0].cooldownUntil, null);
    assert.equal(writes[0].errorCount, 0);
    assertNoStoredKey(result);
  });

  it("lists and refreshes plaintext keys without exposing the stored value", async () => {
    const { service, checkedKeys } = setup([keyRow()]);
    const listed = await service.listKeys();
    assertNoStoredKey(listed[0]);
    const refreshed = await service.refreshKeyCredits("test-key");
    assert.equal(refreshed.creditsRemaining, 25);
    assert.deepEqual(checkedKeys, ["test-plain-api-key"]);
    assertNoStoredKey(refreshed);
    const all = await service.refreshAllKeys();
    assert.equal(all.length, 1);
    assertNoStoredKey(all[0]);
  });

  it("does not expose plaintext when the provider rejects a key", async () => {
    const { service } = setup([keyRow()]);
    service.checkKieCredits = async () => ({ ok: false, statusCode: 401, error: "Invalid key" });
    const refreshed = await service.refreshKeyCredits("test-key");
    assert.equal(refreshed.status, "REVOKED");
    assertNoStoredKey(refreshed);
  });

  it("does not expose stored keys for other providers", async () => {
    const { service } = setup([keyRow({ provider: "other" })]);
    assertNoStoredKey(await service.refreshKeyCredits("test-key"));
  });

  it("returns the plaintext key to the internal worker", async () => {
    const { service } = setup([keyRow({ provider: "openai" })]);
    const selected = await service.acquireActiveKey("openai");
    assert.equal(selected?.rawKey, "test-plain-api-key");
  });

  it("marks legacy keys for re-entry without sending ciphertext to the provider", async () => {
    const { service, checkedKeys } = setup([keyRow({ apiKey: legacyKey })]);
    const refreshed = await service.refreshAllKeys();
    assert.equal(refreshed.length, 1);
    assert.equal(refreshed[0].status, "DISABLED");
    assert.match(refreshed[0].lastErrorMessage ?? "", /thêm lại API key gốc/);
    assert.deepEqual(checkedKeys, []);
    assertNoStoredKey(refreshed[0]);
  });

  it("skips a legacy key and selects the next usable plaintext key", async () => {
    const { service, writes } = setup([
      keyRow({ apiKey: legacyKey }),
      keyRow({ id: "next-key" }),
    ]);
    const selected = await service.acquireActiveKey();
    assert.equal(selected?.id, "next-key");
    assert.equal(selected?.rawKey, "test-plain-api-key");
    assert.equal(writes[0].status, "DISABLED");
  });
});
