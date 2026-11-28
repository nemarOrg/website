/**
 * The Data quality tab in a real browser (website#625; `.rules/ui-data-display.md` rule 12): the
 * real model (`src/lib/quality/axes.ts`) and renderers (`render/tab.ts`), through Vite, over the
 * documents captured from nemar-cli's real metadata route, with the real stylesheets injected. The
 * tab is placed in a column as wide as the dataset page's main column (800 px at a 1280 px window).
 *
 * It pins, for a shown summary, a partial one (3 of 6 processed: the spread fixture is both), one
 * not processed and a MEG dataset, at 390 and 1280 px in light and dark: no horizontal page scroll;
 * at 1280 px the first row at most 300 px tall and Metadata and Annotation side by side; at 390 px
 * one column; ring label blocks of equal height; and an (i) that opens on focus, stays on hover and
 * closes with Escape. With `E2E_SHOTS=<dir>` it also saves a screenshot of each case.
 *
 * The page is the dev server's `robots.txt`, a same-origin document that needs no API. Run with
 * `bun run test:e2e e2e/data-quality-tab.spec.ts`.
 */

import { readFileSync } from "node:fs";
import { type Page, expect, test } from "@playwright/test";

const css = (name: string) =>
  readFileSync(new URL(`../src/styles/${name}`, import.meta.url), "utf8");
const STYLES = ["reset.css", "tokens.css", "global.css", "quality-views.css", "data-quality.css"]
  .map(css)
  .join("\n");
const documentOf = (name: string): Record<string, unknown> =>
  JSON.parse(
    JSON.parse(
      readFileSync(
        new URL(`../test/fixtures/quality-summary/metadata-${name}.json`, import.meta.url),
        "utf8",
      ),
    ).text,
  );

const CASES = {
  shown: { doc: "spread", modalities: ["EEG"] },
  "not-processed": { doc: "canary-only", modalities: ["EEG"] },
  meg: { doc: "canary-only", modalities: ["MEG"] },
} as const;

const MODULES = {
  axes: "/src/lib/quality/axes.ts",
  tab: "/src/lib/quality/render/tab.ts",
  tree: "/src/lib/quality-views/tree.ts",
  tips: "/src/lib/quality/info-tip-client.ts",
};

async function load(page: Page, kase: keyof typeof CASES, theme: "light" | "dark") {
  await page.goto("/robots.txt");
  const { doc, modalities } = CASES[kase];
  const document_ = documentOf(doc);
  await page.evaluate(
    async ({ styles, modules, document_, modalities, theme }) => {
      document.documentElement.setAttribute("data-theme", theme);
      const style = document.createElement("style");
      style.textContent = styles;
      document.head.appendChild(style);
      const [{ evaluateQuality }, { dataQualityTree }, { toHtml }, { bindInfoTips }] =
        await Promise.all([
          import(/* @vite-ignore */ modules.axes),
          import(/* @vite-ignore */ modules.tab),
          import(/* @vite-ignore */ modules.tree),
          import(/* @vite-ignore */ modules.tips),
        ]);
      const page = evaluateQuality({
        datasetId: (document_ as { dataset_id: string }).dataset_id,
        document: document_,
        modalities,
        currentVersion: "v1.0.0",
        integrity: { dataComplete: 1, bytesPresent: 1000, fileSize: 1000 },
        mirror: false,
      });
      document.body.innerHTML = `<main style="max-inline-size:800px;margin:0 auto;padding:16px"><div style="padding:20px;border:1px solid var(--color-border);border-radius:12px">${toHtml(dataQualityTree(page, "t"))}</div></main>`;
      document.body.style.background = "var(--color-bg)";
      document.body.style.margin = "0";
      bindInfoTips(document);
    },
    { styles: STYLES, modules: MODULES, document_, modalities, theme },
  );
}

for (const width of [390, 1280]) {
  for (const theme of ["light", "dark"] as const) {
    for (const kase of Object.keys(CASES) as (keyof typeof CASES)[]) {
      test(`${kase} at ${width} px, ${theme}`, async ({ page }) => {
        await page.setViewportSize({ width, height: 900 });
        await load(page, kase, theme);
        const scroll = await page.evaluate(() => ({
          scroll: document.documentElement.scrollWidth,
          inner: window.innerWidth,
        }));
        const wide = await page.evaluate(() =>
          [...document.querySelectorAll(".dq *")]
            .filter((el) => el.getBoundingClientRect().right > window.innerWidth + 0.5)
            .map((el) => `${el.tagName}.${el.getAttribute("class") ?? ""}`)
            .slice(0, 5),
        );
        expect(wide).toEqual([]);
        expect(scroll.scroll).toBeLessThanOrEqual(scroll.inner);

        const card = page.locator(".dq-panel--signal").first();
        const tiles = card.locator(".dq-grid > .dq-tile");
        const boxes = await Promise.all(
          [0, 1, 2].map(async (i) => (await tiles.nth(i).boundingBox())!),
        );
        const row = page.locator(".dq-row > .dq-panel");
        const [meta, anno] = [(await row.nth(0).boundingBox())!, (await row.nth(1).boundingBox())!];
        if (width === 1280) {
          // Row 1 is one row of three tiles, at most 300 px tall.
          expect(Math.abs(boxes[0].y - boxes[2].y)).toBeLessThan(2);
          expect(Math.max(...boxes.map((b) => b.height))).toBeLessThanOrEqual(300);
          expect(Math.abs(meta.y - anno.y)).toBeLessThan(2);
          expect(anno.x).toBeGreaterThan(meta.x + meta.width - 1);
        } else {
          expect(boxes[1].y).toBeGreaterThan(boxes[0].y);
          expect(anno.y).toBeGreaterThan(meta.y);
        }
        // Sibling ring label blocks share their height.
        const cells = card.locator(".dq-ringcell");
        const heights = await cells.evaluateAll((els) =>
          els.map((el) => Math.round(el.getBoundingClientRect().height)),
        );
        if (width === 1280) expect(new Set(heights).size).toBe(1);

        if (process.env.E2E_SHOTS) {
          await page.screenshot({
            path: `${process.env.E2E_SHOTS}/dq-${kase}-${width}-${theme}.png`,
            fullPage: true,
          });
        }
      });
    }
  }
}

test("an (i) opens on focus, stays on hover, and closes with Escape", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await load(page, "shown", "light");
  const button = page.locator(".dq-tile .dq-i").first();
  const tip = page.locator(`#${await button.getAttribute("aria-describedby")}`);
  await expect(tip).toBeHidden();
  await button.focus();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Shift+Tab");
  await expect(tip).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(tip).toBeHidden();
  await button.blur();
  await button.hover();
  await expect(tip).toBeVisible();
  await tip.hover();
  await expect(tip).toBeVisible();
});
