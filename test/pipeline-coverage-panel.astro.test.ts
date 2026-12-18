import { experimental_AstroContainer as AstroContainer } from "astro/container";
import { expect, it } from "vitest";
import PipelineCoveragePanel from "../src/components/admin/PipelineCoveragePanel.astro";
import { parseCoverage } from "../src/lib/compute-pipeline-api";
import coverage from "./fixtures/compute/admin-pipeline-coverage-unoffered.json";

it("renders the unoffered landing card without a details link or status list", async () => {
  const container = await AstroContainer.create();
  const html = await container.renderToString(PipelineCoveragePanel, {
    props: {
      result: { ok: true, value: parseCoverage(coverage.body) },
      landing: true,
      heading: "Pipeline coverage",
      lede: "Coverage by recipe",
      headingId: "pipeline-coverage",
    },
  });

  const cards = html.split(/<div class="pipeline-cov__card[\s"][^>]*>/).slice(1);
  expect(cards).toHaveLength(2);
  const [offered, unoffered] = cards;
  expect(offered).toContain('href="/admin/pipelines/nemar-floor"');
  expect(offered).toMatch(/class="pipeline-cov__statuses[\s"]/);
  expect(unoffered).toContain("nemar-ica coverage");
  expect(unoffered).toContain("Not offered by the current release");
  expect(unoffered).toContain("kpi__value--muted");
  expect(unoffered).not.toMatch(/class="kpi__more[\s"]/);
  expect(unoffered).not.toMatch(/class="pipeline-cov__statuses[\s"]/);
});
