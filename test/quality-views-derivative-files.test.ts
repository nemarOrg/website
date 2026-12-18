import { describe, expect, it, vi } from "vitest";
import { showDerivativeFiles } from "../src/lib/quality-views/derivative-files";
import recordFixture from "./fixtures/quality-views/route/record.json";

const store = "https://derivatives-test.nemar.org";
const {
  derivative: { key },
} = JSON.parse(recordFixture.body) as { derivative: { key: string } };

// The unit tests run without a DOM. Start with the two link properties the helper can write.
const hiddenLink = () => ({ hidden: true }) as HTMLAnchorElement;

function listing(datasetId: string, keys: readonly string[]): Response {
  return Response.json({
    format: "nemar.derivative-host-dataset.v1",
    dataset_id: datasetId,
    folders: keys.map((listedKey, index) => ({
      folder: `nemar-floor-1.0.0-b5-v1.0.0-${index}`,
      recipe: "nemar-floor",
      key: listedKey,
      href: `/${datasetId}/f${index}/`,
    })),
  });
}

describe("showDerivativeFiles", () => {
  it("skips the listing and leaves the link hidden when already aborted", async () => {
    const datasetId = "nm000011";
    const link = hiddenLink();
    const controller = new AbortController();
    const fetchImpl = vi.fn(async () => listing(datasetId, [key]));

    controller.abort();
    await showDerivativeFiles(link, store, datasetId, key, controller.signal, fetchImpl);

    expect(link.hidden).toBe(true);
    expect(link).not.toHaveProperty("href");
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("leaves the link hidden when aborted during a listing that includes the key", async () => {
    const datasetId = "nm000012";
    const link = hiddenLink();
    const controller = new AbortController();
    const { promise: gate, resolve: release } = Promise.withResolvers<void>();
    const fetchImpl = vi.fn(async () => {
      await gate;
      return listing(datasetId, [key]);
    });

    const showing = showDerivativeFiles(link, store, datasetId, key, controller.signal, fetchImpl);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    controller.abort();
    release();
    await showing;

    expect(link.hidden).toBe(true);
    expect(link).not.toHaveProperty("href");
  });

  it("leaves the link hidden when the store does not list the key", async () => {
    const datasetId = "nm000013";
    const link = hiddenLink();
    const fetchImpl = async () => listing(datasetId, []);

    await showDerivativeFiles(link, store, datasetId, key, new AbortController().signal, fetchImpl);

    expect(link.hidden).toBe(true);
    expect(link).not.toHaveProperty("href");
  });

  it("sets the store URL and shows the link when the store lists the key", async () => {
    const datasetId = "nm000014";
    const link = hiddenLink();
    const fetchImpl = async () => listing(datasetId, [key]);

    await showDerivativeFiles(link, store, datasetId, key, new AbortController().signal, fetchImpl);

    expect(link.href).toBe(`${store}/k/${key}/`);
    expect(link.hidden).toBe(false);
  });
});
