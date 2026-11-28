/**
 * The quality inventory (nemar-cli ADR 0146 decision 3; website#625): every quality element any
 * NEMAR surface can show, declared before any dataset is measured. nemar-cli authors it in
 * `shared/contract/quality/inventory.json`; this site copies it by digest into `vocabulary/`
 * (`scripts/copy-quality-views-vocabulary.mjs`, test/quality-contract-drift.test.ts) and reads it
 * here, on the server only: no client chunk imports this module (the build gate greps for it).
 *
 * `readInventory` is a hand guard, not a JSON Schema engine: it checks every member the page reads,
 * with its type and its closed vocabulary, and the cross-member rules the page relies on. A copy
 * that fails it fails the module load, so a bad copy fails the build rather than drawing a wrong page.
 */

import copyDocument from "./vocabulary/copy.json";
import inventoryDocument from "./vocabulary/inventory.json";

export const AXES = ["signal", "metadata", "annotation", "precondition"] as const;
export type Axis = (typeof AXES)[number];
export const LEVELS = ["dataset", "recording", "channel", "component", "event"] as const;
export type Level = (typeof LEVELS)[number];
export const EVIDENCE = ["file_fact", "validator", "pipeline", "model_judged", "curated"] as const;
export type Evidence = (typeof EVIDENCE)[number];
export const FIXABILITY = ["author", "curator", "upstream", "intrinsic"] as const;
export type Fixability = (typeof FIXABILITY)[number];
export const DIRECTIONS = ["higher_better", "lower_better", "none"] as const;
export type Direction = (typeof DIRECTIONS)[number];
export const COUNT_UNITS = ["recordings", "participants", "dataset"] as const;
export type CountUnit = (typeof COUNT_UNITS)[number];
/** The BIDS datatypes the inventory speaks of, in its order. */
export const DATATYPES = ["eeg", "meg", "ieeg", "emg", "nirs", "motion"] as const;
export type Datatype = (typeof DATATYPES)[number];

export interface InventoryElement {
  readonly id: string;
  readonly axis: Axis;
  readonly level: Level;
  readonly applies_to: readonly Datatype[];
  readonly not_applicable_reason: string | null;
  readonly supported_for: readonly Datatype[];
  readonly evidence: Evidence;
  readonly fixability: Fixability;
  readonly direction: Direction;
  readonly display_name: string;
  readonly short_name: string | null;
  readonly unit: string | null;
  readonly display_precision: number | null;
  readonly display_scale: number | null;
  readonly count_unit: CountUnit;
  readonly definition: string;
  readonly exported_variable: string | null;
  /** Checker or recipe ids whose record holds the element. */
  readonly producers: readonly string[];
  /** A copy key, or null. */
  readonly fix: string | null;
  /** Element ids. */
  readonly prerequisites: readonly string[];
  readonly profiles: readonly string[];
}

export interface InventoryReason {
  readonly word: string;
  readonly states: readonly string[];
  /** A copy key. */
  readonly copy: string;
}

export interface Producer {
  readonly kind: string;
  readonly current_version: string | null;
}

export interface Inventory {
  readonly item_set_version: string;
  readonly neuroschema_version: string;
  readonly producers: Readonly<Record<string, Producer>>;
  readonly reasons: readonly InventoryReason[];
  readonly elements: readonly InventoryElement[];
}

/** A copy the page cannot read, with the JSON path of the first problem. */
export class InventoryInvalid extends Error {
  readonly path: string;
  constructor(path: string, problem: string) {
    super(`quality inventory ${path}: ${problem}`);
    this.name = "InventoryInvalid";
    this.path = path;
  }
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

function str(value: unknown, path: string): string {
  if (typeof value !== "string" || value.length === 0)
    throw new InventoryInvalid(path, "not a string");
  return value;
}
function strOrNull(value: unknown, path: string): string | null {
  return value === null ? null : str(value, path);
}
function numOrNull(value: unknown, path: string, integer: boolean): number | null {
  if (value === null) return null;
  if (
    typeof value !== "number" ||
    !Number.isFinite(value) ||
    (integer && !Number.isInteger(value))
  ) {
    throw new InventoryInvalid(path, integer ? "not an integer" : "not a number");
  }
  return value;
}
function oneOf<T extends string>(words: readonly T[], value: unknown, path: string): T {
  if (typeof value !== "string" || !(words as readonly string[]).includes(value)) {
    throw new InventoryInvalid(path, `not one of ${words.join(", ")}`);
  }
  return value as T;
}
function strings(value: unknown, path: string): string[] {
  if (!Array.isArray(value)) throw new InventoryInvalid(path, "not an array");
  return value.map((item, i) => str(item, `${path}[${i}]`));
}

function readElement(raw: unknown, path: string): InventoryElement {
  if (!isObject(raw)) throw new InventoryInvalid(path, "not an object");
  const axis = oneOf(AXES, raw.axis, `${path}.axis`);
  const applies = strings(raw.applies_to, `${path}.applies_to`).map((d, i) =>
    oneOf(DATATYPES, d, `${path}.applies_to[${i}]`),
  );
  return {
    id: str(raw.id, `${path}.id`),
    axis,
    level: oneOf(LEVELS, raw.level, `${path}.level`),
    applies_to: applies,
    not_applicable_reason: strOrNull(raw.not_applicable_reason, `${path}.not_applicable_reason`),
    supported_for: strings(raw.supported_for, `${path}.supported_for`).map((d, i) =>
      oneOf(DATATYPES, d, `${path}.supported_for[${i}]`),
    ),
    evidence: oneOf(EVIDENCE, raw.evidence, `${path}.evidence`),
    fixability: oneOf(FIXABILITY, raw.fixability, `${path}.fixability`),
    direction: oneOf(DIRECTIONS, raw.direction, `${path}.direction`),
    display_name: str(raw.display_name, `${path}.display_name`),
    short_name: strOrNull(raw.short_name, `${path}.short_name`),
    unit: strOrNull(raw.unit, `${path}.unit`),
    display_precision: numOrNull(raw.display_precision, `${path}.display_precision`, true),
    display_scale: numOrNull(raw.display_scale, `${path}.display_scale`, false),
    count_unit: oneOf(COUNT_UNITS, raw.count_unit, `${path}.count_unit`),
    definition: str(raw.definition, `${path}.definition`),
    exported_variable: strOrNull(raw.exported_variable, `${path}.exported_variable`),
    producers: strings(raw.producers, `${path}.producers`),
    fix: strOrNull(raw.fix, `${path}.fix`),
    prerequisites: strings(raw.prerequisites, `${path}.prerequisites`),
    profiles: strings(raw.profiles, `${path}.profiles`),
  };
}

/**
 * The inventory, checked: every member the page reads, typed and in its vocabulary; ids unique and
 * prefixed by their axis; prerequisites naming elements; `supported_for` inside `applies_to`; every
 * `fix`, `not_applicable_reason` and reason copy key present in `copyKeys`; every producer declared.
 * Throws `InventoryInvalid` with the JSON path of the first problem.
 */
export function readInventory(json: unknown, copyKeys: ReadonlySet<string>): Inventory {
  if (!isObject(json)) throw new InventoryInvalid("$", "not an object");
  if (json.format !== "nemar.quality-inventory.v1") {
    throw new InventoryInvalid("$.format", "not nemar.quality-inventory.v1");
  }
  const itemSet = str(json.item_set_version, "$.item_set_version");
  const neuroschema = str(json.neuroschema_version, "$.neuroschema_version");
  if (!isObject(json.producers)) throw new InventoryInvalid("$.producers", "not an object");
  const producers: Record<string, Producer> = {};
  for (const [name, raw] of Object.entries(json.producers)) {
    const path = `$.producers.${name}`;
    if (!isObject(raw)) throw new InventoryInvalid(path, "not an object");
    producers[name] = {
      kind: str(raw.kind, `${path}.kind`),
      current_version: strOrNull(raw.current_version, `${path}.current_version`),
    };
  }
  if (!Array.isArray(json.reasons)) throw new InventoryInvalid("$.reasons", "not an array");
  const reasons = json.reasons.map((raw, i): InventoryReason => {
    const path = `$.reasons[${i}]`;
    if (!isObject(raw)) throw new InventoryInvalid(path, "not an object");
    const copy = str(raw.copy, `${path}.copy`);
    if (!copyKeys.has(copy)) throw new InventoryInvalid(`${path}.copy`, `no copy key ${copy}`);
    return {
      word: str(raw.word, `${path}.word`),
      states: strings(raw.states, `${path}.states`),
      copy,
    };
  });
  const reasonWords = new Set(reasons.map((r) => r.word));
  if (!Array.isArray(json.elements) || json.elements.length === 0) {
    throw new InventoryInvalid("$.elements", "not a non-empty array");
  }
  const elements = json.elements.map((raw, i) => readElement(raw, `$.elements[${i}]`));
  const ids = new Set<string>();
  elements.forEach((e, i) => {
    const path = `$.elements[${i}]`;
    if (ids.has(e.id)) throw new InventoryInvalid(`${path}.id`, `repeats ${e.id}`);
    ids.add(e.id);
    if (e.id.split(".")[0] !== e.axis) {
      throw new InventoryInvalid(`${path}.id`, `${e.id} is not prefixed by its axis ${e.axis}`);
    }
    e.supported_for.forEach((d, k) => {
      if (!e.applies_to.includes(d)) {
        throw new InventoryInvalid(`${path}.supported_for[${k}]`, `${d} is outside applies_to`);
      }
    });
    if (e.fix !== null && !copyKeys.has(e.fix)) {
      throw new InventoryInvalid(`${path}.fix`, `no copy key ${e.fix}`);
    }
    if (e.not_applicable_reason !== null && !reasonWords.has(e.not_applicable_reason)) {
      throw new InventoryInvalid(`${path}.not_applicable_reason`, "names no declared reason");
    }
    e.producers.forEach((p, k) => {
      if (!Object.hasOwn(producers, p)) {
        throw new InventoryInvalid(`${path}.producers[${k}]`, `${p} is not declared`);
      }
    });
  });
  elements.forEach((e, i) => {
    e.prerequisites.forEach((p, k) => {
      if (!ids.has(p)) {
        throw new InventoryInvalid(`$.elements[${i}].prerequisites[${k}]`, `${p} names no element`);
      }
    });
  });
  return {
    item_set_version: itemSet,
    neuroschema_version: neuroschema,
    producers,
    reasons,
    elements,
  };
}

/** The copied inventory, read once at module load (a bad copy fails here). */
export const INVENTORY: Inventory = readInventory(
  inventoryDocument,
  new Set(Object.keys((copyDocument as { copy: Record<string, string> }).copy)),
);

/** An element of the inventory by id, or null. */
export function elementById(inventory: Inventory, id: string): InventoryElement | null {
  return inventory.elements.find((e) => e.id === id) ?? null;
}
