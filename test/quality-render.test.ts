/**
 * The Data quality tab's renderers as pure element trees (website#625; `.rules/ui-data-display.md`):
 * the grayed layout prints no value and draws no bar or arc of length; not supported and not
 * processed differ in class; one banner per panel; every drawing is labelled; no inventory id,
 * exported name or pipeline name in visible text outside code, tips and the footer; rings only for
 * bounded percentages; D4 in inventory order; missing values drawn as their own pip.
 */

import { describe, expect, it } from "vitest";
import { type Child, type Element, textOf, walk } from "../src/lib/quality-views/tree";
import { type QualityPage, evaluateQuality } from "../src/lib/quality/axes";
import { INVENTORY } from "../src/lib/quality/inventory";
import { displayValue } from "../src/lib/quality/render/numbers";
import { ringFits } from "../src/lib/quality/render/ring";
import { LINE_NOISE_SLOT, RING_SLOTS } from "../src/lib/quality/render/signal-card";
import { dataQualityTree } from "../src/lib/quality/render/tab";
import { inputOf, metadataInputOf } from "./quality-tab-fixtures";

const tree = (page: QualityPage) => dataQualityTree(page, "t");
const byClass = (root: Element, cls: string) =>
  [...walk(root)].filter((e) => (e.attrs.class ?? "").split(" ").includes(cls));
const signalCard = (root: Element) => byClass(root, "dq-panel--signal")[0];

/** Visible text, leaving out code, tips, the footer and the drawings (whose text is labelled). */
function visibleText(node: Child): string {
  if (typeof node === "string") return node;
  const cls = (node.attrs.class ?? "").split(" ");
  if (node.tag === "code" || node.tag === "svg" || cls.includes("dq-tip") || cls.includes("dq-how"))
    return " ";
  return node.children.map(visibleText).join("");
}

const NOT_PROCESSED = tree(evaluateQuality(inputOf("canary-only")));
const MEG = tree(evaluateQuality(inputOf("canary-only", { modalities: ["MEG"] })));
const SHOWN = tree(evaluateQuality(inputOf("spread")));

describe("the slots", () => {
  it("names inventory elements: three bounded percentages and one line-noise metric", () => {
    for (const id of RING_SLOTS) {
      expect(INVENTORY.elements.find((e) => e.id === id)?.unit, id).toBe("%");
    }
    expect(INVENTORY.elements.find((e) => e.id === LINE_NOISE_SLOT)?.unit).toBe("dB");
  });

  it("draws a ring only for a % unit with every value on the 0 to 100 scale", () => {
    expect(ringFits("%", { median: 50, min: 0, max: 100 })).toBe(true);
    expect(ringFits("dB", { median: 5, min: 1, max: 9 })).toBe(false);
    expect(ringFits("%", { median: 50, min: -2.5, max: 90 })).toBe(false);
    expect(ringFits("%", null)).toBe(false);
  });

  it("rounds a headline to the element's precision and scale, with its unit on one line", () => {
    const burst = INVENTORY.elements.find((e) => e.id === "signal.asrBurstFraction")!;
    expect(displayValue(burst, 0.294025)).toBe("29.4 %");
    const noise = INVENTORY.elements.find((e) => e.id === LINE_NOISE_SLOT)!;
    expect(displayValue(noise, 7.48)).toBe("7.5 dB");
    expect(displayValue(noise, -0.01)).toBe("0.0 dB");
  });
});

describe("the grayed layout", () => {
  for (const [name, root] of [
    ["not processed", NOT_PROCESSED],
    ["MEG", MEG],
  ] as const) {
    it(`${name}: no digit in any value, no bar, no arc, no segment`, () => {
      const card = signalCard(root);
      for (const cls of ["dq-num", "dq-ring-line", "dq-mval", "dq-legend"]) {
        for (const e of byClass(card, cls)) expect(textOf(e), cls).not.toMatch(/[0-9]/);
      }
      for (const cls of ["dq-spark-bar", "dq-median", "dq-range", "dq-seg", "dq-pip"]) {
        expect(
          byClass(card, cls).filter((e) => e.tag !== "path" && e.tag !== "span"),
          cls,
        ).toEqual([]);
      }
      expect(byClass(card, "dq-numbers")).toEqual([]);
    });
  }

  it("not supported and not processed differ in class", () => {
    expect(signalCard(NOT_PROCESSED).attrs.class).toContain("dq-grey--not_processed");
    expect(signalCard(MEG).attrs.class).toContain("dq-grey--not_supported");
    expect(signalCard(MEG).attrs.class).not.toContain("dq-grey--not_processed");
  });

  it("one banner per panel", () => {
    for (const root of [NOT_PROCESSED, MEG, SHOWN]) {
      for (const panel of byClass(root, "dq-panel")) {
        expect(byClass(panel, "dq-banner").length).toBeLessThanOrEqual(1);
      }
    }
    expect(byClass(NOT_PROCESSED, "dq-banner")).toHaveLength(3);
    expect(byClass(SHOWN, "dq-banner")).toHaveLength(2);
  });
});

describe("every tree", () => {
  for (const [name, root] of [
    ["not processed", NOT_PROCESSED],
    ["MEG", MEG],
    ["shown", SHOWN],
  ] as const) {
    it(`${name}: every drawing is labelled or hidden`, () => {
      for (const svg of [...walk(root)].filter((e) => e.tag === "svg")) {
        if (svg.attrs["aria-hidden"] === "true") continue;
        expect(svg.attrs.role, svg.attrs.class).toBe("img");
        expect((svg.attrs["aria-label"] ?? "").length, svg.attrs.class).toBeGreaterThan(5);
      }
    });

    it(`${name}: no inventory id, exported name or pipeline name in visible text`, () => {
      const text = visibleText(root);
      for (const e of INVENTORY.elements) {
        expect(text, e.id).not.toContain(e.id);
        if (e.exported_variable)
          expect(text, e.exported_variable).not.toContain(e.exported_variable);
      }
      for (const producer of Object.keys(INVENTORY.producers)) {
        if (producer.startsWith("nemar-")) expect(text, producer).not.toContain(producer);
      }
    });

    it(`${name}: unique ids, and every reference names one`, () => {
      const elements = [...walk(root)];
      const ids = elements.map((e) => e.attrs.id).filter(Boolean);
      expect(new Set(ids).size).toBe(ids.length);
      for (const e of elements) {
        for (const ref of ["aria-labelledby", "aria-describedby"]) {
          if (e.attrs[ref]) expect(ids, ref).toContain(e.attrs[ref]);
        }
      }
    });

    it(`${name}: every (i) is a button described by its tip`, () => {
      for (const button of byClass(root, "dq-i")) {
        expect(button.tag).toBe("button");
        expect(button.attrs.type).toBe("button");
        expect(button.attrs["aria-describedby"]).toBeTruthy();
      }
    });
  }
});

describe("state text said once", () => {
  for (const [name, root] of [
    ["not processed", NOT_PROCESSED],
    ["MEG", MEG],
    ["shown", SHOWN],
  ] as const) {
    it(`${name}: no panel repeats a state sentence`, () => {
      for (const scope of byClass(root, "dq-panel")) {
        const sentences = [...walk(scope)]
          .filter((e) => (e.attrs.class ?? "").split(" ").includes("dq-word"))
          .map(textOf)
          .filter((t) => t.split(" ").length >= 4);
        expect(new Set(sentences).size, sentences.join(" | ")).toBe(sentences.length);
      }
    });
  }
});

describe("a shown summary", () => {
  const card = signalCard(SHOWN);

  it("lists D4 rows in inventory order", () => {
    const names = byClass(byClass(card, "dq-mrows")[0], "dq-name-text").map(textOf);
    const expected = INVENTORY.elements
      .filter((e) => e.axis === "signal")
      .filter((e) => {
        const r = evaluateQuality(inputOf("spread")).signal[0].elements.find(
          (x) => x.element.id === e.id,
        );
        return r && ["measured", "unknown", "not_computable"].includes(r.state);
      })
      .map((e) => e.short_name ?? e.display_name);
    expect(names).toEqual(expected);
  });

  it("draws a missing value as its own fixed-size pip with its count, outside the stretched histogram", () => {
    const missing = byClass(card, "dq-missing");
    expect(missing.map(textOf)).toContain(" 1 missing");
    expect(byClass(missing[0], "dq-missing-pip")).toHaveLength(1);
    for (const svg of byClass(card, "dq-spark--fill")) {
      expect(byClass(svg, "dq-pip--missing"), "a stretched histogram draws no missing pip").toEqual(
        [],
      );
    }
  });

  it("puts a value off the 0 to 100 scale in the row form, never a ring", () => {
    // The captured spread has a Good channels value below 0 (its underflow).
    expect(byClass(card, "dq-ringcell--row")).toHaveLength(1);
    expect(byClass(card, "dq-ring")).toHaveLength(2);
  });

  it("opens each measured row into its full figure, captioned by the display name", () => {
    const figures = [...walk(card)].filter((e) => e.tag === "figure");
    expect(figures.length).toBeGreaterThan(0);
    for (const f of figures) {
      const caption = textOf(f.children[0]);
      expect(
        INVENTORY.elements.some((e) => caption.startsWith(e.display_name)),
        caption,
      ).toBe(true);
    }
  });

  it("names the pipeline only in the footer", () => {
    const how = byClass(card, "dq-how")[0];
    expect(textOf(how)).toContain("nemar-ica");
    expect(textOf(how)).toContain("1.0.0-b2");
  });
});

describe("the Metadata panel (website#626)", () => {
  const treeOf = (name: Parameters<typeof metadataInputOf>[0], over = {}) =>
    tree(evaluateQuality(metadataInputOf(name, over)));
  const panel = (root: Element) => byClass(root, "dq-panel--metadata")[0];
  const rowOf = (root: Element, id: string) =>
    byClass(panel(root), "dq-item").find((e) => e.attrs["data-element"] === id) as Element;
  const PARTIAL = treeOf("eeg-partial");
  const MIRROR = treeOf("mirror");
  /** An inventory whose checker and validator are newer than the ones the fixtures record. */
  const NEWER = {
    ...INVENTORY,
    producers: {
      ...INVENTORY.producers,
      "nemar-metadata": { kind: "checker", current_version: "1.1.0" },
      "@bids/validator": { kind: "validator", current_version: "3.1.0" },
    },
  };

  it("lists every metadata element in inventory order, each row an anchor", () => {
    const rows = byClass(panel(PARTIAL), "dq-item");
    const expected = INVENTORY.elements.filter((e) => e.axis === "metadata");
    expect(rows.map((r) => r.attrs["data-element"])).toEqual(expected.map((e) => e.id));
    expect(rows.map((r) => r.attrs.id)).toEqual(
      expected.map((e) => `t-${e.id.replace(/\./g, "-")}`),
    );
  });

  it("a row shows its value's glyph and word and its coverage; a placeholder is not present", () => {
    const row = rowOf(PARTIAL, "metadata.task_description");
    expect(textOf(byClass(row, "dq-item-glyph")[0])).toBe("≈");
    expect(textOf(byClass(row, "dq-word")[0])).toBe("declared as n/a");
    expect(textOf(byClass(row, "dq-cov")[0])).toBe("6 of 6 recordings");
    expect(textOf(row)).not.toContain("present");
    const present = rowOf(PARTIAL, "metadata.readme");
    expect(textOf(byClass(present, "dq-item-glyph")[0])).toBe("✓");
    // A dataset-level element is the dataset once: no coverage beside it.
    expect(byClass(present, "dq-cov")).toEqual([]);
  });

  it("one tally line of states above the list, and none under a banner", () => {
    const lines = byClass(panel(PARTIAL), "dq-tally");
    expect(lines.map(textOf)).toEqual([
      "2 present · 8 declared as n/a · 1 absent · 2 not processed",
    ]);
    expect(byClass(panel(NOT_PROCESSED), "dq-tally")).toEqual([]);
    expect(byClass(byClass(PARTIAL, "dq-panel--annotation")[0], "dq-tally")).toEqual([]);
  });

  it("a fix link only where a row has a fix with a page", () => {
    for (const row of byClass(panel(PARTIAL), "dq-item")) {
      const value = byClass(row, "dq-word").map(textOf)[0];
      const links = byClass(row, "dq-fix-link");
      const fixable = value === "declared as n/a" || value === "absent";
      expect(links.length, String(row.attrs["data-element"])).toBe(fixable ? 1 : 0);
      for (const link of links) {
        expect(link.attrs.href).toMatch(/^https:\/\/docs\.nemar\.org\/quality\//);
        expect(textOf(link)).toBe("How to fix this");
      }
    }
  });

  it("on a mirror a fix reads upstream and links nowhere", () => {
    const fixes = byClass(panel(MIRROR), "dq-fix");
    expect(fixes.length).toBeGreaterThan(0);
    for (const fix of fixes) {
      expect(textOf(fix)).toMatch(/^fix upstream \(mirror\): /);
      expect(byClass(fix, "dq-fix-link")).toEqual([]);
    }
  });

  it("a not computable row links each element it waits on to that element's row", () => {
    const row = rowOf(MIRROR, "metadata.labels_1020");
    const note = byClass(row, "dq-item-note")[0];
    expect(textOf(note)).toBe("Not computable: Channel types is absent.");
    const links = [...walk(note)].filter((e) => e.tag === "a");
    expect(links.map((a) => [textOf(a), a.attrs.href])).toEqual([
      ["Channel types", "#t-metadata-channel_types"],
    ]);
    const ids = new Set([...walk(MIRROR)].map((e) => e.attrs.id));
    expect(ids.has("t-metadata-channel_types")).toBe(true);
  });

  it("says a shared state sentence once, and no row repeats its state word as a note", () => {
    const meg = treeOf("meg");
    const text = textOf(panel(meg));
    expect(text.split("Not processed yet.").length - 1).toBe(1);
    expect(text).toContain("Not applicable: MEG has no 10-20 labels.");
    const unknown = treeOf("unknown");
    expect(byClass(panel(unknown), "dq-item-note")).toEqual([]);
    expect(byClass(panel(unknown), "dq-notes").map(textOf).join("")).not.toMatch(/unknown/);
  });

  it("counts a partly unknown row's other classes beside its coverage", () => {
    const row = rowOf(treeOf("unreadable"), "metadata.task_description");
    expect(textOf(byClass(row, "dq-cov")[0])).toBe("4 of 6 recordings");
    expect(textOf(byClass(row, "dq-item-classes")[0])).toBe("2 unknown");
  });

  it("names the checker only in the footer, with the record's provenance", () => {
    const how = byClass(panel(PARTIAL), "dq-how")[0];
    const text = textOf(how);
    for (const part of ["nemar-metadata", "1.0.0", "cccccccc", "2026-12-01"]) {
      expect(text).toContain(part);
    }
    expect(text).not.toContain("c".repeat(9));
    const outside = textOf(panel(PARTIAL)).replace(text, "");
    expect(outside).not.toContain("nemar-metadata");
    // No element id of the inventory in the panel's text.
    for (const e of INVENTORY.elements) expect(textOf(panel(PARTIAL))).not.toContain(e.id);
  });

  it("links to the archive page from the Metadata panel only, with no archive number", () => {
    const foot = byClass(panel(PARTIAL), "dq-panel-foot");
    expect(foot).toHaveLength(1);
    const links = [...walk(foot[0])].filter((e) => e.tag === "a");
    expect(links.map((a) => a.attrs.href)).toEqual(["/quality/metadata"]);
    expect(textOf(foot[0])).not.toMatch(/\d/);
    expect(byClass(byClass(PARTIAL, "dq-panel--annotation")[0], "dq-panel-foot")).toEqual([]);
    expect(byClass(panel(NOT_PROCESSED), "dq-panel-foot")).toHaveLength(1);
  });

  it("marks a stale record in the header, and an older checker in the footer", () => {
    const stale = treeOf("eeg-full", { currentVersion: "v1.2.0" });
    const head = byClass(panel(stale), "dq-panel-head")[0];
    expect(textOf(head)).toContain("Computed on dataset 1.0.0; the current version is 1.2.0.");
    expect(byClass(byClass(panel(PARTIAL), "dq-panel-head")[0], "dq-stale")).toEqual([]);
    // An older checker than the inventory's: the footer's summary takes the stale glyph, and the
    // footer says which version computed the record. The header says nothing of it.
    const older = panel(tree(evaluateQuality(metadataInputOf("eeg-full"), NEWER)));
    const how = byClass(older, "dq-how")[0];
    const summary = how.children.find((c) => typeof c !== "string" && c.tag === "summary");
    expect(textOf(summary as Element)).toBe("↻ How this was computed");
    expect(byClass(how, "dq-stale").map(textOf)).toEqual([
      "↻Computed by nemar-metadata 1.0.0; the current checker is 1.1.0.",
    ]);
    expect(byClass(byClass(older, "dq-panel-head")[0], "dq-stale")).toEqual([]);
    // The inventory's own version: no stale line and no glyph.
    const current = byClass(panel(PARTIAL), "dq-how")[0];
    expect(byClass(current, "dq-stale")).toEqual([]);
    expect(textOf(current)).not.toContain("↻");
  });

  it("marks a stale conformance summary on its line, and an older validator in its footer", () => {
    const line = (root: Element) =>
      byClass(root, "dq-pre-line").find(
        (e) => e.attrs["data-element"] === "precondition.conformance",
      ) as Element;
    const stale = line(
      tree(evaluateQuality(metadataInputOf("mirror", { currentVersion: "v1.2.0" }), NEWER)),
    );
    const own = stale.children.filter(
      (c): c is Element => typeof c !== "string" && (c.attrs.class ?? "") === "dq-stale",
    );
    expect(own.map(textOf)).toEqual(["↻Computed on dataset 1.0.0; the current version is 1.2.0."]);
    const how = byClass(stale, "dq-how")[0];
    expect(byClass(how, "dq-stale").map(textOf)).toEqual([
      "↻Computed by @bids/validator 3.0.2; the current checker is 3.1.0.",
    ]);
    expect(byClass(line(MIRROR), "dq-stale")).toEqual([]);
  });

  it("a withheld row draws no count, whatever its result carries", () => {
    const small = rowOf(treeOf("small-cell"), "metadata.participant_age_sex");
    expect(textOf(byClass(small, "dq-item-note")[0])).toBe("Withheld: fewer than 5 participants.");
    // A result that carries counts all the same (the guard refuses one in a record): none drawn.
    const counted = tree(
      evaluateQuality(
        metadataInputOf("eeg-full", {
          items: [
            {
              id: "annotation.c0_events",
              state: "withheld",
              value: null,
              with: 3,
              of: 4,
              reason: "small_cell",
              counts: { present: 3, placeholder: 0, absent: 1, unknown: 2 },
            },
          ],
        }),
      ),
    );
    const events = [...walk(counted)].find(
      (e) => e.attrs["data-element"] === "annotation.c0_events",
    ) as Element;
    for (const withheld of [small, events]) {
      expect(byClass(withheld, "dq-cov")).toEqual([]);
      expect(byClass(withheld, "dq-item-classes")).toEqual([]);
      // No digit but the rule's own ("fewer than 5 participants"), outside the (i).
      expect(visibleText(withheld).match(/\d+/g)).toEqual(["5"]);
    }
  });

  it("a refused record of a dataset with no recognized modality still says it is refused", () => {
    const input = metadataInputOf("eeg-full", { modalities: [] });
    (
      input.document as { extensions: { metadataQuality: { stale?: boolean } } }
    ).extensions.metadataQuality.stale = true;
    const refused = panel(tree(evaluateQuality(input)));
    const banners = byClass(refused, "dq-banner");
    expect(banners).toHaveLength(1);
    expect(banners[0].attrs["data-state"]).toBe("failed");
    expect(textOf(banners[0])).toContain("this page cannot show it");
    // The rows keep their own state, said once under the list.
    expect(byClass(refused, "dq-item--unknown")).toHaveLength(13);
    expect(
      textOf(byClass(refused, "dq-notes")[0]).split("Could not be determined").length - 1,
    ).toBe(1);
  });

  it("a refused record of a dataset that is not public: only the not-public banner", () => {
    const refusedInput = (notPublic: boolean) => {
      const input = metadataInputOf("eeg-full", { notPublic });
      (
        input.document as { extensions: { metadataQuality: { stale?: boolean } } }
      ).extensions.metadataQuality.stale = true;
      return input;
    };
    // The same record on a public dataset is refused: its sentence is what must not appear.
    const sentence = evaluateQuality(refusedInput(false)).metadata.refused as string;
    expect(sentence).toContain("this page cannot show it");
    const page = evaluateQuality(refusedInput(true));
    expect(page.metadata.banner?.state).toBe("withheld");
    expect(page.metadata.banner?.reason).toBe("not_public");
    expect(page.metadata.refused).toBeNull();
    expect(JSON.stringify(page.metadata)).not.toContain(sentence);
    const drawn = panel(tree(page));
    expect(byClass(drawn, "dq-banner")).toHaveLength(1);
    expect(byClass(drawn, "dq-banner")[0].attrs["data-state"]).toBe("withheld");
    expect(textOf(drawn)).not.toContain(sentence);
    expect(textOf(drawn)).not.toContain("cannot show it");
  });

  it("a malformed summary of a dataset that is not public: only the not-public banner", () => {
    // The same summary on a public dataset is refused: its sentence is what must not appear.
    const open = evaluateQuality(inputOf("spread", { datasetId: "nm000001" })).signal[0];
    expect(open.banner?.state).toBe("failed");
    const sentence = open.banner?.sentence as string;
    expect(sentence).toMatch(/^The quality summary NEMAR published/);
    const page = evaluateQuality(inputOf("spread", { datasetId: "nm000001", notPublic: true }));
    expect(page.signal).toHaveLength(1);
    expect(page.signal[0].banner?.state).toBe("withheld");
    expect(page.signal[0].banner?.reason).toBe("not_public");
    expect(JSON.stringify(page.signal)).not.toContain(sentence);
    const drawn = signalCard(tree(page));
    expect(byClass(drawn, "dq-banner")).toHaveLength(1);
    expect(byClass(drawn, "dq-banner")[0].attrs["data-state"]).toBe("withheld");
    expect(textOf(drawn)).not.toContain(sentence);
    expect(textOf(tree(page))).not.toContain("The quality summary NEMAR published");
  });

  it("a refused record keeps every row under one banner with the site's sentence", () => {
    const input = metadataInputOf("eeg-full");
    (
      input.document as { extensions: { metadataQuality: { stale?: boolean } } }
    ).extensions.metadataQuality.stale = true;
    const refused = panel(tree(evaluateQuality(input)));
    expect(byClass(refused, "dq-banner")).toHaveLength(1);
    expect(textOf(byClass(refused, "dq-banner")[0])).toContain("this page cannot show it");
    expect(byClass(refused, "dq-item")).toHaveLength(13);
    expect(byClass(refused, "dq-how")).toEqual([]);
  });

  it("the conformance line: its counts, and its issue codes behind a disclosure", () => {
    const line = byClass(MIRROR, "dq-pre-line").find(
      (e) => e.attrs["data-element"] === "precondition.conformance",
    ) as Element;
    expect(textOf(line)).toContain("Fails the BIDS validator 3.0.2: 2 errors, 2 warnings.");
    const detail = byClass(line, "dq-pre-detail")[0];
    expect(detail.tag).toBe("details");
    const codes = [...walk(detail)].filter((e) => e.tag === "code").map(textOf);
    expect(codes).toEqual(expect.arrayContaining(["FILENAME_MISMATCH", "JSON_KEY_REQUIRED.Name"]));
    expect(textOf(detail)).toContain("Issue codes (4)");
    // The validator, its version and the schema are under "How this was computed", not the codes.
    expect(textOf(detail)).not.toMatch(/@bids\/validator|3\.0\.2|1\.2\.1|nemar-conformance/);
    const how = byClass(line, "dq-how")[0];
    expect(how.tag).toBe("details");
    expect(textOf(how)).toContain("How this was computed");
    for (const part of ["@bids/validator", "3.0.2", "1.2.1", "nemar-conformance", "2026-11-29"]) {
      expect(textOf(how)).toContain(part);
    }
    // Codes and counts only: no path of the dataset.
    expect(textOf(detail)).not.toMatch(/sub-\d/);
    const none = byClass(treeOf("meg"), "dq-pre-line").find(
      (e) => e.attrs["data-element"] === "precondition.conformance",
    ) as Element;
    expect(byClass(none, "dq-pre-detail")).toEqual([]);
    expect(byClass(none, "dq-how")).toEqual([]);
  });
});
