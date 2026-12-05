/**
 * The dataset-version stale qualifier (nemar-cli ADR 0146 decision 12: `stale` is derived on read
 * from provenance, never stored). A summary computed on an older dataset version than the current
 * one gets a note, and so does a record written by an older checker than the inventory's current
 * one (`checkerStale`; the Signal cards' recipes take theirs with phase 2b).
 */

export interface StaleNote {
  /** The version the summary was computed on, without a leading `v`, or null when unrecorded. */
  readonly recorded: string | null;
  /** The current version, without a leading `v`. */
  readonly current: string;
}

const SEMVER = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;
const bare = (version: string): string => (version.startsWith("v") ? version.slice(1) : version);

/** -1, 0 or 1 for two plain `MAJOR.MINOR.PATCH` versions. */
function compareSemver(a: RegExpExecArray, b: RegExpExecArray): number {
  for (let i = 1; i <= 3; i++) {
    const d = Number(a[i]) - Number(b[i]);
    if (d !== 0) return Math.sign(d);
  }
  return 0;
}

/**
 * The note for a summary recorded on `recorded` when `current` is the dataset's latest version, or
 * null for none. One leading `v` is stripped from both. No current version, or equal versions, give
 * no note; two semantic versions give a note only when the recorded one is older; any other
 * difference gives a note; an unrecorded version gives a note naming only the current one.
 */
export function staleNote(recorded: string | null, current: string | null): StaleNote | null {
  if (current === null) return null;
  const now = bare(current);
  if (recorded === null) return { recorded: null, current: now };
  const then = bare(recorded);
  if (then === now) return null;
  const a = SEMVER.exec(then);
  const b = SEMVER.exec(now);
  if (a && b) return compareSemver(a, b) < 0 ? { recorded: then, current: now } : null;
  return { recorded: then, current: now };
}

/** A record written by another version of its producer than the inventory's current one. */
export interface CheckerStale {
  /** The producer's id (a checker or a validator), which only a "How this was computed" footer prints. */
  readonly name: string;
  readonly recorded: string;
  readonly current: string;
}

/**
 * The note for a record written by version `recorded` of producer `name` when the inventory's
 * current version is `current`, or null for none: no declared current version, or equal versions,
 * give none; two semantic versions give a note only when the recorded one is older; any other
 * difference gives a note.
 */
export function checkerStale(
  name: string,
  recorded: string,
  current: string | null,
): CheckerStale | null {
  if (current === null || recorded === current) return null;
  const a = SEMVER.exec(recorded);
  const b = SEMVER.exec(current);
  if (a && b && compareSemver(a, b) >= 0) return null;
  return { name, recorded, current };
}
