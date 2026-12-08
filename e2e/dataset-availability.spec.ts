/**
 * Start `bun e2e/fixtures/dataset-availability-api.ts` and run Astro dev with
 * PUBLIC_API_BASE_URL, PUBLIC_DATA_BASE_URL and PUBLIC_ZARR_BASE_URL set to
 * http://localhost:4402. Point E2E_BASE_URL at that local Astro server and run
 * `bun run test:e2e e2e/dataset-availability.spec.ts`.
 */
import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";

const catalog = JSON.parse(
  readFileSync(new URL("../test/fixtures/jsonld-catalog-on007753.json", import.meta.url), "utf8"),
) as { dataset_id: string; name: string };
const loopback = /^http:\/\/(?:localhost|127\.0\.0\.1):\d+\/?$/;
test.skip(
  !loopback.test(process.env.E2E_BASE_URL ?? ""),
  "requires the local availability stand-in",
);
test.use({
  launchOptions: { args: ["--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost"] },
});

for (const width of [390, 1280]) {
  for (const theme of ["light", "dark"] as const) {
    test(`availability precedes the file list at ${width}px in ${theme} mode`, async ({ page }) => {
      await page.route("**/*", (route) =>
        loopback.test(`${new URL(route.request().url()).origin}/`)
          ? route.continue()
          : route.abort(),
      );
      await page.setViewportSize({ width, height: 900 });
      await page.emulateMedia({ colorScheme: theme });
      await page.goto("/discover");

      const card = page.getByRole("link", { name: `Open ${catalog.name}`, exact: true });
      await expect(card.getByText("29% available", { exact: true })).toBeVisible();
      await expect(card).toHaveAccessibleDescription("29% available");
      await card.focus();
      await page.keyboard.press("Enter");
      await expect(page).toHaveURL(new RegExp(`/dataset/${catalog.dataset_id}$`));

      const panel = page.getByRole("region", { name: "29% of data available" });
      const files = page.locator("[data-tree-defer]");
      await expect(panel).toBeVisible();
      await expect(panel.getByText("Dec 8, 2026")).toBeVisible();
      await expect(files.getByText("dataset_description.json")).toBeVisible();
      const panelBounds = (await panel.boundingBox())!;
      expect(panelBounds.y + panelBounds.height).toBeLessThan((await files.boundingBox())!.y);
      expect(await panel.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(
        true,
      );
    });
  }
}
