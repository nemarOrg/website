/**
 * The archive page of metadata completeness in a real browser (website#626;
 * `.rules/ui-data-display.md` rule 12): the real renderer (`src/lib/quality/render/shares.ts`),
 * through Vite, over the answer captured from nemar-cli's real `GET /datasets/quality/metadata`,
 * with the real stylesheets injected.
 *
 * It pins, for an answer and for a failed read, at 390 and 1280 px in light and dark: no
 * horizontal page scroll; every bar the same width and left edge (one shared scale); at 1280 px a
 * bar beside its name, at 390 px under it; a count on one line; the data table reachable by
 * keyboard and scrolling inside itself. With `E2E_SHOTS=<dir>` it also saves a screenshot of each.
 *
 * The page is the dev server's `robots.txt`, a same-origin document that needs no API. Run with
 * `bun run test:e2e e2e/metadata-archive.spec.ts`.
 */

import { readFileSync } from "node:fs";
import { type Page, expect, test } from "@playwright/test";

const css = (name: string) =>
  readFileSync(new URL(`../src/styles/${name}`, import.meta.url), "utf8");
const STYLES = [
  "reset.css",
  "tokens.css",
  "global.css",
  "quality-views.css",
  "data-quality.css",
  "quality-archive.css",
]
  .map(css)
  .join("\n");
const SHARES = JSON.parse(
  JSON.parse(
    readFileSync(
      new URL("../test/fixtures/quality-metadata/archive.json", import.meta.url),
      "utf8",
    ),
  ).text,
);

const MODULES = {
  shares: "/src/lib/quality/render/shares.ts",
  inventory: "/src/lib/quality/inventory.ts",
  tree: "/src/lib/quality-views/tree.ts",
};
const OUTCOMES = {
  answer: { kind: "ok", shares: SHARES },
  failed: { kind: "error", word: "status" },
} as const;

async function load(page: Page, kase: keyof typeof OUTCOMES, theme: "light" | "dark") {
  await page.goto("/robots.txt");
  await page.evaluate(
    async ({ styles, modules, outcome, theme }) => {
      document.documentElement.setAttribute("data-theme", theme);
      const style = document.createElement("style");
      style.textContent = styles;
      document.head.appendChild(style);
      const [{ sharesTree }, { INVENTORY }, { toHtml }] = await Promise.all([
        import(/* @vite-ignore */ modules.shares),
        import(/* @vite-ignore */ modules.inventory),
        import(/* @vite-ignore */ modules.tree),
      ]);
      document.body.innerHTML = `<main><div class="container qa-page">${toHtml(sharesTree(outcome, INVENTORY, "qa"))}</div></main>`;
      document.body.style.background = "var(--color-bg)";
      document.body.style.margin = "0";
    },
    { styles: STYLES, modules: MODULES, outcome: OUTCOMES[kase], theme },
  );
}

for (const width of [390, 1280]) {
  for (const theme of ["light", "dark"] as const) {
    for (const kase of Object.keys(OUTCOMES) as (keyof typeof OUTCOMES)[]) {
      test(`${kase} at ${width} px, ${theme}`, async ({ page }) => {
        await page.setViewportSize({ width, height: 900 });
        await load(page, kase, theme);
        const scroll = await page.evaluate(() => ({
          scroll: document.documentElement.scrollWidth,
          inner: window.innerWidth,
        }));
        expect(scroll.scroll).toBeLessThanOrEqual(scroll.inner);

        const rows = await page.locator(".qa-row").evaluateAll((els) =>
          els.map((el) => {
            const name = el.querySelector(".dq-name")!.getBoundingClientRect();
            const bar = el.querySelector(".qa-bar")!.getBoundingClientRect();
            const count = el.querySelector(".qa-count")!.getBoundingClientRect();
            return {
              barX: Math.round(bar.x),
              barWidth: Math.round(bar.width),
              barTop: bar.top,
              nameBottom: name.bottom,
              nameTop: name.top,
              countHeight: count.height,
            };
          }),
        );
        expect(rows).toHaveLength(13);
        // One shared scale: every bar starts at the same edge and has the same width.
        expect(new Set(rows.map((r) => r.barX)).size).toBe(1);
        expect(new Set(rows.map((r) => r.barWidth)).size).toBe(1);
        expect(rows[0].barWidth).toBeGreaterThanOrEqual(200);
        for (const r of rows) {
          expect(r.countHeight).toBeLessThanOrEqual(24);
          if (width === 1280) expect(r.barTop).toBeLessThan(r.nameBottom);
          else expect(r.barTop).toBeGreaterThanOrEqual(r.nameBottom - 1);
        }
        if (kase === "failed") {
          await expect(page.locator(".qa-seg")).toHaveCount(0);
          await expect(page.locator(".dq-banner")).toHaveCount(1);
        } else {
          // The data table opens by keyboard and scrolls inside itself, never the page.
          const summary = page.locator(".qv-data > summary");
          await summary.focus();
          await page.keyboard.press("Enter");
          await expect(page.locator(".qv-data table")).toBeVisible();
          const after = await page.evaluate(() => ({
            scroll: document.documentElement.scrollWidth,
            inner: window.innerWidth,
          }));
          expect(after.scroll).toBeLessThanOrEqual(after.inner);
        }
        if (process.env.E2E_SHOTS) {
          await page.screenshot({
            path: `${process.env.E2E_SHOTS}/archive-${kase}-${width}-${theme}.png`,
            fullPage: true,
          });
        }
      });
    }
  }
}
