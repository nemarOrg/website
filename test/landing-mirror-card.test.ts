/**
 * Wiring guard for the landing page's OpenNeuro mirror card, source-level as
 * `test/landing-most-cited.test.ts` is (Astro pages have no rendering harness here).
 * `loadMirrorCard` (src/lib/openneuro-mirror-api.test.ts) decides shown, absent or failed and logs
 * a failure; `landingCacheControl` (src/lib/landing-cache.test.ts) turns a failure into the short
 * cache. This proves the page uses both and renders the card from the same read.
 */

import { describe, expect, it } from "vitest";
import INDEX from "../src/pages/index.astro?raw";

function withoutComments(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
}

describe("landing page OpenNeuro mirror card", () => {
  const code = withoutComments(INDEX);

  it("reads the card once, through loadMirrorCard over apiFetch with the decorative deadline", () => {
    expect(code.match(/loadMirrorCard\(/g)).toHaveLength(1);
    expect(code).toMatch(
      /loadMirrorCard\(\{\s*timeoutMs:\s*DECORATIVE_TIMEOUT_MS,\s*fetch:\s*apiFetch\s*\}\)/,
    );
    expect(code).not.toContain("fetchMirrorStats(");
  });

  it("binds that read to the value the card and the cache decision use", () => {
    expect(code).toMatch(/const mirrorPending = loadMirrorCard\(/);
    expect(code).toMatch(/const mirror = await mirrorPending;/);
    expect(code.match(/const mirror\b/g)).toHaveLength(1);
  });

  it("renders the card from that read", () => {
    expect(code).toMatch(/<OpenNeuroMirrorCard stats=\{mirror\.stats\} \/>/);
  });

  it("hands the read's state to the cache decision", () => {
    expect(code).toMatch(
      /Cache-Control",\s*landingCacheControl\(\{[^}]*mirror:\s*mirror\.state[^}]*\}\)/,
    );
  });
});
