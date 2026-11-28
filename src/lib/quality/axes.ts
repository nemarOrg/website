/**
 * The Data quality tab as data (nemar-cli ADR 0146; website ADR 0035; website#625): a pure function
 * from what the dataset page already has (its `metadata.json`, its modalities, its latest version,
 * its catalog row's integrity facts) and the quality inventory to every declared element in its
 * state, grouped as the tab draws them: the precondition lines, one Signal card per recipe, and the
 * Metadata and Annotation panels. Nothing is fetched and nothing is drawn here (`render/` draws).
 *
 * "Nothing shows nothing" is gone: every element of the dataset's modalities is listed whether or
 * not a run wrote it, in one of neuroschema 0.7.0's states. An element's state is decided by the
 * first rule that matches:
 *
 * - the gate rules, which no item result can override: no recognized modality (`unknown`,
 *   `modality_unknown`); none of the dataset's modalities in `applies_to` (`not_applicable`, the
 *   element's declared reason); none in `supported_for` (`not_supported`); a document that is not
 *   `anonymous: false`, or a dataset that is not public (`withheld`);
 * - Signal: a refused summary (`failed`), no summary (`not_processed`), a recipe's distribution for
 *   the element's exported variable (`measured`, coverage `n` of the recordings discovered, or
 *   `unknown` when no recording gave a value), another producer's element (`not_processed`), a
 *   prerequisite that is absent or not computable (`not_computable`), else `unknown`;
 * - Metadata and Annotation: `not_processed` until their records exist (phase 1b reads
 *   `extensions.metadataQuality` and `annotationQuality` and hands their rows to `mergeItemResults`).
 *
 * A panel with no measured element gets one banner, the plurality state; an element repeats nothing
 * the banner says. `stale` is derived from the recorded dataset version, never stored. "Partial" is
 * not a state: a measured element prints its coverage.
 */

import { formatBytes } from "../format";
import { type RecipeSummary, readQualitySummary } from "../quality-views/dataset-summary";
import { modalityVariant } from "../tags";
import { placeholdersOf, qualityCopy } from "./copy";
import {
  DATATYPES,
  type Datatype,
  INVENTORY,
  type Inventory,
  type InventoryElement,
} from "./inventory";
import { BANNER_PRECEDENCE, type ItemValue, type QualityState } from "./states";
import { type StaleNote, staleNote } from "./version";

export interface Integrity {
  /** The catalog row's `data_complete`: 1 complete, 0 incomplete, null not audited. */
  readonly dataComplete: 0 | 1 | null;
  readonly bytesPresent: number | null;
  /** The catalog row's `file_size`, the bytes the manifest declares. */
  readonly fileSize: number | null;
}

export interface ItemResult {
  readonly id: string;
  readonly state: QualityState;
  readonly value: ItemValue | null;
  readonly with: number | null;
  readonly of: number | null;
  readonly reason: string | null;
}

export interface QualityInput {
  readonly datasetId: string;
  /** metadata.json as served. */
  readonly document: unknown;
  /** metadata.json `recording_modality`. */
  readonly modalities: readonly string[];
  /** The landing payload's `latest`: the version the tab describes. */
  readonly currentVersion: string | null;
  /** The version the page shows (`?v=`), when it is not the latest; the tab then says which it describes. */
  readonly viewedVersion?: string | null;
  /** null when the catalog row is unavailable. */
  readonly integrity: Integrity | null;
  /** An OpenNeuro mirror (`provenance.kind === "derived"`); its wording arrives with phase 1b. */
  readonly mirror: boolean;
  /**
   * The catalog row says the dataset is not public. Required, so a caller states it: the page
   * passes false only when the row is unavailable (`metadata.json` is served for public datasets).
   */
  readonly notPublic: boolean;
  /** Metadata and annotation item results (phase 1b); none in phase 0b. */
  readonly items?: readonly ItemResult[];
}

export interface Coverage {
  readonly with: number;
  readonly of: number;
}

export interface ElementResult {
  readonly element: InventoryElement;
  readonly state: QualityState;
  readonly value: ItemValue | null;
  readonly coverage: Coverage | null;
  /** A reason word of the inventory, or a public failure code for `failed`. */
  readonly reason: string | null;
  /** Element ids, for `not_computable`. */
  readonly blockedBy: readonly string[];
  /** The datatypes the state speaks of (the unsupported ones for `not_supported`). */
  readonly datatypes: readonly Datatype[];
  /** A gate rule decided the state; no item result overrides it. */
  readonly gate: boolean;
  /** The element's own sentence, or null when it is measured or the banner says it. */
  readonly sentence: string | null;
}

export interface PanelBanner {
  readonly state: QualityState;
  readonly reason: string | null;
  readonly sentence: string;
}

export interface SignalCard {
  /** null: the one card drawn when there is no summary to show. */
  readonly recipe: string | null;
  readonly summary: RecipeSummary | null;
  readonly elements: readonly ElementResult[];
  readonly banner: PanelBanner | null;
  readonly stale: StaleNote | null;
  /** "Not supported for MEG yet." when some of a mixed dataset's modalities have no producer. */
  readonly notSupportedPart: string | null;
  /** Recorded distributions the inventory does not declare, by exported name. */
  readonly unlisted: readonly string[];
}

export interface Panel {
  readonly axis: "metadata" | "annotation";
  readonly elements: readonly ElementResult[];
  readonly banner: PanelBanner | null;
  readonly stale: StaleNote | null;
}

export interface QualityPage {
  /** "Quality of version X, the latest." when the page shows another version; else null. */
  readonly versionNote: string | null;
  readonly preconditions: readonly ElementResult[];
  /** At least one. */
  readonly signal: readonly SignalCard[];
  readonly metadata: Panel;
  readonly annotation: Panel;
}

/** Every reason word this module writes itself; test/quality-axes.test.ts holds each to the inventory. */
export const SITE_REASONS = [
  "modality_unknown",
  "anonymous_deposit",
  "not_public",
  "no_values",
  "not_recorded",
  "prerequisite_absent",
  "catalog_unavailable",
] as const;

/** The levels the dataset page draws; channel, component and event belong to the viewer. */
const DRAWN_LEVELS: ReadonlySet<string> = new Set(["dataset", "recording"]);

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** The dataset's modalities as inventory datatypes, first seen first, unknown words dropped. */
export function datatypesOf(modalities: readonly string[]): Datatype[] {
  const known: readonly string[] = DATATYPES;
  const out: Datatype[] = [];
  for (const m of modalities) {
    const v = modalityVariant(m);
    if (v !== "other" && known.includes(v) && !out.includes(v as Datatype)) out.push(v as Datatype);
  }
  return out;
}

const datatypeWords = (datatypes: readonly Datatype[]): string =>
  datatypes.map((d) => qualityCopy(`datatype.${d}`)).join(", ");

/** An element's result before its panel writes the sentences. */
export type Draft = Omit<ElementResult, "sentence">;

function draft(
  element: InventoryElement,
  state: QualityState,
  extra: Partial<Omit<Draft, "element" | "state">> = {},
): Draft {
  return {
    element,
    state,
    value: null,
    coverage: null,
    reason: null,
    blockedBy: [],
    datatypes: [],
    gate: false,
    ...extra,
  };
}

/** The gate rules, or null when the element passes them. */
function gate(
  element: InventoryElement,
  datatypes: readonly Datatype[],
  input: QualityInput,
): Draft | null {
  if (datatypes.length === 0)
    return draft(element, "unknown", { reason: "modality_unknown", gate: true });
  const applies = datatypes.filter((d) => element.applies_to.includes(d));
  if (applies.length === 0) {
    return draft(element, "not_applicable", {
      reason: element.not_applicable_reason,
      datatypes,
      gate: true,
    });
  }
  if (!applies.some((d) => element.supported_for.includes(d))) {
    return draft(element, "not_supported", { datatypes: applies, gate: true });
  }
  // The anonymous rule reads a document; with no readable document there is nothing to withhold,
  // and the summary reader shows nothing (`readQualitySummary`), so the element is not processed.
  if (isObject(input.document) && input.document.anonymous !== false) {
    return draft(element, "withheld", { reason: "anonymous_deposit", gate: true });
  }
  if (input.notPublic) return draft(element, "withheld", { reason: "not_public", gate: true });
  return null;
}

/**
 * Item results laid over elements: an item replaces an element's state, value, coverage and reason,
 * unless a gate rule decided the element (an item claiming `measured` for a `not_applicable` element
 * keeps `not_applicable`, and the server logs it). An item for an id not among `elements`, or a
 * second item for an id, is dropped and logged. A stored `stale` is never read: staleness is derived. Sentences are left null; the
 * panel writes them.
 */
export function mergeItemResults(
  elements: readonly Draft[],
  items: readonly ItemResult[],
): ElementResult[] {
  const byId = new Map<string, ItemResult>();
  for (const item of items) {
    if (!elements.some((e) => e.element.id === item.id)) {
      console.warn(`[quality] item result for ${item.id}, which is not an element here: dropped`);
      continue;
    }
    if (byId.has(item.id)) {
      console.warn(`[quality] a second item result for ${item.id}: dropped, the first is kept`);
      continue;
    }
    byId.set(item.id, item);
  }
  return elements.map((e) => {
    const item = byId.get(e.element.id);
    if (!item) return { ...e, sentence: null };
    if (e.gate) {
      if (item.state !== e.state) {
        console.warn(
          `[quality] item result says ${item.state} for ${e.element.id}, which is ${e.state} for this dataset: kept ${e.state}`,
        );
      }
      return { ...e, sentence: null };
    }
    return {
      ...e,
      state: item.state,
      value: item.value,
      coverage: item.with !== null && item.of !== null ? { with: item.with, of: item.of } : null,
      reason: item.reason,
      blockedBy: [],
      sentence: null,
    };
  });
}

// ── Sentences ───────────────────────────────────────────────────────────

/** A sentence filled from a pool of values, or null when the pool lacks one it needs. */
function fillFrom(key: string, pool: Readonly<Record<string, string | null>>): string | null {
  const params: Record<string, string> = {};
  for (const name of placeholdersOf(key)) {
    const value = pool[name];
    if (value === null || value === undefined) return null;
    params[name] = value;
  }
  return qualityCopy(key, params);
}

function reasonText(inventory: Inventory, d: Draft): string | null {
  if (d.reason === null) return null;
  const declared = inventory.reasons.find((r) => r.word === d.reason);
  if (!declared) return null;
  const blocking = d.blockedBy
    .map((id) => inventory.elements.find((e) => e.id === id)?.display_name)
    .filter((name): name is string => name !== undefined);
  return fillFrom(declared.copy, {
    datatype: d.datatypes.length > 0 ? datatypeWords(d.datatypes) : null,
    blocking: blocking.length > 0 ? blocking.join(", ") : null,
  });
}

function pool(inventory: Inventory, d: Draft): Record<string, string | null> {
  const reason = reasonText(inventory, d);
  return {
    reason,
    rule: reason,
    code: d.reason,
    datatype: d.datatypes.length > 0 ? datatypeWords(d.datatypes) : null,
  };
}

/**
 * An element's own sentence: `state.<state>` filled, or the bare state word when it cannot be. An
 * element NEMAR supports for no datatype says so without naming one (`qualifier.not_supported_any`);
 * one supported for other datatypes names the dataset's.
 */
function stateSentence(inventory: Inventory, d: Draft): string {
  if (d.state === "not_supported" && d.element.supported_for.length === 0) {
    return qualityCopy("qualifier.not_supported_any");
  }
  return fillFrom(`state.${d.state}`, pool(inventory, d)) ?? qualityCopy(`state_word.${d.state}`);
}

/** One banner for a panel with no measured element, and each element's sentence. */
function finish(
  inventory: Inventory,
  axis: "signal" | "metadata" | "annotation",
  drafts: readonly Draft[],
  refusal: string | null = null,
): { elements: ElementResult[]; banner: PanelBanner | null } {
  let banner: PanelBanner | null = null;
  if (drafts.length > 0 && !drafts.some((d) => d.state === "measured")) {
    const counts = new Map<QualityState, number>();
    for (const d of drafts) counts.set(d.state, (counts.get(d.state) ?? 0) + 1);
    const state = [...counts.keys()].sort(
      (a, b) =>
        (counts.get(b) ?? 0) - (counts.get(a) ?? 0) ||
        BANNER_PRECEDENCE.indexOf(a) - BANNER_PRECEDENCE.indexOf(b),
    )[0];
    const first = drafts.find((d) => d.state === state) as Draft;
    const sentence =
      state === "failed" && refusal !== null
        ? refusal
        : (fillFrom(`banner.${axis}.${state}`, pool(inventory, first)) ??
          stateSentence(inventory, first));
    banner = { state, reason: first.reason, sentence };
  }
  const elements = drafts.map((d) => ({
    ...d,
    sentence:
      d.state === "measured" ||
      (banner !== null && d.state === banner.state && d.reason === banner.reason)
        ? null
        : stateSentence(inventory, d),
  }));
  return { elements, banner };
}

// ── Preconditions ───────────────────────────────────────────────────────

function precondition(element: InventoryElement, input: QualityInput): ElementResult {
  const line = (
    state: QualityState,
    sentence: string,
    value: ItemValue | null = null,
    reason: string | null = null,
  ): ElementResult => ({
    ...draft(element, state, { value, reason }),
    sentence,
  });
  if (element.id === "precondition.integrity") {
    const i = input.integrity;
    if (i === null) {
      return line(
        "unknown",
        qualityCopy("state.unknown", { reason: qualityCopy("reason.catalog_unavailable") }),
        null,
        "catalog_unavailable",
      );
    }
    if (i.dataComplete === 1) {
      return line("measured", qualityCopy("precondition.integrity.complete"), "present");
    }
    if (i.dataComplete === 0) {
      // The catalog stores bytes, not file counts: both stored numbers, formatted the site's way,
      // in the copy's sentence for bytes. Without both, the line carries its value mark alone.
      const sentence =
        i.bytesPresent !== null && i.fileSize !== null
          ? qualityCopy("precondition.integrity.present_bytes", {
              present: formatBytes(i.bytesPresent),
              total: formatBytes(i.fileSize),
            })
          : null;
      return { ...draft(element, "measured", { value: "absent" }), sentence };
    }
    return line("not_processed", qualityCopy("precondition.integrity.not_audited"));
  }
  if (element.id === "precondition.conformance") {
    const ext = isObject(input.document) ? input.document.extensions : undefined;
    if (isObject(ext) && Object.hasOwn(ext, "conformance")) {
      return line("measured", qualityCopy("state_word.measured"));
    }
    return line("not_processed", qualityCopy("precondition.conformance.not_stored"));
  }
  return line("not_processed", qualityCopy("state.not_processed"));
}

// ── Signal ──────────────────────────────────────────────────────────────

function fromRecipe(
  element: InventoryElement,
  summary: RecipeSummary,
  lookup: ReadonlyMap<string, ElementResult>,
): Draft {
  const name = element.exported_variable;
  const { entry } = summary;
  if (name !== null && Object.hasOwn(entry.distributions, name)) {
    const d = entry.distributions[name];
    if (d.n === 0) return draft(element, "unknown", { reason: "no_values" });
    return draft(element, "measured", { coverage: { with: d.n, of: entry.counts.total } });
  }
  if (!element.producers.includes(summary.recipe)) return draft(element, "not_processed");
  const blockedBy = element.prerequisites.filter((id) => {
    const p = lookup.get(id);
    return (
      p !== undefined &&
      ((p.state === "measured" && p.value === "absent") || p.state === "not_computable")
    );
  });
  if (blockedBy.length > 0) {
    return draft(element, "not_computable", { reason: "prerequisite_absent", blockedBy });
  }
  return draft(element, "unknown", { reason: "not_recorded" });
}

/** nemar-ica first, then the summary's own order (UTF-16), as the page has always listed them. */
const recipeOrder = (recipes: readonly RecipeSummary[]): RecipeSummary[] =>
  [...recipes].sort((a, b) => (a.recipe === "nemar-ica" ? -1 : b.recipe === "nemar-ica" ? 1 : 0));

const bare = (v: string): string => (v.startsWith("v") ? v.slice(1) : v);

/** Every element of the dataset's modalities in its state, grouped as the tab draws them. */
export function evaluateQuality(
  input: QualityInput,
  inventory: Inventory = INVENTORY,
): QualityPage {
  const datatypes = datatypesOf(input.modalities);
  const drawn = (axis: string) =>
    inventory.elements.filter((e) => e.axis === axis && DRAWN_LEVELS.has(e.level));

  const preconditions = drawn("precondition").map((e) => precondition(e, input));

  const checklist = (axis: "metadata" | "annotation") =>
    drawn(axis).map((e) => gate(e, datatypes, input) ?? draft(e, "not_processed"));
  const metaDrafts = checklist("metadata");
  const annoDrafts = checklist("annotation");
  const merged = mergeItemResults([...metaDrafts, ...annoDrafts], input.items ?? []);
  const lookup = new Map<string, ElementResult>(merged.map((e) => [e.element.id, e]));
  const panel = (axis: "metadata" | "annotation"): Panel => {
    const own = merged.filter((e) => e.element.axis === axis);
    const { elements, banner } = finish(inventory, axis, own);
    return { axis, elements, banner, stale: null };
  };

  const signalElements = drawn("signal");
  const declared = new Set(
    inventory.elements.map((e) => e.exported_variable).filter((v): v is string => v !== null),
  );
  const unsupportedPart = datatypes.filter(
    (d) =>
      signalElements.some((e) => e.applies_to.includes(d)) &&
      !signalElements.some((e) => e.supported_for.includes(d)),
  );
  const partSentence = (drafts: readonly Draft[]): string | null =>
    unsupportedPart.length > 0 &&
    drafts.some((d) => d.state !== "not_supported" && d.state !== "not_applicable")
      ? qualityCopy("qualifier.not_supported_part", { datatype: datatypeWords(unsupportedPart) })
      : null;

  const summary = readQualitySummary(input.document, input.datasetId);
  let signal: SignalCard[];
  if (summary.kind === "shown") {
    signal = recipeOrder(summary.recipes).map((recipe) => {
      const drafts = signalElements.map(
        (e) => gate(e, datatypes, input) ?? fromRecipe(e, recipe, lookup),
      );
      const { elements, banner } = finish(inventory, "signal", drafts);
      return {
        recipe: recipe.recipe,
        summary: recipe,
        elements,
        banner,
        stale: staleNote(recipe.entry.dataset_version, input.currentVersion),
        notSupportedPart: partSentence(drafts),
        unlisted: Object.keys(recipe.entry.distributions)
          .filter((name) => !declared.has(name))
          .sort((a, b) => (a < b ? -1 : a > b ? 1 : 0)),
      };
    });
  } else {
    const drafts = signalElements.map(
      (e) =>
        gate(e, datatypes, input) ??
        (summary.kind === "refused"
          ? draft(e, "failed", { reason: summary.word })
          : draft(e, "not_processed")),
    );
    const { elements, banner } = finish(
      inventory,
      "signal",
      drafts,
      summary.kind === "refused" ? summary.sentence : null,
    );
    signal = [
      {
        recipe: null,
        summary: null,
        elements,
        banner,
        stale: null,
        notSupportedPart: partSentence(drafts),
        unlisted: [],
      },
    ];
  }

  const viewed = input.viewedVersion ?? null;
  const versionNote =
    viewed !== null && input.currentVersion !== null && bare(viewed) !== bare(input.currentVersion)
      ? qualityCopy("heading.version", { version: input.currentVersion })
      : null;

  return {
    versionNote,
    preconditions,
    signal,
    metadata: panel("metadata"),
    annotation: panel("annotation"),
  };
}
