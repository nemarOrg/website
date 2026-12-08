import { experimental_AstroContainer as AstroContainer } from "astro/container";
import { describe, expect, it } from "vitest";
import DatasetAvailability from "../src/components/DatasetAvailability.astro";
import DatasetCard from "../src/components/DatasetCard.astro";
import type { DatasetAvailability as Measurement } from "../src/lib/types";
import { datasets } from "./fixtures/catalog-sort-citations.json";
import availabilityFixture from "./fixtures/partial-dataset-availability.json";
import { nodeFs, repoPath } from "./node";

const partial = { ...availabilityFixture, source: "import_check" } satisfies Measurement;
const complete = { ...partial, keys_present_share: 1, keys_missing: 0 };

async function renderPanel(availability?: Partial<Measurement>, source = "openneuro") {
  const container = await AstroContainer.create();
  return container.renderToString(DatasetAvailability, {
    props: { dataset: { availability, source } },
  });
}

describe("dataset availability panel", () => {
  it("floors the percentage and shows the exact counts", async () => {
    const html = await renderPanel(partial);
    expect(html).toContain("29% of data available");
    expect(html).toMatch(/299 of 1,000 data files available\s+\(701 missing\)\./);
  });

  it("dates the measurement in UTC", async () => {
    const html = await renderPanel(partial);
    expect(html).toMatch(
      /Measured\s+<time datetime="2026-12-08T00:15:00Z"[^>]*>Dec 8, 2026<\/time>/,
    );
  });

  it("says no data is available from the source at zero", async () => {
    const html = await renderPanel({ ...partial, keys_present_share: 0, keys_missing: 1000 });
    expect(html).toContain("No data is available from the source.");
    expect(html).toContain("0 of 1,000 data files available");
  });

  it("uses a general no-data message for a non-mirror", async () => {
    const html = await renderPanel(
      { ...partial, keys_present_share: 0, keys_missing: 1000 },
      "managed",
    );
    expect(html).toContain("No data files are available.");
  });

  it("keeps a small positive share distinct from no data", async () => {
    const html = await renderPanel({ ...partial, keys_present_share: 0.001, keys_missing: 999 });
    expect(html).toContain("0% of data available");
    expect(html).toContain("1 of 1,000 data files available");
  });

  it("uses the counts for the no-data heading when the share disagrees", async () => {
    const html = await renderPanel({ ...partial, keys_missing: partial.keys_total });
    expect(html).toContain("No data is available from the source.");
    expect(html).toContain("0 of 1,000 data files available");
  });

  const { keys_missing: _missing, ...withoutMissing } = partial;
  it.each([
    ["missing count absent", withoutMissing],
    ["invalid date", { ...partial, measured_at: "garbage" }],
    ["empty record", {}],
    ["nonfinite share", { ...partial, keys_present_share: Number.NaN }],
    ["nonfinite missing count", { ...partial, keys_missing: Number.NaN }],
    ["nonfinite total", { ...partial, keys_total: Number.POSITIVE_INFINITY }],
    ["negative missing count", { ...partial, keys_missing: -1 }],
    ["missing count above total", { ...partial, keys_missing: partial.keys_total + 1 }],
  ])("renders nothing for %s", async (_case, availability) => {
    expect((await renderPanel(availability)).trim()).toBe("");
  });

  it("renders nothing when unmeasured", async () => {
    expect((await renderPanel()).trim()).toBe("");
  });

  it("renders nothing when measured complete", async () => {
    expect((await renderPanel(complete)).trim()).toBe("");
  });

  it("places the panel above the file list in the dataset route", async () => {
    const fs = await nodeFs();
    const route = fs.readFileSync(repoPath("src/pages/dataset/[id].astro"), "utf8");
    expect(route).toMatch(/<DatasetAvailability dataset=\{catalogRow\} \/>[\s\S]*?<BidsTree /);
  });
});

describe("catalog availability badge", () => {
  it("keeps the pending modality label alongside availability", async () => {
    const container = await AstroContainer.create();
    const html = await container.renderToString(DatasetCard, {
      props: {
        dataset: { ...datasets[0], modalities: "", zarr_status: null, availability: partial },
      },
    });
    expect(html).toContain("Modalities pending");
    expect(html).toContain(">29% available</span>");
  });

  it.each([
    { availability: partial, label: "29% available" },
    {
      availability: { ...partial, keys_present_share: 0.29, keys_missing: 710 },
      label: "29% available",
    },
    {
      availability: { ...partial, keys_present_share: 0.999, keys_missing: 1 },
      label: "99% available",
    },
    {
      availability: { ...partial, keys_present_share: 1, keys_missing: 1 },
      label: "99% available",
    },
    { availability: complete, label: null },
    { availability: undefined, label: null },
  ])("displays the expected badge for $availability", async ({ availability, label }) => {
    const container = await AstroContainer.create();
    const html = await container.renderToString(DatasetCard, {
      props: { dataset: { ...datasets[0], availability } },
    });
    if (label) {
      expect(html).toContain(`>${label}</span>`);
      expect(html).toContain(
        `aria-label="Open ${datasets[0].name}, ${label.replace(" available", " of data available")}"`,
      );
    } else {
      expect(html).not.toMatch(/\d+% available/);
      expect(html).toContain(`aria-label="Open ${datasets[0].name}"`);
    }
  });
});
