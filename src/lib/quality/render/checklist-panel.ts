/**
 * The Metadata and Annotation panels (website#625, website#626): one row per declared element, in
 * inventory order. A row is its glyph, its display name with its (i), and under the name the word
 * of its value or state, its coverage ("6 of 6 recordings", the units of that value alone), the
 * classes its record counts when more than one has any, its reason when no other row shares it, and
 * its fix. A row whose state is the panel's one banner carries no mark; a state sentence several
 * rows share is said once, under the list (`.rules/ui-data-display.md` rule 9).
 *
 * Above the list, one line tallies the rows by their word (states only, never a score); below it,
 * "How this was computed" holds the record's provenance, the only place a tool name appears, and
 * the Metadata panel links to the archive page (a link only: no archive number sits beside a
 * dataset's result).
 */

import { type Child, type Element, h } from "../../quality-views/tree";
import type { ElementResult, Fix, Panel } from "../axes";
import { qualityCopy } from "../copy";
import type { StoredProvenance } from "../item-guards";
import { siteCopy } from "../site-copy";
import { ITEM_VALUES, STALE_GLYPH, STATE_LOOK, VALUE_LOOK } from "../states";
import { tallyText } from "../tally";
import type { CheckerStale } from "../version";
import type { Ids } from "./ids";
import { nameWithTip } from "./info-tip";
import { coverageText } from "./numbers";
import { banner, glyph, staleMark, stateNotes } from "./state-mark";

/** The archive page of the metadata items, across all public datasets. */
export const ARCHIVE_HREF = "/quality/metadata";

/** A fix: its sentence and, when it has a page, the link to it. */
export function fixLine(fix: Fix): Element {
  return h(
    "p",
    { class: `dq-fix${fix.upstream ? " dq-fix--upstream" : ""}` },
    h("span", {}, fix.sentence),
    fix.href
      ? h(
          "a",
          { class: "dq-fix-link", href: fix.href, rel: "noopener" },
          qualityCopy("fix.docs_link"),
        )
      : null,
  );
}

/** A sentence with each blocking element's display name turned into a link to that element's row. */
function withLinks(sentence: string, r: ElementResult, panel: Panel, ids: Ids): Child[] {
  const names = r.blockedBy
    .map((id) => panel.elements.find((e) => e.element.id === id)?.element)
    .filter((e) => e !== undefined)
    .map((e) => ({ name: e.display_name, href: `#${ids.anchor(e.id)}` }));
  let parts: Child[] = [sentence];
  for (const { name, href } of names) {
    parts = parts.flatMap((part) => {
      if (typeof part !== "string" || !part.includes(name)) return [part];
      const [before, ...after] = part.split(name);
      return [before, h("a", { href }, name), after.join(name)];
    });
  }
  return parts;
}

/** The classes a measured row's record counts beside its value's own, which its coverage gives. */
function breakdown(r: ElementResult): string | null {
  if (r.state !== "measured" || r.counts === null || r.value === null) return null;
  const counts = r.counts;
  const others: [string, number][] = [
    ...ITEM_VALUES.filter((v) => v !== r.value).map((v): [string, number] => [
      qualityCopy(`value.${v}`),
      counts[v],
    ]),
    [qualityCopy("state_word.unknown"), counts.unknown],
  ];
  const parts = others.filter(([, n]) => n > 0);
  if (parts.length === 0) return null;
  return parts.map(([word, count]) => qualityCopy("tally.part", { count, word })).join(" · ");
}

function row(r: ElementResult, panel: Panel, shared: ReadonlySet<string>, ids: Ids): Element {
  const own = r.state === "measured" || r.sentence !== null;
  const look =
    r.state === "measured" ? (r.value === null ? null : VALUE_LOOK[r.value]) : STATE_LOOK[r.state];
  const word =
    r.state === "measured"
      ? r.value === null
        ? null
        : qualityCopy(`value.${r.value}`)
      : qualityCopy(`state_word.${r.state}`);
  const cov = r.state === "measured" ? coverageText(r.element, r.coverage) : null;
  const classes = breakdown(r);
  // A sentence that is only the row's state word again (a reason the record cannot count) adds nothing.
  const note =
    r.sentence !== null && !shared.has(r.sentence) && r.sentence !== word ? r.sentence : null;
  return h(
    "li",
    {
      class: `dq-item dq-item--${r.state}${own ? "" : " dq-item--banner"}`,
      id: ids.anchor(r.element.id),
      "data-element": r.element.id,
    },
    h(
      "span",
      { class: `dq-item-glyph ${own && look ? look.cls : ""}`.trim() },
      own && look ? glyph(look.glyph) : null,
    ),
    h(
      "div",
      { class: "dq-item-body" },
      nameWithTip(r.element, ids),
      own && (word || cov)
        ? h(
            "span",
            { class: "dq-item-meta" },
            word ? h("span", { class: "dq-word" }, word) : null,
            cov ? h("span", { class: "dq-cov" }, cov) : null,
          )
        : null,
      classes ? h("span", { class: "dq-item-classes" }, classes) : null,
      note ? h("p", { class: "dq-item-note" }, ...withLinks(note, r, panel, ids)) : null,
      r.fix ? fixLine(r.fix) : null,
    ),
  );
}

/** A producer's stale note for the footer, where tool names live. */
export function checkerStaleLine(note: CheckerStale): Element {
  return h(
    "p",
    { class: "dq-stale" },
    glyph(STALE_GLYPH),
    h(
      "span",
      {},
      qualityCopy("qualifier.stale_checker", {
        checker: note.name,
        old_checker_version: note.recorded,
        current_checker_version: note.current,
      }),
    ),
  );
}

/** The terms and values of a record's provenance; a term the record leaves null is left out. */
export function provenanceRows(p: StoredProvenance): Element[] {
  const term = (name: string): string => siteCopy(`provenance.${name}`);
  const rows: [string, Child[]][] = [
    [term("checker"), [h("code", {}, p.checker.name), ` ${p.checker.version}`]],
  ];
  if (p.item_set_version !== null) rows.push([term("item_set"), [p.item_set_version]]);
  if (p.dataset_version !== null) rows.push([term("dataset_version"), [p.dataset_version]]);
  if (p.source_commit !== null) {
    rows.push([term("source_commit"), [h("code", {}, p.source_commit.slice(0, 8))]]);
  }
  if (p.validator !== null) {
    rows.push([term("validator"), [h("code", {}, p.validator.name), ` ${p.validator.version}`]]);
  }
  if (p.bids_schema_version !== null) rows.push([term("bids_schema"), [p.bids_schema_version]]);
  rows.push([
    term("computed"),
    [h("time", { datetime: p.computed_at }, p.computed_at.slice(0, 10))],
  ]);
  return rows.flatMap(([name, value]) => [h("dt", {}, name), h("dd", {}, ...value)]);
}

/**
 * "How this was computed": a record's provenance behind a disclosure, with its producer's stale
 * note when the record came from an older one. Tool names and versions are printed here and, for
 * now, in the conformance sentence, which prints the validator version; nemarOrg/nemar-cli#2886
 * is the change that will make this the only place.
 */
export function howComputed(provenance: StoredProvenance, stale: CheckerStale | null): Element {
  return h(
    "details",
    { class: "dq-how" },
    h(
      "summary",
      {},
      stale ? glyph(STALE_GLYPH) : null,
      stale ? " " : null,
      qualityCopy("footer.how_computed"),
    ),
    stale ? checkerStaleLine(stale) : null,
    h("dl", {}, ...provenanceRows(provenance)),
  );
}

/** A Metadata or Annotation panel as an element tree. */
export function checklistPanelTree(panel: Panel, ids: Ids): Element {
  const headingId = ids.next(panel.axis);
  // A state sentence two or more rows share is said once under the list; a row keeps its own.
  const seen = new Map<string, number>();
  for (const r of panel.elements) {
    if (r.state !== "measured" && r.sentence !== null) {
      seen.set(r.sentence, (seen.get(r.sentence) ?? 0) + 1);
    }
  }
  const shared = new Set([...seen].filter(([, n]) => n > 1).map(([sentence]) => sentence));
  return h(
    "section",
    {
      class: `dq-panel dq-panel--${panel.axis}${panel.banner ? " dq-grey" : ""}`,
      "aria-labelledby": headingId,
    },
    h(
      "header",
      { class: "dq-panel-head" },
      h("h3", { class: "dq-axis", id: headingId }, qualityCopy(`axis.${panel.axis}`)),
      panel.stale ? staleMark(panel.stale) : null,
    ),
    panel.banner ? banner(panel.banner) : null,
    panel.tally.length > 0 ? h("p", { class: "dq-tally" }, tallyText(panel.tally)) : null,
    h("ul", { class: "dq-list" }, ...panel.elements.map((r) => row(r, panel, shared, ids))),
    stateNotes(
      panel.elements.filter(
        (r) =>
          r.sentence !== null &&
          shared.has(r.sentence) &&
          r.sentence !== qualityCopy(`state_word.${r.state}`),
      ),
    ),
    panel.provenance === null ? null : howComputed(panel.provenance, panel.checkerStale),
    // The archive-wide counts are a link away, never a number beside this dataset's result.
    panel.axis === "metadata"
      ? h("p", { class: "dq-panel-foot" }, h("a", { href: ARCHIVE_HREF }, siteCopy("archive.link")))
      : null,
  );
}
