/**
 * The Data quality tab's own words (website#625): the short phrases its aria labels and number
 * notes are built from, the terms of a record's provenance in "How this was computed", and the
 * sentences of the page's own refusals (website#626), which nemar-cli's quality copy (`copy.ts`, `shared/contract/quality/
 * copy.json`) has no key for. Declared once here so no renderer holds a phrase; each takes its
 * stored values as `{name}` placeholders, filled by the same rules as `qualityCopy` (an unknown key,
 * a missing value or an unused one throws). A phrase nemar-cli's copy gains moves there.
 */

const SITE_COPY: Readonly<Record<string, string>> = Object.freeze({
  "aria.failed": "{count} failed",
  "aria.skipped": "{count} skipped",
  "aria.median": "median {value} {unit}",
  "aria.observed_range": "observed range {min}–{max} {unit}",
  "aria.values": "{count} values",
  "aria.histogram": "histogram of {count} values",
  "aria.no_value": "{name}: no value.",
  "aria.no_values": "{name}: no values.",
  "aria.no_counts": "Coverage: no counts.",
  "note.not_listed": "+{count} not listed",
  "note.missing": "{count} missing",
  "note.above": "{count} above {edge}",
  "note.of_total": "of {total}",
  "conformance.issue_codes": "Issue codes ({count})",
  "conformance.error": "error",
  "conformance.warning": "warning",
  "provenance.checker": "Checker",
  "provenance.item_set": "Item set",
  "provenance.dataset_version": "Dataset version",
  "provenance.source_commit": "Source commit",
  "provenance.validator": "Validator",
  "provenance.bids_schema": "BIDS schema",
  "provenance.computed": "Computed",
  "refusal.metadata_quality_invalid":
    "NEMAR recorded this for the dataset, and this page cannot show it: the metadata completeness record does not have the form neuroschema gives it, so its rows cannot be read with confidence.",
  "refusal.item_rule_broken":
    "NEMAR recorded this for the dataset, and this page cannot show it: a row of the metadata completeness record does not agree with its own counts.",
  "refusal.conformance_invalid":
    "NEMAR recorded this for the dataset, and this page cannot show it: the BIDS validation summary does not have the form neuroschema gives it.",
  "refusal.conformance_rule_broken":
    "NEMAR recorded this for the dataset, and this page cannot show it: the issues the BIDS validation summary lists do not add up to its counts.",
});

const PLACEHOLDER = /\{([^{}]*)\}/g;

/** Every key of the tab's own phrases. */
export const SITE_COPY_KEYS: ReadonlySet<string> = new Set(Object.keys(SITE_COPY));

/** A phrase of the tab with its placeholders filled literally; throws on what it cannot fill. */
export function siteCopy(
  key: string,
  params: Readonly<Record<string, string | number>> = {},
): string {
  if (!Object.hasOwn(SITE_COPY, key)) throw new Error(`site copy: no key ${key}`);
  const used = new Set<string>();
  const filled = SITE_COPY[key].replace(PLACEHOLDER, (_, name: string) => {
    if (!Object.hasOwn(params, name)) throw new Error(`site copy ${key}: no value for {${name}}`);
    used.add(name);
    return String(params[name]);
  });
  for (const name of Object.keys(params)) {
    if (!used.has(name)) throw new Error(`site copy ${key}: {${name}} is not in the phrase`);
  }
  return filled;
}
