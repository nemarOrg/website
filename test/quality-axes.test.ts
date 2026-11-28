/**
 * The Data quality tab's model, `evaluateQuality` (website#625; nemar-cli ADR 0146): generated from
 * the inventory, so every element is driven into every state its declaration can reach, from the
 * captured dataset documents (edited as parsed copies, never hand-written), plus the banner, stale,
 * precondition, unlisted-metric, recipe-order and mixed-modality rules.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  type ElementResult,
  type ItemResult,
  type QualityPage,
  datatypesOf,
  evaluateQuality,
  mergeItemResults,
} from "../src/lib/quality/axes";
import {
  DATATYPES,
  type Datatype,
  INVENTORY,
  type InventoryElement,
} from "../src/lib/quality/inventory";
import { ITEM_VALUES, QUALITY_STATES } from "../src/lib/quality/states";
import { staleNote } from "../src/lib/quality/version";
import { type Loose, documentOf, idOf, inputOf } from "./quality-tab-fixtures";

const MODALITY: Readonly<Record<Datatype, string>> = {
  eeg: "EEG",
  meg: "MEG",
  ieeg: "iEEG",
  emg: "EMG",
  nirs: "NIRS",
  motion: "motion",
};

const DRAWN = INVENTORY.elements.filter(
  (e) => e.axis !== "precondition" && (e.level === "dataset" || e.level === "recording"),
);
const SIGNAL = DRAWN.filter((e) => e.axis === "signal");
const CHECKLIST = DRAWN.filter((e) => e.axis !== "signal");

/** The result for one element, from whichever panel or card holds it (the first card for signal). */
function resultOf(page: QualityPage, id: string, card = 0): ElementResult {
  const all = [
    ...page.signal[card].elements,
    ...page.metadata.elements,
    ...page.annotation.elements,
  ];
  const found = all.find((r) => r.element.id === id);
  if (!found) throw new Error(`${id} not drawn`);
  return found;
}

const spread = (): Loose => documentOf("spread");
const entryOf = (doc: Loose, recipe = "nemar-ica"): Loose =>
  doc.extensions.dataQuality.recipes[recipe];

/** Removes a metric from a parsed summary, keeping the writer's rules. */
function withoutMetric(doc: Loose, name: string, recipe = "nemar-ica"): Loose {
  const entry = entryOf(doc, recipe);
  Reflect.deleteProperty(entry.distributions, name);
  Reflect.deleteProperty(entry.observed_range, name);
  return doc;
}

/** Empties a metric of a parsed summary (n = 0), keeping the writer's rules. */
function emptied(doc: Loose, name: string): Loose {
  const d = entryOf(doc).distributions[name];
  d.n = 0;
  d.min = null;
  d.median = null;
  d.max = null;
  d.histogram.counts = d.histogram.counts.map(() => 0);
  d.histogram.underflow = 0;
  d.histogram.overflow = 0;
  entryOf(doc).observed_range[name] = { min: null, max: null };
  return doc;
}

const outsideOf = (e: InventoryElement) => DATATYPES.find((d) => !e.applies_to.includes(d));
const unsupportedOf = (e: InventoryElement) =>
  e.applies_to.find((d) => !e.supported_for.includes(d));
const supportedOf = (e: InventoryElement) => e.supported_for[0];

let warn: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  warn = vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => {
  warn.mockRestore();
});

describe("datatypesOf", () => {
  it("maps modality words to datatypes, first seen first, dropping unknown words and repeats", () => {
    expect(datatypesOf(["MEG", "EEG", "eeg", "BEH", "iEEG"])).toEqual(["meg", "eeg", "ieeg"]);
    expect(datatypesOf([])).toEqual([]);
  });
});

describe("the gate states, for every element", () => {
  it.each(DRAWN.map((e) => [e.id, e] as const))("%s", (_, e) => {
    // No recognized modality: unknown, never not applicable.
    for (const modalities of [[], ["MRI"]]) {
      const r = resultOf(evaluateQuality(inputOf("spread", { modalities })), e.id);
      expect(r.state).toBe("unknown");
      expect(r.reason).toBe("modality_unknown");
      expect(r.gate).toBe(true);
    }
    const outside = outsideOf(e);
    if (outside) {
      const r = resultOf(
        evaluateQuality(inputOf("spread", { modalities: [MODALITY[outside]] })),
        e.id,
      );
      expect(r.state).toBe("not_applicable");
      expect(r.reason).toBe(e.not_applicable_reason);
    }
    const unsupported = unsupportedOf(e);
    if (unsupported) {
      const r = resultOf(
        evaluateQuality(inputOf("spread", { modalities: [MODALITY[unsupported]] })),
        e.id,
      );
      expect(r.state).toBe("not_supported");
      expect(r.datatypes).toEqual([unsupported]);
    }
    const supported = supportedOf(e);
    if (supported) {
      const anonymous = spread();
      anonymous.anonymous = true;
      const r = resultOf(
        evaluateQuality(
          inputOf("spread", { document: anonymous, modalities: [MODALITY[supported]] }),
        ),
        e.id,
      );
      expect(r.state).toBe("withheld");
      expect(r.reason).toBe("anonymous_deposit");
      const hidden = resultOf(
        evaluateQuality(inputOf("spread", { modalities: [MODALITY[supported]], notPublic: true })),
        e.id,
      );
      expect(hidden.state).toBe("withheld");
      expect(hidden.reason).toBe("not_public");
    }
  });
});

describe("signal states from the summary, for every signal element", () => {
  it.each(SIGNAL.filter((e) => e.supported_for.includes("eeg")).map((e) => [e.id, e] as const))(
    "%s",
    (_, e) => {
      // A refused summary: failed, its banner the refusal sentence.
      const refused = evaluateQuality(inputOf("spread", { datasetId: "nm000001" }));
      expect(resultOf(refused, e.id).state).toBe("failed");
      expect(refused.signal[0].banner?.sentence).toMatch(/^The quality summary NEMAR published/);
      // No summary (a canary-only document): not processed.
      expect(resultOf(evaluateQuality(inputOf("canary-only")), e.id).state).toBe("not_processed");

      const name = e.exported_variable as string;
      const recorded = Object.hasOwn(entryOf(spread()).distributions, name);
      if (recorded) {
        const r = resultOf(evaluateQuality(inputOf("spread")), e.id);
        const d = entryOf(spread()).distributions[name];
        if (d.n > 0) {
          expect(r.state).toBe("measured");
          expect(r.coverage).toEqual({ with: d.n, of: entryOf(spread()).counts.total });
          expect(r.sentence).toBeNull();
        }
        const zero = resultOf(
          evaluateQuality(inputOf("spread", { document: emptied(spread(), name) })),
          e.id,
        );
        expect(zero.state).toBe("unknown");
        expect(zero.reason).toBe("no_values");
        expect(zero.coverage).toBeNull();
      }
      // Not recorded by a recipe that produces it: could not be determined.
      const missing = resultOf(
        evaluateQuality(inputOf("spread", { document: withoutMetric(spread(), name) })),
        e.id,
      );
      if (e.prerequisites.length === 0) {
        expect(missing.state).toBe("unknown");
        expect(missing.reason).toBe("not_recorded");
      }
      // Not recorded by a recipe that does not produce it: not processed.
      if (!e.producers.includes("nemar-floor")) {
        const doc = withoutMetric(spread(), name);
        const recipes = doc.extensions.dataQuality.recipes;
        recipes["nemar-floor"] = recipes["nemar-ica"];
        Reflect.deleteProperty(recipes, "nemar-ica");
        const r = resultOf(evaluateQuality(inputOf("spread", { document: doc })), e.id);
        expect(r.state).toBe("not_processed");
      }
      // A prerequisite measured absent: not computable, naming it.
      for (const prerequisite of e.prerequisites) {
        const items: ItemResult[] = [
          { id: prerequisite, state: "measured", value: "absent", with: 0, of: 6, reason: null },
        ];
        const r = resultOf(
          evaluateQuality(inputOf("spread", { document: withoutMetric(spread(), name), items })),
          e.id,
        );
        expect(r.state).toBe("not_computable");
        expect(r.blockedBy).toEqual([prerequisite]);
        const blocker = INVENTORY.elements.find((x) => x.id === prerequisite) as InventoryElement;
        expect(r.sentence).toContain(blocker.display_name);
      }
    },
  );
});

describe("checklist states through item results, for every metadata and annotation element", () => {
  it.each(CHECKLIST.filter((e) => e.supported_for.includes("eeg")).map((e) => [e.id, e] as const))(
    "%s",
    (_, e) => {
      // No record yet: not processed.
      expect(resultOf(evaluateQuality(inputOf("spread")), e.id).state).toBe("not_processed");
      for (const state of QUALITY_STATES) {
        const values = state === "measured" ? ITEM_VALUES : [null];
        for (const value of values) {
          const items: ItemResult[] = [
            {
              id: e.id,
              state,
              value,
              with: 2,
              of: 6,
              reason: state === "unknown" ? "not_recorded" : null,
            },
          ];
          const r = resultOf(evaluateQuality(inputOf("spread", { items })), e.id);
          expect(r.state, `${state} ${value}`).toBe(state);
          expect(r.value).toBe(value);
          expect(r.coverage).toEqual({ with: 2, of: 6 });
          if (state === "measured") expect(r.sentence).toBeNull();
        }
      }
    },
  );
});

describe("mergeItemResults", () => {
  const page = evaluateQuality(inputOf("spread", { modalities: ["MEG"] }));
  const readme = page.metadata.elements.find(
    (r) => r.element.id === "metadata.readme",
  ) as ElementResult;
  const labels = page.metadata.elements.find(
    (r) => r.element.id === "metadata.labels_1020",
  ) as ElementResult;

  it("keeps a gate state over an item's claim, and logs it", () => {
    expect(labels.state).toBe("not_applicable");
    const [kept] = mergeItemResults(
      [labels],
      [
        {
          id: labels.element.id,
          state: "measured",
          value: "present",
          with: 1,
          of: 1,
          reason: null,
        },
      ],
    );
    expect(kept.state).toBe("not_applicable");
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it("drops an item the elements do not declare, and logs it", () => {
    const out = mergeItemResults(
      [readme],
      [
        {
          id: "metadata.unheard_of",
          state: "measured",
          value: "present",
          with: 1,
          of: 1,
          reason: null,
        },
      ],
    );
    expect(out).toHaveLength(1);
    expect(out[0].state).toBe("not_processed");
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it("ignores a stored stale member", () => {
    const item = {
      id: readme.element.id,
      state: "measured",
      value: "present",
      with: 1,
      of: 1,
      reason: null,
      stale: true,
    } as ItemResult;
    const [out] = mergeItemResults([readme], [item]);
    expect(out.state).toBe("measured");
    expect(Object.hasOwn(out, "stale")).toBe(false);
  });
});

describe("banners", () => {
  it("one banner when every element shares a state, and no element repeats it", () => {
    const page = evaluateQuality(inputOf("canary-only"));
    expect(page.signal[0].banner?.state).toBe("not_processed");
    expect(page.signal[0].banner?.sentence).toBe("Signal quality is coming soon for this dataset.");
    expect(page.signal[0].elements.every((r) => r.sentence === null)).toBe(true);
    expect(page.metadata.banner?.state).toBe("not_processed");
    expect(page.annotation.banner?.state).toBe("not_processed");
  });

  it("the plurality state: a MEG dataset's metadata is not processed, its not-applicable rows marked", () => {
    const page = evaluateQuality(inputOf("spread", { modalities: ["MEG"] }));
    expect(page.metadata.banner?.state).toBe("not_processed");
    const na = page.metadata.elements.filter((r) => r.state === "not_applicable");
    expect(na.length).toBeGreaterThan(0);
    for (const r of na) expect(r.sentence).toMatch(/^Not applicable: /);
    expect(page.signal[0].banner?.state).toBe("not_supported");
    expect(page.signal[0].banner?.sentence).toBe(
      "Signal quality is not available for MEG yet: NEMAR assesses EEG today.",
    );
  });

  it("an EEG dataset marks the annotation rungs with no checker under a not-processed banner", () => {
    const page = evaluateQuality(inputOf("spread"));
    expect(page.annotation.banner?.state).toBe("not_processed");
    const unsupported = page.annotation.elements.filter((r) => r.state === "not_supported");
    expect(unsupported.length).toBeGreaterThan(0);
    for (const r of unsupported)
      expect(r.sentence).toBe("Not supported for EEG yet. This is not a pending run.");
  });

  it("a tie goes by precedence", () => {
    const annotation = evaluateQuality(inputOf("spread")).annotation.elements;
    const processed = annotation.filter((r) => r.state === "not_processed");
    const unsupported = annotation.filter((r) => r.state === "not_supported");
    // Turn not-processed rows into failed ones until the two plain states tie.
    const items: ItemResult[] = processed
      .slice(0, processed.length - unsupported.length)
      .map((r) => ({
        id: r.element.id,
        state: "failed",
        value: null,
        with: null,
        of: null,
        reason: "load_failed",
      }));
    const page = evaluateQuality(inputOf("spread", { items }));
    const states = page.annotation.elements.map((r) => r.state);
    expect(states.filter((s) => s === "not_processed").length).toBe(
      states.filter((s) => s === "not_supported").length,
    );
    expect(page.annotation.banner?.state).toBe(
      items.length > unsupported.length ? "failed" : "not_supported",
    );
  });

  it("one measured element clears the banner, and every other element carries its own mark", () => {
    const id = evaluateQuality(inputOf("spread")).annotation.elements.find(
      (r) => r.state === "not_processed",
    )?.element.id as string;
    const page = evaluateQuality(
      inputOf("spread", {
        items: [{ id, state: "measured", value: "present", with: 6, of: 6, reason: null }],
      }),
    );
    expect(page.annotation.banner).toBeNull();
    for (const r of page.annotation.elements) {
      if (r.state !== "measured") expect(r.sentence).not.toBeNull();
    }
  });

  it("a shown summary has no banner on its card", () => {
    expect(evaluateQuality(inputOf("spread")).signal[0].banner).toBeNull();
  });
});

describe("staleNote", () => {
  it.each([
    ["v1.0.0", "v1.0.0", null],
    ["1.0.0", "v1.0.0", null],
    ["v1.0.0", "v1.2.0", { recorded: "1.0.0", current: "1.2.0" }],
    ["v1.10.0", "v1.9.0", null],
    ["2024-01", "2024-02", { recorded: "2024-01", current: "2024-02" }],
    [null, "v1.2.0", { recorded: null, current: "1.2.0" }],
    ["v1.0.0", null, null],
  ] as const)("%s against %s", (recorded, current, note) => {
    expect(staleNote(recorded, current)).toEqual(note);
  });

  it("is drawn per signal card from the recorded dataset version", () => {
    expect(
      evaluateQuality(inputOf("spread", { currentVersion: "v1.0.0" })).signal[0].stale,
    ).toBeNull();
    expect(
      evaluateQuality(inputOf("spread", { currentVersion: "v1.1.0" })).signal[0].stale,
    ).toEqual({
      recorded: "1.0.0",
      current: "1.1.0",
    });
  });
});

describe("preconditions", () => {
  const integrity = (over: Parameters<typeof inputOf>[1]) =>
    evaluateQuality(inputOf("spread", over)).preconditions.find(
      (r) => r.element.id === "precondition.integrity",
    ) as ElementResult;
  const conformance = (doc: Loose) =>
    evaluateQuality(inputOf("spread", { document: doc })).preconditions.find(
      (r) => r.element.id === "precondition.conformance",
    ) as ElementResult;

  it("integrity: catalog unavailable, complete, incomplete, not audited", () => {
    const none = integrity({ integrity: null });
    expect([none.state, none.reason]).toEqual(["unknown", "catalog_unavailable"]);
    const complete = integrity({ integrity: { dataComplete: 1, bytesPresent: 10, fileSize: 10 } });
    expect([complete.state, complete.value, complete.sentence]).toEqual([
      "measured",
      "present",
      "All data files are present.",
    ]);
    const incomplete = integrity({
      integrity: { dataComplete: 0, bytesPresent: 1024, fileSize: 4096 },
    });
    expect([incomplete.state, incomplete.value]).toEqual(["measured", "absent"]);
    expect(incomplete.sentence).toBe("1.00 KB of 4.00 KB data files are present.");
    const unaudited = integrity({
      integrity: { dataComplete: null, bytesPresent: null, fileSize: 10 },
    });
    expect([unaudited.state, unaudited.sentence]).toEqual([
      "not_processed",
      "Data presence has not been audited for this version.",
    ]);
  });

  it("integrity is never withheld", () => {
    const doc = spread();
    doc.anonymous = true;
    expect(integrity({ document: doc }).state).toBe("measured");
  });

  it("conformance: not stored, then present", () => {
    expect(conformance(spread()).state).toBe("not_processed");
    expect(conformance(spread()).sentence).toBe(
      "The BIDS validator's issue summary is not stored for this version yet.",
    );
    const doc = spread();
    doc.extensions.conformance = {};
    expect(conformance(doc).state).toBe("measured");
  });
});

describe("cards", () => {
  it("lists a recorded metric the inventory does not declare apart", () => {
    expect(evaluateQuality(inputOf("spread")).signal[0].unlisted).toEqual(["channelsInterpolated"]);
  });

  it("draws one card per recipe, nemar-ica first", () => {
    const doc = spread();
    const recipes = doc.extensions.dataQuality.recipes;
    recipes["aaa-recipe"] = JSON.parse(JSON.stringify(recipes["nemar-ica"]));
    recipes["zzz-recipe"] = JSON.parse(JSON.stringify(recipes["nemar-ica"]));
    const page = evaluateQuality(inputOf("spread", { document: doc }));
    expect(page.signal.map((c) => c.recipe)).toEqual(["nemar-ica", "aaa-recipe", "zzz-recipe"]);
  });

  it("an EEG and MEG dataset is measured, with one line saying MEG is not supported", () => {
    const page = evaluateQuality(inputOf("spread", { modalities: ["EEG", "MEG"] }));
    expect(resultOf(page, "signal.percentGoodSamples").state).toBe("measured");
    expect(page.signal[0].notSupportedPart).toBe("Not supported for MEG yet.");
    expect(evaluateQuality(inputOf("spread")).signal[0].notSupportedPart).toBeNull();
    expect(
      evaluateQuality(inputOf("spread", { modalities: ["MEG"] })).signal[0].notSupportedPart,
    ).toBeNull();
  });

  it("says which version the tab describes when the page shows another", () => {
    expect(evaluateQuality(inputOf("spread", { viewedVersion: "v0.9.0" })).versionNote).toBe(
      "Quality of version v1.0.0, the latest.",
    );
    expect(evaluateQuality(inputOf("spread", { viewedVersion: "1.0.0" })).versionNote).toBeNull();
  });

  it("reads the captured documents for the dataset they name", () => {
    expect(idOf("spread")).toBe("nm099202");
  });
});
