/**
 * The Data quality tab rendered through Astro's container (vitest.astro.config.ts), from
 * evaluateQuality over the documents captured from nemar-cli's real metadata route (edited only as
 * parsed copies): not processed, MEG, refused, shown, stale, anonymous, and the three integrity
 * facts. The layout itself is checked in a browser by e2e/data-quality-tab.spec.ts.
 */

import { experimental_AstroContainer as AstroContainer } from "astro/container";
import { describe, expect, it } from "vitest";
import DataQualityTab from "../src/components/quality/DataQualityTab.astro";
import { type QualityInput, evaluateQuality } from "../src/lib/quality/axes";
import {
  type Loose,
  type MetadataWorld,
  documentOf,
  inputOf,
  metadataInputOf,
} from "./quality-tab-fixtures";

const container = await AstroContainer.create();
async function render(name: string, over: Partial<QualityInput> = {}): Promise<string> {
  return container.renderToString(DataQualityTab, {
    props: { page: evaluateQuality(inputOf(name, over)), idPrefix: "t" },
  });
}
const count = (html: string, pattern: RegExp) => html.match(pattern)?.length ?? 0;
const banners = (html: string) =>
  [...html.matchAll(/<p class="dq-banner [^"]*" role="note" data-state="([a-z_]+)"/g)].map(
    (m) => m[1],
  );

describe("the Data quality tab", () => {
  it("an EEG dataset with no summary: three grayed panels, one banner each", async () => {
    const html = await render("canary-only");
    expect(count(html, /class="dq-panel /g)).toBe(3);
    expect(count(html, /dq-grey/g)).toBeGreaterThanOrEqual(3);
    expect(banners(html)).toEqual(["not_processed", "not_processed", "not_processed"]);
    expect(html).toContain("Signal quality is coming soon for this dataset.");
    expect(html).toContain("Metadata completeness is coming soon for this dataset.");
    expect(html).toContain("Annotation quality is coming soon for this dataset.");
    // The full layout, grayed: placeholder ring and donut tracks, flat sparkline tracks.
    expect(count(html, /dq-track--placeholder/g)).toBe(4);
    expect(html).toContain("dq-spark-track--placeholder");
    expect(html).not.toContain("dq-spark-bar");
  });

  it("a MEG dataset: Signal not supported, Metadata not processed, and the two look different", async () => {
    const html = await render("canary-only", { modalities: ["MEG"] });
    expect(banners(html)).toEqual(["not_supported", "not_processed", "not_processed"]);
    expect(html).toContain(
      "Signal quality is not available for MEG yet: NEMAR assesses EEG today.",
    );
    expect(html).toContain("dq-grey--not_supported");
    expect(html).not.toMatch(/dq-panel--signal[^"]*dq-grey--not_processed/);
  });

  it("a refused summary: its sentence in the Signal banner of the same layout", async () => {
    const doc = documentOf("spread");
    doc.extensions.dataQuality.recipes["nemar-ica"].counts.total = 7;
    const html = await render("spread", { document: doc });
    expect(banners(html)[0]).toBe("failed");
    expect(html).toContain("its counts of recordings do not add up to the number discovered.");
    expect(html).not.toContain("dq-spark-bar");
  });

  it("a shown summary: D1 to D4 with coverage, the Numbers and the footer", async () => {
    const html = await render("spread");
    expect(banners(html)).toEqual(["not_processed", "not_processed"]);
    expect(html).toContain("Summaries cover the 3 recordings that were processed.");
    expect(html).toContain("dq-seg--passed");
    expect(html).toContain("dq-spark-bar");
    expect(html).toContain("1 of 6 recordings");
    expect(html).toContain(">Numbers</summary>");
    expect(html).toContain(">How this was computed</summary>");
    expect(html).toContain("<code>channelsInterpolated</code>");
  });

  it("a stale summary names both versions", async () => {
    const html = await render("spread", { currentVersion: "v1.2.0" });
    expect(html).toContain("Computed on dataset 1.0.0; the current version is 1.2.0.");
  });

  it("an anonymous deposit: every panel withheld", async () => {
    const doc = documentOf("spread");
    doc.anonymous = true;
    const html = await render("spread", { document: doc });
    expect(banners(html)).toEqual(["withheld", "withheld", "withheld"]);
    expect(html).toContain(
      "Signal quality is withheld: this is an anonymous deposit, so its quality is not shown.",
    );
  });

  it.each([
    [1, "All data files are present."],
    [0, "500 B of 1000 B of data are present."],
    [null, "Data presence has not been audited for this version."],
  ] as const)("integrity %s", async (dataComplete, sentence) => {
    const html = await render("spread", {
      integrity: { dataComplete, bytesPresent: 500, fileSize: 1000 },
    });
    expect(html).toContain(sentence);
    // The catalog stores bytes: never sizes in the copy's sentence about file counts.
    expect(html).not.toMatch(/\d+ B of \d+ B data files/);
  });
});

describe("the Metadata panel and the conformance line, through the component", () => {
  const renderWorld = async (name: MetadataWorld, over: Partial<QualityInput> = {}) =>
    container.renderToString(DataQualityTab, {
      props: { page: evaluateQuality(metadataInputOf(name, over)), idPrefix: "t" },
    });

  it("a full dataset: every row present or not processed, a tally, a passing validation", async () => {
    const html = await renderWorld("eeg-full");
    expect(banners(html)).toEqual(["not_processed", "not_processed"]);
    expect(html).toContain("11 present · 2 not processed");
    expect(html).toContain("Passes the BIDS validator 3.0.2 with 0 warnings.");
    expect(html).toContain("6 of 6 recordings");
    expect(html).not.toContain("dq-fix");
  });

  it("a partial dataset: placeholders apart from present, with their fixes", async () => {
    const html = await renderWorld("eeg-partial");
    expect(html).toContain("2 present · 8 declared as n/a · 1 absent · 2 not processed");
    expect(html).toContain("Add EthicsApprovals to dataset_description.json.");
    expect(html).toContain('href="https://docs.nemar.org/quality/metadata#ethics-approval"');
  });

  it("a mirror: fixes read upstream, and the failing validation lists its codes", async () => {
    const html = await renderWorld("mirror");
    expect(html).toContain("fix upstream (mirror): Add a README to the dataset root.");
    expect(html).not.toContain("docs.nemar.org/quality/metadata");
    expect(html).toContain("Fails the BIDS validator 3.0.2: 2 errors, 2 warnings.");
    expect(html).toContain("<code>FILENAME_MISMATCH</code>");
    expect(html).toContain('href="#t-metadata-readme"');
  });

  it("a MEG dataset: rows that do not apply say why", async () => {
    const html = await renderWorld("meg");
    expect(html).toContain("8 present · 3 not applicable · 2 not processed");
    expect(html).toContain("Not applicable: MEG recordings have no electrical reference field.");
    expect(html).toContain("The BIDS validator&#39;s issue summary is not stored");
  });

  it("a withheld row names its rule", async () => {
    const html = await renderWorld("small-cell");
    expect(html).toContain("Withheld: fewer than 5 participants.");
    // The withheld row draws no count: no coverage, no classes, no digit but the rule's own.
    const row = /<li class="dq-item dq-item--withheld[\s\S]*?<\/li>/.exec(html)?.[0] ?? "";
    expect(row).toContain('data-element="metadata.participant_age_sex"');
    expect(row).not.toContain("dq-cov");
    expect(row).not.toContain("dq-item-classes");
    const visible = row
      .replace(/<span class="dq-tip"[\s\S]*?<\/span><\/span><\/span>/g, "")
      .replace(/<[^>]*>/g, " ");
    expect(visible.match(/\d+/g)).toEqual(["5"]);
  });

  it("a refused record: one banner with the site's sentence, the layout kept", async () => {
    const input = metadataInputOf("eeg-full");
    (input.document as Loose).extensions.metadataQuality.items[0].value = null;
    const html = await container.renderToString(DataQualityTab, {
      props: { page: evaluateQuality(input), idPrefix: "t" },
    });
    expect(banners(html)).toContain("failed");
    expect(html).toContain("does not have the form neuroschema gives it");
    expect(count(html, /data-element="metadata\./g)).toBe(13);
  });
});
