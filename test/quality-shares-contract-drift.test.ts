/**
 * Drift check between `src/lib/quality/shares-contract.ts` and nemar-cli's
 * `shared/contract/quality-archive.ts` (nemar-cli ADR 0146, epic nemarOrg/nemar-cli#2524 phase 1a.3;
 * website#626): the route's path, its format word, its buckets in order, and the legacy profile's
 * id. The contract imports zod, which this repository does not declare, so it is read as text with
 * the extractors the other text drift tests share.
 *
 * Strict like the other drift tests: when `NEMAR_CLI_QUALITY_SHARES` names the file a missing one
 * FAILS; without it a sibling checkout is searched and an absent one is a visible skip.
 *
 * EXPECTED RED in CI on the phase PR into the website epic branch until nemar-cli `dev` carries the
 * route (nemar-cli epic #2524). The dependency is one-directional: nemar-cli `dev` merges first.
 */

import { describe, expect, it } from "vitest";
import * as ours from "../src/lib/quality/shares-contract";
import { extractStringArray } from "./mail-contract-drift";
import { nodeFs, nodeProcess } from "./node";

const fs = await nodeFs();
const proc = await nodeProcess();

const ENV_PATH = proc.env.NEMAR_CLI_QUALITY_SHARES;
const STRICT = ENV_PATH
  ? ENV_PATH.startsWith("/")
    ? ENV_PATH
    : `${proc.cwd()}/${ENV_PATH}`
  : null;
const CANDIDATE = decodeURIComponent(
  new URL("../../nemar-cli/shared/contract/quality-archive.ts", import.meta.url).pathname,
);
const PATH = STRICT ?? CANDIDATE;
const PRESENT = fs.existsSync(PATH);
const SKIP = !STRICT && !PRESENT;
if (SKIP) {
  console.info(
    `[quality-shares drift] skipped: no nemar-cli quality-archive.ts at ${CANDIDATE}, and NEMAR_CLI_QUALITY_SHARES is unset.`,
  );
}

/** `export const NAME = "value";` -> the value. */
function extractString(source: string, name: string): string | undefined {
  return source.match(new RegExp(`export\\s+const\\s+${name}\\s*=\\s*"([^"]*)"\\s*;`))?.[1];
}

describe("the extractor", () => {
  it("reads a string constant, and nothing from a computed one", () => {
    expect(extractString('export const A = "x/y";', "A")).toBe("x/y");
    expect(extractString("export const A = B + C;", "A")).toBeUndefined();
  });
});

describe.skipIf(SKIP)("the archive tally's contract in nemar-cli", () => {
  it("is present where it was named", () => {
    expect(PRESENT, `no nemar-cli quality-archive.ts at ${PATH}`).toBe(true);
  });
  const source = PRESENT ? fs.readFileSync(PATH, "utf8") : "";

  it("has the route's path and format word", () => {
    expect(extractString(source, "METADATA_ARCHIVE_PATH")).toBe(ours.METADATA_ARCHIVE_PATH);
    expect(extractString(source, "METADATA_ARCHIVE_FORMAT")).toBe(ours.METADATA_ARCHIVE_FORMAT);
  });

  it("has the buckets, in order", () => {
    expect(extractStringArray(source, "METADATA_ARCHIVE_BUCKETS")).toEqual([
      ...ours.METADATA_ARCHIVE_BUCKETS,
    ]);
  });

  it("names the legacy profile and the members the page reads", () => {
    expect(source).toContain(`"${ours.LEGACY_PROFILE_ID}":`);
    for (const member of [
      "datasets_public",
      "datasets_counted",
      "checker_versions",
      "item_set_versions",
      "items",
      "profiles",
      "true_counts",
      "null_counts",
    ]) {
      expect(source, member).toMatch(new RegExp(`\\b${member}:`));
    }
  });
});
