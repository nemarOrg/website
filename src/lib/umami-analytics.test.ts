import { describe, expect, it } from "vitest";
import ACTION_BAR from "../components/ActionBar.astro?raw";
import SEARCH_BAR from "../components/SearchBar.astro?raw";
import BASE_LAYOUT from "../layouts/Base.astro?raw";
import HOME_PAGE from "../pages/index.astro?raw";
import AI_MODE_CLIENT from "./ai-mode-search-client.ts?raw";
import {
  ANALYTICS_EXCLUDED_PATHS,
  UMAMI_EVENT_NAMES,
  isAnalyticsExcludedPath,
  isProductionAnalyticsHost,
  isUmamiWebsiteId,
  pageViewForPathname,
  safeUmamiScriptUrl,
} from "./umami-analytics";

describe("anonymous Umami tracking contract", () => {
  it("maps dataset paths to a fixed generic page without the dataset identifier", () => {
    expect(pageViewForPathname("/dataset/nm000232")).toEqual({
      url: "/dataset",
      title: "Dataset record",
    });
    expect(pageViewForPathname("/dataset/nm000232/collaborators")).toBeNull();
  });

  it("maps upload success to a fixed path without its query identifier", () => {
    expect(pageViewForPathname("/upload/success")).toEqual({ url: "/upload", title: "Upload" });
  });

  it("tracks only fixed public page categories", () => {
    expect(pageViewForPathname("/discover")).toEqual({
      url: "/discover",
      title: "Discover datasets",
    });
    expect(pageViewForPathname("/settings")).toBeNull();
    expect(pageViewForPathname("/admin")).toBeNull();
  });

  it("allows production website hosts and excludes preview hosts", () => {
    expect(isProductionAnalyticsHost("ww2.nemar.org")).toBe(true);
    expect(isProductionAnalyticsHost("app.nemar.org")).toBe(true);
    expect(isProductionAnalyticsHost("test.nemar.org")).toBe(false);
    expect(isProductionAnalyticsHost("nemar-website.pages.dev")).toBe(false);
  });

  it("accepts only a public Umami website identifier", () => {
    expect(isUmamiWebsiteId("94db1cb1-74f4-4a40-ad6c-962362670409")).toBe(true);
    expect(isUmamiWebsiteId("https://analytics.nemar.org")).toBe(false);
    expect(isUmamiWebsiteId(undefined)).toBe(false);
  });

  it("keeps the tracker script on the configured analytics host", () => {
    expect(safeUmamiScriptUrl(undefined)).toBe("https://analytics.nemar.org/nmr-analytics.js");
    expect(safeUmamiScriptUrl("https://analytics.nemar.org/custom.js")).toBe(
      "https://analytics.nemar.org/custom.js",
    );
    expect(safeUmamiScriptUrl("https://example.com/script.js")).toBeNull();
    expect(safeUmamiScriptUrl("https://analytics.nemar.org/script.js?site=other")).toBeNull();
  });

  it("defines the exact event allowlist consumed by the pusher", () => {
    expect(UMAMI_EVENT_NAMES).toEqual([
      "citation_click",
      "viewer_open",
      "viewer_interaction",
      "upload_started",
      "upload_completed",
      "download_dialog_open",
      "download_command_copy",
      "compute_command_copy",
      "discover_search",
      "docs_open",
      "ai_overview_shown",
      "ai_follow_up",
      "ai_mode_on",
      "ai_mode_off",
    ]);
  });
});

describe("pages that never load analytics (nemar-cli ADR 0132)", () => {
  it("excludes the unsubscribe page and everything below it, not a sibling", () => {
    expect([...ANALYTICS_EXCLUDED_PATHS]).toContain("/unsubscribe");
    expect(isAnalyticsExcludedPath("/unsubscribe")).toBe(true);
    expect(isAnalyticsExcludedPath("/unsubscribe/v1.42.news.7.signature")).toBe(true);
    expect(isAnalyticsExcludedPath("/unsubscribed")).toBe(false);
    expect(isAnalyticsExcludedPath("/discover")).toBe(false);
  });

  it("is a gate in the layout: the installer script renders only when the path is not excluded", () => {
    expect(BASE_LAYOUT).toContain(
      "const analyticsAllowed = !isAnalyticsExcludedPath(Astro.url.pathname);",
    );
    // The one installer call sits inside the `analyticsAllowed &&` block, not beside it.
    const gate = BASE_LAYOUT.indexOf("{analyticsAllowed && (");
    const install = BASE_LAYOUT.indexOf("installUmamiAnalytics(");
    const gateEnd = BASE_LAYOUT.indexOf(")}", install);
    expect(gate).toBeGreaterThan(-1);
    expect(install).toBeGreaterThan(gate);
    expect(gateEnd).toBeGreaterThan(install);
    expect(BASE_LAYOUT.split("installUmamiAnalytics(").length - 1).toBe(1);
  });

  it("is checked by the installer too, so a page that still loads it stays idle", async () => {
    const source = (await import("./umami-analytics.ts?raw")).default as string;
    expect(source).toMatch(
      /const eligible = \(\): boolean =>\s*!isAnalyticsExcludedPath\(window\.location\.pathname\) &&/,
    );
  });
});

describe("download, compute, docs and search events", () => {
  const eventAttribute = /data-nemar-analytics-event="([a-z_]+)"/g;
  const tags = (source: string, name: string): string[] =>
    [...source.matchAll(/<(?:a|button)\b[^>]*>/g)]
      .map((match) => match[0])
      .filter((tag) => tag.includes(`data-nemar-analytics-event="${name}"`));

  it("accepts each new name on the allowlist, in order after the existing five", () => {
    expect(UMAMI_EVENT_NAMES.slice(5)).toEqual([
      "download_dialog_open",
      "download_command_copy",
      "compute_command_copy",
      "discover_search",
      "docs_open",
      "ai_overview_shown",
      "ai_follow_up",
      "ai_mode_on",
      "ai_mode_off",
    ]);
  });

  it("only ever puts allowlisted names in the markup, so the click delegation can track them", () => {
    for (const source of [ACTION_BAR, SEARCH_BAR, HOME_PAGE]) {
      for (const [, name] of source.matchAll(eventAttribute)) {
        expect(UMAMI_EVENT_NAMES as readonly string[]).toContain(name);
      }
    }
  });

  it("opens the download dialog from the Download button only", () => {
    const opener = tags(ACTION_BAR, "download_dialog_open");
    expect(opener).toHaveLength(1);
    expect(opener[0]).toContain("data-download-stub");
  });

  it("counts each command copy button once, under the dialog it sits in", () => {
    const download = tags(ACTION_BAR, "download_command_copy");
    const compute = tags(ACTION_BAR, "compute_command_copy");
    expect(download).toHaveLength(4);
    expect(compute).toHaveLength(1);
    const copyButtons = [...ACTION_BAR.matchAll(/<button[^>]*class="dl-cmd__copy"[^>]*>/g)];
    expect(copyButtons).toHaveLength(download.length + compute.length);
    for (const [tag] of copyButtons) {
      expect(tag.match(eventAttribute), tag).toHaveLength(1);
    }
  });

  it("marks the documentation links and nothing else with docs_open", () => {
    const docs = tags(ACTION_BAR, "docs_open");
    expect(docs).toHaveLength(6);
    for (const tag of docs)
      expect(tag).toMatch(/href=\{(?:downloadGuideUrl|installUrl|`\$\{downloadGuideUrl\})/);
  });

  it("does not track the Download zip link: the server already counts archive downloads", () => {
    const archive = [...ACTION_BAR.matchAll(/<a\b[^>]*href=\{archiveUrl\}[^>]*>/g)];
    expect(archive).toHaveLength(1);
    expect(archive[0][0]).not.toContain("data-nemar-analytics-event");
  });

  it("counts the home search by its own form's submit and /discover by the SearchBar script", () => {
    expect(HOME_PAGE).toMatch(/querySelector\(".hero__search"\)\?\.addEventListener\("submit"/);
    expect(SEARCH_BAR).toContain("isSearchSubmit(event.submitter, document.activeElement)");
    expect(SEARCH_BAR).toContain('class="searchbar__submit"');
    expect(SEARCH_BAR).toContain("data-searchbar-input");
    // Name only: the query never reaches the tracking call.
    expect(SEARCH_BAR).toContain('track("discover_search")');
    expect(HOME_PAGE).toContain('track("discover_search")');
  });

  it("counts AI Mode by name only: a fresh overview once per page, a follow-up, and the toggle", () => {
    expect(AI_MODE_CLIENT).toContain('track("ai_overview_shown")');
    expect(AI_MODE_CLIENT).toMatch(/answerCounted/);
    expect(AI_MODE_CLIENT).toContain('if (took) this.win.nemarAnalytics?.track("ai_follow_up")');
    expect(AI_MODE_CLIENT).toContain('track(on ? "ai_mode_on" : "ai_mode_off")');
    // No call passes anything but a fixed name.
    for (const [call] of AI_MODE_CLIENT.matchAll(/nemarAnalytics\?\.track\([^)]*\)/g)) {
      expect(call).toMatch(/track\((?:"[a-z_]+"|on \? "ai_mode_on" : "ai_mode_off")\)/);
    }
  });
});
