/**
 * The public derivative store's host, derived from the data plane's, and the two links into it:
 * a dataset's folder list (on the dataset page, from metadata.json's quality summary recipes,
 * read from fixtures captured from nemar-cli's real metadata route) and one derivative's folder
 * by its key (in the Recording quality panel, from the record captured from the real quality route).
 */

import { describe, expect, it } from "vitest";
import {
  DERIVATIVE_FILES_LABEL,
  derivativeDatasetUrl,
  derivativeKeyUrl,
  derivativeStoreBase,
} from "../src/lib/derivative-store";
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

  it("links the dataset's folder list when its quality summary lists a recipe", () => {
    const doc = metadataOf("shown");
    expect(recipesOf(doc).length).toBeGreaterThan(0);
    expect(derivativeDatasetUrl(store, doc.dataset_id, recipesOf(doc))).toBe(
      `${store}/${doc.dataset_id}/`,
    );
  });

  it("links nothing without a recipe or without a store", () => {
    const doc = metadataOf("never-published");
    expect(recipesOf(doc)).toEqual([]);
    expect(derivativeDatasetUrl(store, doc.dataset_id, recipesOf(doc))).toBeNull();
    expect(derivativeDatasetUrl(null, "nm000001", ["nemar-ica"])).toBeNull();
  });

  it("encodes the dataset id as one path segment", () => {
    expect(derivativeDatasetUrl(store, "a/b", ["nemar-ica"])).toBe(`${store}/a%2Fb/`);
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
