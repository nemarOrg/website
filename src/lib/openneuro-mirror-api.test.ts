import { describe, expect, it } from "vitest";
import {
  HELD_CAUSES,
  HELD_CAUSE_LABELS,
  HELD_STATUSES,
  HELD_STATUS_LABELS,
  type HeldImport,
  type OpenNeuroMirrorStats,
  fetchHeldImports,
  fetchMirrorStats,
  formatHours,
  formatShare,
  heldCauseLabel,
  heldStatusLabel,
  loadMirrorCard,
  mirrorCardView,
  readHeldImports,
  readMirrorStats,
} from "./openneuro-mirror-api";

/** A stats body in the shape `publicMirrorStats` (nemar-cli backend/src/routes/stats.ts) writes. */
function stats(overrides: Partial<OpenNeuroMirrorStats> = {}): OpenNeuroMirrorStats {
  return {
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
    ...overrides,
  };
}

function held(overrides: Partial<HeldImport> = {}): HeldImport {
  return {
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
    ...overrides,
  };
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("mirrorCardView", () => {
  it("computes the share within the target over timed mirrors, with coverage", () => {
    const v = mirrorCardView(stats());
    // 83 of 100 timed, the 5 with no known start are not counted as on time or late.
    expect(v.withinTarget).toBe("83%");
    expect(v.withinTargetCoverage).toBe("100 of 105 published mirrors timed");
    expect(v.medianHours).toBe("7.3 hours");
    // 860 of 880 measured.
    expect(v.complete).toBe("97.7%");
    expect(v.completeCoverage).toBe("880 of 905 measured");
    expect(v.windowDays).toBe(30);
    expect(v.targetHours).toBe(24);
  });

  it("renders unknown, never 0, when nothing was timed or measured", () => {
    const v = mirrorCardView(
      stats({
        time_to_publish: {
          buckets: { under_6h: 0, "6h_to_24h": 0, over_24h: 0, unknown: 3 },
          median_hours: null,
          p90_hours: null,
        },
        availability: {
          ...stats().availability,
          mirrors: 4,
          complete: 0,
          under_90_pct: 0,
          incomplete_90_pct_or_more: 0,
          unknown: 4,
        },
      }),
    );
    expect(v.withinTarget).toBe("unknown");
    expect(v.medianHours).toBe("unknown");
    expect(v.complete).toBe("unknown");
    expect(JSON.stringify(v)).not.toMatch(/\b0(\.0)?%/);
  });

  it("says no mirrors were published rather than 0 of 0", () => {
    const v = mirrorCardView(
      stats({
        time_to_publish: {
          buckets: { under_6h: 0, "6h_to_24h": 0, over_24h: 0, unknown: 0 },
          median_hours: null,
          p90_hours: null,
        },
      }),
    );
    expect(v.withinTargetCoverage).toBe("no mirrors published in the last 30 days");
  });

  it("prints the dashboard's share for the reviewer's fixture: 880 complete of 905, 20 unknown", () => {
    const v = mirrorCardView(
      stats({
        availability: {
          ...stats().availability,
          mirrors: 905,
          complete: 880,
          under_90_pct: 3,
          incomplete_90_pct_or_more: 2,
          unknown: 20,
        },
      }),
    );
    expect(v.complete).toBe("99.4%");
    expect(v.completeCoverage).toBe("885 of 905 measured");
  });

  it("separates thousands in the coverage: 1,005 of 1,105 measured", () => {
    const v = mirrorCardView(
      stats({
        time_to_publish: {
          buckets: { under_6h: 1000, "6h_to_24h": 100, over_24h: 20, unknown: 10 },
          median_hours: 5,
          p90_hours: 20,
        },
        availability: {
          ...stats().availability,
          mirrors: 1105,
          complete: 1000,
          under_90_pct: 3,
          incomplete_90_pct_or_more: 2,
          unknown: 100,
        },
      }),
    );
    expect(v.complete).toBe("99.5%");
    expect(v.completeCoverage).toBe("1,005 of 1,105 measured");
    expect(v.withinTargetCoverage).toBe("1,120 of 1,130 published mirrors timed");
  });

  it.each([
    [999, 1000, "99.9%"],
    [9999, 10000, ">99.9%"],
    [1, 10000, "<0.1%"],
    [1000, 1000, "100%"],
    [0, 10, "0%"],
    [83, 100, "83%"],
    [0, 0, "unknown"],
  ])("formatShare(%i, %i) is %s, as the dashboard's partShare", (part, whole, text) => {
    expect(formatShare(part, whole)).toBe(text);
  });

  it("formats hours", () => {
    expect(formatHours(null)).toBe("unknown");
    expect(formatHours(1)).toBe("1.0 hour");
    expect(formatHours(0.4)).toBe("0.4 hours");
    expect(formatHours(44.6)).toBe("45 hours");
  });
});

describe("readMirrorStats", () => {
  it("accepts the declared shape", () => {
    expect(readMirrorStats(stats())).not.toBeNull();
  });
  it.each([
    ["an error body", { error: "Statistics are unavailable right now" }],
    ["a window given as text", { ...stats(), window_days: "30" }],
    [
      "a missing bucket",
      {
        ...stats(),
        time_to_publish: { ...stats().time_to_publish, buckets: { under_6h: 1 } },
      },
    ],
    [
      "nine deciles",
      {
        ...stats(),
        availability: { ...stats().availability, pct_bytes_deciles: [5, 0, 0, 0, 0, 0, 0, 5, 870] },
      },
    ],
    [
      "availability counts that do not add up to the mirrors",
      { ...stats(), availability: { ...stats().availability, mirrors: 906 } },
    ],
  ])("refuses %s", (_label, body) => {
    expect(readMirrorStats(body)).toBeNull();
  });
});

describe("fetchMirrorStats", () => {
  it("reads the public route on the API origin", async () => {
    const fakeFetch = async (url: string) => {
      expect(url).toBe("https://api.nemar.org/stats/openneuro-mirror");
      return jsonResponse(stats());
    };
    expect(await fetchMirrorStats({ fetch: fakeFetch })).toEqual(stats());
  });

  it("returns null on a 404, so the card is hidden rather than drawn as zeros", async () => {
    const fakeFetch = async () => jsonResponse({ error: "Not Found" }, 404);
    expect(await fetchMirrorStats({ fetch: fakeFetch })).toBeNull();
  });

  it("throws on a 503", async () => {
    const fakeFetch = async () =>
      jsonResponse({ error: "Statistics are unavailable right now" }, 503);
    await expect(fetchMirrorStats({ fetch: fakeFetch })).rejects.toMatchObject({ status: 503 });
  });

  it("throws on an unreadable 200", async () => {
    const fakeFetch = async () => jsonResponse({ ok: true });
    await expect(fetchMirrorStats({ fetch: fakeFetch })).rejects.toMatchObject({ status: 502 });
  });
});

describe("loadMirrorCard", () => {
  it("is shown with the figures on a 200, and logs nothing", async () => {
    const logged: string[] = [];
    const load = await loadMirrorCard({ fetch: async () => jsonResponse(stats()) }, (m) =>
      logged.push(m),
    );
    expect(load).toEqual({ stats: stats(), state: "shown" });
    expect(logged).toEqual([]);
  });

  it("is absent on a 404, and logs nothing", async () => {
    const logged: string[] = [];
    const load = await loadMirrorCard(
      { fetch: async () => jsonResponse({ error: "Not Found" }, 404) },
      (m) => logged.push(m),
    );
    expect(load).toEqual({ stats: null, state: "absent" });
    expect(logged).toEqual([]);
  });

  it.each([
    ["a 503", async () => jsonResponse({ error: "Statistics are unavailable right now" }, 503)],
    ["an unreadable 200", async () => jsonResponse({ ok: true })],
    [
      "a network failure",
      async (): Promise<Response> => {
        throw new TypeError("fetch failed");
      },
    ],
  ])("is failed, and logged, on %s", async (_label, fetchImpl) => {
    const logged: string[] = [];
    const load = await loadMirrorCard({ fetch: fetchImpl }, (m) => logged.push(m));
    expect(load).toEqual({ stats: null, state: "failed" });
    expect(logged).toHaveLength(1);
    expect(logged[0]).toMatch(/^\[index\] OpenNeuro mirror card unavailable: /);
  });
});

describe("fetchHeldImports", () => {
  it("reads through the admin's session on the server", async () => {
    const fakeFetch = async (url: string, init?: RequestInit) => {
      expect(url).toBe("https://api.nemar.org/admin/imports/held");
      expect((init?.headers as Record<string, string>).Cookie).toBe("nemar_session=abc");
      expect(init?.credentials).toBe("include");
      return jsonResponse({ generated_at: "2026-12-03T20:00:00.000Z", held: [held()] });
    };
    const result = await fetchHeldImports({ fetch: fakeFetch, cookieHeader: "nemar_session=abc" });
    expect(result).toEqual({
      kind: "ok",
      response: { generated_at: "2026-12-03T20:00:00.000Z", held: [held()] },
    });
  });

  it("is not-available on a 404", async () => {
    const fakeFetch = async () => jsonResponse({ error: "Not Found" }, 404);
    expect(await fetchHeldImports({ fetch: fakeFetch })).toEqual({ kind: "not-available" });
  });

  it("is an error with the backend's sentence on a 403", async () => {
    const fakeFetch = async () => jsonResponse({ error: "Admin access required" }, 403);
    expect(await fetchHeldImports({ fetch: fakeFetch })).toEqual({
      kind: "error",
      message: "Could not list held imports: Admin access required",
    });
  });

  it("is an error on a network failure and on an unreadable body", async () => {
    const down = async (): Promise<Response> => {
      throw new TypeError("fetch failed");
    };
    expect((await fetchHeldImports({ fetch: down })).kind).toBe("error");
    const bad = async () => jsonResponse({ generated_at: "x", held: [{ dataset_id: 1 }] });
    expect((await fetchHeldImports({ fetch: bad })).kind).toBe("error");
  });

  it("readHeldImports refuses a body without a held array", () => {
    expect(readHeldImports({ generated_at: "x" })).toBeNull();
  });

  it("readHeldImports accepts a full row, and a status or cause added after this copy", () => {
    expect(readHeldImports({ generated_at: "x", held: [held()] })).not.toBeNull();
    expect(
      readHeldImports({ generated_at: "x", held: [{ ...held(), status: "a-new-status" }] }),
    ).not.toBeNull();
    expect(
      readHeldImports({ generated_at: "x", held: [{ ...held(), cause: "a-new-cause" }] }),
    ).not.toBeNull();
  });

  it.each([
    ["a request id given as text", { request_id: "12" }],
    ["an empty status", { status: "" }],
    ["a numeric status", { status: 2 }],
    ["an empty cause", { cause: "" }],
    ["a numeric held detail", { held_detail: 3 }],
    ["a numeric screen state", { screen_state: 1 }],
    ["hours since snapshot as text", { hours_since_snapshot: "4" }],
    ["acknowledged as 0", { acknowledged: 0 }],
  ])("readHeldImports refuses %s", (_label, patch) => {
    expect(readHeldImports({ generated_at: "x", held: [{ ...held(), ...patch }] })).toBeNull();
  });
});

describe("held cause labels", () => {
  it("label every status, and show an unlisted status as itself", () => {
    expect(Object.keys(HELD_STATUS_LABELS).sort()).toEqual([...HELD_STATUSES].sort());
    expect(heldStatusLabel("denied")).toBe("Held by the importer");
    expect(heldStatusLabel("a-new-status")).toBe("a-new-status");
  });

  it("label every cause, and show an unlisted word as itself", () => {
    expect(Object.keys(HELD_CAUSE_LABELS).sort()).toEqual([...HELD_CAUSES].sort());
    expect(heldCauseLabel("release-gate")).toBe("Release gate");
    expect(heldCauseLabel("a-new-cause")).toBe("a-new-cause");
  });
});
