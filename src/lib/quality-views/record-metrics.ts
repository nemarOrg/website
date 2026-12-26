/**
 * The measurements of one recording's quality record as a table, for the admin run drill-down
 * (`admin-drill.ts`): every metric the record holds, whatever the recipe, in the record's order.
 *
 * - A value is the stored number's text (`numberText`), never rounded; a null one is "not
 *   measured", never 0. A `count` is printed with no unit word, a `fraction` with its range.
 * - Names, units and descriptions are the record's own text: the tree escapes them, and
 *   `displaySafeLine` writes out the characters that hide or reorder text.
 * - Channels the recipe did not fully assess are said in words above the table
 *   (`channelsNotAssessed`). In `nemar-floor` a null number of good channels means the bad-channel
 *   check did not run, and `nNotAssessedChannels` then counts the channels that passed the flat
 *   check: the rest of the signal channels were rejected as flat. With a number of good channels, it
 *   counts channels the check could not judge, and they lower the share of good channels
 *   (nemar-process `pipeline.py` `judged_by`, `qc.py` `channel_counts`).
 */

import { displaySafeLine } from "../mail-display";
import { PIPELINE_QUALITY_LABELS as L } from "../pipeline-quality-labels";
import { metricDisplayName } from "./metric-names";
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

const isCount = (v: unknown): v is number => Number.isSafeInteger(v) && (v as number) >= 0;

/** Whether `nemar-floor` itself recorded the metric (`nemar-ica` records the same names). */
const isFloors = (metrics: Metrics, name: string): boolean =>
  Object.hasOwn(metrics, name) &&
  (metrics[name].recipe as { name?: unknown } | undefined)?.name === "nemar-floor";

/** What became of the signal channels when the floor's bad-channel check did not run, or null when
 *  the record's two counts do not say. */
function withoutBadChannelCheck(metrics: Metrics): string | null {
  const signal = storedValue(metrics, "nSignalChannels");
  const left = storedValue(metrics, "nNotAssessedChannels");
  const counted = ["nSignalChannels", "nNotAssessedChannels"].every((n) => isFloors(metrics, n));
  if (!counted || !isCount(signal) || !isCount(left) || signal < left) return null;
  // No channel was flat: a short recording or too few channels also keep the check from running.
  if (signal === left) return `None of the ${signal} signal channels was judged good or bad.`;
  const flat = `${signal - left} of ${signal} signal channels ${signal - left === 1 ? "was" : "were"} rejected as flat`;
  if (left === 0) return `${flat}.`;
  return `${flat}; the remaining ${left} ${left === 1 ? "was" : "were"} not judged.`;
}

/** The sentence for a recording whose channels were not all assessed, or null. */
export function channelsNotAssessed(metrics: Metrics): string | null {
  const signal = storedValue(metrics, "nSignalChannels");
  // With no signal channel there was nothing to assess, and a null share is not a gap.
  if (signal === 0) return null;
  const good = storedValue(metrics, "nGoodChannels");
  const share = storedValue(metrics, "percentGoodChannels");
  if (good === null && isFloors(metrics, "nGoodChannels")) {
    const rest = withoutBadChannelCheck(metrics);
    return rest === null ? L.badChannelsNotRun : `${L.badChannelsNotRun} ${rest}`;
  }
  if (good === null || share === null) return L.goodChannelsUnknown;
  const left = storedValue(metrics, "nNotAssessedChannels");
  if (typeof good !== "number" || typeof left !== "number" || left <= 0) return null;
  const channels =
    typeof signal === "number"
      ? `${numberText(left)} of ${numberText(signal)} signal channels`
      : `${numberText(left)} signal ${left === 1 ? "channel" : "channels"}`;
  const [was, count] = left === 1 ? ["was", "it counts"] : ["were", "they count"];
  return `The channels were not fully assessed: ${channels} ${was} not judged, and ${count} against the share of good channels.`;
}

/** A metric's row: its display name, value, range and description. A metric with a display name
 *  has its recorded name after the description, the bridge to the downloaded data. */
function rowOf(name: string, metric: Metrics[string]): string[] {
  const display = metricDisplayName(name);
  const recorded = displaySafeLine(name);
  const description = displaySafeLine(metric.description as string);
  return [
    display ?? recorded,
    valueText(metric),
    rangeText(metric),
    display === null ? description : `${description} ${L.recordedAs} ${recorded}.`,
  ];
}

/** A text table whose rows are headed by their first cell. Here and not in `textTable`, which every
 *  quality panel loads within its first screen's byte budget (website ADR 0035 decision 1). */
function withRowHeaders(table: Element): Element {
  const headed = (row: Element): Element => {
    const [first, ...cells] = row.children as Element[];
    return h("tr", row.attrs, h("th", { scope: "row" }, ...first.children), ...cells);
  };
  return h(
    "table",
    table.attrs,
    ...(table.children as Element[]).map((part) =>
      part.tag === "tbody" ? h("tbody", {}, ...(part.children as Element[]).map(headed)) : part,
    ),
  );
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
      {
        class: "qv-data qd-metrics",
        // A narrow page scrolls the table inside itself: reached and named for the keyboard.
        role: "region",
        "aria-label": L.metricsRegion,
        tabindex: 0,
      },
      withRowHeaders(
        textTable(
          L.metricsCaption,
          [L.metricName, L.metricValue, L.metricRange, L.metricDescription],
          entries.map(([name, metric]) => rowOf(name, metric)),
        ),
      ),
    ),
  );
}
