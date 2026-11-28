import test from "node:test";
import assert from "node:assert/strict";
import { groupImagesByColor, pickRandomSizes, splitMaterial, slugify } from "./import-pantio.js";

test("pantio import parsers handle material, color groups, sizes, and slugs", () => {
  const sm = splitMaterial("Hello world. Chất liệu:Vải thô mỏng");
  assert.equal(sm.description, "Hello world.");
  assert.equal(sm.material, "Vải thô mỏng");

  const g = groupImagesByColor([
    "https://cdn.example/fas54304__w__1198k__1__abc_grande.jpg",
    "https://cdn.example/fas54304__w__1198k__1__abc_master.jpg",
    "https://cdn.example/fas54304__w__1198k__2__def_master.jpg",
    "https://cdn.example/fas54304__x__1198k__1__ghi_master.jpg",
  ]);
  assert.equal(g.has("w"), true);
  assert.equal(g.get("w")!.length, 2);
  assert.equal(g.has("x"), true);

  for (let i = 0; i < 20; i++) {
    const s = pickRandomSizes(["XS", "S", "M", "L", "XL"]);
    assert.ok(s.length >= 2 && s.length <= 4);
  }

  assert.equal(slugify("Áo sơ mi"), "ao-so-mi");
});
