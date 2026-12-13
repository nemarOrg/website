/**
 * The public derivative store's host, derived from the data plane's, and the two links into it:
 * a dataset's folder list (on the dataset page, from metadata.json's quality summary recipes and
 * only for an open license tier,
 * read from fixtures captured from nemar-cli's real metadata route) and one derivative's folder
 * by its key (in the Recording quality panel, from the record captured from the real quality route).
 */

import { afterEach, describe, expect, it } from "vitest";
import {
  DERIVATIVE_FILES_LABEL,
  OPEN_LICENSE_TIERS,
  derivativeDatasetUrl,
  derivativeKeyUrl,
  derivativeStoreBase,
  forgetListedDerivatives,
  listedDerivativeKeys,
  readListedKeys,
} from "../src/lib/derivative-store";
import { licenseTier } from "../src/lib/tags";
import { LICENSE_TIERS, type LicenseTier } from "../src/lib/types";
import { nodeFs, repoPath } from "./node";

const fs = await nodeFs();
const metadataOf = (name: string) =>
  JSON.parse(
    JSON.parse(
      fs.readFileSync(repoPath(`test/fixtures/quality-summary/metadata-${name}.json`), "utf8"),
    ).text,
  ) as { dataset_id: string; extensions?: { dataQuality?: { recipes?: object } } };
const recipesOf = (doc: ReturnType<typeof metadataOf>) =>
  Object.keys(doc.extensions?.dataQuality?.recipes ?? {});
const record = JSON.parse(
  JSON.parse(fs.readFileSync(repoPath("test/fixtures/quality-views/route/record.json"), "utf8"))
    .body,
) as { derivative: { key: string } };

describe("derivativeStoreBase", () => {
  it("maps the production data plane to the production store", () => {
    expect(derivativeStoreBase("https://data.nemar.org")).toBe("https://derivatives.nemar.org");
    expect(derivativeStoreBase("https://data.nemar.org/")).toBe("https://derivatives.nemar.org");
  });

  it("maps the staging data plane to the staging store", () => {
    expect(derivativeStoreBase("https://data-test.nemar.org")).toBe(
      "https://derivatives-test.nemar.org",
    );
  });

  it("gives no store for any other data plane", () => {
    for (const base of [
      "http://127.0.0.1:8787/data",
      "https://data.example.invalid",
      "http://data.nemar.org",
      "https://data.nemar.org:8443",
      "https://zarr.nemar.org",
      "not a url",
      "",
    ]) {
      expect(derivativeStoreBase(base), base).toBeNull();
    }
  });
});

describe("derivativeDatasetUrl", () => {
  const store = "https://derivatives.nemar.org";
  /** A published, named dataset's facts, with its recipes and tier. */
  const facts = (recipes: readonly string[], tier: LicenseTier | null | undefined) => ({
    recipes,
    tier,
    anonymous: false,
    unpublished: false,
  });

  it("links the dataset's folder list when its quality summary lists a recipe", () => {
    const doc = metadataOf("shown");
    expect(recipesOf(doc).length).toBeGreaterThan(0);
    expect(derivativeDatasetUrl(store, doc.dataset_id, facts(recipesOf(doc), "attribution"))).toBe(
      `${store}/${doc.dataset_id}/`,
    );
  });

  it("links nothing without a recipe or without a store", () => {
    const doc = metadataOf("never-published");
    expect(recipesOf(doc)).toEqual([]);
    expect(derivativeDatasetUrl(store, doc.dataset_id, facts(recipesOf(doc), "public"))).toBeNull();
    expect(derivativeDatasetUrl(null, "nm000001", facts(["nemar-ica"], "public"))).toBeNull();
  });

  it("links only an open license tier, as nemar-cli's OPEN_LICENSE_TIERS", () => {
    const expected: Record<LicenseTier, boolean> = {
      public: true,
      attribution: true,
      sharealike: true,
      noncommercial: true,
      noderiv: false,
      unknown: false,
    };
    // Every tier the site knows is decided here, so a new tier fails this test until it is.
    expect(Object.keys(expected).sort()).toEqual([...LICENSE_TIERS].sort());
    for (const tier of LICENSE_TIERS) {
      expect(
        derivativeDatasetUrl(store, "nm000001", facts(["nemar-ica"], tier)) !== null,
        tier,
      ).toBe(expected[tier]);
      expect(OPEN_LICENSE_TIERS.has(tier), tier).toBe(expected[tier]);
    }
  });

  it("fails closed when the tier is missing or not one the site knows", () => {
    expect(derivativeDatasetUrl(store, "nm000001", facts(["nemar-ica"], null))).toBeNull();
    expect(derivativeDatasetUrl(store, "nm000001", facts(["nemar-ica"], undefined))).toBeNull();
    expect(
      derivativeDatasetUrl(store, "nm000001", facts(["nemar-ica"], "open" as LicenseTier)),
    ).toBeNull();
  });

  it("reads the tier from the page's license: none or NoDerivatives links nothing", () => {
    const link = (license: string | null) =>
      derivativeDatasetUrl(store, "nm000001", facts(["nemar-ica"], licenseTier(license)));
    expect(link("CC-BY-4.0")).toBe(`${store}/nm000001/`);
    expect(link("CC0")).toBe(`${store}/nm000001/`);
    expect(link("CC-BY-NC-ND-4.0")).toBeNull();
    expect(link(null)).toBeNull();
    expect(link("")).toBeNull();
    expect(link("All rights reserved")).toBeNull();
  });

  it("links nothing for an anonymous deposit or an unpublished dataset", () => {
    const open = facts(["nemar-ica"], "attribution");
    expect(derivativeDatasetUrl(store, "nm000001", open)).toBe(`${store}/nm000001/`);
    expect(derivativeDatasetUrl(store, "nm000001", { ...open, anonymous: true })).toBeNull();
    expect(derivativeDatasetUrl(store, "nm000001", { ...open, unpublished: true })).toBeNull();
  });

  it("encodes the dataset id as one path segment", () => {
    expect(derivativeDatasetUrl(store, "a/b", facts(["nemar-ica"], "public"))).toBe(
      `${store}/a%2Fb/`,
    );
  });
});

describe("derivativeKeyUrl", () => {
  const store = "https://derivatives-test.nemar.org";

  it("links one derivative's folder by the record's key", () => {
    expect(derivativeKeyUrl(store, record.derivative.key)).toBe(
      `${store}/k/${record.derivative.key}/`,
    );
  });

  it("links nothing for a malformed key or without a store", () => {
    expect(derivativeKeyUrl(store, `${record.derivative.key.slice(0, -1)}A`)).toBeNull();
    expect(derivativeKeyUrl(store, record.derivative.key.slice(1))).toBeNull();
    expect(derivativeKeyUrl(store, "../nm000001")).toBeNull();
    expect(derivativeKeyUrl(store, "")).toBeNull();
    expect(derivativeKeyUrl(null, record.derivative.key)).toBeNull();
  });

  it("says Derivative files", () => {
    expect(DERIVATIVE_FILES_LABEL).toBe("Derivative files");
  });
});

describe("the store's listing of a dataset", () => {
  const store = "https://derivatives-test.nemar.org";
  const key = record.derivative.key;
  /** A `/<dataset id>/` answer in the shape of nemar-cli's `DerivativeHostDatasetAnswer`. */
  const listing = (datasetId: string, keys: readonly string[]) => ({
    format: "nemar.derivative-host-dataset.v1",
    dataset_id: datasetId,
    folders: keys.map((k, i) => ({
      folder: `nemar-floor-1.0.0-b5-v1.0.0-${i}`,
      recipe: "nemar-floor",
      key: k,
      href: `/${datasetId}/f${i}/`,
    })),
  });
  /** A fetch answering one response (or throwing), and recording what was asked. */
  const answering = (answer: () => Response, asked: { url: string; init?: RequestInit }[]) =>
    (async (input: RequestInfo | URL, init?: RequestInit) => {
      asked.push({ url: String(input), init });
      return answer();
    }) as typeof fetch;
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

  afterEach(() => forgetListedDerivatives());

  it("reads the keys of a listing of the dataset", () => {
    expect(readListedKeys(listing("nm000001", [key]), "nm000001")).toEqual(new Set([key]));
    expect(readListedKeys(listing("nm000001", []), "nm000001")).toEqual(new Set());
  });

  it("reads nothing from another format, another dataset or a malformed key", () => {
    expect(readListedKeys(listing("nm000002", [key]), "nm000001")).toBeNull();
    expect(
      readListedKeys(
        { ...listing("nm000001", [key]), format: "nemar.derivative-host-folder.v1" },
        "nm000001",
      ),
    ).toBeNull();
    expect(readListedKeys(listing("nm000001", [`${key.slice(1)}A`]), "nm000001")).toBeNull();
    expect(readListedKeys({ ...listing("nm000001", []), folders: null }, "nm000001")).toBeNull();
    expect(readListedKeys(null, "nm000001")).toBeNull();
    expect(readListedKeys("listing", "nm000001")).toBeNull();
  });

  it("asks the store's dataset listing for JSON, without credentials, once a page", async () => {
    const asked: { url: string; init?: RequestInit }[] = [];
    const fetchImpl = answering(() => json(listing("nm000001", [key])), asked);
    expect(await listedDerivativeKeys(store, "nm000001", fetchImpl)).toEqual(new Set([key]));
    expect(await listedDerivativeKeys(store, "nm000001", fetchImpl)).toEqual(new Set([key]));
    expect(asked.map((a) => a.url)).toEqual([`${store}/nm000001/`]);
    expect(new Headers(asked[0].init?.headers).get("Accept")).toBe("application/json");
    expect(asked[0].init?.credentials).toBe("omit");
  });

  it("knows the store lists nothing when it answers not_found", async () => {
    const fetchImpl = answering(() => json({ error: "not_found" }, 404), []);
    expect(await listedDerivativeKeys(store, "nm000001", fetchImpl)).toEqual(new Set());
  });

  it("does not know, and asks again later, on an error, a network failure or another body", async () => {
    for (const answer of [
      () => json({ error: "unavailable" }, 503),
      () => json({ error: "store_error" }, 502),
      () => {
        throw new TypeError("Failed to fetch");
      },
      () => new Response("<html></html>", { headers: { "Content-Type": "text/html" } }),
      () => json(listing("nm000002", [key])),
    ]) {
      const asked: { url: string }[] = [];
      const fetchImpl = answering(answer, asked);
      expect(await listedDerivativeKeys(store, "nm000001", fetchImpl)).toBeNull();
      await Promise.resolve();
      expect(await listedDerivativeKeys(store, "nm000001", fetchImpl)).toBeNull();
      expect(asked.length).toBe(2);
    }
  });
});
