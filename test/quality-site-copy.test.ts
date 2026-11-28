/**
 * The Data quality tab's own phrases (`src/lib/quality/site-copy.ts`, website#625): filled by the
 * same rules as the contract's copy, declared once, and never a key nemar-cli's copy already has.
 */

import { describe, expect, it } from "vitest";
import { COPY_KEYS } from "../src/lib/quality/copy";
import { SITE_COPY_KEYS, siteCopy } from "../src/lib/quality/site-copy";

describe("siteCopy", () => {
  it("fills its placeholders", () => {
    expect(siteCopy("aria.histogram", { count: 3 })).toBe("histogram of 3 values");
    expect(siteCopy("aria.observed_range", { min: -2.5, max: 90, unit: "%" })).toBe(
      "observed range -2.5–90 %",
    );
  });

  it("throws on an unknown key, a missing value and an unused one", () => {
    expect(() => siteCopy("aria.nothing")).toThrow(/no key/);
    expect(() => siteCopy("aria.failed")).toThrow(/no value for \{count\}/);
    expect(() => siteCopy("aria.no_counts", { count: 1 })).toThrow(/not in the phrase/);
  });

  it("holds no key the contract's copy has", () => {
    for (const key of SITE_COPY_KEYS) expect(COPY_KEYS.has(key), key).toBe(false);
  });
});
