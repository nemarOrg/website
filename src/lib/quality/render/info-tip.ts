/**
 * The (i) beside a display name (`.rules/ui-data-display.md` rules 3 and 12): a focusable button
 * described by a `role="tooltip"` span holding the definition, the unit, the direction and the
 * exported variable. It opens on hover and focus by CSS (`data-quality.css`) and closes with Escape
 * (`info-tip-client.ts`, WCAG 1.4.13). Every word comes from the inventory or the copy.
 */

import { type Child, type Element, h } from "../../quality-views/tree";
import { qualityCopy } from "../copy";
import type { InventoryElement } from "../inventory";
import type { Ids } from "./ids";

/** A tip around any content; `label` names the button for a screen reader. */
export function tip(label: string, ids: Ids, ...content: Child[]): Element {
  const id = ids.next("tip");
  return h(
    "span",
    { class: "dq-tipwrap" },
    h(
      "button",
      { type: "button", class: "dq-i", "aria-describedby": id, "aria-label": label },
      h("span", { "aria-hidden": "true" }, "i"),
    ),
    h("span", { class: "dq-tip", role: "tooltip", id }, ...content),
  );
}

/**
 * The (i) of an element: its definition; for a metric (an element with a unit or a direction) the
 * unit and the direction word; and the exported variable when it has one.
 */
export function infoTip(element: InventoryElement, ids: Ids): Element {
  const lines: Child[] = [h("span", { class: "dq-tip-line" }, element.definition)];
  const metric = element.axis === "signal" || element.unit !== null;
  if (metric && element.unit !== null) {
    lines.push(h("span", { class: "dq-tip-line" }, `Unit: ${element.unit}`));
  }
  if (metric) {
    lines.push(
      h("span", { class: "dq-tip-line" }, qualityCopy(`info.direction.${element.direction}`)),
    );
  }
  if (element.exported_variable !== null) {
    lines.push(
      h(
        "span",
        { class: "dq-tip-line" },
        qualityCopy("info.exported", { variable: element.exported_variable }),
      ),
    );
  }
  return tip(`About ${element.display_name}`, ids, ...lines);
}

/** A display name with its (i), kept together. */
export function nameWithTip(element: InventoryElement, ids: Ids, short = false): Element {
  return h(
    "span",
    { class: "dq-name" },
    h(
      "span",
      { class: "dq-name-text" },
      short && element.short_name ? element.short_name : element.display_name,
    ),
    infoTip(element, ids),
  );
}
