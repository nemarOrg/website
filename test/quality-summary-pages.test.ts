/**
 * Where the Data quality tab is drawn: on the dataset page, through DatasetTabs, and nowhere on the
 * embed route (ADR 0023: the embed is the signal viewer alone). The check follows each page's
 * static imports, relative ones, through `.astro` and `.ts` files, so the tab reached by any path is
 * found; the dataset page itself is the control that the walk reaches it.
 *
 * And the sources: the dataset page hands DatasetTabs the page `evaluateQuality` built, and neither
 * DatasetTabs nor the tab's renderers spell a sentence (they come from the contract's copy,
 * `src/lib/quality/copy.ts`). What DatasetTabs renders is test/data-quality-tab.astro.test.ts.
 */

import { describe, expect, it } from "vitest";
import { nodeFs, repoPath } from "./node";

const fs = await nodeFs();
const source = (path: string) => fs.readFileSync(repoPath(path), "utf8");

/** The relative modules `path` imports statically, resolved to files of the repo. */
function importsOf(path: string): string[] {
  const text = source(path);
  const dir = path.slice(0, path.lastIndexOf("/"));
  const specifiers = [
    ...text.matchAll(
      /(?:^|[\s;])import\s+(type\s+)?(?:[\w$*{}\s,]+\s+from\s+)?["'](\.{1,2}\/[^"'?]+)["']/g,
    ),
  ]
    // A type-only import brings no code to the page.
    .filter((m) => m[1] === undefined)
    .map((m) => m[2]);
  const out: string[] = [];
  for (const specifier of specifiers) {
    const parts = `${dir}/${specifier}`.split("/");
    const resolved: string[] = [];
    for (const part of parts) {
      if (part === "..") resolved.pop();
      else if (part !== ".") resolved.push(part);
    }
    const base = resolved.join("/");
    const file = [base, `${base}.ts`, `${base}/index.ts`].find(
      (p) => fs.existsSync(repoPath(p)) && !fs.statSync(repoPath(p)).isDirectory(),
    );
    if (file) out.push(file);
  }
  return out;
}

/** Every file `root` reaches through static relative imports, itself included. */
function reach(root: string): Set<string> {
  const seen = new Set<string>([root]);
  const queue = [root];
  while (queue.length > 0) {
    const next = queue.pop()!;
    if (!/\.(astro|ts)$/.test(next)) continue;
    for (const file of importsOf(next)) {
      if (!seen.has(file)) {
        seen.add(file);
        queue.push(file);
      }
    }
  }
  return seen;
}

const SUMMARY = [
  "src/components/quality/DataQualityTab.astro",
  "src/lib/quality/axes.ts",
  "src/lib/quality/render/tab.ts",
  "src/lib/quality-views/dataset-summary.ts",
  "src/components/DatasetTabs.astro",
];

describe("where the summary is drawn", () => {
  it("the dataset page reaches it (the control)", () => {
    const page = reach("src/pages/dataset/[id].astro");
    for (const file of SUMMARY) expect(page, file).toContain(file);
  });

  it("the embed route renders no quality data", () => {
    const embed = reach("src/pages/dataset/[id]/embed.astro");
    expect(embed.size).toBeGreaterThan(5);
    for (const file of SUMMARY) expect(embed, file).not.toContain(file);
    for (const file of embed) {
      if (file.endsWith(".astro"))
        expect(source(file), file).not.toMatch(/dataQuality|readQualitySummary|evaluateQuality/);
    }
  });
});

describe("DatasetTabs and the tab's renderers", () => {
  const tabs = source("src/components/DatasetTabs.astro");

  it("has no placeholder left", () => {
    expect(tabs).not.toMatch(/dtabs__soon|dtabs__tab--soon|nemar-cli\/issues\/511/);
  });

  it("is given the page evaluateQuality built from metadata.json", () => {
    const page = source("src/pages/dataset/[id].astro");
    expect(page).toMatch(/const quality = evaluateQuality\(\{/);
    expect(page).toMatch(/quality=\{quality\}/);
  });

  it("spells no sentence: no string or template literal of four or more words", () => {
    const files = [
      "src/components/DatasetTabs.astro",
      "src/components/quality/DataQualityTab.astro",
      ...fs
        .readdirSync(repoPath("src/lib/quality/render"))
        .map((name) => `src/lib/quality/render/${name}`),
    ];
    for (const file of files) {
      const code = source(file)
        .split("\n")
        .filter((line) => !/^\s*(\*|\/\/|\/\*)/.test(line))
        .join("\n");
      const literals = [
        ...[...code.matchAll(/"([^"\n]*)"/g)].map((m) => m[1]),
        // A template literal's own words, its interpolations left out. DatasetTabs' demographics
        // script (not quality) keeps its own sentences, so its template literals are not read.
        ...(file === "src/components/DatasetTabs.astro"
          ? []
          : [...code.matchAll(/`([^`]*)`/g)].map((m) => m[1].replace(/\$\{[^}]*\}/g, " "))),
      ];
      for (const text of literals) {
        const words = text.split(/\s+/).filter((token) => /[A-Za-z]{2,}/.test(token));
        expect(words.length, `${file}: "${text}"`).toBeLessThan(4);
      }
    }
  });
});
