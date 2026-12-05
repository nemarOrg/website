/**
 * The captured dataset documents the Data quality tab's tests read, never hand-written:
 * `test/fixtures/quality-summary/` (the Signal summary's worlds, captured from nemar-cli's real
 * metadata route by scripts/capture-quality-summary-fixtures.mjs) and
 * `test/fixtures/quality-metadata/` (the metadata completeness and conformance records' worlds, by
 * scripts/capture-metadata-quality-fixtures.mjs). A test edits a parsed copy, never the file. Not
 * a `.test.ts` file, so Vitest does not collect it.
 */

import type { QualityInput } from "../src/lib/quality/axes";
import { nodeFs, repoPath } from "./node";

const fs = await nodeFs();
const DIR = "test/fixtures/quality-summary";
const METADATA_DIR = "test/fixtures/quality-metadata";

interface Captured {
  readonly _provenance: { readonly route: string };
  readonly status: number;
  readonly text: string;
}

// biome-ignore lint/suspicious/noExplicitAny: documents are edited member by member
export type Loose = Record<string, any>;

export const captured = (name: string, dir: string = DIR): Captured =>
  JSON.parse(fs.readFileSync(repoPath(`${dir}/metadata-${name}.json`), "utf8"));
const idIn = (c: Captured): string =>
  (/GET \/([a-z]{2}[0-9]+)\//.exec(c._provenance.route) as RegExpExecArray)[1];
export const idOf = (name: string): string => idIn(captured(name));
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

/** The worlds of `test/fixtures/quality-metadata/`. */
export const METADATA_WORLDS = [
  "eeg-full",
  "eeg-partial",
  "mirror",
  "small-cell",
  "unknown",
  "meg",
  "not-computable",
  "unreadable",
] as const;
export type MetadataWorld = (typeof METADATA_WORLDS)[number];

/** A fresh parsed copy of a captured document that carries quality records. */
export const metadataDocumentOf = (name: MetadataWorld): Loose =>
  JSON.parse(captured(name, METADATA_DIR).text);

/** The tab's input for a world of the metadata records, as the page builds it, with overrides. */
export function metadataInputOf(
  name: MetadataWorld,
  over: Partial<QualityInput> = {},
): QualityInput {
  const document = metadataDocumentOf(name);
  return {
    datasetId: idIn(captured(name, METADATA_DIR)),
    document,
    modalities: document.recording_modality ?? [],
    currentVersion: "v1.0.0",
    integrity: { dataComplete: 1, bytesPresent: 1000, fileSize: 1000 },
    mirror: name === "mirror",
    notPublic: false,
    ...over,
  };
}

/** The archive-wide tally captured from nemar-cli's real `GET /datasets/quality/metadata`. */
export const capturedArchive = (): Captured & { readonly cache_control: string | null } =>
  JSON.parse(fs.readFileSync(repoPath(`${METADATA_DIR}/archive.json`), "utf8"));
