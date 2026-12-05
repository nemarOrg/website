/**
 * The archive page's body rendered through Astro's container (vitest.astro.config.ts), from the
 * answer captured from nemar-cli's real route and from a failed read. The page itself only reads
 * the tally and sets the cache header; its layout is checked in a browser by
 * e2e/metadata-archive.spec.ts.
 */

import { experimental_AstroContainer as AstroContainer } from "astro/container";
import { describe, expect, it } from "vitest";
import MetadataArchive from "../src/components/quality/MetadataArchive.astro";
import type { MetadataShares } from "../src/lib/quality/shares-contract";
import { nodeFs, repoPath } from "./node";
import { capturedArchive } from "./quality-tab-fixtures";

const fs = await nodeFs();
const container = await AstroContainer.create();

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
      props: { outcome: { kind: "error", word: "status" } },
    });
    expect(html).toContain(
      "The archive counts are not available right now, so no number is shown.",
    );
    expect(html.match(/class="qa-row"/g)).toHaveLength(13);
    expect(html).not.toContain("qa-seg ");
    expect(html).not.toMatch(/of \d+ datasets/);
  });

  it("the page reads the tally once, never caches a failure, and is in the sitemap", () => {
    const page = fs.readFileSync(repoPath("src/pages/quality/metadata.astro"), "utf8");
    expect(page.match(/getMetadataShares\(/g)).toHaveLength(1);
    expect(page).toMatch(
      /outcome\.kind === "ok" \? "public, max-age=60, s-maxage=300" : "no-store"/,
    );
    expect(fs.readFileSync(repoPath("src/lib/sitemap.ts"), "utf8")).toContain(
      '"/quality/metadata"',
    );
  });
});
