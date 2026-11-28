/**
 * Headline numbers (`.rules/ui-data-display.md` rule 4): a stored value scaled by the element's
 * `display_scale`, rounded to its `display_precision`, and kept on one line with its unit by a
 * no-break space. Tables, tips and aria labels keep the stored text (`numberText`).
 */

import type { Coverage } from "../axes";
import { qualityCopy } from "../copy";
import type { InventoryElement } from "../inventory";

const NBSP = " ";

/** A stored value as the element displays it: scaled and rounded, without its unit. */
export function displayNumber(element: InventoryElement, value: number): string {
  const scaled = value * (element.display_scale ?? 1);
  const text = scaled.toFixed(element.display_precision ?? 0);
  // Never print a negative zero; a negative value takes the minus sign (U+2212), never a hyphen,
  // so it reads apart from the en dash of a range.
  if (/^-0(\.0*)?$/.test(text)) return text.slice(1);
  return text.startsWith("-") ? `\u2212${text.slice(1)}` : text;
}

/** A stored value with its unit, on one line. */
export function displayValue(element: InventoryElement, value: number): string {
  const n = displayNumber(element, value);
  return element.unit === null ? n : `${n}${NBSP}${element.unit}`;
}

/** The scaled value, for placing on a 0 to 100 scale. */
export const scaled = (element: InventoryElement, value: number): number =>
  value * (element.display_scale ?? 1);

/** "3 of 6 recordings", or null for a dataset-level element. */
export function coverageText(element: InventoryElement, coverage: Coverage | null): string | null {
  if (coverage === null || element.count_unit === "dataset") return null;
  return qualityCopy(`coverage.${element.count_unit}`, {
    count: coverage.with,
    total: coverage.of,
  });
}
