/**
 * The about page's derivative store paragraph, rendered through Astro's container
 * (vitest.astro.config.ts): it names the store of the site's data plane and links its root,
 * the production store by default and the staging store on staging. Then what the page says of the
 * results: they are beta, checked automatically and spot-checked, never "unreviewed".
 */

import { experimental_AstroContainer as AstroContainer } from "astro/container";
import { afterEach, describe, expect, it, vi } from "vitest";
import { BETA_RESULTS, RESULT_LOOKS_WRONG } from "../src/lib/beta-results";
import About from "../src/pages/about.astro";
import Support from "../src/pages/support.astro";

const container = await AstroContainer.create();
const paragraph = async (): Promise<string> => {
  const html = await container.renderToString(About);
  return /<p[^>]*data-derivative-store[^>]*>[\s\S]*?<\/p>/.exec(html)?.[0] ?? "";
};

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("the about page's derivative store paragraph", () => {
  it("names and links the production store for the production data plane", async () => {
    vi.stubEnv("PUBLIC_DATA_BASE_URL", "https://data.nemar.org");
    const p = await paragraph();
    expect(p).toMatch(/<code[^>]*>derivatives\.nemar\.org<\/code>/);
    expect(p).toContain('href="https://derivatives.nemar.org/"');
    // The store holds a direct run's products, not every pipeline derivative.
    expect(p).toContain("direct processing runs");
    expect(p).toContain("not every derivative");
  });

  it("names and links the staging store on staging", async () => {
    vi.stubEnv("PUBLIC_DATA_BASE_URL", "https://data-test.nemar.org");
    const p = await paragraph();
    expect(p).toMatch(/<code[^>]*>derivatives-test\.nemar\.org<\/code>/);
    expect(p).toContain('href="https://derivatives-test.nemar.org/"');
  });

  it("names the production host without a link on any other data plane", async () => {
    vi.stubEnv("PUBLIC_DATA_BASE_URL", "http://127.0.0.1:8787/data");
    const p = await paragraph();
    expect(p).toMatch(/<code[^>]*>derivatives\.nemar\.org<\/code>/);
    expect(p).not.toContain("href=");
  });
});

describe("what the about page says of the pipelines' results", () => {
  it("calls them beta, says how they are checked and links support", async () => {
    const html = await container.renderToString(About);
    const note = /<p[^>]*data-beta-results[^>]*>([\s\S]*?)<\/p>/.exec(html)?.[1] ?? "";
    const text = note.replace(/<[^>]*>/g, "").replace(/\s+/g, " ");
    expect(text).toContain("are in beta");
    expect(text).toContain("checked automatically and spot-checked");
    expect(text).toContain("not every recording has been looked at by a person");
    expect(note).toMatch(/<a href="\/support"[^>]*>send a support ticket<\/a>/);
    expect(html).not.toMatch(/unreviewed|canary/i);
  });

  it("the support page has an entry for a pipeline result, in the same words", async () => {
    const plain = (html: string) =>
      html
        .replace(/<[^>]*>/g, "")
        .replace(/&#39;|&#x27;/g, "'")
        .replace(/\s+/g, " ");
    const html = await container.renderToString(Support);
    const entry =
      /<article[^>]*data-support-pipeline-result[^>]*>([\s\S]*?)<\/article>/.exec(html)?.[1] ?? "";
    expect(entry).toContain('href="mailto:support@nemar.org"');
    expect(plain(entry)).toContain("every email opens a support ticket");
    const about = plain(await container.renderToString(About));
    for (const words of [BETA_RESULTS, RESULT_LOOKS_WRONG]) {
      expect(plain(entry)).toContain(words);
      expect(about).toContain(words);
    }
  });
});
