import { derivativeKeyUrl, listedDerivativeKeys } from "../derivative-store";

/** Show the recording's link only if the public store lists its derivative. */
export async function showDerivativeFiles(
  link: HTMLAnchorElement,
  store: string,
  datasetId: string,
  key: string,
  signal: AbortSignal,
  fetchImpl?: typeof fetch,
): Promise<void> {
  if (signal.aborted) return;
  const href = derivativeKeyUrl(store, key);
  if (!href) return;
  const listed = await listedDerivativeKeys(store, datasetId, fetchImpl);
  if (signal.aborted || !listed?.has(key)) return;
  link.href = href;
  link.hidden = false;
}
