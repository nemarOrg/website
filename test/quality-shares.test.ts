/**
 * The archive page's reader and drawing (`shares-api.ts`, `render/shares.ts`; website#626), over
 * the answer captured from nemar-cli's real `GET /datasets/quality/metadata`
 * (`scripts/capture-metadata-quality-fixtures.mjs`): the guard accepts the real answer and refuses
 * changed ones; a failed read has a word; the tree draws every item on one shared scale, labels
 * each bar with a stored count, carries a data table, and names no dataset.
 */

import { describe, expect, it } from "vitest";
import { UpstreamError } from "../src/lib/api-cache";
import { type Element, textOf, toHtml, walk } from "../src/lib/quality-views/tree";
import { INVENTORY } from "../src/lib/quality/inventory";
import { SEGMENTS, bucketWord, sharesTree } from "../src/lib/quality/render/shares";
import { readLoggedIt, sharesFailure, sharesValid } from "../src/lib/quality/shares-api";
import {
  LEGACY_PROFILE_ID,
  METADATA_ARCHIVE_BUCKETS,
  type MetadataShares,
} from "../src/lib/quality/shares-contract";
import { capturedArchive } from "./quality-tab-fixtures";

// biome-ignore lint/suspicious/noExplicitAny: answers are edited member by member
type Loose = Record<string, any>;
const answer = (): Loose => JSON.parse(capturedArchive().text);
const SHARES = answer() as MetadataShares;
const METADATA = INVENTORY.elements.filter((e) => e.axis === "metadata");
const byClass = (root: Element, cls: string) =>
  [...walk(root)].filter((e) => (e.attrs.class ?? "").split(" ").includes(cls));

describe("the captured answer", () => {
  it("is the route's 200, cacheable for five minutes", () => {
    expect(capturedArchive().status).toBe(200);
    expect(capturedArchive().cache_control).toBe("public, max-age=300, s-maxage=300");
  });

  it("is accepted by the guard, and holds every metadata element of the inventory", () => {
    expect(sharesValid(answer())).toBe(true);
    expect(Object.keys(SHARES.items).sort()).toEqual(METADATA.map((e) => e.id).sort());
    expect(SHARES.datasets_public).toBeGreaterThan(SHARES.datasets_counted);
  });
});

describe("sharesValid", () => {
  it.each([
    [
      "another format",
      (a: Loose) => {
        a.format = "nemar.metadata-quality-archive.v2";
      },
    ],
    [
      "an error envelope",
      (a: Loose) => {
        for (const k of Object.keys(a)) Reflect.deleteProperty(a, k);
        a.error = "quality_archive_unavailable";
      },
    ],
    [
      "a missing bucket",
      (a: Loose) => {
        Reflect.deleteProperty(a.items["metadata.readme"], "some");
      },
    ],
    [
      "a negative count",
      (a: Loose) => {
        a.items["metadata.readme"].all = -1;
      },
    ],
    [
      "a fractional count",
      (a: Loose) => {
        a.datasets_public = 10.5;
      },
    ],
    [
      "buckets that do not add up to the public datasets",
      (a: Loose) => {
        a.items["metadata.readme"].all += 1;
      },
    ],
    [
      "more datasets counted than public",
      (a: Loose) => {
        a.datasets_counted = a.datasets_public + 1;
      },
    ],
    [
      "no profile",
      (a: Loose) => {
        a.profiles = {};
      },
    ],
    [
      "a profile count above its denominator",
      (a: Loose) => {
        a.profiles[LEGACY_PROFILE_ID].true_counts.README = 99;
      },
    ],
    [
      "a version spread that is not counts",
      (a: Loose) => {
        a.checker_versions = { "1.0.0": "8" };
      },
    ],
  ] as const)("refuses %s", (_name, edit) => {
    const a = answer();
    edit(a);
    expect(sharesValid(a)).toBe(false);
  });

  it("refuses what is not an object, and passes a member it does not read", () => {
    for (const value of [null, [], "x", 3]) expect(sharesValid(value)).toBe(false);
    const a = answer();
    a.conformance.later = 1;
    a.later = { any: "thing" };
    expect(sharesValid(a)).toBe(true);
  });
});

describe("sharesFailure", () => {
  it("has a word for an error answer, a refused body and no answer", () => {
    expect(sharesFailure(new UpstreamError("503", 503))).toBe("status");
    expect(
      sharesFailure(new Error("the archive tally's answer does not have the form this page reads")),
    ).toBe("shape");
    expect(sharesFailure(new TypeError("fetch failed"))).toBe("network");
    expect(sharesFailure(new DOMException("timed out", "TimeoutError"))).toBe("network");
  });

  it("leaves the log line to the cached read where that one writes it: one line per failure", () => {
    expect(readLoggedIt(new UpstreamError("503", 503))).toBe(true);
    expect(readLoggedIt(new UpstreamError("429", 429))).toBe(true);
    expect(
      readLoggedIt(new Error("the archive tally's answer does not have the form this page reads")),
    ).toBe(true);
    expect(readLoggedIt(new UpstreamError("404", 404))).toBe(false);
    expect(readLoggedIt(new TypeError("fetch failed"))).toBe(false);
    expect(readLoggedIt(new DOMException("timed out", "TimeoutError"))).toBe(false);
  });
});

describe("the tree of an answer", () => {
  const tree = sharesTree({ kind: "ok", shares: SHARES }, INVENTORY, "qa");
  const text = textOf(tree);

  it("says the coverage first", () => {
    expect(textOf(tree.children[0] as Element)).toBe("Checked 8 of 10 public datasets.");
  });

  it("draws one row per metadata element, in inventory order, labeled with a stored count", () => {
    const rows = byClass(tree, "qa-row");
    expect(rows.map((r) => r.attrs["data-element"])).toEqual(METADATA.map((e) => e.id));
    for (const row of rows) {
      const item = SHARES.items[String(row.attrs["data-element"])];
      expect(textOf(byClass(row, "qa-count")[0])).toBe(`${item.all} of 10 datasets`);
    }
  });

  it("puts every bar on one shared scale: its segments add up to the whole width", () => {
    const bars = byClass(tree, "qa-bar");
    expect(bars).toHaveLength(METADATA.length);
    for (const bar of bars) {
      expect(bar.attrs.viewBox).toBe("0 0 100 8");
      expect(bar.attrs.role).toBe("img");
      const widths = byClass(bar, "qa-seg").map((r) => Number(r.attrs.width));
      expect(widths.reduce((a, b) => a + b, 0)).toBeCloseTo(100, 2);
      expect(widths.every((w) => w > 0)).toBe(true);
    }
  });

  it("a bar's segment is its stored count over the public datasets, and its label says each count", () => {
    const row = byClass(tree, "qa-row").find(
      (r) => r.attrs["data-element"] === "metadata.readme",
    ) as Element;
    const bar = byClass(row, "qa-bar")[0];
    const all = byClass(bar, "qa-seg--all")[0];
    expect(Number(all.attrs.width)).toBeCloseTo(
      (SHARES.items["metadata.readme"].all / 10) * 100,
      2,
    );
    expect(bar.attrs["aria-label"]).toBe(
      "README: of 10 public datasets; 5 in every recording, 2 absent, 1 unknown, 2 not processed.",
    );
  });

  it("every bucket is in a segment once, and has a word", () => {
    expect(SEGMENTS.flatMap((s) => s.buckets).sort()).toEqual([...METADATA_ARCHIVE_BUCKETS].sort());
    for (const bucket of METADATA_ARCHIVE_BUCKETS)
      expect(bucketWord(bucket).length).toBeGreaterThan(0);
    expect(byClass(tree, "qa-key")[0].children).toHaveLength(SEGMENTS.length);
  });

  it("carries the data table: every element, every bucket, stored counts", () => {
    const table = [...walk(byClass(tree, "qv-data")[0])].find((e) => e.tag === "table") as Element;
    const rows = [...walk(table)].filter((e) => e.tag === "tr");
    expect(rows).toHaveLength(METADATA.length + 1);
    const readme = rows.find((r) => textOf(r.children[0] as Element) === "README") as Element;
    expect(readme.children.slice(1).map((c) => textOf(c as Element))).toEqual(
      METADATA_ARCHIVE_BUCKETS.map((b) => String(SHARES.items["metadata.readme"][b])),
    );
  });

  it("shows the earlier profile apart, by its own denominator", () => {
    const profile = byClass(tree, "qa-profile")[0];
    const p = SHARES.profiles[LEGACY_PROFILE_ID];
    expect(textOf(profile)).toContain(`${p.true_counts.README} of ${p.datasets} datasets`);
    expect([...walk(profile)].filter((e) => e.tag === "tr")).toHaveLength(
      Object.keys(p.true_counts).length + 1,
    );
  });

  it("prints no percentage, names no dataset, and names the profile's id only in the footer", () => {
    expect(text).not.toContain("%");
    expect(toHtml(tree)).not.toMatch(/\b(nm|on|ds|xx)\d{6}\b/);
    const how = byClass(tree, "dq-how")[0];
    expect(textOf(how)).toContain(LEGACY_PROFILE_ID);
    expect(text.replace(textOf(how), "")).not.toContain(LEGACY_PROFILE_ID);
    for (const e of INVENTORY.elements) expect(text).not.toContain(e.id);
  });
});

describe("the tree without an answer", () => {
  it.each(["network", "status", "shape"] as const)(
    "%s: one sentence, grayed rows, no number",
    (word) => {
      const tree = sharesTree({ kind: "error", word }, INVENTORY, "qa");
      expect(byClass(tree, "dq-banner")).toHaveLength(1);
      expect(textOf(byClass(tree, "dq-banner")[0])).toContain("no number is shown");
      expect(byClass(tree, "qa-row")).toHaveLength(METADATA.length);
      expect(byClass(tree, "qa-seg")).toEqual([]);
      expect(byClass(tree, "qa-bar--placeholder")).toHaveLength(METADATA.length);
      for (const count of byClass(tree, "qa-count")) expect(textOf(count)).toBe("–");
      expect(byClass(tree, "qa-count").map(textOf).join("")).not.toMatch(/\d/);
      expect(byClass(tree, "qv-data")).toEqual([]);
    },
  );
});
