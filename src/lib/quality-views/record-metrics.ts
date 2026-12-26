/**
 * The measurements of one recording's quality record as a table, for the admin run drill-down
 * (`admin-drill.ts`): every metric the record holds, whatever the recipe, in the record's order.
 *
 * - A value is the stored number's text (`numberText`), never rounded; a null one is "not
 *   measured", never 0. A `count` is printed with no unit word, a `fraction` with its range.
 * - Names, units and descriptions are the record's own text: the tree escapes them, and
 *   `displaySafeLine` writes out the characters that hide or reorder text.
 * - A null share or count of good channels, in a recording that is not known to have no signal
 *   channel, is said in words above the table (`channelsNotAssessed`): the floor gives neither when
 *   it could not judge every channel.
 */

import { displaySafeLine } from "../mail-display";
import { PIPELINE_QUALITY_LABELS as L } from "../pipeline-quality-labels";
import { numberText } from "./read";
import type { QualityRecord } from "./record";
import { textTable } from "./render/figure";
import { type Element, h } from "./tree";

type Metrics = QualityRecord["metrics"];

/** A metric's value: its number, null when the record says it was not measured, undefined when the
 *  record has no such metric. */
function storedValue(metrics: Metrics, name: string): number | null | undefined {
  return Object.hasOwn(metrics, name) ? (metrics[name].value as number | null) : undefined;
}

/** Units that say nothing beside the number (`.rules/ui-data-display.md`, rule 4). */
const UNSAID_UNITS = new Set(["count", "fraction"]);

function valueText(metric: Metrics[string]): string {
  if (metric.value === null) return L.notMeasured;
  const number = numberText(metric.value as number);
  const unit = metric.unit as string;
  // A no-break space: a value and its unit stay on one line.
  return UNSAID_UNITS.has(unit) ? number : `${number}\u00a0${displaySafeLine(unit)}`;
}

function rangeText(metric: Metrics[string]): string {
  const { min = null, max = null } = (metric.bounds ?? {}) as {
    min?: number | null;
    max?: number | null;
  };
  if (min !== null && max !== null) return `${numberText(min)} to ${numberText(max)}`;
  if (min !== null) return `${numberText(min)} or more`;
  if (max !== null) return `${numberText(max)} or less`;
  return L.noRange;
}

/** The sentence for a recording whose channels were not all assessed, or null. */
export function channelsNotAssessed(metrics: Metrics): string | null {
  const signal = storedValue(metrics, "nSignalChannels");
  const unknown =
    storedValue(metrics, "percentGoodChannels") === null ||
    storedValue(metrics, "nGoodChannels") === null;
  // With no signal channel there was nothing to assess, and a null share is not a gap.
  if (!unknown || signal === 0) return null;
  const left = storedValue(metrics, "nNotAssessedChannels");
  return left && signal
    ? `${L.channelsNotAssessed} ${numberText(left)} of ${numberText(signal)} signal channels could not be judged.`
    : L.channelsNotAssessed;
}

/** The record's measurements, or null when it holds none. */
export function recordMetrics(metrics: Metrics): Element | null {
  const entries = Object.entries(metrics);
  if (entries.length === 0) return null;
  const gap = channelsNotAssessed(metrics);
  return h(
    "section",
    { class: "qd-group", "data-qd-measurements": true },
    h("h3", {}, L.metricsHeading),
    gap !== null && h("p", { "data-qd-not-assessed": true }, gap),
    h(
      "div",
      { class: "qv-data qd-metrics" },
      textTable(
        L.metricsCaption,
        [L.metricName, L.metricValue, L.metricRange, L.metricDescription],
        entries.map(([name, metric]) => [
          displaySafeLine(name),
          valueText(metric),
          rangeText(metric),
          displaySafeLine(metric.description as string),
        ]),
      ),
    ),
  );
}
