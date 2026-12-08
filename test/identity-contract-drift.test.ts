/**
 * Drift check between the website's identity and claim refusals and nemar-cli's contract:
 *
 * - `src/lib/identity-errors.ts` against `IDENTITY_CONFLICT_MESSAGES` in
 *   `shared/contract/identity.ts`: every code the website renders carries nemar-cli's sentence,
 *   string for string. Before this test the two had drifted on all five codes.
 * - `src/lib/orcid-claim.ts` against `shared/contract/account-claim.ts`: `CLAIM_REFUSAL_CODES` is
 *   `accountClaimErrorCodeSchema`'s list, in order, and `CLAIM_REFUSAL_COPY` is
 *   `ACCOUNT_CLAIM_COPY_KEYS`, so a refusal code added to the API cannot fall through to the
 *   claim page's neutral sentence unnoticed.
 *
 * The contract files are read as TEXT (they import zod); `./identity-contract-drift.ts` holds the
 * readers, proved below on inline sources and on this repo's own `identity-errors.ts`.
 *
 * The strict/soft split of `account-copy-drift.test.ts`: with `NEMAR_CLI_IDENTITY_CONTRACT` or
 * `NEMAR_CLI_ACCOUNT_CLAIM_CONTRACT` set (CI's sparse checkout of nemar-cli `dev`, or a developer
 * pointing at a worktree) the named file IS the contract and its absence fails; unset, a sibling
 * nemar-cli checkout is looked for, and a missing one is a visible skip.
 */

import { describe, expect, it } from "vitest";
import { IDENTITY_CONFLICT_MESSAGES } from "../src/lib/identity-errors";
import { CLAIM_REFUSAL_CODES, CLAIM_REFUSAL_COPY } from "../src/lib/orcid-claim";
import {
  type ResolvedValue,
  compareMessages,
  extractStringRecord,
  extractZodEnum,
  resolveValue,
} from "./identity-contract-drift";

/** `node:fs` reached without a static import (no `@types/node` here); see account-copy-drift. */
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

function pathFromUrl(url: URL): string {
  return decodeURIComponent(url.pathname);
}

function resolveFromCwd(maybeRelative: string, cwd: string): string {
  return maybeRelative.startsWith("/") ? maybeRelative : `${cwd}/${maybeRelative}`;
}

const fs = await nodeFs();
const proc = await nodeProcess();

interface Contract {
  readonly envVar: string;
  readonly strictPath: string | undefined;
  readonly path: string | undefined;
  readonly exists: boolean;
  readonly skip: boolean;
}

/** Where one contract file is, in strict mode (env var) or soft mode (a sibling checkout). */
function locate(envVar: string, file: string): Contract {
  const declared = proc.env[envVar];
  const strictPath = declared ? resolveFromCwd(declared, proc.cwd()) : undefined;
  const candidate = strictPath
    ? undefined
    : [`../../nemar-cli/shared/contract/${file}`]
        .map((rel) => pathFromUrl(new URL(rel, import.meta.url)))
        .find((path) => fs.existsSync(path));
  const path = strictPath ?? candidate;
  const exists = path !== undefined && fs.existsSync(path);
  const skip = !strictPath && !exists;
  if (skip) {
    console.info(
      `[identity drift] skipped ${file}: no sibling nemar-cli checkout, and ${envVar} is unset.`,
    );
  }
  return { envVar, strictPath, path, exists, skip };
}

/** The contract's text, or a failure naming the variable when strict mode points at nothing. */
function read(contract: Contract): string {
  if (!contract.exists) {
    throw new Error(
      `[identity drift] ${contract.envVar} resolves to ${contract.strictPath}, which does not exist. This test enforces the contract when the variable is set; check the sparse checkout in .github/workflows/ci.yml.`,
    );
  }
  return fs.readFileSync(contract.path as string, "utf8");
}

const IDENTITY = locate("NEMAR_CLI_IDENTITY_CONTRACT", "identity.ts");
const CLAIM = locate("NEMAR_CLI_ACCOUNT_CLAIM_CONTRACT", "account-claim.ts");

/**
 * Codes nemar-cli declares that the website deliberately does not render:
 * `identity_conflict_remains` answers an admin clearing a flag, which no website page does.
 */
const ADMIN_ONLY_IDENTITY_CODES = ["identity_conflict_remains"];

function values(record: ReadonlyMap<string, ResolvedValue>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, value] of record) out[key] = "value" in value ? value.value : "<UNRESOLVED>";
  return out;
}

describe("the readers", () => {
  const SOURCE = [
    '/* const NOT_THIS = "prose"; */',
    'export const URL_ONE = "https://nemar.org/settings";',
    "const HELD =",
    '  "Held \\"quoted\\" text.";',
    "export const TABLE: Record<Code, string> = {",
    '  // a_comment: "not an entry",',
    '  plain: "A plain sentence.",',
    "  alias: HELD,",
    "  templated: `See Settings (${URL_ONE}).`,",
    "  multi:",
    '    "On the next line.",',
    "  computed: `Bad ${OTHER}.`,",
    '  call: build("x"),',
    "};",
    'export const codeSchema = z.enum(["a", "b", "c"]);',
  ].join("\n");

  it("resolves literals, constants and templates over constants", () => {
    const table = extractStringRecord(SOURCE, "TABLE");
    expect(table && values(table)).toEqual({
      plain: "A plain sentence.",
      alias: 'Held "quoted" text.',
      templated: "See Settings (https://nemar.org/settings).",
      multi: "On the next line.",
      computed: "<UNRESOLVED>",
    });
  });

  it("never guesses a value it cannot read", () => {
    expect(resolveValue("`Bad ${OTHER}.`", new Map())).toEqual({ unresolved: "`Bad ${OTHER}.`" });
    expect(resolveValue("build()", new Map())).toEqual({ unresolved: "build()" });
    expect(extractStringRecord(SOURCE, "ABSENT")).toBeUndefined();
  });

  it("reads a z.enum list in order", () => {
    expect(extractZodEnum(SOURCE, "codeSchema")).toEqual(["a", "b", "c"]);
    expect(extractZodEnum(SOURCE, "absentSchema")).toBeUndefined();
  });

  it("reads this repo's own identity table back exactly", () => {
    // The reader is pointed at a file nobody in this repo can see, so it is proved first on one of
    // the same shape that everyone can: ours (an Object.freeze table over two constants).
    const self = pathFromUrl(new URL("../src/lib/identity-errors.ts", import.meta.url));
    const table = extractStringRecord(fs.readFileSync(self, "utf8"), "IDENTITY_CONFLICT_MESSAGES");
    expect(table && values(table)).toEqual({ ...IDENTITY_CONFLICT_MESSAGES });
  });

  it("reports a changed sentence and a missing code", () => {
    const contract = new Map<string, ResolvedValue>([["a", { value: "One." }]]);
    expect(compareMessages({ a: "One." }, contract)).toEqual([]);
    expect(compareMessages({ a: "Two." }, contract)).toHaveLength(1);
    expect(compareMessages({ b: "One." }, contract)).toEqual(["b: not in the contract"]);
  });
});

describe.skipIf(IDENTITY.skip)("identity-errors.ts vs nemar-cli IDENTITY_CONFLICT_MESSAGES", () => {
  it("carries nemar-cli's sentence for every code it renders, string for string", () => {
    const contract = extractStringRecord(read(IDENTITY), "IDENTITY_CONFLICT_MESSAGES");
    expect(contract, "IDENTITY_CONFLICT_MESSAGES not found as a table").toBeDefined();
    expect(
      compareMessages(IDENTITY_CONFLICT_MESSAGES, contract as Map<string, ResolvedValue>),
    ).toEqual([]);
  });

  it("leaves out only the admin-only codes", () => {
    const contract = extractStringRecord(read(IDENTITY), "IDENTITY_CONFLICT_MESSAGES");
    const unrendered = [...(contract?.keys() ?? [])].filter(
      (code) => !Object.hasOwn(IDENTITY_CONFLICT_MESSAGES, code),
    );
    expect(unrendered).toEqual(ADMIN_ONLY_IDENTITY_CODES);
  });
});

describe.skipIf(CLAIM.skip)("orcid-claim.ts vs nemar-cli shared/contract/account-claim.ts", () => {
  it("knows every refusal code of the two claim routes, in the contract's order", () => {
    expect(extractZodEnum(read(CLAIM), "accountClaimErrorCodeSchema")).toEqual([
      ...CLAIM_REFUSAL_CODES,
    ]);
  });

  it("gives each refusal the claim sentence the contract names", () => {
    const keys = extractStringRecord(read(CLAIM), "ACCOUNT_CLAIM_COPY_KEYS");
    expect(keys && values(keys)).toEqual({ ...CLAIM_REFUSAL_COPY });
  });
});
