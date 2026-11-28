/**
 * D3 and D4: a histogram silhouette (`histogramOf`'s model: density when bins differ in width), a
 * median tick, end pips for underflow and overflow, and a hatched pip with its count for missing
 * values, never folded into a bin. With no model it is a flat placeholder track, no bar with height.
 */

import type { HistogramModel } from "../../quality-views/model";
import { type Child, type Element, h } from "../../quality-views/tree";

export interface SparkSize {
  readonly width: number;
  readonly height: number;
}

const PIP = 4;
const GAP = 3;
const MISSING_ROOM = 22;

/** The sparkline; `model` null draws the flat track. `label` is the aria label. */
export function sparkline(
  model: HistogramModel | null,
  median: number | null,
  size: SparkSize,
  label: string,
  fill = false,
): Element {
  const { width, height } = size;
  // A filling sparkline stretches with its column (preserveAspectRatio none), so it carries no
  // text: the caller prints the missing count beside it.
  const hasMissing = model?.missing != null && model.missing.count > 0;
  const missingRoom = hasMissing ? (fill ? 10 : MISSING_ROOM) : 0;
  const x0 = PIP + GAP;
  const x1 = width - PIP - GAP - missingRoom;
  const base = height - 1;
  const children: Child[] = [
    h("rect", {
      class: model === null ? "dq-spark-track dq-spark-track--placeholder" : "dq-spark-track",
      x: x0,
      y: base - 1,
      width: x1 - x0,
      height: 1,
    }),
  ];
  if (model !== null && model.bins === "edges" && model.items.length > 0) {
    const lo = model.items[0].lower as number;
    const hi = model.items[model.items.length - 1].upper as number;
    const span = hi - lo;
    const x = (v: number) => x0 + ((v - lo) / span) * (x1 - x0);
    const density = model.heights === "density";
    const top = density ? (model.max_density ?? 0) : model.max_count;
    for (const bin of model.items) {
      const value = density ? (bin.density ?? 0) : bin.count;
      if (value <= 0 || top <= 0) continue;
      const barH = Math.max((value / top) * (height - 3), 1);
      const left = x(bin.lower as number);
      const right = x(bin.upper as number);
      children.push(
        h("rect", {
          class: "dq-spark-bar",
          x: left + 0.5,
          y: base - barH,
          width: Math.max(right - left - 1, 0.5),
          height: barH,
        }),
      );
    }
    if (model.underflow && model.underflow.count > 0) {
      children.push(h("rect", { class: "dq-pip", x: 0, y: base - PIP, width: PIP, height: PIP }));
    }
    if (model.overflow && model.overflow.count > 0) {
      children.push(
        h("rect", { class: "dq-pip", x: x1 + GAP, y: base - PIP, width: PIP, height: PIP }),
      );
    }
    if (median !== null) {
      const mx = Math.min(Math.max(x(median), x0), x1);
      children.push(h("line", { class: "dq-spark-median", x1: mx, y1: 0, x2: mx, y2: height }));
    }
    if (hasMissing && model.missing) {
      const mx = width - missingRoom + 2;
      children.push(
        h("rect", { class: "dq-pip dq-pip--missing", x: mx, y: base - 6, width: 6, height: 6 }),
        h("line", { class: "dq-pip-hatch", x1: mx, y1: base, x2: mx + 6, y2: base - 6 }),
      );
      if (!fill) {
        children.push(
          h(
            "text",
            { class: "dq-pip-count", x: mx + 8, y: base, "text-anchor": "start" },
            String(model.missing.count),
          ),
        );
      }
    }
  }
  return h(
    "svg",
    fill
      ? {
          class: "dq-spark dq-spark--fill",
          viewBox: `0 0 ${width} ${height}`,
          preserveAspectRatio: "none",
          role: "img",
          "aria-label": label,
        }
      : {
          class: "dq-spark",
          viewBox: `0 0 ${width} ${height}`,
          width,
          height,
          role: "img",
          "aria-label": label,
        },
    ...children,
  );
}
