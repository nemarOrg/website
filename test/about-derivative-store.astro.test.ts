/**
 * The about page's derivative store paragraph, rendered through Astro's container
 * (vitest.astro.config.ts): it names the store of the site's data plane and links its root,
 * the production store by default and the staging store on staging.
 */

import { experimental_AstroContainer as AstroContainer } from "astro/container";
import { afterEach, describe, expect, it, vi } from "vitest";
import About from "../src/pages/about.astro";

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
    expect(p).toContain("unreviewed canary");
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
