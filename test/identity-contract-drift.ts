/**
 * Pure half of `identity-contract-drift.test.ts`, apart from the test for the reason
 * `mail-contract-drift.ts` is: the extractors are exercised on inline sources on every run,
 * whether or not a nemar-cli checkout sits beside this one.
 *
 * nemar-cli's `IDENTITY_CONFLICT_MESSAGES` is not a table of literals: two sentences are template
 * literals over `IDENTITY_SETTINGS_URL`, and both ORCID codes point at one `const`. So the reader
 * resolves exactly three value shapes, each from the same file: a double-quoted string, a
 * backtick template whose only substitutions are `${NAME}` of a string constant, and a bare
 * `NAME` of a string constant. Anything else (a call, a concatenation, a constant from another
 * file) is reported as unresolved, never guessed, so a change of shape fails loudly.
 */

/** Comments out, keeping `//` inside a URL (`https://...`). */
function stripComments(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/[^\n]*/g, "$1");
}

/** Undo the escapes a TypeScript string literal can carry here (`\"`, `\'`, `\\`, `` \` ``). */
function unescapeLiteral(body: string): string {
  return body.replace(/\\(.)/g, "$1");
}

const DOUBLE = String.raw`"((?:[^"\\]|\\.)*)"`;
const TEMPLATE = String.raw`\x60((?:[^\x60\\]|\\.)*)\x60`;

/**
 * Every `const NAME = "..."` (exported or not, with or without a type annotation) in a source, as
 * a map from name to value. Only plain double-quoted literals; anything else is not a constant
 * this reader can vouch for.
 */
export function extractStringConstants(source: string): Map<string, string> {
  const out = new Map<string, string>();
  const re = new RegExp(
    String.raw`(?:^|\n)\s*(?:export\s+)?const\s+(\w+)\s*(?::[^=]*)?=\s*${DOUBLE}\s*;`,
    "g",
  );
  for (const m of stripComments(source).matchAll(re)) out.set(m[1], unescapeLiteral(m[2]));
  return out;
}

/** A value read from a record entry: the resolved string, or why it could not be resolved. */
export type ResolvedValue = { readonly value: string } | { readonly unresolved: string };

/** Resolve one entry's value text against the file's string constants. */
export function resolveValue(text: string, constants: ReadonlyMap<string, string>): ResolvedValue {
  const trimmed = text.trim();
  const double = trimmed.match(new RegExp(`^${DOUBLE}$`));
  if (double) return { value: unescapeLiteral(double[1]) };
  const template = trimmed.match(new RegExp(`^${TEMPLATE}$`));
  if (template) {
    let missing: string | undefined;
    const value = template[1].replace(/\$\{([^}]*)\}/g, (whole, name: string) => {
      const key = name.trim();
      if (!/^\w+$/.test(key) || !constants.has(key)) {
        missing ??= whole;
        return whole;
      }
      return constants.get(key) as string;
    });
    return missing === undefined ? { value: unescapeLiteral(value) } : { unresolved: trimmed };
  }
  if (/^\w+$/.test(trimmed) && constants.has(trimmed)) {
    return { value: constants.get(trimmed) as string };
  }
  return { unresolved: trimmed };
}

/**
 * The entries of `export const NAME ... = { key: value, ... };` (a type annotation may span
 * lines), each value resolved by {@link resolveValue}. Undefined when the declaration is absent.
 * Every entry must end with a comma, which is how Biome formats these tables. The table ends at
 * the first line that closes it (`};`, or `});` for an `Object.freeze`).
 */
export function extractStringRecord(
  source: string,
  name: string,
): Map<string, ResolvedValue> | undefined {
  const code = stripComments(source);
  const head = code.match(
    new RegExp(String.raw`export\s+const\s+${name}\b[^=]*=\s*(?:Object\.freeze\()?\{`),
  );
  if (!head || head.index === undefined) return undefined;
  const start = head.index + head[0].length;
  const close = /\n\s*\}\)?\s*;/.exec(code.slice(start));
  if (!close) return undefined;
  const end = start + close.index;
  const constants = extractStringConstants(source);
  const entries = new Map<string, ResolvedValue>();
  const entry = new RegExp(String.raw`(\w+)\s*:\s*(${DOUBLE}|${TEMPLATE}|[A-Za-z_]\w*)\s*,`, "g");
  for (const m of code.slice(start, end).matchAll(entry)) {
    entries.set(m[1], resolveValue(m[2], constants));
  }
  return entries;
}

/** `export const NAME = z.enum([ "a", "b" ]);` -> the strings, in order; undefined when absent. */
export function extractZodEnum(source: string, name: string): string[] | undefined {
  const m = stripComments(source).match(
    new RegExp(String.raw`export\s+const\s+${name}\s*=\s*z\.enum\(\s*\[([^\]]*)\]\s*\)`),
  );
  if (!m) return undefined;
  return [...m[1].matchAll(/"([^"]*)"/g)].map((q) => q[1]);
}

/** One difference between this repo's table and the contract's, for a readable failure. */
export function compareMessages(
  ours: Readonly<Record<string, string>>,
  contract: ReadonlyMap<string, ResolvedValue>,
): string[] {
  const out: string[] = [];
  for (const [code, mine] of Object.entries(ours)) {
    const theirs = contract.get(code);
    if (theirs === undefined) out.push(`${code}: not in the contract`);
    else if ("unresolved" in theirs)
      out.push(`${code}: the contract's value is not readable (${theirs.unresolved})`);
    else if (theirs.value !== mine)
      out.push(`${code}\n    website:   ${mine}\n    nemar-cli: ${theirs.value}`);
  }
  return out;
}
