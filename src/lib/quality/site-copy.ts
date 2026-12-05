/**
 * The Data quality tab's own words (website#625): the short phrases its aria labels and number
 * notes are built from, which nemar-cli's quality copy (`copy.ts`, `shared/contract/quality/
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
