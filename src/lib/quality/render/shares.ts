/**
 * The archive page's drawing (website#626; nemar-cli ADR 0146 decision 2): for each metadata
 * element of the inventory, one horizontal bar of the public datasets by the bucket of their
 * record, every bar on the same 0 to 100 % scale (the public datasets), labeled directly with the
 * stored count of datasets that hold the element in every recording. A bar's lengths are counts
 * divided by the public datasets, drawn and never printed: every number on the page is a stored
 * count. No dataset is named and none is ranked.
 *
 * A segment that holds a dataset is drawn at least `MIN_WIDTH` wide, so one dataset among hundreds
 * is still seen; the widths are a drawing only, and the exact counts are in each bar's label and in
 * the data table.
 *
 * Without an answer, and with an answer that has nothing to count yet (no public dataset, none of
 * them checked, or none of these items in it), the same rows are drawn with flat placeholder tracks
 * and no number, under one banner (`.rules/ui-data-display.md` rule 9). A single item with no count
 * (the answer lacks it, or none of its datasets is checked) shows the state's glyph and word in
 * place of a count, the same word in its row and in the table.
 */

import { dataTableToggle } from "../../quality-views/render/figure";
import { type Child, type Element, h } from "../../quality-views/tree";
import { qualityCopy } from "../copy";
import type { Inventory, InventoryElement } from "../inventory";
import type { SharesOutcome } from "../shares-api";
import {
  LEGACY_PROFILE_ID,
  METADATA_ARCHIVE_BUCKETS,
  type MetadataArchiveBucket,
  type MetadataArchiveItem,
  type MetadataShares,
} from "../shares-contract";
import { siteCopy } from "../site-copy";
import { STATE_LOOK } from "../states";
import { type Ids, idMaker } from "./ids";
import { nameWithTip } from "./info-tip";
import { banner, glyph } from "./state-mark";

/** The segments a bar draws, in order, each with the buckets it sums and its look. */
export const SEGMENTS: readonly {
  readonly key: string;
  readonly buckets: readonly MetadataArchiveBucket[];
}[] = [
  { key: "all", buckets: ["all"] },
  { key: "some", buckets: ["some"] },
  { key: "placeholder", buckets: ["placeholder_only"] },
  { key: "none", buckets: ["none"] },
  { key: "not_applicable", buckets: ["not_applicable"] },
  { key: "other", buckets: ["not_supported", "not_computable", "unknown", "withheld", "failed"] },
  { key: "not_processed", buckets: ["not_processed"] },
];

const integer = (value: number): string => String(value);
const sum = (item: MetadataArchiveItem, buckets: readonly MetadataArchiveBucket[]): number =>
  buckets.reduce((total, b) => total + item[b], 0);

/** The word of a bucket: the route's own four, and the contract's state word for a state. */
export function bucketWord(bucket: MetadataArchiveBucket): string {
  return bucket === "all" || bucket === "some" || bucket === "none" || bucket === "placeholder_only"
    ? siteCopy(`archive.bucket.${bucket}`)
    : qualityCopy(`state_word.${bucket}`);
}

const W = 100;
const H = 8;
/** The least width a segment that holds a dataset is drawn at (of `W`): wider than its own stroke. */
export const MIN_WIDTH = 1.5;

/**
 * The drawn widths of a bar's segments, from their counts: each its share of `W`, except that a
 * share above zero and under `MIN_WIDTH` is drawn at `MIN_WIDTH`, taken from the wider segments in
 * proportion, so the widths still add up to the same whole. A count of zero has no width.
 *
 * Precondition: the counts are not negative and add up to `total` (`sharesValid` enforces it for a
 * bar), and then the widths add up to `W`. The function is total all the same: for any input no
 * width is negative and the widths never add up to more than `W`. A count that is not a positive
 * number has no width, counts that add up to more than `total` are drawn in proportion over `W`,
 * and when the thin segments leave the wider ones no room, every segment that holds a dataset is
 * drawn at the least width (or at an equal part of `W`, were there too many for that).
 */
export function segmentWidths(counts: readonly number[], total: number): number[] {
  const shares = counts.map((count) => (total > 0 && count > 0 ? (count / total) * W : 0));
  const sum = shares.reduce((a, b) => a + b, 0);
  if (!Number.isFinite(sum) || sum === 0) return shares.map(() => 0);
  const raw = sum > W ? shares.map((w) => (w * W) / sum) : shares;
  const whole = Math.min(sum, W);
  const least = Math.min(MIN_WIDTH, W / raw.filter((w) => w > 0).length);
  const floored = new Set<number>();
  for (;;) {
    const free = whole - least * floored.size;
    const wide = raw.reduce((a, w, i) => (floored.has(i) ? a : a + w), 0);
    const widths = raw.map((w, i) => (floored.has(i) ? least : wide > 0 ? (w * free) / wide : 0));
    const thin = widths.findIndex((w, i) => !floored.has(i) && raw[i] > 0 && w < least);
    if (thin === -1) return widths;
    floored.add(thin);
  }
}

/**
 * The mark a segment is filled with where its carrier is a pattern (the others are a solid fill or
 * an outline, in quality-archive.css): the pattern's tile and the rectangles drawn in it, in the
 * bar's own units. A tile as wide as the bar has no seam.
 */
type Mark = {
  readonly tile: number;
  readonly rects: readonly (readonly [x: number, y: number, width: number, height: number])[];
};
const MARKS: Readonly<Record<string, Mark>> = {
  // In some recordings: the lower half of the bar.
  some: { tile: W, rects: [[0, H / 2, W, H / 2]] },
  // Declared as n/a only: vertical stripes.
  placeholder: { tile: 1.2, rects: [[0, 0, 0.6, H]] },
  // Not applicable: one line along the middle, the state's dash.
  not_applicable: { tile: W, rects: [[0, H / 2 - 0.6, W, 1.2]] },
  // Not determined, withheld or failed: a checkerboard.
  other: {
    tile: 2.4,
    rects: [
      [0, 0, 1.2, H / 2],
      [1.2, H / 2, 1.2, H / 2],
    ],
  },
};

function pattern(id: string, key: string, mark: Mark): Element {
  return h(
    "pattern",
    { id, width: String(mark.tile), height: String(H), patternUnits: "userSpaceOnUse" },
    ...mark.rects.map(([x, y, width, height]) =>
      h("rect", {
        class: `qa-mark qa-mark--${key}`,
        x: String(x),
        y: String(y),
        width: String(width),
        height: String(height),
      }),
    ),
  );
}

/** The state of an item with no count to show, and its mark: the contract's glyph and word. */
const NO_COUNT_STATE = "not_processed";
const noCountWord = (): string => qualityCopy(`state_word.${NO_COUNT_STATE}`);
function noCountMark(): Element {
  const look = STATE_LOOK[NO_COUNT_STATE];
  return h(
    "span",
    { class: `dq-mark ${look.cls}` },
    glyph(look.glyph),
    h("span", { class: "dq-word" }, noCountWord()),
  );
}

/**
 * One element's bar: its segments side by side on the shared scale; widths are drawn, not printed.
 * Without an item it is the flat placeholder track.
 */
function bar(
  item: MetadataArchiveItem | null,
  total: number,
  label: string,
  hatchId: string,
): Element {
  const marks: Child[] = [];
  const rects: Child[] = [
    h("rect", { class: "qa-track", x: "0", y: "0", width: String(W), height: String(H) }),
  ];
  if (item !== null && total > 0) {
    const widths = segmentWidths(
      SEGMENTS.map((segment) => sum(item, segment.buckets)),
      total,
    );
    let x = 0;
    for (const [i, segment] of SEGMENTS.entries()) {
      const width = widths[i];
      const mark = MARKS[segment.key];
      if (width > 0) {
        if (mark) marks.push(pattern(`${hatchId}-${segment.key}`, segment.key, mark));
        rects.push(
          h("rect", {
            class: `qa-seg qa-seg--${segment.key}`,
            ...(mark ? { fill: `url(#${hatchId}-${segment.key})` } : {}),
            x: x.toFixed(3),
            y: "0",
            width: width.toFixed(3),
            height: String(H),
          }),
        );
      }
      x += width;
    }
  }
  return h(
    "svg",
    {
      class: `qa-bar${item === null ? " qa-bar--placeholder" : ""}`,
      viewBox: `0 0 ${W} ${H}`,
      preserveAspectRatio: "none",
      role: "img",
      "aria-label": label,
    },
    ...(marks.length > 0 ? [h("defs", {}, ...marks)] : []),
    ...rects,
  );
}

/** A bar's text alternative: every bucket that holds a dataset, by its stored count. */
function barLabel(element: InventoryElement, item: MetadataArchiveItem, total: number): string {
  const parts = METADATA_ARCHIVE_BUCKETS.filter((b) => item[b] > 0).map((b) =>
    qualityCopy("tally.part", { count: item[b], word: bucketWord(b) }),
  );
  return siteCopy("archive.bar_label", {
    name: element.display_name,
    total,
    parts: parts.join(siteCopy("archive.list_separator")),
  });
}

function key(): Element {
  return h(
    "ul",
    { class: "qa-key", "aria-hidden": "true" },
    ...SEGMENTS.map((segment) =>
      h(
        "li",
        {},
        h("span", { class: `qa-swatch qa-seg--${segment.key}` }),
        // One bucket: its own word, the same as in the table and the bar's label.
        segment.buckets.length === 1
          ? bucketWord(segment.buckets[0])
          : siteCopy(`archive.key.${segment.key}`),
      ),
    ),
  );
}

/** The data table: every bucket's stored count, or the state's mark for an item with no counts. */
function itemsTable(elements: readonly InventoryElement[], shares: MetadataShares): Element {
  const header = [siteCopy("archive.column_item"), ...METADATA_ARCHIVE_BUCKETS.map(bucketWord)];
  return h(
    "table",
    { class: "qv-table" },
    h("caption", {}, siteCopy("archive.table_caption", { total: shares.datasets_public })),
    h("thead", {}, h("tr", {}, ...header.map((name) => h("th", { scope: "col" }, name)))),
    h(
      "tbody",
      {},
      ...elements.map((e) => {
        const item = shares.items[e.id];
        return h(
          "tr",
          {},
          h("td", {}, e.display_name),
          ...(item
            ? METADATA_ARCHIVE_BUCKETS.map((b) => h("td", {}, integer(item[b])))
            : [h("td", { colspan: String(METADATA_ARCHIVE_BUCKETS.length) }, noCountMark())]),
        );
      }),
    ),
  );
}

/** The legacy profile: its lines as its own table, by stored counts over its own denominator. */
function profile(shares: MetadataShares): Element | null {
  const p = shares.profiles[LEGACY_PROFILE_ID];
  const lines = Object.keys(p.true_counts);
  if (p.datasets === 0 || lines.length === 0) return null;
  return h(
    "section",
    { class: "qa-profile" },
    h("h2", {}, siteCopy("archive.profile_title")),
    h("p", { class: "qa-note" }, siteCopy("archive.profile_note", { total: p.datasets })),
    h(
      "table",
      { class: "qv-table" },
      h(
        "thead",
        {},
        h(
          "tr",
          {},
          h("th", { scope: "col" }, siteCopy("archive.profile_line")),
          h("th", { scope: "col" }, siteCopy("archive.profile_true")),
          h("th", { scope: "col" }, siteCopy("archive.profile_null")),
        ),
      ),
      h(
        "tbody",
        {},
        ...lines.map((line) =>
          h(
            "tr",
            {},
            h("th", { scope: "row" }, h("code", {}, line)),
            h(
              "td",
              { class: "dq-num" },
              siteCopy("archive.of_datasets", { count: p.true_counts[line], total: p.datasets }),
            ),
            h("td", { class: "dq-num" }, integer(p.null_counts[line] ?? 0)),
          ),
        ),
      ),
    ),
  );
}

function versions(shares: MetadataShares): Element {
  const spread = (counts: Readonly<Record<string, number>>): string =>
    Object.keys(counts)
      .sort()
      .map((version) => siteCopy("archive.version_count", { version, count: counts[version] }))
      .join(", ");
  return h(
    "details",
    { class: "dq-how" },
    h("summary", {}, qualityCopy("footer.how_computed")),
    h(
      "dl",
      {},
      h("dt", {}, siteCopy("archive.checker_versions")),
      h("dd", {}, spread(shares.checker_versions)),
      h("dt", {}, siteCopy("archive.item_set_versions")),
      h("dd", {}, spread(shares.item_set_versions)),
      h("dt", {}, siteCopy("archive.profile_id")),
      h("dd", {}, h("code", {}, LEGACY_PROFILE_ID)),
    ),
  );
}

/** Whether none of an item's datasets is checked: a zero count would say "absent", so none is shown. */
const unchecked = (item: MetadataArchiveItem, total: number): boolean =>
  item.not_processed === total;

function rows(
  elements: readonly InventoryElement[],
  shares: MetadataShares | null,
  ids: Ids,
): Element {
  const total = shares?.datasets_public ?? 0;
  return h(
    "ul",
    { class: "qa-rows" },
    ...elements.map((e) => {
      const item = shares ? (shares.items[e.id] ?? null) : null;
      const label = item
        ? barLabel(e, item, total)
        : shares
          ? siteCopy("archive.state_label", { name: e.display_name, word: noCountWord() })
          : siteCopy("archive.no_counts", { name: e.display_name });
      const count: Child = !shares
        ? siteCopy("archive.no_count")
        : item && !unchecked(item, total)
          ? siteCopy("archive.of_datasets", { count: item.all, total })
          : noCountMark();
      return h(
        "li",
        { class: "qa-row", "data-element": e.id },
        nameWithTip(e, ids),
        bar(item, total, label, ids.next("hatch")),
        h("span", { class: "qa-count dq-num" }, count),
      );
    }),
  );
}

/**
 * The sentence of an answer with nothing to count yet, or null when it has counts to draw: no
 * public dataset, none of these items in the answer, or no dataset checked for any of them.
 */
function nothingYet(elements: readonly InventoryElement[], shares: MetadataShares): string | null {
  const total = shares.datasets_public;
  if (total === 0) return siteCopy("archive.empty.no_datasets");
  const items = elements.flatMap((e) => (shares.items[e.id] ? [shares.items[e.id]] : []));
  if (items.length === 0) return siteCopy("archive.empty.no_items");
  if (items.every((item) => unchecked(item, total))) {
    return siteCopy("archive.empty.not_checked", { total });
  }
  return null;
}

/** The placeholder state: one banner over the same rows, grayed, with no number. */
function placeholder(
  prefix: string,
  state: "failed" | typeof NO_COUNT_STATE,
  sentence: string,
  elements: readonly InventoryElement[],
  ids: Ids,
): Element {
  return h(
    "div",
    { class: "dq qa qa--placeholder", id: prefix, "data-state": state },
    banner({ state, reason: null, sentence }),
    rows(elements, null, ids),
  );
}

/**
 * The archive page's body: the coverage line, the bars with their key, the data table, the legacy
 * profile and the version spreads; or, without an answer or with nothing to count yet, one banner
 * and the grayed rows.
 */
export function sharesTree(outcome: SharesOutcome, inventory: Inventory, prefix: string): Element {
  const ids = idMaker(prefix);
  const elements = inventory.elements.filter((e) => e.axis === "metadata");
  if (outcome.kind === "error") {
    const sentence = siteCopy(`archive.failed.${outcome.word}`);
    return placeholder(prefix, "failed", sentence, elements, ids);
  }
  const { shares } = outcome;
  const empty = nothingYet(elements, shares);
  if (empty !== null) return placeholder(prefix, NO_COUNT_STATE, empty, elements, ids);
  return h(
    "div",
    { class: "dq qa", id: prefix },
    h(
      "p",
      { class: "qa-coverage" },
      siteCopy("archive.coverage", {
        counted: shares.datasets_counted,
        total: shares.datasets_public,
      }),
    ),
    h(
      "figure",
      { class: "qa-figure" },
      h("figcaption", {}, siteCopy("archive.caption", { total: shares.datasets_public })),
      rows(elements, shares, ids),
      key(),
      dataTableToggle(itemsTable(elements, shares)),
    ),
    profile(shares),
    versions(shares),
  );
}
