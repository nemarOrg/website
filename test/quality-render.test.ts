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
import { inputOf } from "./quality-tab-fixtures";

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
