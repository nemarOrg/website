/**
 * The archive-wide metadata tally, read for the page `/quality/metadata` (website#626): one GET of
 * nemar-cli's public `GET /datasets/quality/metadata` through the site's cached API read (the
 * service binding of ADR 0026; a stored copy stands in when the API fails, ADR 0025), checked by a
 * hand guard before a number of it is drawn. A body the guard rejects is a `shape` error, never
 * zeros; so is an answer whose buckets do not add up to its own count of public datasets.
 */

import { apiBase } from "../api-base";
import { UpstreamError, cachedJson, isRateLimited } from "../api-cache";
import { type Guard, kit } from "../quality-views/guards";
import { MAX_SAFE } from "../quality-views/read";
import {
  LEGACY_PROFILE_ID,
  METADATA_ARCHIVE_BUCKETS,
  METADATA_ARCHIVE_FORMAT,
  METADATA_ARCHIVE_PATH,
  type MetadataShares,
} from "./shares-contract";

const { eq, int, obj } = kit;

const count = int(0, MAX_SAFE);
/** `z.record(z.string(), count)`: an object whose every value is a count. */
const tally: Guard = (value) =>
  typeof value === "object" &&
  value !== null &&
  !Array.isArray(value) &&
  Object.values(value).every(count);
const item = obj({
  req: [...METADATA_ARCHIVE_BUCKETS],
  props: Object.fromEntries(METADATA_ARCHIVE_BUCKETS.map((b) => [b, count])),
});
const answer = obj({
  req: [
    "format",
    "datasets_public",
    "datasets_counted",
    "checker_versions",
    "item_set_versions",
    "items",
    "profiles",
  ],
  props: {
    format: eq(METADATA_ARCHIVE_FORMAT),
    datasets_public: count,
    datasets_counted: count,
    checker_versions: tally,
    item_set_versions: tally,
    items: (value) =>
      typeof value === "object" &&
      value !== null &&
      !Array.isArray(value) &&
      Object.values(value).every(item),
    profiles: obj({
      req: [LEGACY_PROFILE_ID],
      props: {
        [LEGACY_PROFILE_ID]: obj({
          req: ["datasets", "true_counts", "null_counts"],
          props: { datasets: count, true_counts: tally, null_counts: tally },
        }),
      },
    }),
  },
});

/**
 * Whether a parsed body is the tally the page can draw: the route's shape (open to members the
 * page does not read, as nemar-cli's schema is), no more datasets counted than public, each
 * element's buckets adding up to the public datasets, and no profile count above its denominator.
 */
export function sharesValid(value: unknown): value is MetadataShares {
  if (!answer(value)) return false;
  const s = value as MetadataShares;
  if (s.datasets_counted > s.datasets_public) return false;
  for (const buckets of Object.values(s.items)) {
    const sum = METADATA_ARCHIVE_BUCKETS.reduce((total, b) => total + buckets[b], 0);
    if (sum !== s.datasets_public) return false;
  }
  const profile = s.profiles[LEGACY_PROFILE_ID];
  for (const line of Object.keys(profile.true_counts)) {
    if (profile.true_counts[line] + (profile.null_counts[line] ?? 0) > profile.datasets) {
      return false;
    }
  }
  return true;
}

export type SharesErrorWord = "network" | "shape" | "status";
export type SharesOutcome =
  | { readonly kind: "ok"; readonly shares: MetadataShares }
  | {
      readonly kind: "error";
      readonly word: SharesErrorWord;
      /** The API said its budget is spent: a client waits a minute, not seconds. */
      readonly rateLimited: boolean;
    };

/** Marks the error the cached read throws for a 2xx body the guard rejected. */
const INVALID_BODY = "the archive tally's answer does not have the form this page reads";

/** The word for a failed read: the API answered an error, its body was refused, or nothing came. */
export function sharesFailure(err: unknown): SharesErrorWord {
  if (err instanceof UpstreamError) return "status";
  if (err instanceof Error && err.message === INVALID_BODY) return "shape";
  return "network";
}

/**
 * Whether the cached read has already logged this failure (`fetchBody` in `api-cache.ts`: a 429 or
 * 5xx answer, and a 2xx body it refused), so a failed render logs one line, never two. The 429
 * raised without a request (`asked` false) was logged by nobody, so it is logged here.
 */
export function readLoggedIt(err: unknown): boolean {
  if (err instanceof UpstreamError) {
    return err.asked && (err.status === 429 || err.status >= 500);
  }
  return sharesFailure(err) === "shape";
}

const TIMEOUT_MS = 5000;

/**
 * The tally, or the word for why there is none. Never throws. A failure is logged once, here or by
 * the cached read; a read the caller's own signal ended (a visitor who left) is not a failure of
 * the API and is not logged.
 */
export async function getMetadataShares(
  init: { signal?: AbortSignal } = {},
): Promise<SharesOutcome> {
  const timeout = AbortSignal.timeout(TIMEOUT_MS);
  try {
    const shares = await cachedJson<MetadataShares>(`${apiBase()}${METADATA_ARCHIVE_PATH}`, {
      signal: init.signal ? AbortSignal.any([init.signal, timeout]) : timeout,
      label: "metadata archive tally",
      accept: sharesValid,
      invalidBodyMessage: INVALID_BODY,
    });
    return { kind: "ok", shares };
  } catch (err) {
    const word = sharesFailure(err);
    if (!init.signal?.aborted && !readLoggedIt(err)) {
      console.error(`[quality-archive] the tally could not be read: ${word}`);
    }
    return { kind: "error", word, rateLimited: isRateLimited(err) };
  }
}
