/**
 * The Data quality tab as one element tree (website#625; nemar-cli ADR 0146): its heading with the
 * state legend in an (i), the precondition lines (the conformance line with its issue codes behind
 * a disclosure and its own "How this was computed"), the Signal card or cards (full width), and the Metadata and Annotation panels side
 * by side (one column on phones). Drawn on the server
 * (`DataQualityTab.astro` prints `toHtml` of it); the only client code is the (i)'s Escape key.
 */

import { type Element, h } from "../../quality-views/tree";
import type { ConformanceDetail, ElementResult, QualityPage } from "../axes";
import { qualityCopy } from "../copy";
import { siteCopy } from "../site-copy";
import { ITEM_VALUES, QUALITY_STATES, STALE_GLYPH, STATE_LOOK, VALUE_LOOK } from "../states";
import { checklistPanelTree, fixLine, howComputed } from "./checklist-panel";
import { type Ids, idMaker } from "./ids";
import { nameWithTip, tip } from "./info-tip";
import { signalCardTree } from "./signal-card";
import { staleMark } from "./state-mark";

/** A precondition line's glyph: its value's when measured, else its state's; its sentence says it. */
function preGlyph(r: ElementResult): Element {
  const look =
    r.state === "measured" && r.value !== null ? VALUE_LOOK[r.value] : STATE_LOOK[r.state];
  return h(
    "span",
    { class: `dq-mark ${look.cls}` },
    h("span", { class: "dq-glyph", "aria-hidden": "true" }, look.glyph),
  );
}

/**
 * What the conformance line holds beyond its sentence: the issue codes with their stored counts
 * (codes only, never a path or a message) and the codes left out. How the summary was computed
 * (the validator, its version, the schema) is the line's own "How this was computed" beside it.
 */
function conformanceDetail(c: ConformanceDetail): Element {
  return h(
    "details",
    { class: "dq-breakdown dq-pre-detail" },
    h("summary", {}, siteCopy("conformance.issue_codes", { count: c.issues.length })),
    c.issues.length > 0
      ? h(
          "ul",
          { class: "dq-issues" },
          ...c.issues.map((issue) =>
            h(
              "li",
              {},
              h("code", {}, issue.sub_code ? `${issue.code}.${issue.sub_code}` : issue.code),
              ` ${siteCopy(`conformance.${issue.severity}`)} `,
              h("b", { class: "dq-num" }, String(issue.count)),
            ),
          ),
        )
      : null,
    c.truncated > 0
      ? h("p", { class: "dq-more" }, siteCopy("note.not_listed", { count: c.truncated }))
      : null,
  );
}

function legend(ids: Ids): Element {
  const row = (glyph: string, cls: string, word: string) =>
    h(
      "span",
      { class: `dq-tip-line dq-legend-row ${cls}` },
      h("span", { class: "dq-glyph", "aria-hidden": "true" }, glyph),
      ` ${word}`,
    );
  return tip(
    qualityCopy("legend.title"),
    ids,
    h("span", { class: "dq-tip-line dq-tip-title" }, qualityCopy("legend.title")),
    ...QUALITY_STATES.filter((s) => s !== "measured").map((s) =>
      row(STATE_LOOK[s].glyph, STATE_LOOK[s].cls, qualityCopy(`state_word.${s}`)),
    ),
    row(STALE_GLYPH, "dq-stale", "stale"),
    ...ITEM_VALUES.map((v) =>
      row(VALUE_LOOK[v].glyph, VALUE_LOOK[v].cls, qualityCopy(`value.${v}`)),
    ),
  );
}

/** The whole tab; `prefix` makes every id unique on the page. */
export function dataQualityTree(page: QualityPage, prefix: string): Element {
  const ids = idMaker(prefix);
  return h(
    "div",
    { class: "dq", id: prefix },
    h(
      "header",
      { class: "dq-head" },
      h("h2", { class: "dq-title" }, "Data quality", legend(ids)),
      page.versionNote ? h("p", { class: "dq-version" }, page.versionNote) : null,
      h(
        "ul",
        { class: "dq-pre" },
        ...page.preconditions.map((r) =>
          h(
            "li",
            { class: `dq-pre-line dq-item--${r.state}`, "data-element": r.element.id },
            preGlyph(r),
            nameWithTip(r.element, ids),
            r.sentence
              ? h("span", { class: "dq-pre-sentence" }, r.sentence)
              : r.value !== null
                ? h("span", { class: "dq-pre-sentence" }, qualityCopy(`value.${r.value}`))
                : null,
            ...(r.element.id === "precondition.conformance" && page.conformance
              ? [
                  page.conformance.stale ? staleMark(page.conformance.stale) : null,
                  r.fix ? fixLine(r.fix) : null,
                  conformanceDetail(page.conformance),
                  howComputed(page.conformance.provenance, page.conformance.validatorStale),
                ]
              : []),
          ),
        ),
      ),
    ),
    ...page.signal.map((card) => signalCardTree(card, ids)),
    h(
      "div",
      { class: "dq-row" },
      checklistPanelTree(page.metadata, ids),
      checklistPanelTree(page.annotation, ids),
    ),
  );
}
