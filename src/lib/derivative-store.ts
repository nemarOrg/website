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
 * The store's listing of a dataset's derivative folders, `<store>/<dataset id>/`, linked when the
 * dataset is published, not an anonymous deposit, has an open license tier and a quality summary
 * that lists a recipe; null otherwise, or without a store.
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
