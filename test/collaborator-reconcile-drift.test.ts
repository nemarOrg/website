/**
 * Drift check for the one number the collaborators page copies from nemar-cli's backend:
 * `LISTING_REFRESH_DEADLINE_MS` in `backend/src/services/collaborator-reconcile.ts`, the time the
 * API may spend refreshing a listing's GitHub states before it serves the stored ones with the
 * stale note. `src/lib/collaborators-api.ts` writes it out as `BACKEND_LISTING_REFRESH_DEADLINE_MS`
 * and sets the list read's deadline to twice it; if the backend raised its deadline and this copy
 * stayed, a slow GitHub would turn the stale note back into a load error.
 *
 * The strict/soft split of `account-copy-drift.test.ts`: with `NEMAR_CLI_COLLABORATOR_RECONCILE`
 * set (CI's sparse checkout of nemar-cli `dev`, or a developer pointing at a worktree) the named
 * file IS the contract and its absence fails; unset, a sibling nemar-cli checkout is looked for,
 * and a missing one is a visible skip. The file is read as text: it imports the backend's world.
 */

import { describe, expect, it } from "vitest";
import { BACKEND_LISTING_REFRESH_DEADLINE_MS } from "../src/lib/collaborators-api";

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

/**
 * `export const NAME = 5_000;` (an optional type annotation, numeric separators allowed) -> the
 * number; undefined when absent or not an integer literal. Comments are dropped first, so a value
 * quoted in prose is never read.
 */
function extractIntegerConstant(source: string, name: string): number | undefined {
  const code = source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/[^\n]*/g, "$1");
  const m = code.match(
    new RegExp(String.raw`export\s+const\s+${name}\s*(?::[^=]+)?=\s*(\d(?:_?\d)*)\s*;`),
  );
  return m ? Number(m[1].replaceAll("_", "")) : undefined;
}

const fs = await nodeFs();
const proc = await nodeProcess();

const ENV_VAR = "NEMAR_CLI_COLLABORATOR_RECONCILE";
const declared = proc.env[ENV_VAR];
const STRICT_PATH = declared
  ? declared.startsWith("/")
    ? declared
    : `${proc.cwd()}/${declared}`
  : undefined;
const CANDIDATE = STRICT_PATH
  ? undefined
  : ["../../nemar-cli/backend/src/services/collaborator-reconcile.ts"]
      .map((rel) => decodeURIComponent(new URL(rel, import.meta.url).pathname))
      .find((path) => fs.existsSync(path));
const PATH = STRICT_PATH ?? CANDIDATE;
const EXISTS = PATH !== undefined && fs.existsSync(PATH);
const SHOULD_SKIP = !STRICT_PATH && !EXISTS;

if (SHOULD_SKIP) {
  console.info(
    `[collaborator-reconcile drift] skipped: no sibling nemar-cli checkout, and ${ENV_VAR} is unset.`,
  );
}

describe("extractIntegerConstant", () => {
  const SOURCE = [
    "/** Not this: export const LISTING_REFRESH_DEADLINE_MS = 1; */",
    "// export const LISTING_REFRESH_DEADLINE_MS = 2;",
    "export const LISTING_REFRESH_AFTER_MINUTES = 10;",
    "export const LISTING_REFRESH_DEADLINE_MS = 5_000;",
    "export const TYPED: number = 12_500;",
    "export const COMPUTED = 5 * 1000;",
  ].join("\n");

  it("reads an integer literal, numeric separators and an annotation allowed", () => {
    expect(extractIntegerConstant(SOURCE, "LISTING_REFRESH_DEADLINE_MS")).toBe(5000);
    expect(extractIntegerConstant(SOURCE, "TYPED")).toBe(12500);
  });

  it("reads nothing from a comment, an expression or an absent name", () => {
    expect(extractIntegerConstant(SOURCE, "COMPUTED")).toBeUndefined();
    expect(extractIntegerConstant(SOURCE, "ABSENT")).toBeUndefined();
  });
});

describe.skipIf(SHOULD_SKIP)("the listing refresh deadline vs nemar-cli", () => {
  it("is the backend's LISTING_REFRESH_DEADLINE_MS", () => {
    if (!EXISTS) {
      throw new Error(
        `[collaborator-reconcile drift] ${ENV_VAR}=${declared} resolves to ${STRICT_PATH}, which does not exist. This test enforces the contract when the variable is set; check the sparse checkout in .github/workflows/ci.yml.`,
      );
    }
    const source = fs.readFileSync(PATH as string, "utf8");
    expect(extractIntegerConstant(source, "LISTING_REFRESH_DEADLINE_MS")).toBe(
      BACKEND_LISTING_REFRESH_DEADLINE_MS,
    );
  });
});
