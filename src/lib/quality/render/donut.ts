/**
 * D1, Coverage: a donut of the recordings that succeeded, failed and were skipped, from the stored
 * counts, the succeeded count in its center. Hand-built SVG (ADR 0007); a circle of circumference
 * 100 so each segment's dash is its share. With no counts it is a dashed placeholder ring.
 */

import { type Child, type Element, h } from "../../quality-views/tree";

export interface DonutCounts {
  readonly passed: number;
  readonly failed: number;
  readonly skipped: number;
  readonly total: number;
}

const R = 15.915494309189533; // circumference 100
const SEGMENTS = [
  ["passed", "dq-seg--passed"],
  ["failed", "dq-seg--failed"],
  ["skipped", "dq-seg--skipped"],
] as const;

/** The donut; `counts` null draws the placeholder. `label` is the aria label. */
export function donut(counts: DonutCounts | null, label: string): Element {
  const children: Child[] = [
    h("circle", {
      class: counts === null ? "dq-track dq-track--placeholder" : "dq-track",
      cx: 18,
      cy: 18,
      r: R,
    }),
  ];
  if (counts !== null && counts.total > 0) {
    let offset = 0;
    for (const [key, cls] of SEGMENTS) {
      const share = (counts[key] / counts.total) * 100;
      if (share <= 0) continue;
      children.push(
        h("circle", {
          class: `dq-seg ${cls}`,
          cx: 18,
          cy: 18,
          r: R,
          "stroke-dasharray": `${share} ${100 - share}`,
          "stroke-dashoffset": `${25 - offset}`,
        }),
      );
      offset += share;
    }
  }
  children.push(
    h(
      "text",
      {
        class: "dq-donut-center",
        x: 18,
        y: counts === null ? 19.5 : 18.5,
        "text-anchor": "middle",
      },
      counts === null ? "–" : String(counts.passed),
    ),
  );
  if (counts !== null) {
    children.push(
      h(
        "text",
        { class: "dq-donut-sub", x: 18, y: 24, "text-anchor": "middle" },
        `of ${counts.total}`,
      ),
    );
  }
  return h(
    "svg",
    { class: "dq-donut", viewBox: "0 0 36 36", role: "img", "aria-label": label },
    ...children,
  );
}
