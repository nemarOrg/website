import { experimental_AstroContainer as AstroContainer } from "astro/container";
import { expect, it } from "vitest";
import PipelineLegend from "../src/components/admin/PipelineLegend.astro";
import { PIPELINE_HELP } from "../src/lib/compute-pipeline-labels";

it("lists every row status and every cell code the CLI's legend defines", async () => {
  const container = await AstroContainer.create();
  const html = await container.renderToString(PipelineLegend, {
    props: { stalledAfterSeconds: 180 },
  });
  const statuses = [...html.matchAll(/<li[^>]*>([^<]*)<\/li>/g)].map((m) => m[1]);
  expect(statuses).toEqual([
    "not_started (no run)",
    "waiting (dispatched, not started, no report yet)",
    expect.stringMatching(/^stalled \(its last report is more than 3 minutes old/),
    "interrupted (platform failure)",
    "held (automatic retry paused)",
  ]);
  const codes = [...html.matchAll(/<code[^>]*>([^<]*)<\/code>/g)].map((m) => m[1]);
  expect(codes).toEqual(
    PIPELINE_HELP.legend.map((l) =>
      l.slice(0, l.indexOf(" ")).replace("<", "&lt;").replace(">", "&gt;"),
    ),
  );
  expect(codes).toEqual(expect.arrayContaining(["I", "H"]));
  expect(html).toContain("interrupted by the platform");
  expect(html).toContain("retry held");
});
