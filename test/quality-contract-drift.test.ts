/**
 * Drift check for the quality contract this site copies from nemar-cli (nemar-cli ADR 0146; website
 * ADR 0035 decision 2's rule; website#625).
 *
 * nemar-cli authors the quality inventory and its copy in `shared/contract/quality/` and lists each
 * file with its size and SHA-256 in that folder's `SHA256SUMS.json`. This site copies
 * `inventory.json` and `copy.json` from there, by digest, into `src/lib/quality/vocabulary/`, with
 * `scripts/copy-quality-views-vocabulary.mjs`, which also writes `pin.json`. Three things are held:
 *
 * 1. Every copy is the file its pin names: its size and SHA-256, and no unpinned file beside it.
 *    This needs no nemar-cli and always runs, so a hand edit of the inventory fails here.
 * 2. The pin is nemar-cli's: the same digest for every copied file, and every file nemar-cli lists
 *    is either copied or deliberately not copied (`inventory.schema.json`); a file the copy rule
 *    does not place fails. The pin's `copied_from_commit` is informational and never compared, so
 *    an unrelated nemar-cli commit does not turn this red.
 * 3. CI checks nemar-cli out to make (2) strict.
 *
 * (2) follows `quality-views-vocabulary-drift.test.ts`: when `NEMAR_CLI_QUALITY_CONTRACT` names
 * nemar-cli's `quality/SHA256SUMS.json` a missing file FAILS; without it a sibling checkout is
 * searched and an absent one is a visible skip.
 *
 * EXPECTED RED in CI on every website epic PR until the nemar-cli quality-axes epic (#2524) reaches
 * `dev`: nemar-cli `dev` merges first, website `staging` second. Locally it is green with
 * `NEMAR_CLI_QUALITY_CONTRACT=<checkout of the nemar-cli epic>/shared/contract/quality/SHA256SUMS.json`.
 *
 * To follow nemar-cli: `NEMAR_CLI_DIR=<nemar-cli checkout> bun scripts/copy-quality-views-vocabulary.mjs`,
 * then commit the copies and both pins.
 */

import { describe, expect, it } from "vitest";
import pin from "../src/lib/quality/vocabulary/pin.json";
import { nodeFs, nodeProcess, repoPath, sha256Hex } from "./node";

interface PinnedFile {
  readonly path: string;
  readonly copy: string;
  readonly size: number;
  readonly sha256: string;
}

interface QualityPin {
  readonly format: string;
  readonly copied_from_commit: string | null;
  readonly files: readonly PinnedFile[];
}

/** nemar-cli's `quality/SHA256SUMS.json`, as far as this test reads it. */
interface ContractSums {
  readonly files: readonly {
    readonly path: string;
    readonly size: number;
    readonly sha256: string;
  }[];
}

const QUALITY_DIR = "src/lib/quality/vocabulary";
/** The same rule as the copy script's `QUALITY_COPIED` and `QUALITY_NOT_COPIED`. */
const COPIED: Readonly<Record<string, string>> = {
  "inventory.json": `${QUALITY_DIR}/inventory.json`,
  "copy.json": `${QUALITY_DIR}/copy.json`,
};
const NOT_COPIED: ReadonlySet<string> = new Set(["inventory.schema.json"]);

const copyPathFor = (path: string): string | null =>
  Object.hasOwn(COPIED, path) ? COPIED[path] : null;

/** Every way the site's pin differs from nemar-cli's list; empty when they agree. */
function describePinDrift(ours: QualityPin, theirs: ContractSums): string[] {
  const problems: string[] = [];
  const listed = new Map(theirs.files.map((file) => [file.path, file]));
  const pinned = new Set(ours.files.map((file) => file.path));
  for (const file of ours.files) {
    const upstream = listed.get(file.path);
    if (!upstream) {
      problems.push(`${file.path}: pinned here, not listed by nemar-cli`);
    } else if (upstream.sha256 !== file.sha256 || upstream.size !== file.size) {
      problems.push(
        `${file.path}: website ${file.size} bytes ${file.sha256}, nemar-cli ${upstream.size} bytes ${upstream.sha256}`,
      );
    }
  }
  for (const file of theirs.files) {
    if (copyPathFor(file.path) !== null) {
      if (!pinned.has(file.path))
        problems.push(`${file.path}: listed by nemar-cli, not copied here`);
    } else if (!NOT_COPIED.has(file.path)) {
      problems.push(`${file.path}: listed by nemar-cli, and the copy rule does not place it`);
    }
  }
  return problems;
}

describe("describePinDrift", () => {
  const sha = (c: string) => c.repeat(64);
  const theirs: ContractSums = {
    files: [
      { path: "copy.json", size: 10, sha256: sha("a") },
      { path: "inventory.json", size: 20, sha256: sha("b") },
      { path: "inventory.schema.json", size: 30, sha256: sha("c") },
    ],
  };
  const ours: QualityPin = {
    format: "nemar.website-vendored-quality.v1",
    copied_from_commit: "0123abcd",
    files: [
      { path: "copy.json", copy: COPIED["copy.json"], size: 10, sha256: sha("a") },
      { path: "inventory.json", copy: COPIED["inventory.json"], size: 20, sha256: sha("b") },
    ],
  };

  it("says nothing when the pin agrees, and leaves the schema uncopied", () => {
    expect(describePinDrift(ours, theirs)).toEqual([]);
  });

  it("never compares the informational commit", () => {
    expect(describePinDrift({ ...ours, copied_from_commit: "ffffffff" }, theirs)).toEqual([]);
    expect(describePinDrift({ ...ours, copied_from_commit: null }, theirs)).toEqual([]);
  });

  it("names a file nemar-cli lists that is not copied here", () => {
    const pinnedOne = { ...ours, files: ours.files.filter((f) => f.path !== "copy.json") };
    expect(describePinDrift(pinnedOne, theirs)).toEqual([
      "copy.json: listed by nemar-cli, not copied here",
    ]);
  });

  it("names a copied file nemar-cli no longer lists", () => {
    const dropped = { files: theirs.files.filter((f) => f.path !== "inventory.json") };
    expect(describePinDrift(ours, dropped)).toEqual([
      "inventory.json: pinned here, not listed by nemar-cli",
    ]);
  });

  it("names a changed file by its digest or its size", () => {
    const changed = {
      files: theirs.files.map((f) =>
        f.path === "inventory.json" ? { ...f, sha256: sha("d") } : f,
      ),
    };
    expect(describePinDrift(ours, changed)).toEqual([
      `inventory.json: website 20 bytes ${sha("b")}, nemar-cli 20 bytes ${sha("d")}`,
    ]);
    const resized = {
      files: theirs.files.map((f) => (f.path === "copy.json" ? { ...f, size: 11 } : f)),
    };
    expect(describePinDrift(ours, resized)).toHaveLength(1);
  });

  it("names a file the copy rule cannot place, never skipping it", () => {
    const added = {
      files: [...theirs.files, { path: "thresholds.json", size: 5, sha256: sha("e") }],
    };
    expect(describePinDrift(ours, added)).toEqual([
      "thresholds.json: listed by nemar-cli, and the copy rule does not place it",
    ]);
  });
});

const fs = await nodeFs();
const proc = await nodeProcess();

describe("the copies are the files the pin names", () => {
  it("pins the inventory and the copy, each where the copy rule puts it", () => {
    expect(pin.format).toBe("nemar.website-vendored-quality.v1");
    const paths = pin.files.map((file) => file.path).sort();
    expect(paths).toEqual(["copy.json", "inventory.json"]);
    for (const file of pin.files) expect(file.copy, file.path).toBe(copyPathFor(file.path));
  });

  it("matches every copy's size and SHA-256", async () => {
    for (const file of pin.files) {
      const bytes = fs.readFileSync(repoPath(file.copy));
      expect(bytes.length, file.copy).toBe(file.size);
      expect(await sha256Hex(bytes), file.copy).toBe(file.sha256);
    }
  });

  it("keeps no unpinned file beside the copies", () => {
    const pinned = new Set([...pin.files.map((file) => file.copy), `${QUALITY_DIR}/pin.json`]);
    const present = fs.readdirSync(repoPath(QUALITY_DIR)).map((name) => `${QUALITY_DIR}/${name}`);
    expect(present.filter((path) => !pinned.has(path))).toEqual([]);
  });
});

/** Where a nemar-cli checkout is expected, relative to `test/`, when the variable is unset. */
const SUMS_CANDIDATES = ["../../nemar-cli/shared/contract/quality/SHA256SUMS.json"];

const fromEnv = proc.env.NEMAR_CLI_QUALITY_CONTRACT;
const STRICT_PATH = fromEnv
  ? fromEnv.startsWith("/")
    ? fromEnv
    : `${proc.cwd()}/${fromEnv}`
  : undefined;
const FOUND = STRICT_PATH
  ? undefined
  : SUMS_CANDIDATES.map((relative) =>
      decodeURIComponent(new URL(relative, import.meta.url).pathname),
    ).find((path) => fs.existsSync(path));
const SUMS_PATH = STRICT_PATH ?? FOUND;
const SHOULD_SKIP = !STRICT_PATH && !FOUND;

if (SHOULD_SKIP) {
  console.info(
    `[quality contract drift] skipped: no nemar-cli quality contract at ${SUMS_CANDIDATES.join(", ")} (relative to test/), and NEMAR_CLI_QUALITY_CONTRACT is unset.`,
  );
}

describe.skipIf(SHOULD_SKIP)("the pin against nemar-cli's quality contract", () => {
  function theirs(): ContractSums {
    const path = SUMS_PATH as string;
    if (!fs.existsSync(path)) {
      throw new Error(
        `[quality contract drift] NEMAR_CLI_QUALITY_CONTRACT=${fromEnv} resolved to ${path}, which does not exist. This test enforces the pin when the variable is set; it does not skip on a missing file. Check the sparse-checkout step in .github/workflows/ci.yml; the file reaches nemar-cli dev with epic #2524.`,
      );
    }
    return JSON.parse(fs.readFileSync(path, "utf8")) as ContractSums;
  }

  it("names the same digest for every copied file", () => {
    expect(
      describePinDrift(pin, theirs()),
      [
        `src/lib/quality/vocabulary/pin.json drifted from ${SUMS_PATH}.`,
        "nemar-cli is the source of truth: run",
        "`NEMAR_CLI_DIR=<nemar-cli checkout> bun scripts/copy-quality-views-vocabulary.mjs` and commit the result.",
        "If this is a sibling checkout, make sure it is up to date with origin/dev first.",
      ].join(" "),
    ).toEqual([]);
  });

  it("hashes every pinned file nemar-cli has beside its list to the pinned digest", async () => {
    theirs();
    const dir = (SUMS_PATH as string).replace(/\/[^/]*$/, "");
    for (const file of pin.files) {
      const path = `${dir}/${file.path}`;
      expect(fs.existsSync(path), `${path}: listed by nemar-cli, missing beside its list`).toBe(
        true,
      );
      expect(await sha256Hex(fs.readFileSync(path)), path).toBe(file.sha256);
    }
  });
});

describe("the CI job that enforces it", () => {
  it("checks nemar-cli's quality contract out and makes the test strict about it", () => {
    const ci = fs.readFileSync(repoPath(".github/workflows/ci.yml"), "utf8");
    expect(ci).toContain("/shared/contract/quality/");
    expect(ci).toContain(
      "NEMAR_CLI_QUALITY_CONTRACT: nemar-cli-contract/shared/contract/quality/SHA256SUMS.json",
    );
  });
});
