/**
 * The admin drill-down's client (`src/lib/quality-views/admin-drill.ts`, website phase W9, #588)
 * end to end below the page: the browser's request goes through the REAL proxy
 * (`proxyAdminQuality`) to a REAL HTTP server standing where the API is, which answers with the
 * record and files captured from nemar-cli's quality route (test/fixtures/quality-views/route/; the
 * admin mount serves the same bytes, without an `ETag`), or with the admin mount's refusals. The
 * page's drawing in a browser is e2e/admin-quality.spec.ts.
 */

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { AuthSession } from "../src/lib/auth";
import { ADMIN_VIEW_SENTENCES, PIPELINE_QUALITY_LABELS } from "../src/lib/pipeline-quality-labels";
import {
  adminFiles,
  adminSentence,
  drillGroups,
  fetchAdminRecord,
  mountAdminDrill,
  skippedByTab,
  skippedText,
} from "../src/lib/quality-views/admin-drill";
import { proxyAdminQuality } from "../src/lib/quality-views/admin-proxy";
import { PANEL_SENTENCES } from "../src/lib/quality-views/panel-words";
import type { QualityRecord } from "../src/lib/quality-views/record";
import { channelsNotAssessed, recordMetrics } from "../src/lib/quality-views/record-metrics";
import { textTable } from "../src/lib/quality-views/render/figure";
import { textOf, toHtml, walk } from "../src/lib/quality-views/tree";
import { inThreadWorker } from "../src/lib/quality-views/worker";
import { SensorFieldClient } from "../src/lib/quality-views/worker-client";
import { nodeFs, repoPath } from "./node";

const fs = await nodeFs();
const ROUTE = "test/fixtures/quality-views/route";
const json = (p: string) => JSON.parse(fs.readFileSync(repoPath(p), "utf8"));
const captured = json(`${ROUTE}/record.json`);
const provenance = json(`${ROUTE}/provenance.json`);
const floor = json("test/fixtures/quality-views/floor-run-512.json");
const files = json(`${ROUTE}/files.json`) as Record<string, unknown>;
const RECORDING = provenance.recording as string;
const ASK = {
  stampId: 8,
  datasetId: provenance.dataset_id,
  recipe: provenance.recipe,
  recording: RECORDING,
};

interface NodeReq {
  url: string;
  headers: Record<string, string | undefined>;
}
interface NodeRes {
  statusCode: number;
  setHeader(n: string, v: string): void;
  end(b?: string | Uint8Array): void;
}
let refusal: { status: number; word: string } | null = null;
let origin = "";
let server: { close(cb: () => void): void; closeAllConnections?(): void };
const seen: string[] = [];

beforeAll(async () => {
  const specifier = "node:http";
  const http = await import(/* @vite-ignore */ specifier);
  server = http.createServer((req: NodeReq, res: NodeRes) => {
    seen.push(req.url);
    res.setHeader("cache-control", "no-store");
    if (refusal) {
      res.statusCode = refusal.status;
      res.setHeader("content-type", "application/json");
      return res.end(JSON.stringify({ error: refusal.word }));
    }
    const floorPrefix = "/admin/compute/pipeline/runs/512/quality/record/";
    if (req.url.startsWith(floorPrefix)) {
      const body = floor.records[decodeURIComponent(req.url.slice(floorPrefix.length))];
      res.statusCode = body ? 200 : 404;
      res.setHeader("content-type", "application/json");
      return res.end(JSON.stringify(body ?? { error: "quality_not_found" }));
    }
    const prefix = "/admin/compute/pipeline/runs/8/quality/";
    const rest = req.url.slice(prefix.length);
    if (rest.startsWith("record/")) {
      res.statusCode = 200;
      res.setHeader("content-type", "application/json");
      return res.end(captured.body);
    }
    const sha = rest.split("/")[1];
    if (rest.startsWith("file/") && Object.hasOwn(files, sha)) {
      res.statusCode = 200;
      res.setHeader("content-type", "text/tab-separated-values; charset=utf-8");
      return res.end(new Uint8Array(fs.readFileSync(repoPath(`${ROUTE}/files/${sha}`))));
    }
    res.statusCode = 404;
    res.end('{"error":"view_not_declared"}');
  });
  await new Promise<void>((r) =>
    (server as unknown as { listen(p: number, h: string, cb: () => void): void }).listen(
      0,
      "127.0.0.1",
      r,
    ),
  );
  origin = `http://127.0.0.1:${(server as unknown as { address(): { port: number } }).address().port}`;
});
afterAll(async () => {
  server.closeAllConnections?.();
  await new Promise<void>((r) => server.close(r));
});

/** The browser's fetch, answered by the real proxy on this site's origin. */
const browserFetch = (async (input: RequestInfo | URL) =>
  proxyAdminQuality(
    new Request(`https://app.example.invalid${String(input)}`, {
      headers: { cookie: "__Host-nemar_session=owner" },
    }),
    {
      session: {
        user: { id: "1", email: "o@nemar.test", role: "admin", status: "active" },
      } as unknown as AuthSession,
      apiBase: origin,
      fetch: (url, init) => fetch(url, init),
    },
  )) as typeof fetch;

describe("a record and its files through the proxy", () => {
  it("reads the run's record, checked whole, with no ETag", async () => {
    refusal = null;
    const outcome = await fetchAdminRecord(ASK, { fetch: browserFetch });
    expect(outcome.kind).toBe("ok");
    if (outcome.kind !== "ok") return;
    expect(outcome.record.recording).toBe(RECORDING);
    expect(Object.keys(outcome.record.digests).length).toBeGreaterThan(0);
    expect(seen.at(-1)).toBe(
      `/admin/compute/pipeline/runs/8/quality/record/${RECORDING.split("/").map(encodeURIComponent).join("/")}`,
    );
    // A declared file comes back as its declared bytes.
    const view = (
      outcome.record.views as { data?: { sha256: string; size: number; location: string }[] }[]
    ).find((v) => v.data?.length);
    const file = view!.data![0];
    const bytes = await adminFiles(8, outcome.record, { fetch: browserFetch })(file);
    expect(bytes?.byteLength).toBe(file.size);
  });

  it("refuses a record that is another recording's", async () => {
    refusal = null;
    const outcome = await fetchAdminRecord(
      { ...ASK, recording: "sub-X/eeg/sub-X_task-COVID_eeg.edf" },
      { fetch: browserFetch },
    );
    expect(outcome).toEqual({ kind: "failed", word: "record_elsewhere" });
  });
});

describe("the expired, missing and failed states say so", () => {
  it.each([
    [410, "views_expired", PANEL_SENTENCES.views_expired],
    [404, "derivative_not_keyed", ADMIN_VIEW_SENTENCES.derivative_not_keyed],
    [409, "derivative_failed", ADMIN_VIEW_SENTENCES.derivative_failed],
    [409, "derivative_copying", ADMIN_VIEW_SENTENCES.derivative_copying],
    [503, "quality_unavailable", ADMIN_VIEW_SENTENCES.quality_unavailable],
    [404, "stamp_not_found", ADMIN_VIEW_SENTENCES.stamp_not_found],
  ])("a %i %s", async (status, word, sentence) => {
    refusal = { status, word };
    const outcome = await fetchAdminRecord(ASK, { fetch: browserFetch });
    expect(outcome).toEqual({ kind: "failed", word });
    expect(await adminSentence(word)).toBe(sentence);
  });

  it("an answer that is no word at all is said by its status class, never raw", async () => {
    refusal = { status: 500, word: "<script>" };
    const outcome = await fetchAdminRecord(ASK, { fetch: browserFetch });
    expect(outcome).toEqual({ kind: "failed", word: "http_500" });
    expect(await adminSentence("http_500")).toBe(PANEL_SENTENCES.http_5xx);
  });
});

describe("views the run did not write (views_skipped)", () => {
  it("are grouped by the panel's tab of their kind and said in the panel's words", async () => {
    refusal = null;
    const outcome = await fetchAdminRecord(ASK, { fetch: browserFetch });
    if (outcome.kind !== "ok") throw new Error(outcome.word);
    const skipped = [
      ...outcome.record.skipped,
      { key: "spectrum2", kind: "nemar.spectrum", reason: "no_good_window" },
      { key: "midsegment", kind: "nemar.signal-window", reason: "not_in_serving_index" },
      { key: "odd", kind: "nemar.table", reason: "brand_new_reason" },
    ];
    const byTab = skippedByTab(skipped);
    expect(byTab.get("spectrum")?.map((s) => s.key)).toContain("spectrum2");
    expect(byTab.get("signal")?.map((s) => s.key)).toContain("midsegment");
    expect(byTab.get("other")?.map((s) => s.key)).toContain("odd");
    // A tab with only a skipped view still gets its group; a tab with neither gets none.
    const stored = (
      outcome.record.views as { key: string; kind: string; inputs?: unknown }[]
    ).filter((v) => !Object.hasOwn(v, "inputs"));
    const groups = drillGroups(stored, skipped);
    expect(groups.map((g) => g.tab.id)).toEqual(["spectrum", "components", "signal", "other"]);
    expect(groups.find((g) => g.tab.id === "signal")?.views).toEqual([]);
    expect(groups.find((g) => g.tab.id === "signal")?.skipped.map((s) => s.key)).toEqual([
      "midsegment",
    ]);
    expect(groups.find((g) => g.tab.id === "spectrum")?.views.map((v) => v.key)).toEqual([
      "spectrum",
    ]);
    expect(drillGroups(stored, []).map((g) => g.tab.id)).toEqual(["spectrum", "components"]);
    expect(await skippedText({ key: "spectrum2", reason: "no_good_window" })).toBe(
      `The view spectrum2 was not written for this recording: ${PANEL_SENTENCES.no_good_window}.`,
    );
    expect(await skippedText({ key: "odd", reason: "brand_new_reason" })).toBe(
      `The view odd was not written for this recording: ${PANEL_SENTENCES.skipped_unknown}.`,
    );
  });
});

const SUB1 = "sub-1/eeg/sub-1_task-rest_eeg.set";
const SUB2 = "sub-2/eeg/sub-2_task-rest_eeg.set";

async function floorMetrics(recording: string): Promise<QualityRecord["metrics"]> {
  refusal = null;
  const outcome = await fetchAdminRecord(
    { stampId: 512, datasetId: "nm099999", recipe: "nemar-floor", recording },
    { fetch: browserFetch },
  );
  if (outcome.kind !== "ok") throw new Error(outcome.word);
  return outcome.record.metrics;
}

/** The table's rows by the first cell, a display name: value, range, description. */
function rowsOf(metrics: QualityRecord["metrics"]): Record<string, string[]> {
  const body = [...walk(recordMetrics(metrics)!)].find((e) => e.tag === "tbody")!;
  return Object.fromEntries(
    body.children.map((row) => {
      if (typeof row === "string") throw new Error(row);
      const [name, ...cells] = row.children.map(textOf);
      return [name, cells];
    }),
  );
}

describe("a record's measurements", () => {
  it("prints each stored value with its unit, and a null as not measured", async () => {
    const one = rowsOf(await floorMetrics(SUB1));
    expect(Object.fromEntries(Object.entries(one).map(([k, v]) => [k, v[0]]))).toEqual({
      "Signal channels": "128",
      "Number of good channels": "not measured",
      "Channels not judged": "1",
      "Good channels": "not measured",
      "Clean data": "87.7818\u00a0%",
      "Line noise before removal": "3.909\u00a0dB",
      "Line noise after removal": "3.909\u00a0dB",
      "Line-noise peak left after removal": "not measured",
    });
    const two = rowsOf(await floorMetrics(SUB2));
    expect(Object.fromEntries(Object.entries(two).map(([k, v]) => [k, v[0]]))).toEqual({
      "Signal channels": "128",
      "Number of good channels": "126",
      "Good channels": "98.4375\u00a0%",
      "Clean data": "81.9808\u00a0%",
      "Line noise before removal": "14.766\u00a0dB",
      "Line noise after removal": "-0.136\u00a0dB",
      "Line-noise peak left after removal": "0.931\u00a0dB",
    });
    expect(two["Number of good channels"].slice(1)).toEqual([
      "0 or more",
      "EEG channels the floor judged good. Recorded as nGoodChannels.",
    ]);
    expect(two["Good channels"][1]).toBe("0 to 100");
    expect(two["Line noise after removal"][1]).toBe("any");
  });

  it("keeps a measured zero a zero", async () => {
    const metrics = await floorMetrics(SUB2);
    const zero = { ...metrics, nGoodChannels: { ...metrics.nGoodChannels, value: 0 } };
    expect(rowsOf(zero)["Number of good channels"][0]).toBe("0");
    expect(channelsNotAssessed(zero)).toBeNull();
  });

  /** `metrics` with some values replaced. */
  const withValues = (
    metrics: QualityRecord["metrics"],
    values: Record<string, number | null>,
  ): QualityRecord["metrics"] => ({
    ...metrics,
    ...Object.fromEntries(
      Object.entries(values).map(([n, value]) => [n, { ...metrics[n], value }]),
    ),
  });
  const NOT_RUN =
    "The channels were not fully assessed: the bad-channel check did not run, so the record gives no result for good channels.";
  const UNKNOWN =
    "The channels were not fully assessed: the record gives no complete result for good channels.";

  it("says the floor's bad-channel check did not run, and what became of the channels", async () => {
    const one = await floorMetrics(SUB1);
    const said = `${NOT_RUN} 127 of 128 signal channels were rejected as flat; the remaining 1 was not judged.`;
    expect(channelsNotAssessed(one)).toBe(said);
    expect(textOf(recordMetrics(one)!)).toContain(said);
    const counts = (signal: number | null, left: number | null) =>
      channelsNotAssessed(withValues(one, { nSignalChannels: signal, nNotAssessedChannels: left }));
    // No flat channel: a short recording or few channels, so flat ones are not mentioned.
    expect(counts(4, 4)).toBe(`${NOT_RUN} None of the 4 signal channels was judged good or bad.`);
    expect(counts(4, 3)).toBe(
      `${NOT_RUN} 1 of 4 signal channels was rejected as flat; the remaining 3 were not judged.`,
    );
    expect(counts(4, 0)).toBe(`${NOT_RUN} 4 of 4 signal channels were rejected as flat.`);
    // Counts that do not say: no arithmetic.
    for (const [signal, left] of [
      [4, 5],
      [4.5, 1],
      [4, 1.5],
      [4, -1],
      [null, 1],
      [4, null],
    ]) {
      expect(counts(signal, left), `${signal} ${left}`).toBe(NOT_RUN);
    }
    expect(counts(0, 0)).toBeNull();
  });

  it("does that arithmetic on nemar-floor's own metrics only", async () => {
    const one = await floorMetrics(SUB1);
    const by = (names: string[]) => ({
      ...one,
      ...Object.fromEntries(
        names.map((n) => [n, { ...one[n], recipe: { name: "nemar-ica", version: "1" } }]),
      ),
    });
    expect(channelsNotAssessed(by(["nGoodChannels"]))).toBe(UNKNOWN);
    expect(channelsNotAssessed(by(["nSignalChannels"]))).toBe(NOT_RUN);
    expect(channelsNotAssessed(by(["nNotAssessedChannels"]))).toBe(NOT_RUN);
  });

  it("says when some channels were not judged though the others were counted", async () => {
    const one = await floorMetrics(SUB1);
    const some = withValues(one, {
      nGoodChannels: 125,
      nNotAssessedChannels: 3,
      percentGoodChannels: 97.6563,
    });
    expect(channelsNotAssessed(some)).toBe(
      "The channels were not fully assessed: 3 of 128 signal channels were not judged, and they count against the share of good channels.",
    );
    expect(channelsNotAssessed(withValues(some, { nNotAssessedChannels: 1 }))).toContain(
      "1 of 128 signal channels was not judged, and it counts against",
    );
    expect(channelsNotAssessed(withValues(some, { nNotAssessedChannels: 0 }))).toBeNull();
    const two = await floorMetrics(SUB2);
    expect(channelsNotAssessed(two)).toBeNull();
    expect(textOf(recordMetrics(two)!)).not.toContain("not fully assessed");
    expect(channelsNotAssessed(withValues(two, { percentGoodChannels: null }))).toBe(UNKNOWN);
  });

  it("names a known metric for people, and any other by its recorded name", async () => {
    const metrics = await floorMetrics(SUB2);
    const rows = rowsOf({ newMetric: metrics.nGoodChannels, constructor: metrics.nGoodChannels });
    expect(rows).toHaveProperty("newMetric");
    expect(Object.keys(rows)).toContain("constructor");
    expect(rows.newMetric[2]).toBe("EEG channels the floor judged good.");
  });

  it("heads each row, and scrolls in a region the keyboard reaches", async () => {
    const elements = [...walk(recordMetrics(await floorMetrics(SUB1))!)];
    const rowHeads = elements.filter((e) => e.tag === "th" && e.attrs.scope === "row");
    expect(rowHeads.map(textOf).slice(0, 2)).toEqual([
      "Signal channels",
      "Number of good channels",
    ]);
    expect(rowHeads.length).toBe(8);
    const region = elements.find((e) => e.attrs.role === "region");
    expect(region?.attrs.tabindex).toBe("0");
    expect(region?.attrs["aria-label"]).toBe(PIPELINE_QUALITY_LABELS.metricsRegion);
    // Other views' tables keep plain cells.
    const plain = [...walk(textTable("t", ["a"], [["1"]]))];
    expect(plain.some((e) => e.attrs.scope === "row")).toBe(false);
  });

  it("escapes the record's text and writes out characters that reorder it", async () => {
    const metrics = await floorMetrics(SUB2);
    const hostile = {
      '<img src=x onerror="a">': {
        ...metrics.nGoodChannels,
        unit: "<b>",
        description: "<script>alert(1)</script>\u202e",
      },
    };
    const html = toHtml(recordMetrics(hostile)!);
    expect(html).not.toMatch(/<(img|script|b)\b/);
    expect(html).toContain("&lt;script&gt;alert(1)&lt;/script&gt;\\u202e");
    expect(html).toContain("126\u00a0&lt;b&gt;");
  });

  it("tables every recipe's metrics, and draws nothing for a record without any", async () => {
    refusal = null;
    const outcome = await fetchAdminRecord(ASK, { fetch: browserFetch });
    if (outcome.kind !== "ok") throw new Error(outcome.word);
    const rows = rowsOf(outcome.record.metrics);
    expect(Object.values(rows).map((r) => r[2])).toEqual(
      Object.keys(outcome.record.metrics).map((n) => expect.stringContaining(`Recorded as ${n}.`)),
    );
    // A fraction has its range beside it, never the bare word.
    expect(rows["Repaired data"].slice(0, 2)).toEqual(["0.294025", "0 to 1"]);
    expect(recordMetrics({})).toBeNull();
  });
});

/** Just enough of an element for the drill-down's own nodes, which it builds and fills. */
class Node {
  children: (Node | string)[] = [];
  dataset: Record<string, string> = {};
  attrs: Record<string, string> = {};
  hidden = false;
  className = "";
  value = "";
  constructor(readonly tag: string) {}
  set textContent(text: string) {
    this.children = [text];
  }
  get textContent(): string {
    return this.children.map((c) => (typeof c === "string" ? c : c.textContent)).join("");
  }
  setAttribute(name: string, value: string) {
    this.attrs[name] = value;
  }
  appendChild(child: Node | string) {
    this.children.push(child);
  }
  append(...nodes: (Node | string)[]) {
    this.children.push(...nodes);
  }
  replaceChildren(...nodes: (Node | string)[]) {
    this.children = nodes;
  }
  addEventListener() {}
}

function drillRoot(recording: string) {
  const parts: Record<string, Node> = {
    "[data-qd-recording]": new Node("select"),
    "[data-qd-status]": new Node("p"),
    "[data-qd-views]": new Node("div"),
    "[data-qd-computed]": new Node("div"),
  };
  parts["[data-qd-recording]"].value = recording;
  const doc = {
    createElement: (tag: string) => new Node(tag),
    createTextNode: (text: string) => text,
  };
  const root = { ownerDocument: doc, dataset: {}, querySelector: (s: string) => parts[s] };
  return {
    root: root as unknown as HTMLElement,
    views: parts["[data-qd-views]"],
    status: parts["[data-qd-status]"],
  };
}

describe("the drill-down of a floor run, mounted", () => {
  it("shows the selected recording's table and says there are no views", async () => {
    refusal = null;
    const { root, views, status } = drillRoot(SUB1);
    const client = new SensorFieldClient(inThreadWorker);
    const drill = mountAdminDrill(
      { root, stampId: 512, datasetId: "nm099999", recipe: "nemar-floor" },
      { client: () => client, fetch: browserFetch },
    );
    await drill.ready();
    expect(status.hidden).toBe(true);
    expect(views.textContent).toContain("the remaining 1 was not judged.");
    expect(views.textContent).toContain("87.7818\u00a0%");
    const last = views.children.at(-1) as Node;
    expect(last.dataset).toHaveProperty("qdNoViews");
    expect(last.textContent).toBe(PIPELINE_QUALITY_LABELS.noViews);
    // The other recording's numbers replace the first's.
    await drill.show(SUB2);
    expect(views.textContent).toContain("98.4375\u00a0%");
    expect(views.textContent).not.toContain("87.7818");
    expect(views.textContent).not.toContain("not fully assessed");
    drill.destroy();
  });
});
