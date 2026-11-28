/**
 * How each quality state and item value looks (`.rules/ui-data-display.md` rule 9; nemar-cli ADR
 * 0146 decision 4): a glyph and a CSS class per state, so gray is never the only cue. The words are
 * the contract's (`state_word.<state>` and `value.<value>` in `copy.json`, read through
 * `qualityCopy`); test/quality-copy.test.ts holds the contract's state words to these keys.
 */

export const QUALITY_STATES = [
  "measured",
  "not_applicable",
  "not_supported",
  "not_processed",
  "not_computable",
  "failed",
  "unknown",
  "withheld",
] as const;
/** neuroschema 0.7.0 `qualityState`. */
export type QualityState = (typeof QUALITY_STATES)[number];

export const ITEM_VALUES = ["present", "placeholder", "absent"] as const;
export type ItemValue = (typeof ITEM_VALUES)[number];

export interface Look {
  readonly glyph: string;
  readonly cls: string;
}

export const STATE_LOOK: Readonly<Record<QualityState, Look>> = {
  measured: { glyph: "", cls: "dq-s--measured" },
  not_applicable: { glyph: "–", cls: "dq-s--not_applicable" },
  not_supported: { glyph: "⊘", cls: "dq-s--not_supported" },
  not_processed: { glyph: "○", cls: "dq-s--not_processed" },
  not_computable: { glyph: "◇", cls: "dq-s--not_computable" },
  failed: { glyph: "!", cls: "dq-s--failed" },
  unknown: { glyph: "?", cls: "dq-s--unknown" },
  withheld: { glyph: "▣", cls: "dq-s--withheld" },
};

export const VALUE_LOOK: Readonly<Record<ItemValue, Look>> = {
  present: { glyph: "✓", cls: "dq-v--present" },
  placeholder: { glyph: "≈", cls: "dq-v--placeholder" },
  absent: { glyph: "✗", cls: "dq-v--absent" },
};

/** The stale qualifier's glyph (derived on read, never a stored state). */
export const STALE_GLYPH = "↻";

/**
 * Which state a panel's one banner names when its states tie: the most consequential first. A panel
 * with a measured element has no banner, so `measured` is not listed.
 */
export const BANNER_PRECEDENCE: readonly QualityState[] = [
  "failed",
  "withheld",
  "not_supported",
  "not_processed",
  "unknown",
  "not_computable",
  "not_applicable",
];
