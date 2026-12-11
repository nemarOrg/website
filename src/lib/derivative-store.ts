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
 * The license tiers whose datasets may have public derivatives, as nemar-cli's `OPEN_LICENSE_TIERS`:
 * the store answers nothing for a `noderiv` or `unknown` dataset, so the page links it only for these,
 * and fails closed on any other tier or none.
 */
export const OPEN_LICENSE_TIERS: ReadonlySet<LicenseTier> = new Set<LicenseTier>([
  "public",
  "attribution",
  "sharealike",
  "noncommercial",
]);

/**
 * The store's listing of a dataset's derivative folders, `<store>/<dataset id>/`, linked when the
 * dataset's quality summary (metadata.json `extensions.dataQuality.recipes`) lists a recipe and its
 * license tier is open; null without a store, a recipe or an open tier.
 */
export function derivativeDatasetUrl(
  store: string | null,
  datasetId: string,
  recipes: readonly string[],
  tier: LicenseTier | null | undefined,
): string | null {
  if (!store || recipes.length === 0 || !tier || !OPEN_LICENSE_TIERS.has(tier)) return null;
  return `${store}/${encodeURIComponent(datasetId)}/`;
}

/** The store's folder of one derivative by its key, `<store>/k/<key>/`; null without a store or for a malformed key. */
export function derivativeKeyUrl(store: string | null, key: string): string | null {
  return store && KEY_RE.test(key) ? `${store}/k/${key}/` : null;
}
