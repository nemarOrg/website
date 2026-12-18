/**
 * The `/dataset/<id>/collaborators` page's own text, read from its source: its server code fetches
 * the API, so it is not rendered here. The invite form on it has its container test
 * (test/invite-collaborator-form.astro.test.ts).
 */

import { describe, expect, it } from "vitest";
import COLLABORATORS_PAGE from "../src/pages/dataset/[id]/collaborators.astro?raw";

describe("the /dataset/<id>/collaborators page", () => {
  it("describes both tiers, not push access alone", () => {
    // Read collaborators get GitHub's pull role (nemar-cli#1016); the old subtitle said "push".
    const ledes = [...COLLABORATORS_PAGE.matchAll(/collab-header__lede">([\s\S]*?)<\/p>/g)].map(
      ([, text]) => text.replace(/\s+/g, " ").trim(),
    );
    expect(ledes).toContain(
      "Manage who can use this dataset: read collaborators download it, and write collaborators with their own upload access can also upload to it.",
    );
    expect(ledes.filter((text) => /push/i.test(text))).toEqual([]);
  });
});
