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
 * - Metadata: the rows of `extensions.metadataQuality`, checked by `readMetadataQuality` and laid
 *   over the elements by `mergeItemResults` (website#626); an element the record has no row for is
 *   `not_processed`; a record a guard refuses makes every element a gate rule leaves `failed`, and
 *   the banner the site's sentence whatever the gate rules say; no record, `not_processed`.
 * - Annotation: `not_processed` until its record exists.
 * - The conformance line: the summary of `extensions.conformance`, checked by `readConformance`.
 *
 * A panel with no measured element gets one banner, the plurality state; an element repeats nothing
 * the banner says. `stale` is derived from the recorded dataset and checker versions, never stored.
 * "Partial" is not a state: a measured element prints its coverage. A placeholder is never counted
 * as present: a row's value is the first of present, placeholder and absent that any unit has, and
 * its coverage counts the units of that value alone (nemar-cli's `shared/metadata-quality/rules.ts`).
 *
 * A fix is the inventory's sentence for what would complete an element, for a row that is absent,
 * a placeholder, partly missing or not computable, when an author or a curator can act on it. On an
 * OpenNeuro mirror an author's fix reads "fix upstream (mirror)": the dataset is corrected at its
 * source, not here.
 */

import { formatBytes } from "../format";
import { type RecipeSummary, readQualitySummary } from "../quality-views/dataset-summary";
import { modalityVariant } from "../tags";
import { COPY_KEYS, placeholdersOf, qualityCopy } from "./copy";
import {
  DATATYPES,
  type Datatype,
  INVENTORY,
  type Inventory,
  type InventoryElement,
} from "./inventory";
import {
  type ConformanceIssue,
  type ItemCounts,
  type StoredProvenance,
  readConformance,
  readMetadataQuality,
} from "./item-guards";
import { BANNER_PRECEDENCE, type ItemValue, type QualityState } from "./states";
import { type TallyEntry, tally } from "./tally";
import { type CheckerStale, type StaleNote, checkerStale, staleNote } from "./version";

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
  /** The applicable units per class, on a measured row that counts them. */
  readonly counts?: ItemCounts;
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
  /** An OpenNeuro mirror (`provenance.kind === "derived"`): an author's fix is made upstream. */
  readonly mirror: boolean;
  /**
   * The catalog row says the dataset is not public. Required, so a caller states it: the page
   * passes false only when the row is unavailable (`metadata.json` is served for public datasets).
   */
  readonly notPublic: boolean;
  /**
   * Item results beside the document's own records (annotation rows, until its record exists). A
   * row of the document's `metadataQuality` record wins over one given here for the same element.
   */
  readonly items?: readonly ItemResult[];
}

export interface Coverage {
  readonly with: number;
  readonly of: number;
}

/** What would complete an element. */
export interface Fix {
  readonly sentence: string;
  /** The documentation page of the fix, or null (an upstream fix links nowhere). */
  readonly href: string | null;
  /** The fix is made at the dataset's source, not on NEMAR. */
  readonly upstream: boolean;
}

export interface ElementResult {
  readonly element: InventoryElement;
  readonly state: QualityState;
  readonly value: ItemValue | null;
  /** The units of `value` among the applicable ones (a placeholder is never counted as present). */
  readonly coverage: Coverage | null;
  /** The applicable units per class, when the record counts them. */
  readonly counts: ItemCounts | null;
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
  /** What would complete the element, or null. */
  readonly fix: Fix | null;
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
  /** The record was computed on an older dataset version than the current one. */
  readonly stale: StaleNote | null;
  /** The record was computed by an older checker than the inventory's current one. */
  readonly checkerStale: CheckerStale | null;
  /** The rows by the word each shows, zero counts left out; empty under a banner. Not a score. */
  readonly tally: readonly TallyEntry[];
  /** The record's provenance, for the "How this was computed" footer; null without a record. */
  readonly provenance: StoredProvenance | null;
  /** The site's sentence when a guard refused the record, else null; the banner then says it. */
  readonly refused: string | null;
}

/** What the conformance line shows beyond its sentence, from a checked `extensions.conformance`. */
export interface ConformanceDetail {
  readonly issues: readonly ConformanceIssue[];
  /** Issue codes the record left out of its list. */
  readonly truncated: number;
  readonly provenance: StoredProvenance;
  readonly stale: StaleNote | null;
  /** The summary came from an older validator than the inventory's current one. */
  readonly validatorStale: CheckerStale | null;
}

export interface QualityPage {
  /** "Quality of version X, the latest." when the page shows another version; else null. */
  readonly versionNote: string | null;
  readonly preconditions: readonly ElementResult[];
  /** The conformance line's detail, or null when no checked summary is stored. */
  readonly conformance: ConformanceDetail | null;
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

/** An element's result before its panel writes the sentences and the fix. */
export type Draft = Omit<ElementResult, "sentence" | "fix">;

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
    counts: null,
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
 * keeps `not_applicable`, and the server logs every such row in one line per call). An item for an id not among `elements`, or a
 * second item for an id, is dropped and logged. A stored `stale` is never read: staleness is
 * derived. A `not_applicable` row speaks of the dataset's datatypes the element does not apply to
 * (`datatypes`, the dataset's). Sentences and fixes are left null; the panel writes them.
 */
export function mergeItemResults(
  elements: readonly Draft[],
  items: readonly ItemResult[],
  datatypes: readonly Datatype[] = [],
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
  // A gate decides every row of a withheld dataset at once: said in one line, not one per row.
  const overruled: string[] = [];
  const merged = elements.map((e) => {
    const item = byId.get(e.element.id);
    if (!item) return { ...e, sentence: null, fix: null };
    if (e.gate) {
      if (item.state !== e.state) {
        overruled.push(`${e.element.id} (${item.state}, kept ${e.state})`);
      }
      return { ...e, sentence: null, fix: null };
    }
    const outside = datatypes.filter((d) => !e.element.applies_to.includes(d));
    return {
      ...e,
      state: item.state,
      value: item.value,
      coverage: item.with !== null && item.of !== null ? { with: item.with, of: item.of } : null,
      counts: item.counts ?? null,
      reason: item.reason,
      blockedBy: [],
      datatypes:
        item.state === "not_applicable" ? (outside.length > 0 ? outside : datatypes) : e.datatypes,
      sentence: null,
      fix: null,
    };
  });
  if (overruled.length > 0) {
    console.warn(
      `[quality] ${overruled.length} item results overruled by a gate rule of this dataset: ${overruled.join(", ")}`,
    );
  }
  return merged;
}

/** Whether a result leaves an element that depends on it without what it needs. */
const lacking = (r: Draft | undefined): boolean =>
  r !== undefined && !(r.state === "measured" && r.value === "present");

/**
 * The elements a `not_computable` row waits on: its declared prerequisites that are not measured
 * present (all of them when none is known to be lacking), so the row can name them and link to
 * them. A row that already names its blockers keeps them.
 */
function withBlockers<T extends Draft>(results: readonly T[]): T[] {
  const lookup = new Map<string, Draft>(results.map((r) => [r.element.id, r]));
  return results.map((r) => {
    if (r.state !== "not_computable" || r.blockedBy.length > 0) return r;
    const pre = r.element.prerequisites.filter((id) => lookup.has(id));
    const blocking = pre.filter((id) => lacking(lookup.get(id)));
    return { ...r, blockedBy: blocking.length > 0 ? blocking : pre };
  });
}

// ── Fixes ───────────────────────────────────────────────────────────────

/** The applicable units a measured row leaves to fix, or null when it counts none. */
function missingOf(d: Draft): number | null {
  if (d.coverage === null) return null;
  if (d.counts !== null) return d.counts.absent + d.counts.placeholder;
  return d.value === "present" ? d.coverage.of - d.coverage.with : d.coverage.of;
}

/** The element's own fix, for a row with something left to fix. */
function ownFix(d: Draft, mirror: boolean): Fix | null {
  const { fix: key, fixability } = d.element;
  if (fixability === "intrinsic") return null;
  const missing = d.state === "measured" ? missingOf(d) : null;
  const applies =
    d.state === "not_computable" || (d.state === "measured" && missing !== null && missing > 0);
  if (!applies) return null;
  const sentence =
    key === null ? null : fillFrom(key, { count: missing === null ? null : String(missing) });
  // An upstream element is always fixed at the source; on a mirror, so is an author's.
  if (fixability === "upstream" || (mirror && fixability === "author")) {
    return {
      sentence:
        sentence === null
          ? qualityCopy("fix.mirror")
          : qualityCopy("fix.mirror_with", { fix: sentence }),
      href: null,
      upstream: true,
    };
  }
  if (key === null || sentence === null) return null;
  const hrefKey = `${key}.href`;
  return { sentence, href: COPY_KEYS.has(hrefKey) ? qualityCopy(hrefKey) : null, upstream: false };
}

/**
 * A row's fix: its own, or for a `not_computable` row the fix of the first element it waits on
 * that has one (completing that element is the first step).
 */
function fixOf(d: Draft, lookup: ReadonlyMap<string, Draft>, mirror: boolean): Fix | null {
  // An intrinsic element is never anyone's to fix, whatever it waits on.
  if (d.gate || d.element.fixability === "intrinsic") return null;
  if (d.state === "not_computable") {
    for (const id of d.blockedBy) {
      const blocker = lookup.get(id);
      const fix = blocker && !blocker.gate ? ownFix(blocker, mirror) : null;
      if (fix !== null) return fix;
    }
  }
  return ownFix(d, mirror);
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

/** A record a guard refused: its word and the site's sentence. */
interface Refusal {
  readonly word: string;
  readonly sentence: string;
}

/**
 * One banner for a panel with no measured element, and each element's sentence. A refusal passed
 * here is the banner whatever the rows' states: a gate rule that decides every row (no recognized
 * modality) does not hide that a record exists and cannot be shown; the rows then say their own.
 * The caller passes none for a dataset that is not public, whose banner stays the not-public one.
 */
function finish(
  inventory: Inventory,
  axis: "signal" | "metadata" | "annotation",
  drafts: readonly Draft[],
  refusal: Refusal | null = null,
  mirror = false,
  lookup: ReadonlyMap<string, Draft> = new Map(),
): { elements: ElementResult[]; banner: PanelBanner | null } {
  let banner: PanelBanner | null = null;
  if (refusal !== null) {
    banner = { state: "failed", reason: refusal.word, sentence: refusal.sentence };
  } else if (drafts.length > 0 && !drafts.some((d) => d.state === "measured")) {
    const counts = new Map<QualityState, number>();
    for (const d of drafts) counts.set(d.state, (counts.get(d.state) ?? 0) + 1);
    const state = [...counts.keys()].sort(
      (a, b) =>
        (counts.get(b) ?? 0) - (counts.get(a) ?? 0) ||
        BANNER_PRECEDENCE.indexOf(a) - BANNER_PRECEDENCE.indexOf(b),
    )[0];
    const first = drafts.find((d) => d.state === state) as Draft;
    const sentence =
      fillFrom(`banner.${axis}.${state}`, pool(inventory, first)) ??
      stateSentence(inventory, first);
    banner = { state, reason: first.reason, sentence };
  }
  const elements = drafts.map((d) => ({
    ...d,
    sentence:
      d.state === "measured" ||
      (banner !== null && d.state === banner.state && d.reason === banner.reason)
        ? null
        : stateSentence(inventory, d),
    fix: axis === "signal" ? null : fixOf(d, lookup, mirror),
  }));
  return { elements, banner };
}

// ── Preconditions ───────────────────────────────────────────────────────

/** A document the page may show records of: one that says it is not an anonymous deposit. */
const shows = (document: unknown): boolean => isObject(document) && document.anonymous === false;

function precondition(
  element: InventoryElement,
  input: QualityInput,
  inventory: Inventory,
): { result: ElementResult; conformance: ConformanceDetail | null } {
  const plain = (result: ElementResult) => ({ result, conformance: null });
  const line = (
    state: QualityState,
    sentence: string,
    value: ItemValue | null = null,
    reason: string | null = null,
  ): ElementResult => ({
    ...draft(element, state, { value, reason }),
    sentence,
    fix: null,
  });
  // A dataset that is not public shows nothing of its catalog row or its records: each line says
  // what a gated row says, never stored bytes, a refusal, or the validator's verdict and counts.
  if (input.notPublic) {
    const d = draft(element, "withheld", { reason: "not_public", gate: true });
    return plain({ ...d, sentence: stateSentence(inventory, d), fix: null });
  }
  if (element.id === "precondition.integrity") {
    const i = input.integrity;
    if (i === null) {
      return plain(
        line(
          "unknown",
          qualityCopy("state.unknown", { reason: qualityCopy("reason.catalog_unavailable") }),
          null,
          "catalog_unavailable",
        ),
      );
    }
    if (i.dataComplete === 1) {
      return plain(line("measured", qualityCopy("precondition.integrity.complete"), "present"));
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
      return plain({ ...draft(element, "measured", { value: "absent" }), sentence, fix: null });
    }
    return plain(line("not_processed", qualityCopy("precondition.integrity.not_audited")));
  }
  if (element.id === "precondition.conformance") {
    const read = shows(input.document)
      ? readConformance(input.document)
      : ({ kind: "none" } as const);
    if (read.kind === "none") {
      return plain(line("not_processed", qualityCopy("precondition.conformance.not_stored")));
    }
    if (read.kind === "refused") return plain(line("failed", read.sentence, null, read.word));
    const c = read.conformance;
    const { validator } = c.provenance;
    // The validator's own verdict: passing is the value present, failing absent, each with the
    // stored counts by severity (a count of the recorded issues, never a score).
    const d = draft(element, "measured", { value: c.passed ? "present" : "absent" });
    const sentence = c.passed
      ? qualityCopy("precondition.conformance.passed", {
          version: validator.version,
          warnings: c.counts.warning,
        })
      : qualityCopy("precondition.conformance.failed", {
          version: validator.version,
          errors: c.counts.error,
          warnings: c.counts.warning,
        });
    const fixKey = element.fix;
    const fixSentence = c.passed || fixKey === null ? null : fillFrom(fixKey, {});
    const upstream =
      element.fixability === "upstream" || (input.mirror && element.fixability === "author");
    const hrefKey = `${fixKey}.href`;
    const fix: Fix | null =
      fixSentence === null || element.fixability === "intrinsic"
        ? null
        : upstream
          ? { sentence: qualityCopy("fix.mirror_with", { fix: fixSentence }), href: null, upstream }
          : {
              sentence: fixSentence,
              href: COPY_KEYS.has(hrefKey) ? qualityCopy(hrefKey) : null,
              upstream,
            };
    return {
      result: { ...d, sentence, fix },
      conformance: {
        issues: c.issues,
        truncated: c.issues_truncated,
        provenance: c.provenance,
        stale: staleNote(c.provenance.dataset_version, input.currentVersion),
        validatorStale: checkerStale(
          validator.name,
          validator.version,
          inventory.producers[validator.name]?.current_version ?? null,
        ),
      },
    };
  }
  return plain(line("not_processed", qualityCopy("state.not_processed")));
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

  const pre = drawn("precondition").map((e) => precondition(e, input, inventory));
  const preconditions = pre.map((p) => p.result);
  const conformance = pre.find((p) => p.conformance !== null)?.conformance ?? null;

  // The metadata record, read only from a document the page may show (the gate withholds the rest).
  const record = shows(input.document)
    ? readMetadataQuality(input.document)
    : ({ kind: "none" } as const);
  const checklist = (axis: "metadata" | "annotation") =>
    drawn(axis).map(
      (e) =>
        gate(e, datatypes, input) ??
        (axis === "metadata" && record.kind === "refused"
          ? draft(e, "failed", { reason: record.word })
          : draft(e, "not_processed")),
    );
  // A dataset that is not public says only that: a refusal would disclose that a record exists
  // and is defective, so it is dropped and the not-public banner stands on both panels.
  const refusalOf = <R extends { readonly kind: string }>(
    read: R,
  ): Extract<R, { kind: "refused" }> | null =>
    read.kind === "refused" && !input.notPublic ? (read as Extract<R, { kind: "refused" }>) : null;
  const metaDrafts = checklist("metadata");
  const annoDrafts = checklist("annotation");
  const merged = withBlockers(
    mergeItemResults(
      [...metaDrafts, ...annoDrafts],
      [...(record.kind === "shown" ? record.items : []), ...(input.items ?? [])],
      datatypes,
    ),
  );
  const lookup = new Map<string, ElementResult>(merged.map((e) => [e.element.id, e]));
  const panel = (axis: "metadata" | "annotation"): Panel => {
    const own = merged.filter((e) => e.element.axis === axis);
    // A record of a dataset that is not public gives the panel no provenance and no stale note.
    const mine = axis === "metadata" && !input.notPublic ? record : ({ kind: "none" } as const);
    const { elements, banner } = finish(
      inventory,
      axis,
      own,
      refusalOf(mine),
      input.mirror,
      lookup,
    );
    const provenance = mine.kind === "shown" ? mine.provenance : null;
    return {
      axis,
      elements,
      banner,
      stale:
        provenance === null ? null : staleNote(provenance.dataset_version, input.currentVersion),
      checkerStale:
        provenance === null
          ? null
          : checkerStale(
              provenance.checker.name,
              provenance.checker.version,
              inventory.producers[provenance.checker.name]?.current_version ?? null,
            ),
      tally: banner === null ? tally(elements) : [],
      provenance,
      refused: refusalOf(mine)?.sentence ?? null,
    };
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

  // A summary of a dataset that is not public is not read: no recipe card, count or provenance.
  const summary = input.notPublic
    ? ({ kind: "none" } as const)
    : readQualitySummary(input.document, input.datasetId);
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
    const { elements, banner } = finish(inventory, "signal", drafts, refusalOf(summary));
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
    conformance,
    signal,
    metadata: panel("metadata"),
    annotation: panel("annotation"),
  };
}
