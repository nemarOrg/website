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
import {
  MIN_WIDTH,
  SEGMENTS,
  bucketWord,
  segmentWidths,
  sharesTree,
} from "../src/lib/quality/render/shares";
import { readLoggedIt, sharesFailure, sharesValid } from "../src/lib/quality/shares-api";
import {
  LEGACY_PROFILE_ID,
  METADATA_ARCHIVE_BUCKETS,
  type MetadataShares,
} from "../src/lib/quality/shares-contract";
import { siteCopy } from "../src/lib/quality/site-copy";
import { capturedArchive } from "./quality-tab-fixtures";

// biome-ignore lint/suspicious/noExplicitAny: answers are edited member by member
type Loose = Record<string, any>;
const answer = (): Loose => JSON.parse(capturedArchive().text);
const SHARES = answer() as MetadataShares;
const METADATA = INVENTORY.elements.filter((e) => e.axis === "metadata");
/** The captured answer's items none of whose datasets is checked. */
const UNCHECKED = Object.values(SHARES.items).filter((i) => i.not_processed === 10).length;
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
      "buckets that add up to fewer than the public datasets",
      (a: Loose) => {
        a.items["metadata.readme"].all -= 1;
      },
    ],
    [
      "a profile line whose held and undetermined counts together pass its denominator",
      (a: Loose) => {
        const p = a.profiles[LEGACY_PROFILE_ID];
        p.true_counts.README = p.datasets;
        p.null_counts.README = 1;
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
    // The 429 raised without a request was logged by nobody.
    expect(readLoggedIt(new UpstreamError("429", 429, false))).toBe(false);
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
      // An item none of whose datasets is checked has the state's mark, never "0 of 10".
      expect(textOf(byClass(row, "qa-count")[0])).toBe(
        item.not_processed === 10 ? "○not processed" : `${item.all} of 10 datasets`,
      );
    }
    expect(UNCHECKED).toBeGreaterThan(0);
    expect(UNCHECKED).toBeLessThan(METADATA.length);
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

  it("lays a bar's segments side by side: each starts where the one before it ends", () => {
    for (const bar of byClass(tree, "qa-bar")) {
      const segs = byClass(bar, "qa-seg");
      let x = 0;
      for (const seg of segs) {
        expect(Number(seg.attrs.x)).toBeCloseTo(x, 2);
        x += Number(seg.attrs.width);
      }
    }
    const most = Math.max(...byClass(tree, "qa-bar").map((b) => byClass(b, "qa-seg").length));
    expect(most).toBeGreaterThan(2);
  });

  it("names a state by the contract's word everywhere: the key, the table and a bar's label", () => {
    const key = byClass(tree, "qa-key")[0].children.map((c) => textOf(c as Element));
    expect(key).toEqual([
      "in every recording",
      "in some recordings",
      "declared as n/a only",
      "absent",
      "not applicable",
      "not determined, withheld or failed",
      "not processed",
    ]);
    const head = [...walk(byClass(tree, "qv-data")[0])]
      .filter((e) => e.tag === "th")
      .map((e) => textOf(e));
    expect(head).toContain("not processed");
    expect(text).not.toContain("not checked yet");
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

describe("segmentWidths", () => {
  it("is each count's share of the whole when no share is thin", () => {
    expect(segmentWidths([5, 0, 3, 2], 10)).toEqual([50, 0, 30, 20]);
  });

  it("draws one dataset among hundreds wide enough to see, and still fills the same whole", () => {
    const widths = segmentWidths([1, 0, 898, 1], 900);
    expect(widths[0]).toBe(MIN_WIDTH);
    expect(widths[3]).toBe(MIN_WIDTH);
    expect(widths[1]).toBe(0);
    expect(widths.reduce((a, b) => a + b, 0)).toBeCloseTo(100, 6);
  });

  it("is total: no negative width and never more than the whole, off its precondition too", () => {
    // Seven counts of 1 against 1000: the thin segments leave the wider ones no room.
    const far = segmentWidths([1, 1, 1, 1, 1, 1, 1], 1000);
    expect(far).toEqual([1.5, 1.5, 1.5, 1.5, 1.5, 1.5, 1.5].map(() => MIN_WIDTH));
    const inputs: [number[], number][] = [
      [[1, 1, 1, 1, 1, 1, 1], 1000],
      [[1, 0, 2], 1000],
      [[900, 900, 1], 1000],
      [[5, -3, 0], 10],
      [[1, 2], 0],
      [Array.from({ length: 80 }, () => 1), 100000],
    ];
    for (const [counts, total] of inputs) {
      const widths = segmentWidths(counts, total);
      expect(widths).toHaveLength(counts.length);
      for (const [i, w] of widths.entries()) {
        expect(w).toBeGreaterThanOrEqual(0);
        if (counts[i] <= 0) expect(w).toBe(0);
      }
      expect(widths.reduce((a, b) => a + b, 0)).toBeLessThanOrEqual(100 + 1e-9);
    }
    expect(segmentWidths([1, 2], 0)).toEqual([0, 0]);
    expect(segmentWidths([900, 900, 1], 1000).reduce((a, b) => a + b, 0)).toBeCloseTo(100, 6);
  });

  it("the drawing alone is widened: the label and the table keep the stored counts", () => {
    const shares = answer();
    shares.datasets_public = 900;
    shares.datasets_counted = 898;
    for (const id of Object.keys(shares.items)) {
      const item = shares.items[id];
      for (const b of METADATA_ARCHIVE_BUCKETS) item[b] = 0;
      Object.assign(item, { all: 897, none: 1, not_processed: 2 });
    }
    expect(sharesValid(shares)).toBe(true);
    const tree = sharesTree({ kind: "ok", shares: shares as MetadataShares }, INVENTORY, "qa");
    const bar = byClass(tree, "qa-bar")[0];
    expect(Number(byClass(bar, "qa-seg--none")[0].attrs.width)).toBe(MIN_WIDTH);
    expect(bar.attrs["aria-label"]).toBe(
      "README: of 900 public datasets; 897 in every recording, 1 absent, 2 not processed.",
    );
    const cells = [...walk(byClass(tree, "qv-data")[0])]
      .filter((e) => e.tag === "tr")[1]
      .children.map((c) => textOf(c as Element));
    expect(cells).toEqual(["README", "897", "0", "1", "0", "0", "0", "0", "0", "0", "2", "0"]);
  });
});

describe("an answer with nothing to count", () => {
  const drawn = (edit: (a: Loose) => void) => {
    const shares = answer();
    edit(shares);
    expect(sharesValid(shares)).toBe(true);
    return sharesTree({ kind: "ok", shares: shares as MetadataShares }, INVENTORY, "qa");
  };
  const zero = (a: Loose) => {
    a.datasets_public = 0;
    a.datasets_counted = 0;
    for (const item of Object.values(a.items) as Loose[]) {
      for (const b of METADATA_ARCHIVE_BUCKETS) item[b] = 0;
    }
    a.profiles[LEGACY_PROFILE_ID] = { datasets: 0, true_counts: {}, null_counts: {} };
  };
  const unchecked = (a: Loose) => {
    a.datasets_counted = 0;
    for (const item of Object.values(a.items) as Loose[]) {
      for (const b of METADATA_ARCHIVE_BUCKETS) item[b] = 0;
      item.not_processed = a.datasets_public;
    }
  };

  it.each([
    ["no public dataset", zero, siteCopy("archive.empty.no_datasets")],
    [
      "no item in the answer",
      (a: Loose) => {
        a.items = {};
      },
      siteCopy("archive.empty.no_items"),
    ],
    ["no dataset checked", unchecked, siteCopy("archive.empty.not_checked", { total: 10 })],
  ] as const)("%s: one banner, grayed rows, no number and no zero", (_name, edit, sentence) => {
    const tree = drawn(edit);
    const banners = byClass(tree, "dq-banner");
    expect(banners).toHaveLength(1);
    expect(banners[0].attrs["data-state"]).toBe("not_processed");
    expect(textOf(banners[0])).toBe(`○${sentence}`);
    expect(byClass(tree, "qa-row")).toHaveLength(METADATA.length);
    expect(byClass(tree, "qa-bar--placeholder")).toHaveLength(METADATA.length);
    expect(byClass(tree, "qa-seg")).toEqual([]);
    for (const bar of byClass(tree, "qa-bar")) {
      expect(bar.attrs["aria-label"]).toMatch(/^[^:;]+: no counts\.$/);
    }
    for (const count of byClass(tree, "qa-count")) expect(textOf(count)).toBe("–");
    expect(textOf(tree)).not.toMatch(/\b0 of \d+/);
    expect(byClass(tree, "qa-coverage")).toEqual([]);
    expect(byClass(tree, "qv-data")).toEqual([]);
  });

  it("an item the answer lacks: the state's glyph and word in its row and in the table", () => {
    const tree = drawn((a) => {
      Reflect.deleteProperty(a.items, "metadata.readme");
    });
    expect(byClass(tree, "dq-banner")).toEqual([]);
    const row = byClass(tree, "qa-row").find(
      (r) => r.attrs["data-element"] === "metadata.readme",
    ) as Element;
    expect(textOf(byClass(row, "qa-count")[0])).toBe("○not processed");
    const bar = byClass(row, "qa-bar")[0];
    expect(bar.attrs.class).toContain("qa-bar--placeholder");
    expect(bar.attrs["aria-label"]).toBe("README: not processed.");
    const readme = [...walk(byClass(tree, "qv-data")[0])]
      .filter((e) => e.tag === "tr")
      .find((r) => textOf(r.children[0] as Element) === "README") as Element;
    expect(readme.children).toHaveLength(2);
    expect((readme.children[1] as Element).attrs.colspan).toBe(
      String(METADATA_ARCHIVE_BUCKETS.length),
    );
    expect(textOf(readme.children[1] as Element)).toBe("○not processed");
    // Every other row keeps its count.
    expect(byClass(tree, "qa-count").filter((c) => /of 10 datasets$/.test(textOf(c)))).toHaveLength(
      METADATA.length - 1 - UNCHECKED,
    );
  });

  it("an item none of whose datasets is checked: the state's mark, never a zero count", () => {
    const tree = drawn((a) => {
      const item = a.items["metadata.readme"];
      for (const b of METADATA_ARCHIVE_BUCKETS) item[b] = 0;
      item.not_processed = a.datasets_public;
    });
    const row = byClass(tree, "qa-row").find(
      (r) => r.attrs["data-element"] === "metadata.readme",
    ) as Element;
    expect(textOf(byClass(row, "qa-count")[0])).toBe("○not processed");
    expect(textOf(row)).not.toContain("0 of 10");
    expect(byClass(row, "qa-bar")[0].attrs["aria-label"]).toBe(
      "README: of 10 public datasets; 10 not processed.",
    );
    expect(byClass(row, "qa-seg").map((r) => r.attrs.class)).toEqual([
      "qa-seg qa-seg--not_processed",
    ]);
  });
});

describe("the tree without an answer", () => {
  it.each(["network", "status", "shape"] as const)(
    "%s: one sentence, grayed rows, no number",
    (word) => {
      const tree = sharesTree({ kind: "error", word, rateLimited: false }, INVENTORY, "qa");
      expect(byClass(tree, "dq-banner")).toHaveLength(1);
      expect(byClass(tree, "dq-banner")[0].attrs["data-state"]).toBe("failed");
      expect(textOf(byClass(tree, "dq-banner")[0])).toBe(`!${siteCopy(`archive.failed.${word}`)}`);
      expect(byClass(tree, "qa-row")).toHaveLength(METADATA.length);
      expect(byClass(tree, "qa-seg")).toEqual([]);
      expect(byClass(tree, "qa-bar--placeholder")).toHaveLength(METADATA.length);
      for (const count of byClass(tree, "qa-count")) expect(textOf(count)).toBe("–");
      expect(byClass(tree, "qa-count").map(textOf).join("")).not.toMatch(/\d/);
      expect(byClass(tree, "qv-data")).toEqual([]);
    },
  );

  it("says a different sentence for each word of failure", () => {
    const sentences = (["network", "status", "shape"] as const).map((word) =>
      textOf(
        byClass(
          sharesTree({ kind: "error", word, rateLimited: false }, INVENTORY, "qa"),
          "dq-banner",
        )[0],
      ),
    );
    expect(new Set(sentences).size).toBe(3);
    expect(sentences[0]).toContain("could not be loaded just now");
    expect(sentences[2]).toContain("a form this page cannot read");
  });
});
