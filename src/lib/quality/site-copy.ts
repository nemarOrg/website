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
  "archive.coverage": "Checked {counted} of {total} public datasets.",
  "archive.caption":
    "Each bar is the {total} public datasets, by how fully they hold the item. The count beside a bar is the datasets that hold it in every recording.",
  "archive.of_datasets": "{count} of {total} datasets",
  "archive.bar_label": "{name}: of {total} public datasets; {parts}.",
  "archive.list_separator": ", ",
  "archive.no_count": "–",
  "archive.no_counts": "{name}: no counts.",
  "archive.state_label": "{name}: {word}.",
  "archive.empty.no_datasets": "No public dataset is counted yet, so no number is shown.",
  "archive.empty.no_items":
    "The archive counts do not hold these items yet, so no number is shown.",
  "archive.empty.not_checked":
    "None of the {total} public datasets has been checked yet, so no number is shown.",
  "archive.bucket.all": "in every recording",
  "archive.bucket.some": "in some recordings",
  "archive.bucket.none": "absent",
  "archive.bucket.placeholder_only": "declared as n/a only",
  "archive.key.other": "not determined, withheld or failed",
  "archive.table_caption": "Datasets per item and state, of {total} public datasets",
  "archive.column_item": "item",
  "archive.profile_title": "The earlier 13-line profile",
  "archive.profile_note":
    "Counted by an earlier, looser rule over the {total} EEG datasets, where a field counts when any recording has it. Kept for continuity with past reports; the items above are the current measure.",
  "archive.profile_line": "line",
  "archive.profile_true": "holds it",
  "archive.profile_null": "not determined",
  "archive.checker_versions": "Checker versions",
  "archive.item_set_versions": "Item set versions",
  "archive.profile_id": "Earlier profile",
  "archive.version_count": "{version} ({count} datasets)",
  "archive.failed.network":
    "The archive counts could not be loaded just now, so no number is shown. Try again in a minute.",
  "archive.failed.status":
    "The archive counts are not available right now, so no number is shown. Try again in a minute.",
  "archive.failed.shape":
    "The archive counts came in a form this page cannot read, so no number is shown.",
  "archive.title": "Metadata completeness across NEMAR",
  "archive.lede":
    "How many public datasets hold each metadata item NEMAR checks. Counts of datasets, not a score: no dataset is ranked.",
  "archive.link": "Across the archive",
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
