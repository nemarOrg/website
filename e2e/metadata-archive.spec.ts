/**
 * The archive page of metadata completeness in a real browser (website#626;
 * `.rules/ui-data-display.md` rule 12): the real renderer (`src/lib/quality/render/shares.ts`),
 * through Vite, over the answer captured from nemar-cli's real `GET /datasets/quality/metadata`,
 * with the real stylesheets injected.
 *
 * It pins, for an answer, a failed read and an answer with nothing to count yet, at 390 and 1280 px
 * in light and dark: no horizontal page scroll; every bar the same width and left edge (one shared
 * scale); at 1280 px a bar beside its name, at 390 px under it; a count on one line; the data table
 * reachable by keyboard and scrolling inside itself.
 *
 * For an answer whose bars hold all seven segments (`states`), it measures in the browser, from the
 * resolved colors, in both themes: each segment's mark (its fill, its pattern or, for an outlined
 * segment, its outline) is at least 3:1 against the ground; any two segments either carry different
 * marks or are at least 3:1 apart, in the bar and in the key (any two can meet, since a bar skips
 * the segments that hold no dataset); and the thinnest hollow segment keeps both outline edges and
 * the ground between them. With `E2E_SHOTS=<dir>` it also saves a screenshot of each, and with
 * `E2E_RATIOS=1` it prints the measured ratios.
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
/** Every item with all seven segments, one of them (absent) one dataset among 900. */
const STATES = {
  ...SHARES,
  datasets_public: 900,
  datasets_counted: 881,
  items: Object.fromEntries(
    Object.entries(SHARES.items as Record<string, Record<string, number>>).map(([id, item]) => [
      id,
      {
        ...Object.fromEntries(Object.keys(item).map((bucket) => [bucket, 0])),
        all: 600,
        some: 150,
        placeholder_only: 60,
        none: 1,
        not_applicable: 40,
        unknown: 30,
        not_processed: 19,
      },
    ]),
  ),
};
const OUTCOMES = {
  answer: { kind: "ok", shares: SHARES },
  states: { kind: "ok", shares: STATES },
  failed: { kind: "error", word: "status", rateLimited: false },
  empty: { kind: "ok", shares: { ...SHARES, items: {} } },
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

const KEYS = [
  "all",
  "some",
  "placeholder",
  "none",
  "not_applicable",
  "other",
  "not_processed",
] as const;
type Measured = { shape: string; ground: number; luminance: number };

/**
 * What carries each segment, read from the resolved styles: the shape of its mark (a solid fill, a
 * pattern's geometry, or a solid or dashed outline), that mark's contrast with the ground, and its
 * luminance; for the bar's segments and for the key's swatches.
 */
async function marks(page: Page, where: string) {
  const measured = await page.evaluate((keys) => {
    const ctx = document.createElement("canvas").getContext("2d", { willReadFrequently: true })!;
    const luminance = (color: string) => {
      ctx.clearRect(0, 0, 1, 1);
      ctx.fillStyle = color;
      ctx.fillRect(0, 0, 1, 1);
      const [r, g, b] = [...ctx.getImageData(0, 0, 1, 1).data].map((v) => {
        const c = v / 255;
        return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const ratio = (a: number, b: number) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    const ground = luminance(getComputedStyle(document.body).backgroundColor);
    const result = (shape: string, color: string) => {
      const l = luminance(color);
      return { shape, ground: ratio(l, ground), luminance: l };
    };
    const COLOR = /(?:rgba?|color)\([^()]*\)/g;
    const bar = document.querySelector(".qa-bar")!;
    const segment = (key: string) => {
      const rect = bar.querySelector(`.qa-seg--${key}`)!;
      const style = getComputedStyle(rect);
      const id = /^url\("?#([^")]+)"?\)$/.exec(style.fill)?.[1];
      if (id) {
        const parts = [...document.getElementById(id)!.querySelectorAll("rect")];
        const geometry = parts.map((p) =>
          ["x", "y", "width", "height"].map((a) => p.getAttribute(a)).join(","),
        );
        return result(`pattern ${geometry.join(" ")}`, getComputedStyle(parts[0]).fill);
      }
      // A stroke that is not the ground's own color is an outline, and the outline is the mark.
      if (ratio(luminance(style.stroke), ground) > 1.01) {
        const dashed = style.strokeDasharray !== "none";
        return result(`outline ${dashed ? "dashed" : "solid"}`, style.stroke);
      }
      return result("solid", style.fill);
    };
    const swatch = (key: string) => {
      const style = getComputedStyle(document.querySelector(`.qa-swatch.qa-seg--${key}`)!);
      if (style.outlineStyle !== "none") {
        return result(`outline ${style.outlineStyle}`, style.outlineColor);
      }
      if (style.backgroundImage !== "none") {
        // The mark is the gradient's color that stands out most from the ground.
        const colors = style.backgroundImage.match(COLOR) ?? [];
        const strongest = colors.reduce((a, b) =>
          ratio(luminance(a), ground) >= ratio(luminance(b), ground) ? a : b,
        );
        const shape = `${style.backgroundImage.replace(COLOR, "c")} ${style.backgroundSize}`;
        return result(`gradient ${shape}`, strongest);
      }
      return result("solid", style.backgroundColor);
    };
    const hollow = bar.querySelector(".qa-seg--none")!;
    return {
      segments: keys.map(segment),
      swatches: keys.map(swatch),
      hollow: {
        width: hollow.getBoundingClientRect().width,
        // Clipped to its box, half the stroke shows: the outline's width.
        outline: Number.parseFloat(getComputedStyle(hollow).strokeWidth) / 2,
      },
    };
  }, KEYS);

  const apart = (a: Measured, b: Measured) =>
    (Math.max(a.luminance, b.luminance) + 0.05) / (Math.min(a.luminance, b.luminance) + 0.05);
  for (const [kind, list] of [
    ["segment", measured.segments],
    ["swatch", measured.swatches],
  ] as const) {
    for (const [i, key] of KEYS.entries()) {
      expect(list[i].ground, `${kind} ${key} against the ground, ${where}`).toBeGreaterThanOrEqual(
        3,
      );
      for (let j = i + 1; j < KEYS.length; j++) {
        const differs = list[i].shape !== list[j].shape || apart(list[i], list[j]) >= 3;
        expect(differs, `${kind} ${key} and ${KEYS[j]} differ by more than tone, ${where}`).toBe(
          true,
        );
      }
    }
  }
  // The thinnest hollow segment: both outline edges, and at least a pixel of ground between them.
  expect(measured.hollow.outline).toBeGreaterThanOrEqual(1);
  expect(measured.hollow.width).toBeGreaterThanOrEqual(2 * measured.hollow.outline + 1);
  if (process.env.E2E_RATIOS) {
    const row = (list: Measured[]) =>
      KEYS.map((key, i) => `${key} ${list[i].ground.toFixed(2)} [${list[i].shape}]`).join("; ");
    console.log(`${where}: hollow ${measured.hollow.width.toFixed(1)} px wide`);
    console.log(`  segments: ${row(measured.segments)}`);
    console.log(`  swatches: ${row(measured.swatches)}`);
  }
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
        if (kase === "failed" || kase === "empty") {
          await expect(page.locator(".qa-seg")).toHaveCount(0);
          await expect(page.locator(".dq-banner")).toHaveCount(1);
          await expect(page.locator(".qa-coverage")).toHaveCount(0);
        } else {
          // An item none of whose datasets is checked shows the state's glyph and word, on one line.
          await expect(page.locator(".qa-count .dq-mark")).toHaveCount(kase === "answer" ? 2 : 0);
          if (kase === "states") await marks(page, `${theme}, ${width} px`);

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
