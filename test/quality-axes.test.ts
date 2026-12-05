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
  type QualityInput,
  type QualityPage,
  SITE_REASONS,
  datatypesOf,
  evaluateQuality,
  mergeItemResults,
} from "../src/lib/quality/axes";
import { COPY_KEYS, placeholdersOf } from "../src/lib/quality/copy";
import {
  DATATYPES,
  type Datatype,
  INVENTORY,
  type InventoryElement,
} from "../src/lib/quality/inventory";
import { ITEM_SENTENCES } from "../src/lib/quality/item-guards";
import { ITEM_VALUES, QUALITY_STATES } from "../src/lib/quality/states";
import { checkerStale, staleNote } from "../src/lib/quality/version";
import { nodeFs, repoPath } from "./node";
import {
  type Loose,
  METADATA_WORLDS,
  type MetadataWorld,
  documentOf,
  idOf,
  inputOf,
  metadataDocumentOf,
  metadataInputOf,
} from "./quality-tab-fixtures";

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

/** Adds a metric to a parsed summary when it is absent, as a copy of a recorded one. */
function withMetric(doc: Loose, name: string): Loose {
  const entry = entryOf(doc);
  if (!Object.hasOwn(entry.distributions, name)) {
    entry.distributions[name] = JSON.parse(JSON.stringify(entry.distributions.percentGoodSamples));
    entry.observed_range[name] = { ...entry.observed_range.percentGoodSamples };
  }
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

const fs = await nodeFs();

let warn: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  warn = vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => {
  warn.mockRestore();
});

describe("the reason words the site writes", () => {
  it("are declared by the inventory, and their sentences take only values the site fills", () => {
    for (const word of SITE_REASONS) {
      const reason = INVENTORY.reasons.find((r) => r.word === word);
      expect(reason, word).toBeDefined();
      expect(COPY_KEYS.has(reason?.copy as string), word).toBe(true);
      for (const name of placeholdersOf(reason?.copy as string)) {
        expect(["datatype", "blocking"], `${word}: {${name}}`).toContain(name);
      }
    }
  });

  it("are every reason literal axes.ts writes", () => {
    const source = fs.readFileSync(repoPath("src/lib/quality/axes.ts"), "utf8");
    const literals = [...source.matchAll(/reason: "([a-z_]+)"/g)].map((m) => m[1]);
    expect(literals.length).toBeGreaterThan(0);
    for (const word of literals) expect(SITE_REASONS as readonly string[], word).toContain(word);
  });

  it("fill their sentences in full, never falling back to a bare state word", () => {
    const anonymous = spread();
    anonymous.anonymous = true;
    const withheld = evaluateQuality(inputOf("spread", { document: anonymous }));
    expect(withheld.signal[0].banner?.sentence).toBe(
      "Signal quality is withheld: this is an anonymous deposit, so its quality is not shown.",
    );
    const hidden = evaluateQuality(inputOf("spread", { notPublic: true }));
    expect(hidden.metadata.banner?.sentence).toBe(
      "Metadata completeness is withheld: this dataset is not public.",
    );
    const nothing = evaluateQuality(inputOf("spread", { modalities: [] }));
    expect(nothing.annotation.banner?.sentence).toBe(
      "Annotation quality could not be determined for this dataset: the dataset declares no modality NEMAR recognizes.",
    );
    const missing = resultOf(
      evaluateQuality(inputOf("spread", { document: withoutMetric(spread(), "icaRank") })),
      "signal.icaRank",
    );
    expect(missing.sentence).toBe("Could not be determined: the run did not record this metric.");
    const catalog = evaluateQuality(inputOf("spread", { integrity: null })).preconditions[0];
    expect(catalog.sentence).toBe("Could not be determined: the catalog could not be read.");
  });
});

describe("a document that cannot be read", () => {
  it.each([null, "not a document", 7, []])(
    "%s: nothing withheld, every element not processed",
    (document) => {
      const page = evaluateQuality(inputOf("spread", { document }));
      for (const r of [...page.signal[0].elements, ...page.metadata.elements]) {
        expect(r.state, r.element.id).not.toBe("withheld");
      }
      expect(page.signal[0].banner?.state).toBe("not_processed");
      expect(page.metadata.banner?.state).toBe("not_processed");
    },
  );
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
      // Every signal element reaches measured: a metric the captured run did not record is added
      // to a parsed copy as a copy of a recorded one, under the element's exported name.
      const recorded = withMetric(spread(), name);
      const d = entryOf(recorded).distributions[name];
      expect(d.n).toBeGreaterThan(0);
      const r = resultOf(evaluateQuality(inputOf("spread", { document: recorded })), e.id);
      expect(r.state).toBe("measured");
      expect(r.coverage).toEqual({ with: d.n, of: entryOf(recorded).counts.total });
      expect(r.sentence).toBeNull();
      const zero = resultOf(
        evaluateQuality(inputOf("spread", { document: emptied(withMetric(spread(), name), name) })),
        e.id,
      );
      expect(zero.state).toBe("unknown");
      expect(zero.reason).toBe("no_values");
      expect(zero.coverage).toBeNull();
      expect(zero.sentence).toBe("Could not be determined: no recording produced a value.");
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

  it("keeps the first of two items for one id, and logs the second", () => {
    const item = (state: "measured" | "failed") =>
      ({
        id: readme.element.id,
        state,
        value: null,
        with: null,
        of: null,
        reason: null,
      }) as ItemResult;
    const [out] = mergeItemResults([readme], [item("failed"), item("measured")]);
    expect(out.state).toBe("failed");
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
    // These rungs have no checker for any datatype: the sentence names none.
    for (const r of unsupported) {
      expect(r.element.supported_for).toEqual([]);
      expect(r.sentence).toBe("Not supported yet. This is not a pending run.");
    }
  });

  it("an element supported for other datatypes names the dataset's", () => {
    const page = evaluateQuality(inputOf("spread", { modalities: ["NIRS"] }));
    const r = page.metadata.elements.find((x) => x.element.id === "metadata.channel_consistency");
    expect(r?.element.supported_for.length).toBeGreaterThan(0);
    expect(r?.state).toBe("not_supported");
    expect(page.metadata.banner?.state).not.toBe("not_supported");
    expect(r?.sentence).toBe("Not supported for NIRS yet. This is not a pending run.");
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
    // The copy's sentence for bytes: the catalog stores bytes, never file counts.
    expect(incomplete.sentence).toBe("1.00 KB of 4.00 KB of data are present.");
    const unknownSizes = integrity({
      integrity: { dataComplete: 0, bytesPresent: null, fileSize: null },
    });
    expect([unknownSizes.value, unknownSizes.sentence]).toEqual(["absent", null]);
    const unaudited = integrity({
      integrity: { dataComplete: null, bytesPresent: null, fileSize: 10 },
    });
    expect([unaudited.state, unaudited.sentence]).toEqual([
      "not_processed",
      "Data presence has not been audited for this version.",
    ]);
  });

  it("integrity is not withheld for an anonymous deposit", () => {
    const doc = spread();
    doc.anonymous = true;
    expect(integrity({ document: doc }).state).toBe("measured");
  });

  it("conformance: not stored, then present", () => {
    expect(conformance(spread()).state).toBe("not_processed");
    expect(conformance(spread()).sentence).toBe(
      "The BIDS validator's issue summary is not stored for this version yet.",
    );
    // A record the guard refuses is failed with the site's sentence, never shown as measured.
    const doc = spread();
    doc.extensions.conformance = {};
    expect(conformance(doc).state).toBe("failed");
    expect(conformance(doc).sentence).toBe(ITEM_SENTENCES.conformance_invalid);
  });
});

describe("the metadata record (captured from nemar-cli's real route)", () => {
  const page = (name: MetadataWorld, over: Partial<QualityInput> = {}) =>
    evaluateQuality(metadataInputOf(name, over));
  const row = (p: QualityPage, id: string) =>
    p.metadata.elements.find((r) => r.element.id === `metadata.${id}`) as ElementResult;

  it.each(METADATA_WORLDS)(
    "%s: every stored row is the element's state, value and coverage",
    (name) => {
      const p = page(name);
      const items = metadataDocumentOf(name).extensions.metadataQuality.items as ItemResult[];
      expect(p.metadata.elements.map((r) => r.element.id)).toEqual(
        INVENTORY.elements.filter((e) => e.axis === "metadata").map((e) => e.id),
      );
      for (const item of items) {
        const r = row(p, item.id.slice("metadata.".length));
        expect([r.state, r.value], item.id).toEqual([item.state, item.value]);
        expect(r.coverage, item.id).toEqual(
          item.with === null || item.of === null ? null : { with: item.with, of: item.of },
        );
        expect(r.counts, item.id).toEqual(item.counts ?? null);
      }
      expect(p.metadata.refused).toBeNull();
      expect(p.metadata.provenance?.checker.name).toBe("nemar-metadata");
    },
  );

  it("a full dataset: no banner, no fix, a tally of states", () => {
    const p = page("eeg-full");
    expect(p.metadata.banner).toBeNull();
    expect(p.metadata.elements.every((r) => r.fix === null)).toBe(true);
    expect(p.metadata.tally).toEqual([
      { word: "present", count: 11 },
      { word: "not processed", count: 2 },
    ]);
  });

  it("a placeholder is its own value, never counted as present, and carries the fix", () => {
    const p = page("eeg-partial");
    const task = row(p, "task_description");
    expect([task.value, task.coverage]).toEqual(["placeholder", { with: 6, of: 6 }]);
    expect(task.counts?.present).toBe(0);
    // All 6 recordings lack it, and the contract's sentence still says "the other 6": pinned as the
    // contract words it today, until nemarOrg/nemar-cli#2885 changes the copy.
    expect(task.fix).toEqual({
      sentence: "Add TaskDescription or Instructions to the sidecars of the other 6 recordings.",
      href: "https://docs.nemar.org/quality/metadata#task-description",
      upstream: false,
    });
    expect(p.metadata.tally).toEqual([
      { word: "present", count: 2 },
      { word: "declared as n/a", count: 8 },
      { word: "absent", count: 1 },
      { word: "not processed", count: 2 },
    ]);
    // Present rows and intrinsic elements carry no fix.
    expect(row(p, "readme").fix).toBeNull();
    expect(row(p, "labels_1020").fix).toBeNull();
  });

  it("a mirror: an author's fix reads upstream, with no link; off a mirror it is the author's", () => {
    const mirror = row(page("mirror"), "readme").fix;
    expect(mirror).toEqual({
      sentence: "fix upstream (mirror): Add a README to the dataset root.",
      href: null,
      upstream: true,
    });
    expect(row(page("not-computable"), "readme").fix).toEqual({
      sentence: "Add a README to the dataset root.",
      href: "https://docs.nemar.org/quality/metadata#readme",
      upstream: false,
    });
    for (const r of page("mirror").metadata.elements) {
      if (r.fix !== null) expect(r.fix.sentence, r.element.id).not.toMatch(/\byou\b/i);
      if (r.element.fixability === "intrinsic") expect(r.fix).toBeNull();
    }
  });

  it("a curator's element is not wrapped on a mirror, and an upstream one always reads upstream", () => {
    const inventory = {
      ...INVENTORY,
      elements: INVENTORY.elements.map((e) =>
        e.id === "metadata.readme"
          ? { ...e, fixability: "curator" as const }
          : e.id === "metadata.ethics_approval_field"
            ? { ...e, fixability: "upstream" as const }
            : e,
      ),
    };
    for (const mirror of [true, false]) {
      const p = evaluateQuality(metadataInputOf("not-computable", { mirror }), inventory);
      expect(row(p, "readme").fix?.upstream).toBe(false);
      expect(row(p, "readme").fix?.sentence).toBe("Add a README to the dataset root.");
      expect(row(p, "ethics_approval_field").fix).toEqual({
        sentence: "fix upstream (mirror): Add EthicsApprovals to dataset_description.json.",
        href: null,
        upstream: true,
      });
    }
  });

  it("not computable names the elements it waits on, and takes the first one's fix", () => {
    const p = page("not-computable");
    const ethics = row(p, "ethics_statement");
    expect(ethics.state).toBe("not_computable");
    expect(ethics.blockedBy).toEqual(["metadata.readme"]);
    expect(ethics.sentence).toBe("Not computable: README is absent.");
    expect(ethics.fix).toEqual(row(p, "readme").fix);
    const labels = row(p, "labels_1020");
    expect(labels.blockedBy).toEqual(["metadata.channel_types"]);
    // An intrinsic element carries no fix, even its blocker's: the link leads to that row's.
    expect(labels.fix).toBeNull();
  });

  it("a blocker on another axis is resolved too", () => {
    const items: ItemResult[] = [
      {
        id: "annotation.c2_hed_declared",
        state: "not_computable",
        value: null,
        with: null,
        of: null,
        reason: "prerequisite_absent",
      },
      {
        id: "annotation.c0_events",
        state: "measured",
        value: "absent",
        with: 6,
        of: 6,
        reason: null,
      },
    ];
    const p = page("eeg-full", { items });
    const hed = p.annotation.elements.find(
      (r) => r.element.id === "annotation.c2_hed_declared",
    ) as ElementResult;
    expect(hed.blockedBy).toEqual(["annotation.c0_events"]);
    expect(hed.sentence).toContain("Events present");
    expect(hed.fix?.sentence).toBe("Add events files to the other 6 task recordings.");
  });

  it("withheld names its rule; unknown keeps its reason word; MEG rows keep not applicable", () => {
    const small = row(page("small-cell"), "participant_age_sex");
    expect([small.state, small.sentence]).toEqual([
      "withheld",
      "Withheld: fewer than 5 participants.",
    ]);
    // A withheld row carries nothing to count.
    expect([small.value, small.coverage, small.counts]).toEqual([null, null, null]);
    const unknown = row(page("unknown"), "task_description");
    expect([unknown.state, unknown.reason, unknown.fix]).toEqual(["unknown", "invalid_json", null]);
    const meg = page("meg");
    const reference = row(meg, "electrical_reference");
    expect(reference.state).toBe("not_applicable");
    expect(reference.sentence).toBe(
      "Not applicable: MEG recordings have no electrical reference field.",
    );
    expect(meg.metadata.tally).toEqual([
      { word: "present", count: 8 },
      { word: "not applicable", count: 3 },
      { word: "not processed", count: 2 },
    ]);
  });

  it("a partly unknown row counts its classes apart and has nothing to fix", () => {
    const r = row(page("unreadable"), "task_description");
    expect(r.coverage).toEqual({ with: 4, of: 6 });
    expect(r.counts).toEqual({ present: 4, placeholder: 0, absent: 0, unknown: 2 });
    expect(r.fix).toBeNull();
  });

  it("a row the record lacks is not processed; an id the inventory lacks is dropped", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const input = metadataInputOf("eeg-full");
    const items = (input.document as Loose).extensions.metadataQuality.items;
    items[0].id = "metadata.not_declared";
    const p = evaluateQuality(input);
    expect(row(p, "readme").state).toBe("not_processed");
    expect(p.metadata.elements).toHaveLength(13);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("metadata.not_declared"));
    warn.mockRestore();
  });

  it("a refused record: every element failed, the site's sentence in the banner, no tally", () => {
    const input = metadataInputOf("eeg-full");
    (input.document as Loose).extensions.metadataQuality.items[3].with = 7;
    const p = evaluateQuality(input);
    expect(p.metadata.elements.every((r) => r.state === "failed")).toBe(true);
    expect(p.metadata.banner).toEqual({
      state: "failed",
      reason: "item_rule_broken",
      sentence: ITEM_SENTENCES.item_rule_broken,
    });
    expect(p.metadata.refused).toBe(ITEM_SENTENCES.item_rule_broken);
    expect(p.metadata.tally).toEqual([]);
    expect(p.metadata.provenance).toBeNull();
  });

  it("a refused record of a dataset with no recognized modality keeps the refusal", () => {
    const input = metadataInputOf("eeg-full", { modalities: [] });
    (input.document as Loose).extensions.metadataQuality.items[3].with = 7;
    const p = evaluateQuality(input);
    // The gate decides the rows; the banner still says a record exists and cannot be shown.
    expect(p.metadata.elements.every((r) => r.reason === "modality_unknown")).toBe(true);
    expect(p.metadata.banner).toEqual({
      state: "failed",
      reason: "item_rule_broken",
      sentence: ITEM_SENTENCES.item_rule_broken,
    });
    expect(p.metadata.refused).toBe(ITEM_SENTENCES.item_rule_broken);
    expect(p.metadata.elements.every((r) => r.sentence !== null)).toBe(true);
    // Without a refusal, the modality banner stands.
    const plain = evaluateQuality(metadataInputOf("eeg-full", { modalities: [] }));
    expect(plain.metadata.banner?.reason).toBe("modality_unknown");
  });

  it("a dataset that is not public: its record's rows are overruled in one log line", () => {
    const p = evaluateQuality(metadataInputOf("eeg-full", { notPublic: true }));
    expect(p.metadata.elements.every((r) => r.state === "withheld")).toBe(true);
    // One line for the render, naming every overruled row, not one line per row.
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn).toHaveBeenCalledWith(expect.stringMatching(/^\[quality\] 13 item results/));
  });

  it("an anonymous deposit's records are never read", () => {
    const input = metadataInputOf("mirror");
    (input.document as Loose).anonymous = true;
    const p = evaluateQuality(input);
    expect(p.metadata.elements.every((r) => r.state === "withheld")).toBe(true);
    expect(p.metadata.provenance).toBeNull();
    expect(p.conformance).toBeNull();
  });

  it("stale: an older dataset version, and an older checker than the inventory's", () => {
    expect(page("eeg-full").metadata.stale).toBeNull();
    expect(page("eeg-full").metadata.checkerStale).toBeNull();
    expect(page("eeg-full", { currentVersion: "v1.2.0" }).metadata.stale).toEqual({
      recorded: "1.0.0",
      current: "1.2.0",
    });
    const newer = {
      ...INVENTORY,
      producers: {
        ...INVENTORY.producers,
        "nemar-metadata": { kind: "checker", current_version: "1.1.0" },
        "@bids/validator": { kind: "validator", current_version: "3.1.0" },
      },
    };
    const p = evaluateQuality(metadataInputOf("eeg-full"), newer);
    expect(p.metadata.checkerStale).toEqual({
      name: "nemar-metadata",
      recorded: "1.0.0",
      current: "1.1.0",
    });
    expect(p.conformance?.validatorStale).toEqual({
      name: "@bids/validator",
      recorded: "3.0.2",
      current: "3.1.0",
    });
    expect(checkerStale("x", "1.1.0", "1.0.0")).toBeNull();
    expect(checkerStale("x", "1.0.0", null)).toBeNull();
    expect(checkerStale("x", "2024a", "2024b")).not.toBeNull();
  });

  it("the conformance line: passing, failing with its fix, on a mirror upstream", () => {
    const line = (p: QualityPage) =>
      p.preconditions.find((r) => r.element.id === "precondition.conformance") as ElementResult;
    const pass = page("eeg-partial");
    expect([line(pass).state, line(pass).value, line(pass).sentence, line(pass).fix]).toEqual([
      "measured",
      "present",
      "Passes the BIDS validator 3.0.2 with 4 warnings.",
      null,
    ]);
    expect(pass.conformance?.issues).toHaveLength(3);
    const fail = page("mirror", { mirror: false });
    expect([line(fail).value, line(fail).sentence]).toEqual([
      "absent",
      "Fails the BIDS validator 3.0.2: 2 errors, 2 warnings.",
    ]);
    expect(line(fail).fix).toEqual({
      sentence: "Fix the errors the BIDS validator reports.",
      href: "https://docs.nemar.org/quality/conformance",
      upstream: false,
    });
    expect(line(page("mirror")).fix).toEqual({
      sentence: "fix upstream (mirror): Fix the errors the BIDS validator reports.",
      href: null,
      upstream: true,
    });
    expect(line(page("meg")).state).toBe("not_processed");
    expect(page("meg").conformance).toBeNull();
  });

  describe("a dataset that is not public shows nothing derived from a record", () => {
    const WITHHELD = "Withheld: this dataset is not public.";
    const lineOf = (p: QualityPage, id: string) =>
      p.preconditions.find((r) => r.element.id === id) as ElementResult;
    const refusedDocument = (): Loose => {
      const doc = metadataInputOf("eeg-partial").document as Loose;
      doc.extensions.conformance = {};
      return doc;
    };
    const cases: readonly [string, () => QualityInput, RegExp][] = [
      [
        "a refused conformance document",
        () => metadataInputOf("eeg-partial", { document: refusedDocument() }),
        /cannot show it/,
      ],
      ["a valid passing one", () => metadataInputOf("eeg-partial"), /Passes the BIDS validator/],
      [
        "a failing one",
        () => metadataInputOf("mirror", { mirror: false }),
        /Fails the BIDS validator/,
      ],
    ];
    for (const [name, input, said] of cases) {
      it(`the conformance line, ${name}: withheld, no refusal, verdict or count`, () => {
        // The same document on a public dataset says what must not appear.
        const open = lineOf(evaluateQuality(input()), "precondition.conformance");
        expect(open.sentence).toMatch(said);
        const p = evaluateQuality({ ...input(), notPublic: true });
        const line = lineOf(p, "precondition.conformance");
        expect([line.state, line.reason, line.value, line.sentence, line.fix]).toEqual([
          "withheld",
          "not_public",
          null,
          WITHHELD,
          null,
        ]);
        expect(p.conformance).toBeNull();
        const text = JSON.stringify([p.preconditions, p.conformance]);
        expect(text).not.toContain(open.sentence as string);
        expect(text).not.toMatch(/cannot show it|BIDS validator \d|\d+ (errors?|warnings?)/);
      });
    }

    it("the integrity line: withheld, never the stored bytes", () => {
      const p = evaluateQuality(
        inputOf("spread", {
          notPublic: true,
          integrity: { dataComplete: 0, bytesPresent: 1024, fileSize: 4096 },
        }),
      );
      const line = lineOf(p, "precondition.integrity");
      expect([line.state, line.reason, line.value, line.sentence]).toEqual([
        "withheld",
        "not_public",
        null,
        WITHHELD,
      ]);
      expect(JSON.stringify(p.preconditions)).not.toContain("KB");
    });

    it("a valid summary and record: no recipe card, count, provenance or stale note", () => {
      const s = evaluateQuality(inputOf("spread", { notPublic: true, currentVersion: "v9.0.0" }));
      expect(s.signal).toHaveLength(1);
      expect([s.signal[0].recipe, s.signal[0].summary, s.signal[0].stale]).toEqual([
        null,
        null,
        null,
      ]);
      expect(s.signal[0].unlisted).toEqual([]);
      expect(s.signal[0].banner?.reason).toBe("not_public");
      const m = evaluateQuality(
        metadataInputOf("eeg-full", { notPublic: true, currentVersion: "v9.0.0" }),
      ).metadata;
      expect([m.provenance, m.stale, m.checkerStale, m.refused]).toEqual([null, null, null, null]);
      expect(m.banner?.reason).toBe("not_public");
    });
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
