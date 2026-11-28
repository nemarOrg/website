/**
 * The Data quality tab in a real browser (website#625; `.rules/ui-data-display.md` rule 12): the
 * real model (`src/lib/quality/axes.ts`) and renderers (`render/tab.ts`), through Vite, over the
 * documents captured from nemar-cli's real metadata route, with the real stylesheets injected. The
 * tab is placed in a column as wide as the dataset page's main column (800 px at a 1280 px window).
 *
 * It pins, for a shown summary, a partial one (3 of 6 processed: the spread fixture is both), one
 * not processed and a MEG dataset, at 390 and 1280 px in light and dark: no horizontal page scroll;
 * at 1280 px the tiles paired (Coverage and Line noise in a first row at most 300 px tall) and
 * Metadata and Annotation side by side; at 390 px one column; every name on one line with its (i);
 * not supported and not processed different in their computed look; and an (i) that opens on
 * focus, stays on hover, closes with Escape and stays closed while the pointer moves into its tip. With `E2E_SHOTS=<dir>` it also saves a screenshot of each case.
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
        notPublic: false,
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
          // In the page's main column the tiles pair up (v3's narrow layout): Coverage and Line
          // noise share row 1, at most 300 px tall; Typical recording spans the width under them.
          expect(Math.abs(boxes[0].y - boxes[2].y)).toBeLessThan(2);
          expect(Math.max(boxes[0].height, boxes[2].height)).toBeLessThanOrEqual(300);
          expect(boxes[1].y).toBeGreaterThan(boxes[0].y + boxes[0].height - 1);
          expect(boxes[1].height).toBeLessThanOrEqual(300);
          expect(Math.abs(meta.y - anno.y)).toBeLessThan(2);
          expect(anno.x).toBeGreaterThan(meta.x + meta.width - 1);
        } else {
          expect(boxes[1].y).toBeGreaterThan(boxes[0].y);
          expect(anno.y).toBeGreaterThan(meta.y);
        }
        // Every name sits on one line with its (i): the block is one line tall, and the text and
        // the button share that line.
        const names = await page.locator(".dq .dq-name").evaluateAll((els) =>
          els.map((el) => {
            const text = el.querySelector(".dq-name-text")!.getBoundingClientRect();
            const button = el.querySelector(".dq-i")!.getBoundingClientRect();
            return {
              name: el.textContent,
              height: el.getBoundingClientRect().height,
              apart: Math.abs(text.top + text.height / 2 - (button.top + button.height / 2)),
            };
          }),
        );
        for (const n of names) {
          expect(n.height, n.name ?? "").toBeLessThanOrEqual(26);
          expect(n.apart, n.name ?? "").toBeLessThan(6);
        }
        // Every All metrics histogram keeps a readable width (at least 120 px, about 15 px a bin), at
        // 390 px too.
        const sparks = await card
          .locator(".dq-mrows .dq-spark--fill")
          .evaluateAll((els) => els.map((el) => el.getBoundingClientRect().width));
        expect(sparks.length).toBeGreaterThan(0);
        for (const w of sparks) expect(w).toBeGreaterThanOrEqual(120);
        // Not supported and not processed look different, not only by class.
        const look = await card
          .locator(".dq-tile")
          .first()
          .evaluate((el) => {
            const style = getComputedStyle(el);
            return { outline: style.outlineStyle, ground: style.backgroundImage };
          });
        if (kase === "meg") {
          expect(look.outline).toBe("dotted");
          expect(look.ground).toContain("repeating-linear-gradient");
        } else if (kase === "not-processed") {
          expect(look.outline).toBe("dashed");
          expect(look.ground).toBe("none");
        }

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
  await expect(tip).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(tip).toBeHidden();
  // After Escape, moving from the button into the tip's place does not reopen it.
  await button.hover();
  await page.keyboard.press("Escape");
  await expect(tip).toBeHidden();
  const box = (await button.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height + 6);
  await expect(tip).toBeHidden();
  await button.blur();
  await page.mouse.move(0, 0);
  await button.hover();
  await expect(tip).toBeVisible();
  await tip.hover();
  await expect(tip).toBeVisible();
});

test("a tip dismissed by hover alone rearms when the pointer leaves its wrap", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await load(page, "shown", "light");
  const button = page.locator(".dq-tile .dq-i").first();
  const tip = page.locator(`#${await button.getAttribute("aria-describedby")}`);
  await button.hover();
  await expect(tip).toBeVisible();
  expect(await button.evaluate((el) => el.matches(":focus"))).toBe(false);
  await page.keyboard.press("Escape");
  await expect(tip).toBeHidden();
  await expect(button).toHaveAttribute("data-dismissed", "");
  await page.mouse.move(0, 0);
  await expect(button).not.toHaveAttribute("data-dismissed", "");
  await button.hover();
  await expect(tip).toBeVisible();
});
