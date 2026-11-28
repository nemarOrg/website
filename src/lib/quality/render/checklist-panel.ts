/**
 * The Metadata and Annotation panels (website#625): one row per declared element, its display name
 * with its (i), and its glyph and state word only where its state differs from the panel's one
 * banner; each state sentence is said once, under the list. Phase 1b adds
 * values, k of n, fix sentences and the tally from the panels' records.
 */

import { type Element, h } from "../../quality-views/tree";
import type { Panel } from "../axes";
import { qualityCopy } from "../copy";
import type { Ids } from "./ids";
import { nameWithTip } from "./info-tip";
import { coverageText } from "./numbers";
import { banner, shortMark, stateNotes } from "./state-mark";

/** A Metadata or Annotation panel as an element tree. */
export function checklistPanelTree(panel: Panel, ids: Ids): Element {
  const headingId = ids.next(panel.axis);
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
    ),
    panel.banner ? banner(panel.banner) : null,
    h(
      "ul",
      { class: "dq-list" },
      ...panel.elements.map((r) => {
        const own = r.state === "measured" || r.sentence !== null;
        const cov = r.state === "measured" ? coverageText(r.element, r.coverage) : null;
        return h(
          "li",
          {
            class: `dq-item dq-item--${r.state}${own ? "" : " dq-item--banner"}`,
            "data-element": r.element.id,
          },
          nameWithTip(r.element, ids),
          own ? shortMark(r) : null,
          cov ? h("span", { class: "dq-cov" }, cov) : null,
        );
      }),
    ),
    stateNotes(panel.elements),
  );
}
