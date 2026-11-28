/**
 * D2, Typical recording: a ring on the 0 to 100 scale for a bounded percentage, the thick arc the
 * stored median and a thin outer arc the observed range (`.rules/ui-data-display.md` rule 8). A ring
 * is never drawn for an unbounded metric: `ringFits` says whether one may be.
 */

import { type Child, type Element, h } from "../../quality-views/tree";

export interface RingValues {
  /** Scaled to the 0 to 100 scale. */
  readonly median: number;
  readonly min: number;
  readonly max: number;
}

const INNER = 14;
const OUTER = 18;

const inScale = (v: number) => Number.isFinite(v) && v >= 0 && v <= 100;

/** Whether a metric may be drawn as a ring: a % unit, and every value on the 0 to 100 scale. */
export function ringFits(unit: string | null, values: RingValues | null): boolean {
  return (
    unit === "%" &&
    values !== null &&
    inScale(values.median) &&
    inScale(values.min) &&
    inScale(values.max)
  );
}

/** The ring; `values` null draws the dashed placeholder. `label` is the aria label. */
export function ring(values: RingValues | null, label: string): Element {
  const children: Child[] = [
    h("circle", {
      class: values === null ? "dq-track dq-track--placeholder" : "dq-track",
      cx: 20,
      cy: 20,
      r: INNER,
    }),
  ];
  if (values !== null) {
    const width = Math.max(values.max - values.min, 0.6);
    children.push(
      h("circle", {
        class: "dq-range",
        cx: 20,
        cy: 20,
        r: OUTER,
        pathLength: 100,
        "stroke-dasharray": `${width} ${100 - width}`,
        "stroke-dashoffset": `${25 - values.min}`,
      }),
    );
    if (values.median > 0) {
      children.push(
        h("circle", {
          class: "dq-median",
          cx: 20,
          cy: 20,
          r: INNER,
          pathLength: 100,
          "stroke-dasharray": `${values.median} ${100 - values.median}`,
          "stroke-dashoffset": "25",
        }),
      );
    }
  }
  return h(
    "svg",
    { class: "dq-ring", viewBox: "0 0 40 40", role: "img", "aria-label": label },
    ...children,
  );
}
