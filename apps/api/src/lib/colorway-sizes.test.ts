import test from "node:test";
import assert from "node:assert/strict";

function wantedPairs(
  colorwaySizes: Array<{ colorway_id: string; size_ids: string[] }>,
): Set<string> {
  const out = new Set<string>();
  for (const e of colorwaySizes) {
    for (const s of e.size_ids) out.add(`${e.colorway_id}:${s}`);
  }
  return out;
}

function shouldKeep(variantKey: string, want: Set<string>) {
  return want.has(variantKey);
}

test("per-colorway size sync rules", () => {
  const want = wantedPairs([
    { colorway_id: "cw1", size_ids: ["s", "m"] },
    { colorway_id: "cw2", size_ids: ["m"] },
  ]);

  const cases: Array<[string, boolean]> = [
    ["cw1:s", true],
    ["cw1:m", true],
    ["cw1:l", false],
    ["cw2:m", true],
    ["cw2:s", false],
  ];

  for (const [key, expected] of cases) {
    assert.equal(shouldKeep(key, want), expected);
  }
});
