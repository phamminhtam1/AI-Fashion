import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  segmentLabelVi,
  statusLabelVi,
  normalizeCountSeries,
  segmentFromSpend,
  segmentFromTierPoints,
  SPEND_SILVER_MIN,
  SPEND_GOLDEN_MIN,
  SPEND_PLATINUM_MIN,
  SPEND_BLACK_MIN,
  POINTS_SILVER_MIN,
  POINTS_GOLDEN_MIN,
  POINTS_PLATINUM_MIN,
  POINTS_BLACK_MIN,
} from "./customer-labels.js";

describe("customer-labels", () => {
  it("segmentLabelVi", () => {
    assert.equal(segmentLabelVi("white"), "WHITE");
    assert.equal(segmentLabelVi("silver"), "SILVER");
    assert.equal(segmentLabelVi("golden"), "GOLDEN");
    assert.equal(segmentLabelVi("platinum"), "PLATINUM");
    assert.equal(segmentLabelVi("black"), "BLACK");
    // Legacy support
    assert.equal(segmentLabelVi("new"), "WHITE");
    assert.equal(segmentLabelVi("loyal"), "SILVER");
    assert.equal(segmentLabelVi("vip"), "GOLDEN");
  });

  it("statusLabelVi", () => {
    assert.equal(statusLabelVi("active"), "Đang hoạt động");
    assert.equal(statusLabelVi("blocked"), "Đã khóa");
  });

  it("normalizeCountSeries fills zeros", () => {
    assert.deepEqual(
      normalizeCountSeries(
        [{ key: "black", count: 2 }],
        ["white", "silver", "golden", "platinum", "black"],
      ),
      [
        { key: "white", count: 0 },
        { key: "silver", count: 0 },
        { key: "golden", count: 0 },
        { key: "platinum", count: 0 },
        { key: "black", count: 2 },
      ],
    );
  });

  it("segmentFromSpend tiers", () => {
    assert.equal(segmentFromSpend(0), "white");
    assert.equal(segmentFromSpend(SPEND_SILVER_MIN - 1), "white");
    assert.equal(segmentFromSpend(SPEND_SILVER_MIN), "silver");
    assert.equal(segmentFromSpend(SPEND_GOLDEN_MIN - 1), "silver");
    assert.equal(segmentFromSpend(SPEND_GOLDEN_MIN), "golden");
    assert.equal(segmentFromSpend(SPEND_PLATINUM_MIN - 1), "golden");
    assert.equal(segmentFromSpend(SPEND_PLATINUM_MIN), "platinum");
    assert.equal(segmentFromSpend(SPEND_BLACK_MIN - 1), "platinum");
    assert.equal(segmentFromSpend(SPEND_BLACK_MIN), "black");
    assert.equal(segmentFromSpend(300_000_000), "black");
  });

  it("segmentFromTierPoints", () => {
    assert.equal(segmentFromTierPoints(0), "white");
    assert.equal(segmentFromTierPoints(POINTS_SILVER_MIN - 1), "white");
    assert.equal(segmentFromTierPoints(POINTS_SILVER_MIN), "silver");
    assert.equal(segmentFromTierPoints(POINTS_GOLDEN_MIN - 1), "silver");
    assert.equal(segmentFromTierPoints(POINTS_GOLDEN_MIN), "golden");
    assert.equal(segmentFromTierPoints(POINTS_PLATINUM_MIN - 1), "golden");
    assert.equal(segmentFromTierPoints(POINTS_PLATINUM_MIN), "platinum");
    assert.equal(segmentFromTierPoints(POINTS_BLACK_MIN - 1), "platinum");
    assert.equal(segmentFromTierPoints(POINTS_BLACK_MIN), "black");
  });
});
