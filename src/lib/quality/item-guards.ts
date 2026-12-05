/**
 * Hand-written guards for the quality records a dataset document carries (neuroschema 0.8.0;
 * nemar-cli ADR 0146 decisions 11 and 12; website#626): `extensions.metadataQuality` and
 * `extensions.conformance`, built from `quality-views/guards.ts`'s combinators so they read like the
 * schema keywords they stand for (no JSON Schema engine on the page, website ADR 0035 decision 4).
 *
 * - `metadataQualityValid`: `extensions/metadataQuality.schema.json`, rule for rule, with
 *   `definitions/qualityItemResult.schema.json` (`itemResultValid`) and
 *   `definitions/qualityProvenance.schema.json` (`provenanceValid`); closed where neuroschema closes.
 * - `conformanceValid`: `extensions/conformance.schema.json`.
 * - `itemChecks` and `conformanceChecks`: the rules no schema states (`nemar.quality-item-checks.v1`,
 *   `nemar.quality-conformance-checks.v1`), a replay of nemar-cli's `checkQualityItems` and
 *   `checkConformance` in the same order and words.
 *
 * All four are held to Ajv's verdicts and nemar-cli's findings, captured from nemar-cli by
 * `scripts/capture-metadata-quality-fixtures.mjs`, by test/quality-item-guards.test.ts.
 *
 * `readMetadataQuality` and `readConformance` are what the page calls: nothing when the document
 * carries no record, a refusal with the site's sentence when a record fails a guard or a check, or
 * the checked record. The backend checks each record on write and again on read; the page checks
 * once more, so a number it cannot vouch for is never drawn.
 */

import { type Guard, kit } from "../quality-views/guards";
import { MAX_SAFE } from "../quality-views/read";
import type { ItemValue, QualityState } from "./states";

const { all, any, arr, bool, eq, ifThen, int, isNull, not, obj, oneIn, req, sha256, str } = kit;

const count = int(0, MAX_SAFE);
const countOrNull = any(count, isNull);
const version = str({ pattern: /^[0-9A-Za-z._+-]{1,64}$/ });
const versionOrNull = any(version, isNull);
const failureCode = str({ pattern: /^[a-z][a-z0-9_]{0,63}$/ });

const NOT_MEASURED = [
  "not_applicable",
  "not_supported",
  "not_processed",
  "not_computable",
  "failed",
  "unknown",
  "withheld",
] as const;
const stateIs = (...states: string[]): Guard =>
  obj({ req: ["state"], props: { state: oneIn(...states) } });

/** `definitions/qualityProvenance.schema.json`. */
export const provenanceValid: Guard = obj({
  req: [
    "checker",
    "item_set_version",
    "dataset_version",
    "source_commit",
    "input_sha256",
    "validator",
    "bids_schema_version",
    "computed_at",
  ],
  props: {
    checker: obj({
      req: ["name", "version"],
      props: { name: str({ pattern: /^[a-z][a-z0-9-]{0,63}$/ }), version },
      closed: true,
    }),
    item_set_version: versionOrNull,
    dataset_version: versionOrNull,
    source_commit: any(str({ pattern: /^[0-9a-f]{40}$/ }), isNull),
    input_sha256: sha256,
    validator: any(
      obj({
        req: ["name", "version"],
        props: { name: str({ pattern: /^[a-z@][a-z0-9@/._-]{0,63}$/ }), version },
        closed: true,
      }),
      isNull,
    ),
    bids_schema_version: versionOrNull,
    computed_at: str({
      pattern: /^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}(\.[0-9]{1,9})?Z$/,
    }),
  },
  closed: true,
});

/** `definitions/qualityItemResult.schema.json`: one row, with its cross-member rules. */
export const itemResultValid: Guard = obj({
  req: ["id", "state", "value", "with", "of", "reason"],
  props: {
    id: str({ max: 128, pattern: /^[a-z][a-z0-9]*(\.[A-Za-z][A-Za-z0-9_]{0,63})+$/ }),
    state: oneIn("measured", ...NOT_MEASURED),
    value: oneIn("present", "placeholder", "absent", null),
    with: countOrNull,
    of: countOrNull,
    counts: obj({
      req: ["present", "placeholder", "absent", "unknown"],
      props: { present: count, placeholder: count, absent: count, unknown: count },
      closed: true,
    }),
    reason: any(failureCode, isNull),
  },
  closed: true,
  also: [
    // A value only when measured, and always then.
    ifThen(stateIs("measured"), obj({ props: { value: str() } })),
    ifThen(stateIs(...NOT_MEASURED), obj({ props: { value: isNull } })),
    // A reason for every state that needs one; none for a measured or a not processed row.
    ifThen(
      stateIs("not_applicable", "not_computable", "failed", "unknown", "withheld"),
      obj({ props: { reason: str() } }),
    ),
    ifThen(stateIs("measured", "not_processed"), obj({ props: { reason: isNull } })),
    // Only a measured row counts its classes; a withheld row counts nothing.
    ifThen(stateIs(...NOT_MEASURED), not(req("counts"))),
    ifThen(stateIs("withheld"), obj({ props: { with: isNull, of: isNull } })),
  ],
});

const namespaceAtLevel = obj({
  req: ["level", "provenance", "items"],
  props: {
    level: oneIn("dataset", "record"),
    provenance: all(
      provenanceValid,
      obj({ req: ["item_set_version"], props: { item_set_version: str() } }),
    ),
    items: arr({ max: 256, items: itemResultValid }),
  },
  closed: true,
});

/** `extensions/metadataQuality.schema.json`, at either level. */
export const metadataQualityValid: Guard = namespaceAtLevel;

/** `extensions/conformance.schema.json`. */
export const conformanceValid: Guard = obj({
  req: ["level", "provenance", "passed", "counts", "issues", "issues_truncated"],
  props: {
    level: eq("dataset"),
    provenance: all(
      provenanceValid,
      obj({
        req: ["validator", "bids_schema_version"],
        props: { validator: obj({}), bids_schema_version: str() },
      }),
    ),
    passed: bool,
    counts: obj({
      req: ["error", "warning"],
      props: { error: count, warning: count },
      closed: true,
    }),
    issues: arr({
      max: 512,
      items: obj({
        req: ["code", "sub_code", "severity", "count"],
        props: {
          code: str({ pattern: /^[A-Z][A-Z0-9_]{0,95}$/ }),
          sub_code: any(str({ pattern: /^[A-Za-z][A-Za-z0-9_-]{0,95}$/ }), isNull),
          severity: oneIn("error", "warning"),
          count: int(1, MAX_SAFE),
        },
        closed: true,
      }),
    }),
    issues_truncated: count,
  },
  closed: true,
  also: [
    // `passed` is exactly "no error was counted".
    (value) => {
      const d = value as { passed: boolean; counts: { error: number } };
      return d.passed === (d.counts.error === 0);
    },
  ],
});

// ── The checks no schema states ─────────────────────────────────────────

export interface ItemCounts {
  readonly present: number;
  readonly placeholder: number;
  readonly absent: number;
  readonly unknown: number;
}

/** A row of a checked `metadataQuality` document. */
export interface StoredItem {
  readonly id: string;
  readonly state: QualityState;
  readonly value: ItemValue | null;
  readonly with: number | null;
  readonly of: number | null;
  readonly reason: string | null;
  readonly counts?: ItemCounts;
}

export const ITEM_CHECK_WORDS = [
  "row_repeated",
  "counts_at_record_level",
  "coverage_missing",
  "with_exceeds_of",
  "counts_exceed_of",
] as const;
export type ItemCheckWord = (typeof ITEM_CHECK_WORDS)[number];

export interface CheckFinding<W extends string> {
  readonly word: W;
  /** `items/<index>`, `issues/<index>`, `counts/<severity>` or `issues_truncated`. */
  readonly at: string;
}

/**
 * The findings of a schema-valid namespace's rows at `level` (`nemar.quality-item-checks.v1`): the
 * rows in order, each row's findings in `ITEM_CHECK_WORDS` order; an empty list passes. A row whose
 * id an earlier row has; a record-level row with coverage or counts; a measured dataset-level row
 * with no coverage; `with` above `of`, or one of them null and the other not; counts that sum above
 * `of`, or counts with no `of`.
 */
export function itemChecks(
  items: readonly Pick<StoredItem, "id" | "state" | "with" | "of" | "counts">[],
  level: "dataset" | "record",
): CheckFinding<ItemCheckWord>[] {
  const findings: CheckFinding<ItemCheckWord>[] = [];
  const seen = new Set<string>();
  items.forEach((row, index) => {
    const at = `items/${index}`;
    const w = row.with ?? null;
    const of = row.of ?? null;
    const counts = row.counts ?? null;
    if (seen.has(row.id)) findings.push({ word: "row_repeated", at });
    seen.add(row.id);
    if (level === "record") {
      if (w !== null || of !== null || counts !== null) {
        findings.push({ word: "counts_at_record_level", at });
      }
      return;
    }
    if (row.state === "measured" && w === null && of === null) {
      findings.push({ word: "coverage_missing", at });
    }
    if ((w === null) !== (of === null) || (w !== null && of !== null && w > of)) {
      findings.push({ word: "with_exceeds_of", at });
    }
    if (counts !== null) {
      const sum = Object.values(counts).reduce((a, b) => a + b, 0);
      if (of === null || sum > of) findings.push({ word: "counts_exceed_of", at });
    }
  });
  return findings;
}

export interface ConformanceIssue {
  readonly code: string;
  readonly sub_code: string | null;
  readonly severity: "error" | "warning";
  readonly count: number;
}

export interface StoredProvenance {
  readonly checker: { readonly name: string; readonly version: string };
  readonly item_set_version: string | null;
  readonly dataset_version: string | null;
  readonly source_commit: string | null;
  readonly input_sha256: string;
  readonly validator: { readonly name: string; readonly version: string } | null;
  readonly bids_schema_version: string | null;
  readonly computed_at: string;
}

/** A checked `conformance` document. */
export interface StoredConformance {
  readonly level: "dataset";
  readonly provenance: StoredProvenance & {
    readonly validator: { readonly name: string; readonly version: string };
    readonly bids_schema_version: string;
  };
  readonly passed: boolean;
  readonly counts: { readonly error: number; readonly warning: number };
  readonly issues: readonly ConformanceIssue[];
  readonly issues_truncated: number;
}

export const CONFORMANCE_CHECK_WORDS = [
  "error_issue_when_passed",
  "issue_counts_mismatch",
] as const;
export type ConformanceCheckWord = (typeof CONFORMANCE_CHECK_WORDS)[number];

const SEVERITIES = ["error", "warning"] as const;

/**
 * The findings of a conformance document (`nemar.quality-conformance-checks.v1`): an `error` issue
 * in a document that passed; listed issues of a severity that do not add up to its count while
 * nothing was left out, or exceed it; issues left out with fewer unexplained counts than issues.
 */
export function conformanceChecks(document: {
  readonly passed?: boolean;
  readonly counts?: Readonly<Partial<Record<"error" | "warning", number>>>;
  readonly issues?: readonly { readonly severity: string; readonly count: number }[];
  readonly issues_truncated?: number;
}): CheckFinding<ConformanceCheckWord>[] {
  const findings: CheckFinding<ConformanceCheckWord>[] = [];
  const issues = document.issues ?? [];
  if (document.passed === true) {
    issues.forEach((issue, index) => {
      if (issue.severity === "error") {
        findings.push({ word: "error_issue_when_passed", at: `issues/${index}` });
      }
    });
  }
  const truncated = document.issues_truncated ?? 0;
  const counts = document.counts ?? {};
  let room = 0;
  for (const severity of SEVERITIES) {
    const listed = issues
      .filter((i) => i.severity === severity)
      .reduce((sum, i) => sum + i.count, 0);
    const declared = counts[severity] ?? 0;
    if (listed > declared || (!truncated && listed !== declared)) {
      findings.push({ word: "issue_counts_mismatch", at: `counts/${severity}` });
    }
    room += Math.max(declared - listed, 0);
  }
  if (truncated && room < truncated) {
    findings.push({ word: "issue_counts_mismatch", at: "issues_truncated" });
  }
  return findings;
}

// ── What the page reads ─────────────────────────────────────────────────

export type ItemDocWord =
  | "metadata_quality_invalid"
  | "item_rule_broken"
  | "conformance_invalid"
  | "conformance_rule_broken";

const NOT_SHOWN = "NEMAR recorded this for the dataset, and this page cannot show it:";

/**
 * The sentence of each refusal of these checks. They are the site's own: they describe the page's
 * check, not a state of the data (the states' sentences are nemar-cli's, `copy.ts`).
 */
export const ITEM_SENTENCES: Readonly<Record<ItemDocWord, string>> = {
  metadata_quality_invalid: `${NOT_SHOWN} the metadata completeness record does not have the form neuroschema gives it, so its rows cannot be read with confidence.`,
  item_rule_broken: `${NOT_SHOWN} a row of the metadata completeness record does not agree with its own counts.`,
  conformance_invalid: `${NOT_SHOWN} the BIDS validation summary does not have the form neuroschema gives it.`,
  conformance_rule_broken: `${NOT_SHOWN} the issues the BIDS validation summary lists do not add up to its counts.`,
};

export interface Refused {
  readonly kind: "refused";
  readonly word: ItemDocWord;
  readonly sentence: string;
}

export type ItemDocOutcome =
  | { readonly kind: "none" }
  | Refused
  | {
      readonly kind: "shown";
      readonly items: readonly StoredItem[];
      readonly itemSetVersion: string;
      readonly provenance: StoredProvenance;
    };

export type ConformanceOutcome =
  | { readonly kind: "none" }
  | Refused
  | { readonly kind: "shown"; readonly conformance: StoredConformance };

const NONE = { kind: "none" } as const;
const refuse = (word: ItemDocWord): Refused => ({
  kind: "refused",
  word,
  sentence: ITEM_SENTENCES[word],
});

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** The member `name` of a document's `extensions`, or `undefined` when it carries none. */
function extensionOf(document: unknown, name: string): unknown {
  if (!isObject(document) || !isObject(document.extensions)) return undefined;
  return Object.hasOwn(document.extensions, name) ? document.extensions[name] : undefined;
}

/**
 * The dataset document's metadata completeness record: none, refused with the site's sentence, or
 * its checked rows. The page draws the dataset level only, so a record-level document is refused.
 * Whether the document may be shown at all (an anonymous deposit) is the caller's gate.
 */
export function readMetadataQuality(document: unknown): ItemDocOutcome {
  const record = extensionOf(document, "metadataQuality");
  if (record === undefined) return NONE;
  if (!metadataQualityValid(record)) return refuse("metadata_quality_invalid");
  const checked = record as {
    level: "dataset" | "record";
    provenance: StoredProvenance & { item_set_version: string };
    items: StoredItem[];
  };
  if (checked.level !== "dataset") return refuse("metadata_quality_invalid");
  if (itemChecks(checked.items, checked.level).length > 0) return refuse("item_rule_broken");
  return {
    kind: "shown",
    items: checked.items,
    itemSetVersion: checked.provenance.item_set_version,
    provenance: checked.provenance,
  };
}

/** The dataset document's conformance record: none, refused, or the checked summary. */
export function readConformance(document: unknown): ConformanceOutcome {
  const record = extensionOf(document, "conformance");
  if (record === undefined) return NONE;
  if (!conformanceValid(record)) return refuse("conformance_invalid");
  const conformance = record as StoredConformance;
  if (conformanceChecks(conformance).length > 0) return refuse("conformance_rule_broken");
  return { kind: "shown", conformance };
}
