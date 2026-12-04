/**
 * Drift check between the hand copy in `src/lib/openneuro-mirror-api.ts` and nemar-cli's
 * `shared/contract/publish-metrics.ts` (epic nemarOrg/nemar-cli#2713): the closed list of held
 * causes, and every declaration the website copies (`Deciles`, `PublishBuckets`,
 * `OpenNeuroMirrorStats`, `HeldImport`, `HeldImportsResponse`), compared as code with comments and
 * whitespace removed.
 *
 * Shaped like `compute-admin-contract-drift.test.ts`: when `NEMAR_CLI_PUBLISH_METRICS_CONTRACT`
 * names the contract file the run is strict and a missing file FAILS; without it a nemar-cli
 * checkout beside this one is searched (the epic worktree first, then the primary checkout) and an
 * absent file is a visible skip. CI sets the variable (.github/workflows/ci.yml), so the run there
 * is strict: red until nemarOrg/nemar-cli epic #2713 reaches dev; nemar-cli dev merges first,
 * website staging second.
 */

import { describe, expect, it } from "vitest";
import { HELD_CAUSES } from "../src/lib/openneuro-mirror-api";
import ourSource from "../src/lib/openneuro-mirror-api.ts?raw";
import { compareLists, extractStringArray } from "./mail-contract-drift";

const COPIED = [
  ["type", "Deciles"],
  ["interface", "PublishBuckets"],
  ["interface", "OpenNeuroMirrorStats"],
  ["interface", "HeldImport"],
  ["interface", "HeldImportsResponse"],
] as const;

function stripComments(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/[^\n]*/g, "$1");
}

/**
 * `export interface NAME { ... }` or `export type NAME = ...;` as code: comments gone, whitespace
 * around punctuation removed and other runs collapsed, trailing commas before a closing bracket
 * dropped. Undefined when not declared.
 */
function extractDeclaration(
  source: string,
  kind: "type" | "interface",
  name: string,
): string | undefined {
  const code = stripComments(source);
  const head = new RegExp(`export\\s+${kind}\\s+${name}\\b`).exec(code);
  if (!head) return undefined;
  let end: number;
  if (kind === "interface") {
    const open = code.indexOf("{", head.index);
    let depth = 0;
    end = open;
    for (; end < code.length; end++) {
      if (code[end] === "{") depth++;
      else if (code[end] === "}" && --depth === 0) break;
    }
    end++;
  } else {
    end = code.indexOf(";", head.index) + 1;
  }
  return code
    .slice(head.index, end)
    .replace(/,\s*([\]}])/g, "$1")
    .replace(/\s*([[\]{}();,:|=])\s*/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

describe("the extractor reads inline sources", () => {
  it("lifts a nested interface and a type, ignoring comments, whitespace and trailing commas", () => {
    const a = `
      /** doc */
      export interface X {
        a: number; // trailing
        b: { c: string | null };
      }
      export type T = [number, number,];`;
    const b =
      "export interface X { a: number; b: { c: string | null }; }\nexport type T = [number, number];";
    expect(extractDeclaration(a, "interface", "X")).toBe(extractDeclaration(b, "interface", "X"));
    expect(extractDeclaration(a, "type", "T")).toBe(extractDeclaration(b, "type", "T"));
    expect(extractDeclaration(a, "interface", "X")).toContain("b:{c:string|null};");
  });

  it("tells a changed field apart, and reports a missing declaration as absent", () => {
    const a = "export interface X { a: number; }";
    const b = "export interface X { a: number | null; }";
    expect(extractDeclaration(a, "interface", "X")).not.toBe(
      extractDeclaration(b, "interface", "X"),
    );
    expect(extractDeclaration(a, "interface", "Y")).toBeUndefined();
    expect(extractDeclaration(a, "type", "X")).toBeUndefined();
  });

  it("finds every copied declaration in this repository's copy", () => {
    for (const [kind, name] of COPIED) {
      expect(extractDeclaration(ourSource, kind, name), name).toBeDefined();
    }
  });
});

async function nodeFs(): Promise<{
  existsSync(path: string): boolean;
  readFileSync(path: string, encoding: string): string;
}> {
  const specifier = "node:fs";
  return await import(/* @vite-ignore */ specifier);
}

async function nodeProcess(): Promise<{ cwd(): string; env: Record<string, string | undefined> }> {
  const specifier = "node:process";
  return await import(/* @vite-ignore */ specifier);
}

const fs = await nodeFs();
const proc = await nodeProcess();

const ENV_PATH = proc.env.NEMAR_CLI_PUBLISH_METRICS_CONTRACT;
const STRICT_PATH = ENV_PATH
  ? ENV_PATH.startsWith("/")
    ? ENV_PATH
    : `${proc.cwd()}/${ENV_PATH}`
  : undefined;
const CANDIDATES = [
  // This checkout as a worktree under website-worktrees/, then as the primary checkout.
  "../../../nemar-cli-worktrees/epic-openneuro-24h/shared/contract/publish-metrics.ts",
  "../../nemar-cli-worktrees/epic-openneuro-24h/shared/contract/publish-metrics.ts",
  "../../../nemar-cli/shared/contract/publish-metrics.ts",
  "../../nemar-cli/shared/contract/publish-metrics.ts",
];
const CONTRACT_PATH =
  STRICT_PATH ??
  CANDIDATES.map((rel) => decodeURIComponent(new URL(rel, import.meta.url).pathname)).find((p) =>
    fs.existsSync(p),
  );
const SHOULD_SKIP = !STRICT_PATH && CONTRACT_PATH === undefined;

if (SHOULD_SKIP) {
  console.info(
    `[publish-metrics drift] skipped: no nemar-cli contract found at any of ${CANDIDATES.join(", ")} (relative to test/), and NEMAR_CLI_PUBLISH_METRICS_CONTRACT is unset.`,
  );
}

describe.skipIf(SHOULD_SKIP)("against nemar-cli's publish-metrics contract", () => {
  const read = (): string => {
    const path = CONTRACT_PATH as string;
    if (!fs.existsSync(path))
      throw new Error(
        `[publish-metrics drift] NEMAR_CLI_PUBLISH_METRICS_CONTRACT names ${path}, which does not exist. The run is strict when the variable is set; check the sparse-checkout step in .github/workflows/ci.yml (the file reaches nemar-cli dev with epic #2713).`,
      );
    return fs.readFileSync(path, "utf8");
  };

  it("declares the same held causes, in the same order", () => {
    expect(
      compareLists("HELD_CAUSES", HELD_CAUSES, extractStringArray(read(), "HELD_CAUSES")),
    ).toBeNull();
  });

  it.each(COPIED)("declares %s %s as this copy does", (kind, name) => {
    const theirs = extractDeclaration(read(), kind, name);
    expect(theirs, `${name} is not declared in ${CONTRACT_PATH}`).toBeDefined();
    expect(extractDeclaration(ourSource, kind, name)).toBe(theirs);
  });
});

describe("the CI job that enforces it", () => {
  it("checks the contract out of nemar-cli and makes this test strict about it", () => {
    const ci = fs.readFileSync(
      decodeURIComponent(new URL("../.github/workflows/ci.yml", import.meta.url).pathname),
      "utf8",
    );
    expect(ci).toContain("            /shared/contract/publish-metrics.ts\n");
    expect(ci).toContain(
      "NEMAR_CLI_PUBLISH_METRICS_CONTRACT: nemar-cli-contract/shared/contract/publish-metrics.ts",
    );
  });
});
