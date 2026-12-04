/**
 * The landing page's OpenNeuro mirror card and the admin held-import section, rendered through
 * Astro's container (vitest.astro.config.ts) from what the real client returns for each answer of
 * the API: figures, unknown figures, and a 404 (card hidden, "not yet available" in admin).
 */

import { experimental_AstroContainer as AstroContainer } from "astro/container";
import { describe, expect, it } from "vitest";
import OpenNeuroMirrorCard from "../src/components/OpenNeuroMirrorCard.astro";
import HeldImportsSection from "../src/components/admin/HeldImportsSection.astro";
import {
  HELD_NOT_AVAILABLE,
  OBSERVABILITY_URL,
  type OpenNeuroMirrorStats,
  fetchHeldImports,
  fetchMirrorStats,
} from "../src/lib/openneuro-mirror-api";

const STATS: OpenNeuroMirrorStats = {
  generated_at: "2026-12-03T20:00:00.000Z",
  window_days: 30,
  target_hours: 24,
  measured_since: "2026-11-01T00:00:00.000Z",
  time_to_publish: {
    buckets: { under_6h: 40, "6h_to_24h": 43, over_24h: 17, unknown: 5 },
    median_hours: 7.25,
    p90_hours: 30,
  },
  availability: {
    mirrors: 905,
    complete: 860,
    under_90_pct: 10,
    incomplete_90_pct_or_more: 10,
    unknown: 25,
    pct_bytes_deciles: [5, 0, 0, 0, 0, 0, 0, 0, 5, 870],
    generated_at_age_hours: { median: 3, oldest: 20 },
  },
};

const UNKNOWN_STATS: OpenNeuroMirrorStats = {
  ...STATS,
  time_to_publish: {
    buckets: { under_6h: 0, "6h_to_24h": 0, over_24h: 0, unknown: 2 },
    median_hours: null,
    p90_hours: null,
  },
  availability: {
    ...STATS.availability,
    mirrors: 3,
    complete: 0,
    under_90_pct: 0,
    incomplete_90_pct_or_more: 0,
    unknown: 3,
  },
};

const answer =
  (body: unknown, status = 200) =>
  async (): Promise<Response> =>
    new Response(JSON.stringify(body), {
      status,
      headers: { "Content-Type": "application/json" },
    });

async function renderCard(fetchImpl: () => Promise<Response>): Promise<string> {
  const stats = await fetchMirrorStats({ fetch: fetchImpl });
  const container = await AstroContainer.create();
  return container.renderToString(OpenNeuroMirrorCard, { props: { stats } });
}

/** The text of the element carrying `attr`. */
function figureText(html: string, attr: string): string | undefined {
  return html.match(new RegExp(`${attr}[^>]*>([^<]*)<`))?.[1];
}

describe("OpenNeuroMirrorCard", () => {
  it("shows the figures, their coverage and the observability link", async () => {
    const html = await renderCard(answer(STATS));
    expect(html).toContain("OpenNeuro mirror");
    expect(figureText(html, "data-mirror-within")).toBe("83 %");
    expect(figureText(html, "data-mirror-median")).toBe("7.3 hours");
    expect(figureText(html, "data-mirror-complete")).toBe("97 %");
    expect(html).toContain("100 of 105 published mirrors timed");
    expect(html).toContain("880 of 905 mirrors measured");
    expect(html).toContain(`href="${OBSERVABILITY_URL}"`);
  });

  it("renders an unknown figure as unknown, never 0", async () => {
    const html = await renderCard(answer(UNKNOWN_STATS));
    expect(figureText(html, "data-mirror-within")).toBe("unknown");
    expect(figureText(html, "data-mirror-median")).toBe("unknown");
    expect(figureText(html, "data-mirror-complete")).toBe("unknown");
    expect(html).not.toMatch(/>0( |&nbsp;| )%</);
  });

  it("is hidden when the API answers 404", async () => {
    const html = await renderCard(answer({ error: "Not Found" }, 404));
    expect(html).not.toContain("data-openneuro-mirror-card");
    expect(html).not.toContain("OpenNeuro mirror");
    expect(html).not.toMatch(/\b0( |&nbsp;| )%/);
    expect(html.trim()).toBe("");
  });

  it("never names a dataset", async () => {
    const html = await renderCard(answer(STATS));
    expect(html).not.toMatch(/\b(on|nm|ds)\d{6}\b/);
  });
});

async function renderHeld(fetchImpl: () => Promise<Response>): Promise<string> {
  const result = await fetchHeldImports({ fetch: fetchImpl });
  const container = await AstroContainer.create();
  return container.renderToString(HeldImportsSection, { props: { result } });
}

describe("HeldImportsSection", () => {
  const body = {
    generated_at: "2026-12-03T20:00:00.000Z",
    held: [
      {
        dataset_id: "on099001",
        request_id: 12,
        source_id: "ds099001",
        status: "requested",
        cause: "release-gate",
        held_detail: "data-moved",
        held_since: "2026-12-02T00:00:00.000Z",
        hours_held: 44.6,
        snapshot_created_at: null,
        hours_since_snapshot: null,
        screen_state: "clear",
        acknowledged: true,
        acknowledged_automatically: true,
        job_status: "complete",
        data_verified: false,
      },
      {
        dataset_id: "on099002",
        request_id: 13,
        source_id: null,
        status: "blocked",
        cause: "pending",
        held_detail: null,
        held_since: "2026-12-03T18:00:00.000Z",
        hours_held: 2.2,
        snapshot_created_at: null,
        hours_since_snapshot: null,
        screen_state: null,
        acknowledged: false,
        acknowledged_automatically: false,
        job_status: null,
        data_verified: false,
      },
    ],
  };

  it("lists each held request with its cause, detail and hours held", async () => {
    const html = await renderHeld(answer(body));
    expect(html).toContain('data-held-state="list"');
    expect(html.match(/data-held-row/g)?.length).toBe(2);
    expect(html).toContain("Release gate");
    expect(html).toContain("data-moved");
    expect(html).toContain("Waiting for the release");
    expect(html).toContain("45 hours");
    expect(html).toContain("2.2 hours");
    expect(html.indexOf("on099001")).toBeLessThan(html.indexOf("on099002"));
  });

  it("says none are held for an empty list", async () => {
    const html = await renderHeld(answer({ generated_at: "x", held: [] }));
    expect(html).toContain('data-held-state="empty"');
  });

  it("says not yet available on a 404", async () => {
    const html = await renderHeld(answer({ error: "Not Found" }, 404));
    expect(html).toContain('data-held-state="not-available"');
    expect(html).toContain(HELD_NOT_AVAILABLE);
    expect(html).not.toContain('data-held-state="empty"');
  });

  it("says the list could not load on a 500, never that none are held", async () => {
    const html = await renderHeld(answer({ error: "boom" }, 500));
    expect(html).toContain('data-held-state="error"');
    expect(html).not.toContain('data-held-state="empty"');
  });
});
