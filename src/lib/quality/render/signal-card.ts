/**
 * One Signal card (website#625; layout v3 of the approved design): row 1 Coverage (D1), Typical
 * recording (D2) and Line noise (D3); row 2 All metrics (D4) in two columns of rows; one "Numbers"
 * disclosure holding the data; the "How this was computed" footer, the only place a pipeline name
 * appears (`.rules/ui-data-display.md` rule 3). A card with a banner keeps the whole layout, grayed:
 * dashed placeholder rings and donut, flat tracks, "–" for every value, legends without counts.
 *
 * Every element is drawn from the inventory (names, units, precision, definitions) and the card's
 * evaluated results; every number printed is a stored value, rounded only in headlines.
 */

import { type MetricSummary, copyWords, metricFigure } from "../../quality-views/dataset-summary";
import { numberText } from "../../quality-views/read";
import { textTable } from "../../quality-views/render/figure";
import { type Child, type Element, h } from "../../quality-views/tree";
import type { ElementResult, SignalCard } from "../axes";
import { qualityCopy } from "../copy";
import type { InventoryElement } from "../inventory";
import { siteCopy } from "../site-copy";
import { donut } from "./donut";
import type { Ids } from "./ids";
import { nameWithTip } from "./info-tip";
import { coverageText, displayNumber, displayValue, scaled } from "./numbers";
import { type RingValues, ring, ringFits } from "./ring";
import { sparkline } from "./sparkline";
import { banner, notSupportedMark, shortMark, staleMark, stateNotes } from "./state-mark";

/** The three headline rings of D2, in order. test/quality-render.test.ts holds each to the inventory. */
export const RING_SLOTS = [
  "signal.percentGoodChannels",
  "signal.percentGoodSamples",
  "signal.percentBrainComponents",
] as const;
/** The line-noise slot of D3. */
export const LINE_NOISE_SLOT = "signal.lineNoiseBeforeDb";

const DASH = "–";
const ROW_SPARK = { width: 180, height: 22 } as const;
const NOISE_SPARK = { width: 200, height: 30 } as const;

interface Ctx {
  readonly card: SignalCard;
  readonly ids: Ids;
  readonly grey: boolean;
  readonly byId: ReadonlyMap<string, ElementResult>;
}

const metricOf = (card: SignalCard, element: InventoryElement): MetricSummary | null =>
  card.summary?.metrics.find((m) => m.name === element.exported_variable) ?? null;

const integer = (n: number) => String(n);
const stored = (v: number | null) => (v === null ? "none" : numberText(v));

function tile(title: Child, cls: string, ids: Ids, ...body: (Child | null)[]): Element {
  const id = ids.next("tile");
  return h(
    "section",
    { class: `dq-tile ${cls}`, "aria-labelledby": id },
    h("h4", { class: "dq-tile-title", id }, title),
    ...body.filter((c): c is Child => c !== null),
  );
}

/** A non-measured element's glyph and word, only when its state differs from the banner's. */
const ownShort = (r: ElementResult | undefined): Element | null =>
  r && r.state !== "measured" && r.sentence !== null ? shortMark(r) : null;

/** An aria label from parts, each a stored value with its noun. */
const label = (...parts: string[]): string => `${parts.join(", ")}.`;

// ── D1 ──────────────────────────────────────────────────────────────────

function coverageTile(ctx: Ctx): Element {
  const entry = ctx.grey ? null : (ctx.card.summary?.entry ?? null);
  const c = entry?.counts ?? null;
  const donutLabel = c
    ? label(
        qualityCopy("coverage.recordings", { count: c.passed, total: c.total }),
        siteCopy("aria.failed", { count: c.failed }),
        siteCopy("aria.skipped", { count: c.skipped }),
      )
    : siteCopy("aria.no_counts");
  const breakdown = (status: "failed" | "skipped", count: number): Child => {
    const word = status;
    if (!entry || count === 0) {
      return h("span", {}, c ? h("b", {}, integer(count)) : null, c ? " " : null, word);
    }
    const codes = new Map<string, number>();
    for (const row of entry.not_processed) {
      if (row.status === status) codes.set(row.code, (codes.get(row.code) ?? 0) + 1);
    }
    return h(
      "details",
      { class: "dq-breakdown" },
      h("summary", {}, h("b", {}, integer(count)), ` ${word}`),
      h(
        "ul",
        {},
        ...[...codes].map(([code, n]) => h("li", {}, h("code", {}, code), ` ${integer(n)}`)),
      ),
    );
  };
  return tile(
    "Coverage",
    "dq-c4",
    ctx.ids,
    h(
      "div",
      { class: "dq-coverage" },
      h(
        "span",
        { class: "dq-donut-wrap" },
        donut(c, donutLabel),
        h(
          "span",
          { class: "dq-donut-label", "aria-hidden": "true" },
          h("b", {}, c ? integer(c.passed) : DASH),
          c ? h("small", {}, siteCopy("note.of_total", { total: c.total })) : null,
        ),
      ),
      h(
        "ul",
        { class: "dq-legend" },
        h(
          "li",
          {},
          h("span", { class: "dq-swatch dq-seg--passed", "aria-hidden": "true" }),
          h("span", {}, c ? h("b", {}, integer(c.passed)) : null, c ? " " : null, "processed"),
        ),
        h(
          "li",
          {},
          h("span", { class: "dq-swatch dq-seg--failed", "aria-hidden": "true" }),
          breakdown("failed", c?.failed ?? 0),
        ),
        h(
          "li",
          {},
          h("span", { class: "dq-swatch dq-seg--skipped", "aria-hidden": "true" }),
          breakdown("skipped", c?.skipped ?? 0),
        ),
        entry && entry.not_processed_truncated > 0
          ? h(
              "li",
              { class: "dq-more" },
              siteCopy("note.not_listed", { count: entry.not_processed_truncated }),
            )
          : null,
      ),
    ),
  );
}

// ── D2 ──────────────────────────────────────────────────────────────────

function ringValues(element: InventoryElement, metric: MetricSummary): RingValues | null {
  const { median } = metric.distribution;
  const { min, max } = metric.range;
  if (median === null || min === null || max === null) return null;
  return { median: scaled(element, median), min: scaled(element, min), max: scaled(element, max) };
}

function ringLabel(element: InventoryElement, metric: MetricSummary): string {
  const d = metric.distribution;
  return label(
    element.display_name,
    siteCopy("aria.median", { value: stored(d.median), unit: d.unit }),
    siteCopy("aria.observed_range", {
      min: stored(metric.range.min),
      max: stored(metric.range.max),
      unit: d.unit,
    }),
    siteCopy("aria.values", { count: d.n }),
  );
}

/** A histogram's aria label: what it shows and its median, each from stored values. */
function sparkLabel(element: InventoryElement, metric: MetricSummary): string {
  const d = metric.distribution;
  return label(
    element.display_name,
    siteCopy("aria.histogram", { count: d.n }),
    siteCopy("aria.median", { value: stored(d.median), unit: d.unit }),
  );
}

function typicalTile(ctx: Ctx): Element {
  const cells = RING_SLOTS.map((id) => {
    const r = ctx.byId.get(id);
    if (!r) return null;
    const element = r.element;
    const metric = !ctx.grey && r.state === "measured" ? metricOf(ctx.card, element) : null;
    const values = metric ? ringValues(element, metric) : null;
    const name = h("span", { class: "dq-ring-name" }, nameWithTip(element, ctx.ids, true));
    if (metric) {
      const { median } = metric.distribution;
      const { min, max } = metric.range;
      const asRing = values !== null && ringFits(element.unit, values);
      return h(
        "div",
        { class: asRing ? "dq-ringcell" : "dq-ringcell dq-ringcell--row" },
        asRing
          ? ring(values, ringLabel(element, metric))
          : // Not drawable as a ring (a stored value off the 0 to 100 scale): the median as a
            // number in the ring's place; its histogram is the metric's row in All metrics.
            h(
              "span",
              { class: "dq-ring-alt", role: "img", "aria-label": ringLabel(element, metric) },
              h("b", { class: "dq-num" }, median === null ? DASH : displayValue(element, median)),
            ),
        name,
        h(
          "span",
          { class: "dq-ring-line" },
          "median ",
          h("b", { class: "dq-num" }, median === null ? DASH : displayValue(element, median)),
        ),
        h(
          "span",
          { class: "dq-ring-line" },
          "range ",
          h(
            "span",
            { class: "dq-num" },
            min === null || max === null
              ? DASH
              : `${displayNumber(element, min)}–${displayValue(element, max)}`,
          ),
        ),
        h("span", { class: "dq-ring-line dq-cov" }, coverageText(element, r.coverage)),
      );
    }
    return h(
      "div",
      { class: "dq-ringcell" },
      ring(null, siteCopy("aria.no_value", { name: element.display_name })),
      name,
      h("span", { class: "dq-ring-line" }, ownShort(r) ?? DASH),
      h("span", { class: "dq-ring-line" }, DASH),
      h("span", { class: "dq-ring-line" }),
    );
  });
  const key = h(
    "p",
    { class: "dq-key" },
    h(
      "span",
      { class: "dq-key-item" },
      h(
        "svg",
        { class: "dq-key-arc", viewBox: "0 0 14 8", "aria-hidden": "true" },
        h("path", { class: "dq-median", d: "M1 7 A6 6 0 0 1 13 7" }),
      ),
      "median",
    ),
    h(
      "span",
      { class: "dq-key-item" },
      h(
        "svg",
        { class: "dq-key-arc", viewBox: "0 0 14 8", "aria-hidden": "true" },
        h("path", { class: "dq-range", d: "M1 7 A6 6 0 0 1 13 7" }),
      ),
      "observed range",
    ),
  );
  return tile(
    "Typical recording",
    "dq-c5",
    ctx.ids,
    h("div", { class: "dq-rings" }, ...cells.filter((c): c is Element => c !== null)),
    key,
  );
}

// ── D3 ──────────────────────────────────────────────────────────────────

function lineNoiseTile(ctx: Ctx): Element | null {
  const r = ctx.byId.get(LINE_NOISE_SLOT);
  if (!r) return null;
  const element = r.element;
  const metric = !ctx.grey && r.state === "measured" ? metricOf(ctx.card, element) : null;
  const d = metric?.distribution ?? null;
  const overflow = metric?.model.overflow?.count ?? 0;
  const lastEdge = metric?.model.items[metric.model.items.length - 1]?.upper;
  return tile(
    nameWithTip(element, ctx.ids),
    "dq-c3",
    ctx.ids,
    h(
      "p",
      { class: "dq-headline" },
      h(
        "b",
        { class: "dq-num dq-big" },
        d && d.median !== null ? displayValue(element, d.median) : DASH,
      ),
      " median",
    ),
    sparkline(
      metric?.model ?? null,
      d?.median ?? null,
      NOISE_SPARK,
      metric
        ? sparkLabel(element, metric)
        : siteCopy("aria.no_values", { name: element.display_name }),
    ),
    metric
      ? h(
          "p",
          { class: "dq-cov" },
          coverageText(element, r.coverage),
          overflow > 0 && lastEdge !== undefined
            ? ` · ${siteCopy("note.above", { count: overflow, edge: displayValue(element, lastEdge) })}`
            : null,
        )
      : ownShort(r),
  );
}

// ── D4 ──────────────────────────────────────────────────────────────────

function metricRow(ctx: Ctx, r: ElementResult): Element {
  const element = r.element;
  const metric = !ctx.grey && r.state === "measured" ? metricOf(ctx.card, element) : null;
  const name = nameWithTip(element, ctx.ids, true);
  if (metric) {
    const d = metric.distribution;
    const cov = coverageText(element, r.coverage);
    return h(
      "div",
      { class: "dq-mrow" },
      name,
      h(
        "details",
        { class: "dq-mdetails" },
        h(
          "summary",
          { class: "dq-msum" },
          sparkline(metric.model, d.median, ROW_SPARK, sparkLabel(element, metric), true),
          h(
            "span",
            { class: "dq-mval" },
            h("b", { class: "dq-num" }, d.median === null ? DASH : displayValue(element, d.median)),
            r.coverage
              ? h(
                  "span",
                  { class: "dq-mcov", "aria-hidden": "true" },
                  ` ${r.coverage.with}/${r.coverage.of}`,
                )
              : null,
            cov ? h("span", { class: "dq-sr" }, ` ${cov}`) : null,
            metric.model.missing && metric.model.missing.count > 0
              ? h(
                  "span",
                  { class: "dq-mcov dq-missing" },
                  " ",
                  h("span", { class: "dq-missing-pip", "aria-hidden": "true" }),
                  siteCopy("note.missing", { count: metric.model.missing.count }),
                )
              : null,
          ),
        ),
        metricFigure(metric, ctx.ids.next("fig"), element.display_name),
      ),
    );
  }
  return h(
    "div",
    { class: "dq-mrow" },
    name,
    h(
      "div",
      { class: "dq-msum dq-msum--static" },
      sparkline(
        null,
        null,
        ROW_SPARK,
        siteCopy("aria.no_values", { name: element.display_name }),
        true,
      ),
      h("span", { class: "dq-mval" }, ownShort(r) ?? h("b", { class: "dq-num" }, DASH)),
    ),
  );
}

function metricsTile(ctx: Ctx): Element {
  const rows = ctx.card.elements.filter((r) =>
    ctx.grey
      ? true
      : r.state === "measured" || r.state === "unknown" || r.state === "not_computable",
  );
  return tile(
    "All metrics",
    "dq-c12",
    ctx.ids,
    h("div", { class: "dq-mrows" }, ...rows.map((r) => metricRow(ctx, r))),
    // Every state sentence of the card, each once: the rings and line noise show only their glyph
    // and word, so their sentences are said here too.
    stateNotes(ctx.card.elements),
  );
}

// ── Numbers and footer ──────────────────────────────────────────────────

function numbers(ctx: Ctx): Element | null {
  const summary = ctx.card.summary;
  if (ctx.grey || summary === null) return null;
  const { entry } = summary;
  const c = entry.counts;
  const tables: Child[] = [
    textTable(
      "Recordings",
      ["discovered", "processed", "failed", "skipped"],
      [[integer(c.total), integer(c.passed), integer(c.failed), integer(c.skipped)]],
    ),
  ];
  if (entry.not_processed.length > 0) {
    tables.push(
      textTable(
        "Recordings not processed",
        ["recording", "status", "code"],
        entry.not_processed.map((row) => [row.path, row.status, row.code]),
      ),
    );
  }
  const declared = ctx.card.elements
    .map((r) => ({ r, metric: metricOf(ctx.card, r.element) }))
    .filter((x): x is { r: ElementResult; metric: MetricSummary } => x.metric !== null);
  const metricRowCells = (name: Child, metric: MetricSummary): Element => {
    const d = metric.distribution;
    return h(
      "tr",
      {},
      h("th", { scope: "row" }, name),
      h("td", {}, integer(d.n)),
      h("td", {}, stored(d.median)),
      h("td", {}, `${stored(metric.range.min)} to ${stored(metric.range.max)}`),
      h("td", {}, d.unit),
    );
  };
  const head = (first: string) =>
    h(
      "thead",
      {},
      h(
        "tr",
        {},
        ...[first, "values", "median", "observed range", "unit"].map((t) =>
          h("th", { scope: "col" }, t),
        ),
      ),
    );
  if (declared.length > 0) {
    tables.push(
      h(
        "table",
        { class: "qv-table" },
        h("caption", {}, "Stored metrics"),
        head("metric"),
        h(
          "tbody",
          {},
          ...declared.map(({ r, metric }) =>
            metricRowCells(
              h("span", {}, r.element.display_name, " ", h("code", {}, metric.name)),
              metric,
            ),
          ),
        ),
      ),
    );
  }
  const unlisted = ctx.card.unlisted
    .map((name) => summary.metrics.find((m) => m.name === name))
    .filter((m): m is MetricSummary => m !== undefined);
  if (unlisted.length > 0) {
    tables.push(
      h(
        "table",
        { class: "qv-table" },
        h("caption", {}, "Other recorded metrics"),
        head("exported as"),
        h("tbody", {}, ...unlisted.map((m) => metricRowCells(h("code", {}, m.name), m))),
      ),
    );
  }
  return h("details", { class: "dq-numbers" }, h("summary", {}, "Numbers"), ...tables);
}

function footer(ctx: Ctx): Element | null {
  const summary = ctx.card.summary;
  if (summary === null) return null;
  const { entry, recipe } = summary;
  return h(
    "details",
    { class: "dq-how" },
    h("summary", {}, qualityCopy("footer.how_computed")),
    h(
      "dl",
      {},
      h("dt", {}, "Pipeline"),
      h("dd", {}, h("code", {}, recipe), ` ${entry.recipe_version}`),
      h("dt", {}, "Input"),
      h("dd", {}, copyWords(entry)),
      h("dt", {}, "Record"),
      h("dd", {}, h("code", {}, entry.record_sha256)),
    ),
  );
}

/** One Signal card as an element tree. */
export function signalCardTree(card: SignalCard, ids: Ids): Element {
  const ctx: Ctx = {
    card,
    ids,
    grey: card.banner !== null,
    byId: new Map(card.elements.map((r) => [r.element.id, r])),
  };
  const headingId = ids.next("signal");
  const passed = card.summary?.entry.counts.passed;
  return h(
    "section",
    {
      class: `dq-panel dq-panel--signal${ctx.grey ? " dq-grey" : ""}${card.banner ? ` dq-grey--${card.banner.state}` : ""}`,
      "aria-labelledby": headingId,
    },
    h(
      "header",
      { class: "dq-panel-head" },
      h("h3", { class: "dq-axis", id: headingId }, qualityCopy("axis.signal")),
      card.stale ? staleMark(card.stale) : null,
      card.notSupportedPart ? notSupportedMark(card.notSupportedPart) : null,
    ),
    card.banner ? banner(card.banner) : null,
    !ctx.grey && passed !== undefined
      ? h("p", { class: "dq-caption" }, qualityCopy("coverage.summary_caption", { count: passed }))
      : null,
    h(
      "div",
      { class: "dq-grid" },
      coverageTile(ctx),
      typicalTile(ctx),
      lineNoiseTile(ctx),
      metricsTile(ctx),
    ),
    numbers(ctx),
    footer(ctx),
  );
}
