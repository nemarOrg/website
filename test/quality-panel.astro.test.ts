/**
 * The per-recording quality panel's server markup (`components/quality/QualityPanel.astro`) and
 * its tab in DatasetTabs, rendered through Astro's container (vitest.astro.config.ts): the
 * Recording quality tab and its panel exist only when the page names a recipe, the panel carries
 * the dataset, version, recipe and data plane the island reads, its tabs follow TABS with the
 * first selected and Other hidden, and without script it says it needs it.
 * And the two Derivative files links, both rendered hidden: the dataset's folder list under the tabs
 * when the page names one, shown in the browser once the store's listing names a folder, and the
 * panel's, which gets its address from a record's key once the listing names that key.
 */

import { experimental_AstroContainer as AstroContainer } from "astro/container";
import { describe, expect, it } from "vitest";
import DatasetTabs from "../src/components/DatasetTabs.astro";
import PANEL from "../src/components/quality/QualityPanel.astro?raw";
import type { TableModel } from "../src/lib/quality-views/model";
import { HASH_PREFIX, TABS } from "../src/lib/quality-views/panel-model";
import { renderRefusal } from "../src/lib/quality-views/render/index";
import { renderTable } from "../src/lib/quality-views/render/table";
import { walk } from "../src/lib/quality-views/tree";

const container = await AstroContainer.create();
const render = (props: Record<string, unknown>) =>
  container.renderToString(DatasetTabs, {
    props: { datasetId: "nm000001", version: "v1.0.0", ...props },
  });

describe("the Recording quality tab", () => {
  it("is absent when the page names no recipe", async () => {
    const html = await render({ recordingQuality: null });
    expect(html).not.toContain("Recording quality");
    expect(html).not.toContain("data-quality-panel");
  });

  it("holds the panel's markup, with what the island reads", async () => {
    const html = await render({
      recordingQuality: { recipe: "nemar-ica", dataBase: "https://data.example.invalid" },
    });
    expect(html).toContain(">\n        Recording quality");
    const panel = /<section[^>]*data-quality-panel[^>]*>/.exec(html)?.[0] ?? "";
    expect(panel).toContain('data-id="nm000001"');
    expect(panel).toContain('data-version="v1.0.0"');
    expect(panel).toContain('data-recipe="nemar-ica"');
    expect(panel).toContain('data-base="https://data.example.invalid"');
    const tabs = [...html.matchAll(/<button[^>]*data-qp-tab="([a-z]+)"[^>]*>/g)];
    expect(tabs.map((m) => m[1])).toEqual(TABS.map((t) => t.id));
    expect(tabs[0][0]).toContain('aria-selected="true"');
    expect(tabs[TABS.findIndex((t) => t.id === "other")][0]).toContain("hidden");
    expect(html.match(/data-qp-panel="/g)?.length).toBe(TABS.length);
    expect(html).toContain("need JavaScript");
    // The panel's tab list is its own: the summary's script binds only `.dtabs__list`.
    expect(html).toContain('class="qp__tabs" role="tablist"');
    // The tab owns the panel's deep link: a page loaded with `#quality...` opens it
    // (lib/dataset-tabs.ts), whichever script runs first.
    const rq = /<button[^>]*data-quality-tab[^>]*>/.exec(html)?.[0] ?? "";
    expect(rq).toContain(`data-hash-prefix="${HASH_PREFIX}"`);
  });

  it("holds the beta note, hidden until a view shows a drawing or a table", async () => {
    const html = await render({
      recordingQuality: { recipe: "nemar-ica", dataBase: "https://data.example.invalid" },
    });
    expect(html).toMatch(/<div class="qp__beta"[^>]*>\s*<p[^>]*data-beta-results/);
    const css = PANEL.replace(/\s+/g, " ");
    expect(css).toContain(".qp__beta { display: none; }");
    expect(css).toContain(
      ".qp:has(.qp-view :is(.qv-drawing, .qv-table)) .qp__beta { display: block; }",
    );
    // A refused view, as the panel draws it, holds neither; a table view does.
    const ctx = { id: "x", caption: "c", kind: "nemar.table", kindVersion: 1 };
    const refused = [...walk(renderRefusal("view_digest_mismatch", [], ctx))];
    const shown = /\bqv-(drawing|table)\b/;
    expect(refused.some((e) => shown.test(e.attrs.class ?? ""))).toBe(false);
    const table = { type: "table", columns: [{ name: "a", unit: null }], rows: [["1"]] };
    const drawn = [...walk(renderTable(table as unknown as TableModel, [], ctx))];
    expect(drawn.some((e) => shown.test(e.attrs.class ?? ""))).toBe(true);
  });

  it("is absent without a version, which the panel needs", async () => {
    const html = await render({
      version: null,
      recordingQuality: { recipe: "nemar-ica", dataBase: "https://data.example.invalid" },
    });
    expect(html).not.toContain("data-quality-panel");
    expect(html).not.toContain("Recording quality");
  });
});

describe("the derivative files links", () => {
  it("renders the dataset's folder list hidden, for the browser to show once the store lists a folder", async () => {
    const html = await render({
      derivativeFiles: {
        href: "https://derivatives.nemar.org/nm000001/",
        store: "https://derivatives.nemar.org",
      },
    });
    const holder = /<p[^>]*class="dtabs__files"[^>]*>/.exec(html)?.[0] ?? "";
    expect(holder).toMatch(/\shidden[\s>]/);
    expect(holder).toContain("data-derivative-files");
    expect(holder).toContain('data-store="https://derivatives.nemar.org"');
    expect(holder).toContain('data-dataset="nm000001"');
    const link =
      /<a href="https:\/\/derivatives\.nemar\.org\/nm000001\/"[^>]*>([\s\S]*?)<\/a>/.exec(html);
    expect(link?.[0]).toContain('target="_blank"');
    expect(link?.[0]).toContain('rel="noopener noreferrer external"');
    expect(link?.[1]).toContain("Derivative files");
  });

  it("links nothing when the page names no folder list", async () => {
    const html = await render({ derivativeFiles: null });
    expect(html).not.toContain("dtabs__files");
  });

  it("hands the panel the store, whose link starts hidden until a record names its key", async () => {
    const html = await render({
      recordingQuality: {
        recipe: "nemar-ica",
        dataBase: "https://data-test.nemar.org",
        store: "https://derivatives-test.nemar.org",
      },
    });
    const panel = /<section[^>]*data-quality-panel[^>]*>/.exec(html)?.[0] ?? "";
    expect(panel).toContain('data-store="https://derivatives-test.nemar.org"');
    const link = /<a[^>]*data-qp-files[^>]*>([^<]*)<\/a>/.exec(html);
    expect(link?.[0]).toContain("hidden");
    expect(link?.[0]).not.toContain("href");
    expect(link?.[1]).toBe("Derivative files");
    // Two links say "Derivative files"; the panel's names its recording for a screen reader.
    expect(link?.[0]).toContain(
      'aria-label="Derivative files of this recording (opens in a new tab)"',
    );
    expect(link?.[0]).toContain('target="_blank"');
    expect(link?.[0]).toContain('rel="noopener noreferrer external"');
  });

  it("gives the panel no store when the page has none", async () => {
    const html = await render({
      recordingQuality: { recipe: "nemar-ica", dataBase: "https://data.example.invalid" },
    });
    const panel = /<section[^>]*data-quality-panel[^>]*>/.exec(html)?.[0] ?? "";
    expect(panel).not.toContain("data-store");
  });
});
