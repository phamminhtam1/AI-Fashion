import test from "node:test";
import assert from "node:assert/strict";

function nextOnHand(onHand: number, reserved: number, postedDelta: number): number | "reject" {
  const next = onHand + -postedDelta;
  if (next < 0 || reserved > next) return "reject";
  return next;
}

test("reverse-delta rules for deleting a posted inventory doc", () => {
  const cases: Array<[number, number, number, number | "reject"]> = [
    [10, 0, 5, 5], // reverse receipt +5
    [5, 0, -3, 8], // reverse issue -3
    [2, 0, 5, "reject"], // can't reverse receipt if stock already sold down
    [5, 3, 3, "reject"], // would leave less than reserved
    [5, 0, 5, 0], // back to zero
  ];

  for (const [onHand, reserved, delta, expected] of cases) {
    assert.equal(nextOnHand(onHand, reserved, delta), expected);
  }
});
