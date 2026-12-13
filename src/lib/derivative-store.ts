/**
 * The public derivative store's host and the two links the site makes into it.
 *
 * The store answers the stored derivatives of public datasets, one folder each, at
 * `derivatives.nemar.org` in production and `derivatives-test.nemar.org` on staging.
 * Its host is derived from the data plane's (`resolveDataBase` in `data-base.ts`), so the staging
 * site links the staging store; any other data host (a local Worker, a preview) has no store and no link.
 *
 * The paths are the store's `/<dataset id>/` (the dataset's derivative folders) and `/k/<key>/`
 * (one derivative by its key, redirected to its folder), as nemar-cli's
 * `shared/contract/derivative-host.ts` declares them.
 *
 * The store lists only some derivatives (those of a direct run, stored and not past their date; ADR
 * 0178), so neither link is shown on what the page knows alone: each is shown only once the browser
 * has read the dataset's listing (`listedDerivativeKeys`) and found the key, or any folder, in it.
 * While the listing is unknown, or cannot be read, there is no link.
 */

import type { LicenseTier } from "./types";

/** The words of every link into the store. */
export const DERIVATIVE_FILES_LABEL = "Derivative files";

/** The store's origin for each data plane's host. */
const STORE_BY_DATA_HOST: Readonly<Record<string, string>> = Object.freeze({
  "data.nemar.org": "https://derivatives.nemar.org",
  "data-test.nemar.org": "https://derivatives-test.nemar.org",
});

/** A derivative key: 64 lowercase hexadecimal digits. */
const KEY_RE = /^[0-9a-f]{64}$/;

/** The store's origin for a data plane's base URL, or null when that data plane has no store. */
export function derivativeStoreBase(dataBase: string): string | null {
  let url: URL;
  try {
    url = new URL(dataBase);
  } catch {
    return null;
  }
  if (url.protocol !== "https:") return null;
  return Object.hasOwn(STORE_BY_DATA_HOST, url.host) ? STORE_BY_DATA_HOST[url.host] : null;
}

/**
 * The license tiers whose datasets may have public derivatives, copied from `OPEN_LICENSE_TIERS` in
 * nemar-cli's `backend/src/services/compute-outputs.ts`: the store answers nothing for a `noderiv` or
 * `unknown` dataset, so the page links it only for these, and fails closed on any other tier or none.
 */
export const OPEN_LICENSE_TIERS: ReadonlySet<LicenseTier> = new Set<LicenseTier>([
  "public",
  "attribution",
  "sharealike",
  "noncommercial",
]);

/** What the dataset page knows that decides whether the store lists the dataset. */
export interface DatasetStoreFacts {
  /** The recipes metadata.json's quality summary lists (`extensions.dataQuality.recipes`). */
  readonly recipes: readonly string[];
  /** The dataset's license tier, or none. */
  readonly tier: LicenseTier | null | undefined;
  /** An anonymous deposit: the store lists nothing that would name it. */
  readonly anonymous: boolean;
  /** Not published: the store lists only public datasets. */
  readonly unpublished: boolean;
}

/**
 * The store's listing of a dataset's derivative folders, `<store>/<dataset id>/`, a candidate link
 * when the dataset is published, not an anonymous deposit, has an open license tier and a quality
 * summary that lists a recipe; null otherwise, or without a store. The page shows a candidate only
 * once `listedDerivativeKeys` finds a folder in that listing.
 */
export function derivativeDatasetUrl(
  store: string | null,
  datasetId: string,
  facts: DatasetStoreFacts,
): string | null {
  const { recipes, tier, anonymous, unpublished } = facts;
  if (!store || anonymous || unpublished || recipes.length === 0) return null;
  if (!tier || !OPEN_LICENSE_TIERS.has(tier)) return null;
  return `${store}/${encodeURIComponent(datasetId)}/`;
}

/** The store's folder of one derivative by its key, `<store>/k/<key>/`; null without a store or for a malformed key. */
export function derivativeKeyUrl(store: string | null, key: string): string | null {
  return store && KEY_RE.test(key) ? `${store}/k/${key}/` : null;
}

/** The format of the store's `/<dataset id>/` answer (`DERIVATIVE_HOST_DATASET_FORMAT`). */
export const DERIVATIVE_DATASET_LISTING_FORMAT = "nemar.derivative-host-dataset.v1";

/**
 * The derivative keys a `/<dataset id>/` answer lists, or null when the body is not that answer
 * (another format, another dataset, or a folder without a well-formed key).
 */
export function readListedKeys(body: unknown, datasetId: string): ReadonlySet<string> | null {
  if (typeof body !== "object" || body === null) return null;
  const answer = body as { format?: unknown; dataset_id?: unknown; folders?: unknown };
  if (answer.format !== DERIVATIVE_DATASET_LISTING_FORMAT || answer.dataset_id !== datasetId) {
    return null;
  }
  if (!Array.isArray(answer.folders)) return null;
  const keys = new Set<string>();
  for (const folder of answer.folders) {
    const key = (folder as { key?: unknown } | null)?.key;
    if (typeof key !== "string" || !KEY_RE.test(key)) return null;
    keys.add(key);
  }
  return keys;
}

/** The listings asked for on this page, by URL: one request per dataset however often it is asked. */
const listings = new Map<string, Promise<ReadonlySet<string> | null>>();

/**
 * The keys the store lists for a dataset, read in the browser from `<store>/<dataset id>/` (the store
 * answers an allowlisted origin with CORS). An empty set when the store answers `not_found` (it lists
 * nothing for the dataset); null when the answer cannot be read (a network failure, another status,
 * another body), which the page treats as unknown and links nothing. A failed read is not kept, so a
 * later ask tries again.
 */
export function listedDerivativeKeys(
  store: string,
  datasetId: string,
  fetchImpl: typeof fetch = globalThis.fetch,
): Promise<ReadonlySet<string> | null> {
  const url = `${store}/${encodeURIComponent(datasetId)}/`;
  const held = listings.get(url);
  if (held) return held;
  const asked = (async (): Promise<ReadonlySet<string> | null> => {
    try {
      const response = await fetchImpl(url, {
        headers: { Accept: "application/json" },
        credentials: "omit",
      });
      if (response.status === 404) return new Set<string>();
      if (!response.ok) return null;
      return readListedKeys(await response.json(), datasetId);
    } catch {
      return null;
    }
  })();
  listings.set(url, asked);
  void asked.then((keys) => {
    if (keys === null && listings.get(url) === asked) listings.delete(url);
  });
  return asked;
}

/** Forget every listing read on this page (tests only). */
export function forgetListedDerivatives(): void {
  listings.clear();
}
