/**
 * The quality inventory reader (website#625; nemar-cli ADR 0146 decision 3): the copied inventory
 * passes `readInventory`, and every rule it holds refuses a variant built by editing a parsed copy
 * of the real file, naming the JSON path of the problem.
 */

import { describe, expect, it } from "vitest";
import { COPY_KEYS } from "../src/lib/quality/copy";
import { INVENTORY, InventoryInvalid, readInventory } from "../src/lib/quality/inventory";
import inventoryDocument from "../src/lib/quality/vocabulary/inventory.json";

// biome-ignore lint/suspicious/noExplicitAny: variants edit the document member by member
type Loose = Record<string, any>;
const fresh = (): Loose => JSON.parse(JSON.stringify(inventoryDocument));

function refusal(edit: (doc: Loose) => void): InventoryInvalid {
  const doc = fresh();
  edit(doc);
  try {
    readInventory(doc, COPY_KEYS);
  } catch (error) {
    if (error instanceof InventoryInvalid) return error;
    throw error;
  }
  throw new Error("readInventory accepted the variant");
}

describe("the copied inventory", () => {
  it("passes the reader, and is what the module exports", () => {
    expect(() => readInventory(fresh(), COPY_KEYS)).not.toThrow();
    expect(INVENTORY.elements.length).toBe(inventoryDocument.elements.length);
    expect(INVENTORY.item_set_version).toBe(inventoryDocument.item_set_version);
  });

  it("declares every axis the tab draws", () => {
    for (const axis of ["signal", "metadata", "annotation", "precondition"]) {
      expect(
        INVENTORY.elements.some((e) => e.axis === axis),
        axis,
      ).toBe(true);
    }
  });
});

describe("readInventory refuses", () => {
  it("another format", () => {
    expect(
      refusal((d) => {
        d.format = "nemar.quality-inventory.v2";
      }).path,
    ).toBe("$.format");
  });

  it("a missing or mistyped field", () => {
    expect(
      refusal((d) => {
        d.elements[0].display_name = undefined;
      }).path,
    ).toBe("$.elements[0].display_name");
    expect(
      refusal((d) => {
        d.elements[1].display_precision = 1.5;
      }).path,
    ).toBe("$.elements[1].display_precision");
    expect(
      refusal((d) => {
        d.elements[2].applies_to = "eeg";
      }).path,
    ).toBe("$.elements[2].applies_to");
    expect(
      refusal((d) => {
        d.elements[0].producers = [7];
      }).path,
    ).toBe("$.elements[0].producers[0]");
  });

  it.each([
    ["axis", "quality"],
    ["level", "session"],
    ["evidence", "rumor"],
    ["fixability", "nobody"],
    ["direction", "sideways"],
    ["count_unit", "files"],
  ])("an unknown %s word", (field, word) => {
    expect(
      refusal((d) => {
        d.elements[3][field] = word;
      }).path,
    ).toBe(`$.elements[3].${field}`);
  });

  it("an unknown datatype", () => {
    expect(refusal((d) => d.elements[0].applies_to.push("mri")).path).toBe(
      `$.elements[0].applies_to[${inventoryDocument.elements[0].applies_to.length}]`,
    );
  });

  it("a repeated id", () => {
    expect(
      refusal((d) => {
        d.elements[1].id = d.elements[0].id;
      }).path,
    ).toBe("$.elements[1].id");
  });

  it("an id whose prefix is not its axis", () => {
    const i = inventoryDocument.elements.findIndex((e) => e.axis === "metadata");
    expect(
      refusal((d) => {
        d.elements[i].id = "signal.readmeFile";
      }).message,
    ).toContain("not prefixed by its axis");
  });

  it("a prerequisite naming no element", () => {
    expect(refusal((d) => d.elements[0].prerequisites.push("metadata.nothing")).path).toBe(
      "$.elements[0].prerequisites[0]",
    );
  });

  it("a fix key absent from copy.json", () => {
    const i = inventoryDocument.elements.findIndex((e) => e.fix !== null);
    expect(
      refusal((d) => {
        d.elements[i].fix = "fix.nothing";
      }).path,
    ).toBe(`$.elements[${i}].fix`);
  });

  it("a supported datatype outside applies_to", () => {
    const i = inventoryDocument.elements.findIndex((e) => e.applies_to.length < 6);
    const outside = ["eeg", "meg", "ieeg", "emg", "nirs", "motion"].find(
      (d) => !inventoryDocument.elements[i].applies_to.includes(d),
    );
    expect(refusal((d) => d.elements[i].supported_for.push(outside)).path).toMatch(
      new RegExp(`^\\$\\.elements\\[${i}\\]\\.supported_for\\[\\d+\\]$`),
    );
  });

  it("a not-applicable reason that names no declared reason", () => {
    const i = inventoryDocument.elements.findIndex((e) => e.not_applicable_reason !== null);
    expect(
      refusal((d) => {
        d.elements[i].not_applicable_reason = "because";
      }).path,
    ).toBe(`$.elements[${i}].not_applicable_reason`);
  });

  it("a reason whose copy key is absent", () => {
    expect(
      refusal((d) => {
        d.reasons[0].copy = "reason.nothing";
      }).path,
    ).toBe("$.reasons[0].copy");
  });

  it("an undeclared producer", () => {
    expect(
      refusal((d) => {
        d.elements[0].producers = ["nemar-nothing"];
      }).path,
    ).toBe("$.elements[0].producers[0]");
  });
});
