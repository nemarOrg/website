/**
 * DatasetTabs rendered through Astro's container (vitest.astro.config.ts): the Data quality tab is
 * always present, whatever the dataset's quality summary (none, refused or shown), and its tab and
 * panel pair up with Demographics' under the WAI-ARIA tabs pattern. What the tab draws is
 * test/data-quality-tab.astro.test.ts; the pages come from evaluateQuality over documents captured
 * from nemar-cli's real metadata route.
 */

import { experimental_AstroContainer as AstroContainer } from "astro/container";
import { describe, expect, it } from "vitest";
import DatasetTabs from "../src/components/DatasetTabs.astro";
import { type QualityPage, evaluateQuality } from "../src/lib/quality/axes";
import { documentOf, inputOf } from "./quality-tab-fixtures";

const refusedDoc = documentOf("spread");
refusedDoc.extensions.dataQuality.recipes["nemar-ica"].counts.total = 7;
const PAGES: Record<string, QualityPage> = {
  none: evaluateQuality(inputOf("canary-only")),
  refused: evaluateQuality(inputOf("spread", { document: refusedDoc })),
  shown: evaluateQuality(inputOf("spread")),
};

interface Tag {
  readonly name: string;
  readonly attrs: Readonly<Record<string, string>>;
}
/** Every start tag of `html`, with its attributes. */
function tags(html: string): Tag[] {
  return [
    ...html.matchAll(/<([a-z][a-z0-9-]*)((?:\s+[a-z:@][\w:.-]*(?:="[^"]*")?)*)\s*\/?>/gi),
  ].map((m) => ({
    name: m[1].toLowerCase(),
    attrs: Object.fromEntries(
      [...m[2].matchAll(/([a-z:@][\w:.-]*)(?:="([^"]*)")?/gi)].map((a) => [a[1], a[2] ?? ""]),
    ),
  }));
}

async function render(quality: QualityPage): Promise<string> {
  const container = await AstroContainer.create();
  return container.renderToString(DatasetTabs, {
    props: { datasetId: "nm099202", version: "v1.0.0", quality },
  });
}

describe("DatasetTabs, rendered", () => {
  it("the pages are the three kinds of summary", () => {
    expect(PAGES.none.signal[0].banner?.state).toBe("not_processed");
    expect(PAGES.refused.signal[0].banner?.state).toBe("failed");
    expect(PAGES.shown.signal[0].banner).toBeNull();
  });

  it.each(Object.keys(PAGES))(
    "%s: the Data quality tab is present, and tabs and panels pair up",
    async (kind) => {
      const html = await render(PAGES[kind]);
      const all = tags(html);
      const tabs = all.filter((t) => t.attrs.role === "tab");
      const panels = all.filter((t) => t.attrs.role === "tabpanel");
      expect(tabs.length).toBe(2);
      expect(panels.length).toBe(tabs.length);
      for (const tab of tabs) {
        const panel = panels.find((p) => p.attrs.id === tab.attrs["aria-controls"]);
        expect(panel, tab.attrs.id).toBeDefined();
        expect(panel?.attrs["aria-labelledby"]).toBe(tab.attrs.id);
      }
      const quality = panels.find((p) => p.attrs.id === "dt-nm099202-panel-qa");
      expect(quality).toBeDefined();
      // Demographics is the tab shown first: the Data quality panel starts hidden.
      expect("hidden" in (quality?.attrs ?? {})).toBe(true);
      const tab = tabs.find((t) => t.attrs["aria-controls"] === quality?.attrs.id);
      expect(tab?.attrs["aria-selected"]).toBe("false");
      expect(tab?.attrs.tabindex).toBe("-1");
      expect(html).toContain('class="dq"');
    },
  );
});
