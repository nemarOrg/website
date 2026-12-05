/**
 * The archive page rendered through Astro's container (vitest.astro.config.ts): its body
 * (`MetadataArchive`) from the answer captured from nemar-cli's real route and from a failed read,
 * and the page itself (`src/pages/quality/metadata.astro`) over a `fetch` that answers what the API
 * could, for its status and headers: 200 and cacheable on an answer; 503 with `Retry-After`, never
 * stored, on a failed read. Its layout is checked in a browser by e2e/metadata-archive.spec.ts.
 */

import { experimental_AstroContainer as AstroContainer } from "astro/container";
import { afterEach, describe, expect, it, vi } from "vitest";
import MetadataArchive from "../src/components/quality/MetadataArchive.astro";
import { resetApiCacheStateForTests } from "../src/lib/api-cache";
import type { MetadataShares } from "../src/lib/quality/shares-contract";
import Page from "../src/pages/quality/metadata.astro";
import { nodeFs, repoPath } from "./node";
import { capturedArchive } from "./quality-tab-fixtures";

const fs = await nodeFs();
const container = await AstroContainer.create();
const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
  resetApiCacheStateForTests();
  vi.restoreAllMocks();
});

/** The page's response when the API answers `make()`; the number of requests it made. */
async function served(make: () => Response): Promise<{ response: Response; asked: number }> {
  let asked = 0;
  globalThis.fetch = (async () => {
    asked++;
    return make();
  }) as unknown as typeof fetch;
  vi.spyOn(console, "error").mockImplementation(() => {});
  const response = await container.renderToResponse(Page, {
    request: new Request("https://nemar.org/quality/metadata"),
  });
  return { response, asked };
}

describe("the archive page's response", () => {
  it("an answer: 200, cacheable for the route's five minutes, read once", async () => {
    const { response, asked } = await served(() => new Response(capturedArchive().text));
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("public, max-age=60, s-maxage=300");
    expect(response.headers.get("Retry-After")).toBeNull();
    expect(asked).toBe(1);
    expect(await response.text()).toContain("Checked 8 of 10 public datasets.");
  });

  it.each([
    ["the route is not there yet (404)", 404, "15"],
    ["the API is struggling (503)", 503, "15"],
    ["the API's budget is spent (429)", 429, "60"],
  ] as const)("%s: 503 with Retry-After, never stored", async (_name, status, retryAfter) => {
    const { response } = await served(() => new Response("{}", { status }));
    expect(response.status).toBe(503);
    expect(response.headers.get("Retry-After")).toBe(retryAfter);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    const html = await response.text();
    expect(html).toContain("The archive counts are not available right now");
    expect(html).not.toMatch(/of \d+ datasets/);
  });

  it("a body the page cannot read: 503, never stored", async () => {
    const { response } = await served(() => new Response('{"format":"other"}'));
    expect(response.status).toBe(503);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(await response.text()).toContain("a form this page cannot read");
  });
});

describe("the archive page", () => {
  it("an answer: the title, the coverage, a bar and a count per item, the data table", async () => {
    const shares = JSON.parse(capturedArchive().text) as MetadataShares;
    const html = await container.renderToString(MetadataArchive, {
      props: { outcome: { kind: "ok", shares } },
    });
    expect(html).toContain("<h1>Metadata completeness across NEMAR</h1>");
    expect(html).toContain("Checked 8 of 10 public datasets.");
    expect(html.match(/class="qa-row"/g)).toHaveLength(13);
    expect(html).toContain("5 of 10 datasets");
    expect(html).toContain("<summary>Data table</summary>");
    expect(html).not.toContain("%");
    expect(html).not.toMatch(/\b(nm|on)\d{6}\b/);
  });

  it("a failed read: one sentence, the rows grayed, no digit in a count", async () => {
    const html = await container.renderToString(MetadataArchive, {
      props: { outcome: { kind: "error", word: "status", rateLimited: false } },
    });
    expect(html).toContain(
      "The archive counts are not available right now, so no number is shown.",
    );
    expect(html.match(/class="qa-row"/g)).toHaveLength(13);
    expect(html).not.toContain("qa-seg ");
    expect(html).not.toMatch(/of \d+ datasets/);
  });

  it("the page is in the sitemap", () => {
    expect(fs.readFileSync(repoPath("src/lib/sitemap.ts"), "utf8")).toContain(
      '"/quality/metadata"',
    );
  });
});
