/**
 * The archive page's drawing (website#626; nemar-cli ADR 0146 decision 2): for each metadata
 * element of the inventory, one horizontal bar of the public datasets by the bucket of their
 * record, every bar on the same 0 to 100 % scale (the public datasets), labeled directly with the
 * stored count of datasets that hold the element in every recording. A bar's lengths are counts
 * divided by the public datasets, drawn and never printed: every number on the page is a stored
 * count. No dataset is named and none is ranked.
 *
 * Without an answer the same rows are drawn with flat placeholder tracks and no number, under one
 * sentence saying the counts could not be loaded.
 */

import { dataTableToggle, textTable } from "../../quality-views/render/figure";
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
import { type Ids, idMaker } from "./ids";
import { nameWithTip } from "./info-tip";
import { banner } from "./state-mark";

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

/** One element's bar: its segments side by side on the shared scale; widths are drawn, not printed. */
function bar(
  item: MetadataArchiveItem | null,
  total: number,
  label: string,
  hatchId: string,
): Element {
  const rects: Child[] = [
    // The placeholder segment's stripes: a pattern, so it differs from its neighbors without hue.
    h(
      "defs",
      {},
      h(
        "pattern",
        { id: hatchId, width: "1.2", height: String(H), patternUnits: "userSpaceOnUse" },
        h("rect", { class: "qa-hatch", x: "0", y: "0", width: "0.6", height: String(H) }),
      ),
    ),
    h("rect", { class: "qa-track", x: "0", y: "0", width: String(W), height: String(H) }),
  ];
  if (item !== null && total > 0) {
    let x = 0;
    for (const segment of SEGMENTS) {
      const width = (sum(item, segment.buckets) / total) * W;
      if (width > 0) {
        rects.push(
          h("rect", {
            class: `qa-seg qa-seg--${segment.key}`,
            ...(segment.key === "placeholder" ? { fill: `url(#${hatchId})` } : {}),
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
        siteCopy(`archive.key.${segment.key}`),
      ),
    ),
  );
}

function itemsTable(elements: readonly InventoryElement[], shares: MetadataShares): Element {
  return textTable(
    siteCopy("archive.table_caption", { total: shares.datasets_public }),
    [siteCopy("archive.column_item"), ...METADATA_ARCHIVE_BUCKETS.map(bucketWord)],
    elements.map((e) => {
      const item = shares.items[e.id];
      return [
        e.display_name,
        ...METADATA_ARCHIVE_BUCKETS.map((b) => (item ? integer(item[b]) : "")),
      ];
    }),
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

function rows(
  elements: readonly InventoryElement[],
  shares: MetadataShares | null,
  ids: Ids,
): Element {
  return h(
    "ul",
    { class: "qa-rows" },
    ...elements.map((e) => {
      const item = shares ? (shares.items[e.id] ?? null) : null;
      const total = shares?.datasets_public ?? 0;
      return h(
        "li",
        { class: "qa-row", "data-element": e.id },
        nameWithTip(e, ids),
        bar(
          item,
          total,
          item ? barLabel(e, item, total) : siteCopy("archive.no_counts", { name: e.display_name }),
          ids.next("hatch"),
        ),
        h(
          "span",
          { class: "qa-count dq-num" },
          item
            ? siteCopy("archive.of_datasets", { count: item.all, total })
            : siteCopy("archive.no_count"),
        ),
      );
    }),
  );
}

/**
 * The archive page's body: the coverage line, the bars with their key, the data table, the legacy
 * profile and the version spreads; or, without an answer, one sentence and the grayed rows.
 */
export function sharesTree(outcome: SharesOutcome, inventory: Inventory, prefix: string): Element {
  const ids = idMaker(prefix);
  const elements = inventory.elements.filter((e) => e.axis === "metadata");
  if (outcome.kind === "error") {
    return h(
      "div",
      { class: "dq qa qa--failed", id: prefix },
      banner({
        state: "failed",
        reason: null,
        sentence: siteCopy(`archive.failed.${outcome.word}`),
      }),
      rows(elements, null, ids),
    );
  }
  const { shares } = outcome;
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
