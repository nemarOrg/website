/**
 * The quality sentences (nemar-cli ADR 0146; website#625): every state word, banner, reason,
 * qualifier, coverage phrase and tip line the Data quality tab prints comes from nemar-cli's
 * `shared/contract/quality/copy.json`, copied by digest into `vocabulary/` and read here, so the
 * contract's words win (`.rules/ui-data-display.md` rule 9) and no call site spells a sentence.
 * Server only, like `inventory.ts`.
 *
 * The site keeps its own sentences only for its own checks (the summary refusals,
 * `SUMMARY_SENTENCES` in `quality-views/dataset-summary.ts`).
 */

import { QUALITY_STATES } from "./states";
import copyDocument from "./vocabulary/copy.json";

const COPY: Readonly<Record<string, string>> = Object.freeze({
  ...(copyDocument as { copy: Record<string, string> }).copy,
});

/** Every key of the copied sentences. */
export const COPY_KEYS: ReadonlySet<string> = new Set(Object.keys(COPY));

const PLACEHOLDER = /\{([^{}]*)\}/g;

/**
 * The sentence of `key` with its `{name}` placeholders filled literally (no markup: the element tree
 * escapes it). Throws on an unknown key, a placeholder without a param, or a param the sentence does
 * not use, so a renamed key or placeholder fails a test instead of printing a brace.
 */
export function qualityCopy(
  key: string,
  params: Readonly<Record<string, string | number>> = {},
): string {
  if (!Object.hasOwn(COPY, key)) throw new Error(`quality copy: no key ${key}`);
  const sentence = COPY[key];
  const used = new Set<string>();
  const filled = sentence.replace(PLACEHOLDER, (_, name: string) => {
    if (!Object.hasOwn(params, name))
      throw new Error(`quality copy ${key}: no value for {${name}}`);
    used.add(name);
    return String(params[name]);
  });
  for (const name of Object.keys(params)) {
    if (!used.has(name)) throw new Error(`quality copy ${key}: {${name}} is not in the sentence`);
  }
  return filled;
}

/** The placeholders a sentence takes, in order. */
export function placeholdersOf(key: string): string[] {
  if (!Object.hasOwn(COPY, key)) throw new Error(`quality copy: no key ${key}`);
  return [...COPY[key].matchAll(PLACEHOLDER)].map((m) => m[1]);
}

const STATES = QUALITY_STATES;
const BANNER_STATES = STATES.filter((s) => s !== "measured");

/**
 * Every key the site reads by a literal or a literal pattern (reason keys are read through the
 * inventory's reasons and are checked there). test/quality-copy.test.ts holds each to `copy.json`.
 */
export const COPY_KEYS_USED: readonly string[] = [
  ...["signal", "metadata", "annotation"].map((axis) => `axis.${axis}`),
  ...["signal", "metadata", "annotation"].flatMap((axis) =>
    BANNER_STATES.map((state) => `banner.${axis}.${state}`),
  ),
  "coverage.recordings",
  "coverage.participants",
  "coverage.summary_caption",
  ...["eeg", "meg", "ieeg", "emg", "nirs", "motion"].map((d) => `datatype.${d}`),
  "fix.docs_link",
  "fix.mirror",
  "fix.mirror_with",
  "footer.how_computed",
  "heading.version",
  "info.direction.higher_better",
  "info.direction.lower_better",
  "info.direction.none",
  "info.exported",
  "legend.title",
  "qualifier.not_supported_part",
  "qualifier.not_supported_any",
  "qualifier.stale_checker",
  "qualifier.stale_dataset",
  "qualifier.stale_unrecorded",
  "precondition.conformance.failed",
  "precondition.conformance.not_stored",
  "precondition.conformance.passed",
  "precondition.integrity.complete",
  "precondition.integrity.present",
  "precondition.integrity.present_bytes",
  "precondition.integrity.not_audited",
  ...STATES.map((state) => `state.${state}`),
  ...STATES.map((state) => `state_word.${state}`),
  "tally.part",
  "value.present",
  "value.placeholder",
  "value.absent",
];
