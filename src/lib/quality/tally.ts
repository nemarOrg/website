/**
 * The Metadata panel's one-line tally (nemar-cli ADR 0146 decision 2; website#626): how many rows
 * show each word, in a fixed order, zero counts left out: the three values of a measured row
 * (present, declared as n/a, absent), then each other state. A count of states, never a score: it
 * holds no percentage, no fraction of the item set and no total. A placeholder is its own word,
 * never counted as present.
 */

import type { ElementResult } from "./axes";
import { qualityCopy } from "./copy";
import { ITEM_VALUES, QUALITY_STATES } from "./states";

export interface TallyEntry {
  /** The word the rows show: a value's or a state's, from the contract's copy. */
  readonly word: string;
  readonly count: number;
}

/** The rows of a panel by the word each shows, in the fixed order, zero counts left out. */
export function tally(elements: readonly Pick<ElementResult, "state" | "value">[]): TallyEntry[] {
  const out: TallyEntry[] = [];
  const add = (word: string, count: number) => {
    if (count > 0) out.push({ word, count });
  };
  for (const value of ITEM_VALUES) {
    add(
      qualityCopy(`value.${value}`),
      elements.filter((e) => e.state === "measured" && e.value === value).length,
    );
  }
  for (const state of QUALITY_STATES) {
    // A measured row without a value has no word of its own to count under but its state's.
    const rows =
      state === "measured"
        ? elements.filter((e) => e.state === "measured" && e.value === null)
        : elements.filter((e) => e.state === state);
    add(qualityCopy(`state_word.${state}`), rows.length);
  }
  return out;
}

/** The tally as one line, each part the contract's "{count} {word}". */
export function tallyText(entries: readonly TallyEntry[]): string {
  return entries
    .map((e) => qualityCopy("tally.part", { count: e.count, word: e.word }))
    .join(" · ");
}
