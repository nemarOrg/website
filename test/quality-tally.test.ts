/**
 * The Metadata panel's tally (`tally.ts`, website#626): rows by the word each shows, in a fixed
 * order, zero counts left out, a placeholder apart from present, and no score of any kind.
 */

import { describe, expect, it } from "vitest";
import { evaluateQuality } from "../src/lib/quality/axes";
import type { ItemValue, QualityState } from "../src/lib/quality/states";
import { QUALITY_STATES } from "../src/lib/quality/states";
import { tally, tallyText } from "../src/lib/quality/tally";
import { METADATA_WORLDS, metadataInputOf } from "./quality-tab-fixtures";

const rows = (...list: [QualityState, ItemValue | null][]) =>
  list.map(([state, value]) => ({ state, value }));

describe("tally", () => {
  it("orders the values first, then the states, whatever the rows' order", () => {
    const out = tally(
      rows(
        ["withheld", null],
        ["measured", "absent"],
        ["not_applicable", null],
        ["measured", "placeholder"],
        ["unknown", null],
        ["measured", "present"],
        ["failed", null],
        ["not_computable", null],
        ["not_processed", null],
        ["not_supported", null],
      ),
    );
    expect(out.map((e) => e.word)).toEqual([
      "present",
      "declared as n/a",
      "absent",
      "not applicable",
      "not supported",
      "not processed",
      "not computable",
      "failed",
      "unknown",
      "withheld",
    ]);
    expect(out.every((e) => e.count === 1)).toBe(true);
  });

  it("leaves out a zero count, and counts a placeholder apart from present", () => {
    const out = tally(
      rows(["measured", "present"], ["measured", "placeholder"], ["measured", "placeholder"]),
    );
    expect(out).toEqual([
      { word: "present", count: 1 },
      { word: "declared as n/a", count: 2 },
    ]);
  });

  it("is empty for no rows, and has a word for every state", () => {
    expect(tally([])).toEqual([]);
    for (const state of QUALITY_STATES) {
      expect(tally(rows([state, null]))).toHaveLength(1);
    }
  });

  it.each(METADATA_WORLDS)(
    "%s: the counts add up to the rows, and the line is no score",
    (name) => {
      const { metadata } = evaluateQuality(metadataInputOf(name));
      const total = metadata.tally.reduce((sum, e) => sum + e.count, 0);
      expect(total).toBe(metadata.elements.length);
      const text = tallyText(metadata.tally);
      // The word "declared as n/a" is the contract's; beyond it, no slash and no percent sign.
      expect(text.replace(/declared as n\/a/g, "")).not.toMatch(/[%/]/);
      expect(text).not.toMatch(/\bof\b/);
      // No number but the counts: none is the size of the item set.
      const numbers = (text.replace(/declared as n\/a/g, "").match(/\d+/g) ?? []).map(Number);
      expect(numbers).toEqual(metadata.tally.map((e) => e.count));
      expect(numbers).not.toContain(metadata.elements.length);
    },
  );
});
