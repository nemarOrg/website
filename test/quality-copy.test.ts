/**
 * The quality sentences (website#625): `qualityCopy` fills placeholders and refuses what it cannot
 * fill; every key the site reads exists; the contract's state words are exactly the states the site
 * draws; every fix and reason the inventory names has its sentence.
 */

import { describe, expect, it } from "vitest";
import { COPY_KEYS, COPY_KEYS_USED, placeholdersOf, qualityCopy } from "../src/lib/quality/copy";
import { INVENTORY } from "../src/lib/quality/inventory";
import { STATE_LOOK } from "../src/lib/quality/states";

describe("qualityCopy", () => {
  it("fills placeholders literally, markup included", () => {
    expect(qualityCopy("coverage.recordings", { count: 3, total: 6 })).toBe("3 of 6 recordings");
    expect(qualityCopy("info.exported", { variable: "<b>x</b>" })).toBe(
      "In exported results: <b>x</b>",
    );
    expect(qualityCopy("legend.title")).toBe("States");
  });

  it("throws on an unknown key, a missing value and an unused one", () => {
    expect(() => qualityCopy("nothing.here")).toThrow(/no key/);
    expect(() => qualityCopy("coverage.recordings", { count: 3 })).toThrow(
      /no value for \{total\}/,
    );
    expect(() => qualityCopy("legend.title", { extra: 1 })).toThrow(/not in the sentence/);
  });

  it("names a sentence's placeholders", () => {
    expect(placeholdersOf("coverage.recordings")).toEqual(["count", "total"]);
  });
});

describe("the keys", () => {
  it("every key the site reads exists", () => {
    expect(COPY_KEYS_USED.filter((key) => !COPY_KEYS.has(key))).toEqual([]);
  });

  it("the contract's state words are the states the site draws", () => {
    const words = [...COPY_KEYS]
      .filter((key) => key.startsWith("state_word."))
      .map((key) => key.slice("state_word.".length))
      .sort();
    expect(words).toEqual(Object.keys(STATE_LOOK).sort());
  });

  it("every fix and reason the inventory names has its sentence", () => {
    for (const e of INVENTORY.elements) {
      if (e.fix !== null) expect(COPY_KEYS.has(e.fix), e.id).toBe(true);
      if (e.not_applicable_reason !== null) {
        const reason = INVENTORY.reasons.find((r) => r.word === e.not_applicable_reason);
        expect(reason && COPY_KEYS.has(reason.copy), e.id).toBe(true);
      }
    }
    for (const r of INVENTORY.reasons) expect(COPY_KEYS.has(r.copy), r.word).toBe(true);
  });
});
