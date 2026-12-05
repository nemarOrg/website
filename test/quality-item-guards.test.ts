/**
 * The guards of the quality records a dataset document carries (`item-guards.ts`), over fixtures
 * captured from nemar-cli (`scripts/capture-metadata-quality-fixtures.mjs`): the documents its real
 * metadata route served, named changes of them and neuroschema's own vectors, each with Ajv's
 * verdict over nemar-cli's vendored neuroschema bundle and the findings of nemar-cli's own checks.
 *
 * - each guard reproduces Ajv's verdict on every captured case;
 * - the item and conformance checks reproduce nemar-cli's findings, word for word and in order;
 * - `readMetadataQuality` and `readConformance` show a served record, refuse a broken one with the
 *   site's sentence, and read nothing where the document carries none.
 */

import { describe, expect, it } from "vitest";
import {
  ITEM_SENTENCES,
  conformanceChecks,
  conformanceValid,
  itemChecks,
  itemResultValid,
  metadataQualityValid,
  provenanceValid,
  readConformance,
  readMetadataQuality,
} from "../src/lib/quality/item-guards";
import { nodeFs, repoPath } from "./node";
import { metadataDocumentOf } from "./quality-tab-fixtures";

const fs = await nodeFs();
const read = (path: string) => JSON.parse(fs.readFileSync(repoPath(path), "utf8"));

interface Case {
  name: string;
  covers: string;
  kind: "metadataQuality" | "conformance" | "itemResult" | "provenance";
  instance: unknown;
  valid: boolean;
  checks: string[] | null;
}
const verdicts = read("test/fixtures/quality-metadata/verdicts.json") as {
  format: string;
  cases: Case[];
  item_checks: {
    name: string;
    level: "dataset" | "record";
    items: Parameters<typeof itemChecks>[0];
    findings: unknown[];
  }[];
  conformance_checks: {
    name: string;
    document: Parameters<typeof conformanceChecks>[0];
    findings: unknown[];
  }[];
};

const GUARDS = {
  metadataQuality: metadataQualityValid,
  conformance: conformanceValid,
  itemResult: itemResultValid,
  provenance: provenanceValid,
};
// biome-ignore lint/suspicious/noExplicitAny: documents are edited member by member
type Loose = Record<string, any>;

describe("the captured verdicts", () => {
  it("is the capture's format, with cases of every kind, valid and not", () => {
    expect(verdicts.format).toBe("nemar.website-metadata-quality-verdicts.v1");
    for (const kind of Object.keys(GUARDS)) {
      const of = verdicts.cases.filter((c) => c.kind === kind);
      expect(
        of.some((c) => c.valid),
        kind,
      ).toBe(true);
      expect(
        of.some((c) => !c.valid),
        kind,
      ).toBe(true);
    }
  });

  it.each(verdicts.cases.map((c) => [c.name, c] as const))("%s", (_name, c) => {
    expect(GUARDS[c.kind](c.instance), c.covers).toBe(c.valid);
    if (c.checks === null) return;
    const found =
      c.kind === "metadataQuality"
        ? itemChecks((c.instance as Loose).items, (c.instance as Loose).level)
        : conformanceChecks(c.instance as Loose);
    expect(
      found.map((f) => f.word),
      c.covers,
    ).toEqual(c.checks);
  });
});

describe("nemar.quality-item-checks.v1", () => {
  it.each(verdicts.item_checks.map((c) => [c.name, c] as const))("%s", (_name, c) => {
    expect(itemChecks(c.items, c.level)).toEqual(c.findings);
  });
  it("holds a case for every word", () => {
    const words = new Set(
      verdicts.item_checks.flatMap((c) => (c.findings as { word: string }[]).map((f) => f.word)),
    );
    expect([...words].sort()).toEqual(
      [
        "counts_at_record_level",
        "counts_exceed_of",
        "coverage_missing",
        "row_repeated",
        "with_exceeds_of",
      ].sort(),
    );
  });
});

describe("nemar.quality-conformance-checks.v1", () => {
  it.each(verdicts.conformance_checks.map((c) => [c.name, c] as const))("%s", (_name, c) => {
    expect(conformanceChecks(c.document)).toEqual(c.findings);
  });
});

describe("readMetadataQuality", () => {
  it("shows a served record: its rows, its item set and its provenance", () => {
    const out = readMetadataQuality(metadataDocumentOf("eeg-full"));
    if (out.kind !== "shown") throw new Error(out.kind);
    expect(out.items).toHaveLength(13);
    expect(out.itemSetVersion).toBe("1.0.0");
    expect(out.provenance.checker).toEqual({ name: "nemar-metadata", version: "1.0.0" });
  });

  it("reads nothing where the document carries no record, or is not an object", () => {
    const doc = metadataDocumentOf("eeg-full");
    doc.extensions = { nemar: doc.extensions.nemar };
    expect(readMetadataQuality(doc)).toEqual({ kind: "none" });
    expect(readMetadataQuality(null)).toEqual({ kind: "none" });
    expect(readMetadataQuality({ extensions: [] })).toEqual({ kind: "none" });
  });

  it.each([
    [
      "a member no schema names",
      (q: Loose) => {
        q.stale = true;
      },
      "metadata_quality_invalid",
    ],
    [
      "a measured row with no value",
      (q: Loose) => {
        q.items[0].value = null;
      },
      "metadata_quality_invalid",
    ],
    [
      "a record-level document",
      (q: Loose) => {
        q.level = "record";
        for (const i of q.items) {
          i.with = null;
          i.of = null;
          Reflect.deleteProperty(i, "counts");
        }
      },
      "metadata_quality_invalid",
    ],
    [
      "with above of",
      (q: Loose) => {
        q.items[3].with = 7;
      },
      "item_rule_broken",
    ],
    [
      "one of with and of null",
      (q: Loose) => {
        q.items[0].of = null;
      },
      "item_rule_broken",
    ],
    [
      "a row repeated",
      (q: Loose) => {
        q.items.push(q.items[0]);
      },
      "item_rule_broken",
    ],
  ] as const)("refuses %s", (_name, edit, word) => {
    const doc = metadataDocumentOf("eeg-full");
    edit(doc.extensions.metadataQuality);
    expect(readMetadataQuality(doc)).toEqual({
      kind: "refused",
      word,
      sentence: ITEM_SENTENCES[word],
    });
  });
});

describe("readConformance", () => {
  it("shows a served summary, passing or failing", () => {
    const pass = readConformance(metadataDocumentOf("eeg-full"));
    const fail = readConformance(metadataDocumentOf("mirror"));
    if (pass.kind !== "shown" || fail.kind !== "shown") throw new Error("not shown");
    expect(pass.conformance.passed).toBe(true);
    expect(fail.conformance.counts).toEqual({ error: 2, warning: 2 });
    expect(fail.conformance.provenance.validator.version).toBe("3.0.2");
  });

  it("reads nothing where the document carries none", () => {
    expect(readConformance(metadataDocumentOf("meg"))).toEqual({ kind: "none" });
  });

  it.each([
    [
      "passed with errors counted",
      (c: Loose) => {
        c.passed = true;
      },
      "conformance_invalid",
    ],
    [
      "an issue with a path",
      (c: Loose) => {
        c.issues[0].location = "/sub-01";
      },
      "conformance_invalid",
    ],
    [
      "issues that do not add up",
      (c: Loose) => {
        c.issues[0].count += 1;
      },
      "conformance_rule_broken",
    ],
  ] as const)("refuses %s", (_name, edit, word) => {
    const doc = metadataDocumentOf("mirror");
    edit(doc.extensions.conformance);
    expect(readConformance(doc)).toEqual({
      kind: "refused",
      word,
      sentence: ITEM_SENTENCES[word],
    });
  });

  it("every refusal sentence is one sentence that names no tool version or file", () => {
    for (const sentence of Object.values(ITEM_SENTENCES)) {
      expect(sentence).toMatch(/^NEMAR recorded this[^.]*\.$/);
    }
  });
});
