/**
 * The captured dataset documents the Data quality tab's tests read (`test/fixtures/quality-summary/`,
 * captured from nemar-cli's real metadata route by scripts/capture-quality-summary-fixtures.mjs,
 * never hand-written). A test edits a parsed copy, never the file. Not a `.test.ts` file, so
 * Vitest does not collect it.
 */

import type { QualityInput } from "../src/lib/quality/axes";
import { nodeFs, repoPath } from "./node";

const fs = await nodeFs();
const DIR = "test/fixtures/quality-summary";

interface Captured {
  readonly _provenance: { readonly route: string };
  readonly status: number;
  readonly text: string;
}

// biome-ignore lint/suspicious/noExplicitAny: documents are edited member by member
export type Loose = Record<string, any>;

export const captured = (name: string): Captured =>
  JSON.parse(fs.readFileSync(repoPath(`${DIR}/metadata-${name}.json`), "utf8"));
export const idOf = (name: string): string =>
  (/GET \/([a-z]{2}[0-9]+)\//.exec(captured(name)._provenance.route) as RegExpExecArray)[1];
/** A fresh parsed copy of a captured document, to read or edit. */
export const documentOf = (name: string): Loose => JSON.parse(captured(name).text);

/** The tab's input for a captured document, as the page builds it, with overrides. */
export function inputOf(name: string, over: Partial<QualityInput> = {}): QualityInput {
  const document = documentOf(name);
  return {
    datasetId: idOf(name),
    document,
    modalities: document.recording_modality ?? [],
    currentVersion: "v1.0.0",
    integrity: { dataComplete: 1, bytesPresent: 1000, fileSize: 1000 },
    mirror: false,
    notPublic: false,
    ...over,
  };
}
