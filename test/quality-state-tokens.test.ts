/**
 * The quality state and ICLabel tokens (website#625; `.rules/design-language.md` "Quality states and
 * ICLabel classes"): each defined in the light block, the `prefers-color-scheme: dark` block guarded
 * by `:root:not([data-theme="light"])`, and `:root[data-theme="dark"]`; each ICLabel class and the
 * failed glyph at least 3:1 against `--color-bg` in its theme (WCAG 1.4.11); the seven classes
 * pairwise distinct. The pattern of compute-chart-tokens.test.ts.
 */
import { describe, expect, it } from "vitest";
import { nodeFs, repoPath } from "./node";

const fs = await nodeFs();
const TOKENS = fs.readFileSync(repoPath("src/styles/tokens.css"), "utf8");

const STATE = ["--q-placeholder", "--q-placeholder-track", "--q-hatch", "--q-danger"] as const;
const ICLABEL = [
  "--iclabel-brain",
  "--iclabel-muscle",
  "--iclabel-eye",
  "--iclabel-heart",
  "--iclabel-line-noise",
  "--iclabel-channel-noise",
  "--iclabel-other",
] as const;

function block(startMarker: string): string {
  const start = TOKENS.indexOf(startMarker);
  expect(start, startMarker).toBeGreaterThan(-1);
  let depth = 0;
  for (let i = TOKENS.indexOf("{", start); i < TOKENS.length; i++) {
    if (TOKENS[i] === "{") depth++;
    if (TOKENS[i] === "}") {
      depth--;
      if (depth === 0) return TOKENS.slice(start, i);
    }
  }
  throw new Error("unbalanced braces");
}

const THEMES = {
  light: block("\n:root {"),
  "dark (auto)": block("@media (prefers-color-scheme: dark)"),
  "dark (attribute)": block(':root[data-theme="dark"]'),
};

function value(scope: string, name: string): string {
  const m = new RegExp(`${name}:\\s*(#[0-9a-fA-F]{6})`).exec(scope);
  expect(m, name).not.toBeNull();
  return (m as RegExpExecArray)[1].toLowerCase();
}
const lin = (c: number) => {
  const v = c / 255;
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
};
const luminance = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => lin(Number.parseInt(hex.slice(i, i + 2), 16)));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

describe.each(Object.entries(THEMES))("the %s block", (_, scope) => {
  it("defines every quality token", () => {
    for (const name of [...STATE, ...ICLABEL]) value(scope, name);
  });

  it("puts each ICLabel class and the failed glyph at 3:1 or more on the page ground", () => {
    const bg = value(scope, "--color-bg");
    for (const name of [...ICLABEL, "--q-danger"]) {
      expect(contrast(value(scope, name), bg), name).toBeGreaterThanOrEqual(3);
    }
  });

  it("keeps the seven ICLabel classes pairwise distinct", () => {
    const values = ICLABEL.map((name) => value(scope, name));
    expect(new Set(values).size).toBe(values.length);
  });
});

describe("the two dark blocks", () => {
  it("agree on every quality token", () => {
    for (const name of [...STATE, ...ICLABEL]) {
      expect(value(THEMES["dark (auto)"], name), name).toBe(
        value(THEMES["dark (attribute)"], name),
      );
    }
  });
});
