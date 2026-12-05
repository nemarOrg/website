/**
 * `getMetadataShares` at the level of the HTTP answer (`src/lib/quality/shares-api.ts`;
 * website#626), in the style of `src/lib/api-cache.test.ts`: the real client and the real cached
 * read, over a `fetch` that answers what the API could. Each condition has an outcome, never a
 * throw, and exactly one log line, whoever writes it; a visitor who left is not logged at all.
 */

import { afterEach, describe, expect, it, vi } from "vitest";
import { resetApiCacheStateForTests } from "../src/lib/api-cache";
import { getMetadataShares } from "../src/lib/quality/shares-api";
import { METADATA_ARCHIVE_PATH } from "../src/lib/quality/shares-contract";
import { capturedArchive } from "./quality-tab-fixtures";

const originalFetch = globalThis.fetch;
const originalCaches = (globalThis as { caches?: unknown }).caches;

afterEach(() => {
  globalThis.fetch = originalFetch;
  (globalThis as { caches?: unknown }).caches = originalCaches;
  resetApiCacheStateForTests();
  vi.restoreAllMocks();
});

/** Answers every fetch with `make()` and records what was asked. */
function respondWith(make: (init: RequestInit) => Response | Promise<Response>) {
  const urls: string[] = [];
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    urls.push(String(input));
    return make(init ?? {});
  }) as unknown as typeof fetch;
  return { calls: () => urls.length, urls };
}

/** A stand-in for the platform's Cache, keyed by URL like the real one (as in api-cache.test.ts). */
function fakePlatformCache() {
  const entries = new Map<string, Response>();
  return {
    entries,
    async match(request: Request) {
      return entries.get(request.url)?.clone();
    },
    async put(request: Request, response: Response) {
      entries.set(request.url, response);
    },
    async delete(request: Request) {
      return entries.delete(request.url);
    },
  };
}

const BODY = capturedArchive().text;
const ok = (body: string) =>
  new Response(body, { status: 200, headers: { "Content-Type": "application/json" } });
const status = (code: number, text: string) =>
  new Response(JSON.stringify({ error: "x" }), { status: code, statusText: text });
/** The lines written to the error log, so a test can count them. */
const errorLog = () => vi.spyOn(console, "error").mockImplementation(() => {});

describe("getMetadataShares: an answer", () => {
  it("asks the route once and returns the tally the API served", async () => {
    const log = errorLog();
    const api = respondWith(() => ok(BODY));
    const outcome = await getMetadataShares();
    expect(api.urls).toEqual([`https://api.nemar.org${METADATA_ARCHIVE_PATH}`]);
    expect(outcome).toEqual({ kind: "ok", shares: JSON.parse(BODY) });
    expect(log).not.toHaveBeenCalled();
  });
});

describe("getMetadataShares: a failed read is an outcome with one log line", () => {
  it.each([
    [404, "Not Found", false],
    [500, "Internal Server Error", false],
    [503, "Service Unavailable", false],
    [429, "Too Many Requests", true],
  ] as const)("%i: the word is status", async (code, text, rateLimited) => {
    const log = errorLog();
    respondWith(() => status(code, text));
    await expect(getMetadataShares()).resolves.toEqual({
      kind: "error",
      word: "status",
      rateLimited,
    });
    expect(log).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["a body that is not JSON", "<html>gateway timeout</html>"],
    ["an error envelope served as 200", '{"error":"quality_archive_unavailable"}'],
    ["null", "null"],
    [
      "buckets that do not add up",
      JSON.stringify({ ...JSON.parse(BODY), datasets_public: 11, datasets_counted: 8 }),
    ],
  ] as const)("%s: the word is shape", async (_name, body) => {
    const log = errorLog();
    respondWith(() => ok(body));
    await expect(getMetadataShares()).resolves.toEqual({
      kind: "error",
      word: "shape",
      rateLimited: false,
    });
    expect(log).toHaveBeenCalledTimes(1);
  });

  it("no answer at all: the word is network", async () => {
    const log = errorLog();
    respondWith(() => {
      throw new TypeError("fetch failed");
    });
    await expect(getMetadataShares()).resolves.toEqual({
      kind: "error",
      word: "network",
      rateLimited: false,
    });
    expect(log).toHaveBeenCalledTimes(1);
    expect(log.mock.calls[0][0]).toBe("[quality-archive] the tally could not be read: network");
  });

  it("the 429 that stands in while the API is left alone: not asked again, and still logged once", async () => {
    (globalThis as { caches?: unknown }).caches = { default: fakePlatformCache() };
    const log = errorLog();
    const api = respondWith(() => status(429, "Too Many Requests"));
    await getMetadataShares();
    expect(api.calls()).toBe(1);
    expect(log).toHaveBeenCalledTimes(1);
    expect(log.mock.calls[0][0]).toMatch(/^\[api\] .*429 Too Many Requests$/);

    // Within the minute the cached read answers 429 itself, without a request and without a line.
    const outcome = await getMetadataShares();
    expect(api.calls()).toBe(1);
    expect(outcome).toEqual({ kind: "error", word: "status", rateLimited: true });
    expect(log).toHaveBeenCalledTimes(2);
    expect(log.mock.calls[1][0]).toBe("[quality-archive] the tally could not be read: status");
  });
});

describe("getMetadataShares: a visitor who left", () => {
  it("is not logged when the caller's own signal ended the read", async () => {
    const log = errorLog();
    const leaving = new AbortController();
    respondWith(
      (init) =>
        new Promise<Response>((_resolve, reject) => {
          init.signal?.addEventListener("abort", () => reject(init.signal?.reason));
          leaving.abort();
        }),
    );
    await expect(getMetadataShares({ signal: leaving.signal })).resolves.toEqual({
      kind: "error",
      word: "network",
      rateLimited: false,
    });
    expect(log).not.toHaveBeenCalled();
  });

  it("is not logged when the visitor had left before the read began", async () => {
    const log = errorLog();
    const api = respondWith(() => ok(BODY));
    const outcome = await getMetadataShares({ signal: AbortSignal.abort() });
    expect(outcome.kind).toBe("error");
    expect(api.calls()).toBe(0);
    expect(log).not.toHaveBeenCalled();
  });

  it("a read the caller's signal did not end is still logged", async () => {
    const log = errorLog();
    respondWith(() => {
      throw new TypeError("fetch failed");
    });
    await getMetadataShares({ signal: new AbortController().signal });
    expect(log).toHaveBeenCalledTimes(1);
  });
});
