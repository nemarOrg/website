/**
 * State marks (`.rules/ui-data-display.md` rule 9): a glyph and a word or sentence, never gray
 * alone; the glyph is decoration (`aria-hidden`) and the words carry the state. Words come from the
 * contract's copy; looks from `states.ts`.
 */

import { type Element, h } from "../../quality-views/tree";
import type { ElementResult, PanelBanner } from "../axes";
import { qualityCopy } from "../copy";
import { STALE_GLYPH, STATE_LOOK, VALUE_LOOK } from "../states";
import type { StaleNote } from "../version";

/** A glyph, as decoration: the words beside it carry the state. */
export const glyph = (text: string): Element =>
  h("span", { class: "dq-glyph", "aria-hidden": "true" }, text);

/**
 * An element's mark: a measured value's glyph and word, or a state's glyph and its sentence (the
 * state word when the banner already says why). Null for a plain measured metric with no value.
 */
export function stateMark(result: ElementResult): Element | null {
  if (result.state === "measured") {
    if (result.value === null) return null;
    const look = VALUE_LOOK[result.value];
    return h(
      "span",
      { class: `dq-mark ${look.cls}` },
      glyph(look.glyph),
      h("span", { class: "dq-word" }, qualityCopy(`value.${result.value}`)),
    );
  }
  const look = STATE_LOOK[result.state];
  return h(
    "span",
    { class: `dq-mark ${look.cls}` },
    glyph(look.glyph),
    h("span", { class: "dq-word" }, result.sentence ?? qualityCopy(`state_word.${result.state}`)),
  );
}

/** A panel's one banner. */
export function banner(panel: PanelBanner): Element {
  const look = STATE_LOOK[panel.state];
  return h(
    "p",
    { class: `dq-banner ${look.cls}`, role: "note", "data-state": panel.state },
    glyph(look.glyph),
    h("span", {}, panel.sentence),
  );
}

/** The dataset-version stale qualifier, in a card's header. */
export function staleMark(note: StaleNote): Element {
  const sentence =
    note.recorded === null
      ? qualityCopy("qualifier.stale_unrecorded", { current_version: note.current })
      : qualityCopy("qualifier.stale_dataset", {
          old_version: note.recorded,
          current_version: note.current,
        });
  return h("p", { class: "dq-stale" }, glyph(STALE_GLYPH), h("span", {}, sentence));
}

/** A one-line qualifier with the not-supported glyph ("Not supported for MEG yet."). */
export function notSupportedMark(sentence: string): Element {
  return h(
    "p",
    { class: `dq-qualifier ${STATE_LOOK.not_supported.cls}` },
    glyph(STATE_LOOK.not_supported.glyph),
    h("span", {}, sentence),
  );
}

/**
 * The state sentences of a tile's or panel's rows, each said once (`.rules/ui-data-display.md`
 * rule 9: never repeat the state text in every cell). Each row keeps its glyph and word; the
 * sentence it shares with other rows appears here a single time. Null when there is none.
 */
export function stateNotes(results: readonly ElementResult[]): Element | null {
  const seen = new Set<string>();
  const notes: Element[] = [];
  for (const r of results) {
    if (r.state === "measured" || r.sentence === null || seen.has(r.sentence)) continue;
    seen.add(r.sentence);
    const mark = stateMark(r);
    if (mark) notes.push(h("li", {}, mark));
  }
  return notes.length > 0 ? h("ul", { class: "dq-notes" }, ...notes) : null;
}

/** A row's short mark: its glyph and state word, its sentence left to `stateNotes`. */
export function shortMark(result: ElementResult): Element | null {
  if (result.state === "measured") return stateMark(result);
  return stateMark({ ...result, sentence: null });
}
