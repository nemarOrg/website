/**
 * The invite form on /dataset/<id>/collaborators, rendered through Astro's container
 * (vitest.astro.config.ts): the owner's attestation sentence above the button, a required native
 * checkbox to attest, the access choice with read checked, and the submit button disabled as
 * served. The client script that enables it once the box is checked does not run here; what it
 * sends is `inviteGrant` (src/lib/collaborators-api.test.ts).
 */

import { experimental_AstroContainer as AstroContainer } from "astro/container";
import { describe, expect, it } from "vitest";
import InviteCollaboratorForm from "../src/components/InviteCollaboratorForm.astro";
import { ACCOUNT_COPY } from "../src/lib/account-copy";
import COLLABORATORS_PAGE from "../src/pages/dataset/[id]/collaborators.astro?raw";

const container = await AstroContainer.create();
const html = await container.renderToString(InviteCollaboratorForm, {
  props: { datasetId: "nm000001" },
});

/** The opening tag of the one element carrying `attribute`, or "" when there is none. */
function tagWith(attribute: string): string {
  const tags = html.match(new RegExp(`<[a-z]+[^>]*\\s${attribute}[\\s>=][^>]*>`, "g")) ?? [];
  expect(tags, attribute).toHaveLength(1);
  return tags[0] ?? "";
}

/** Astro escapes text; the sentence carries an apostrophe. */
function escaped(text: string): string {
  return text.replaceAll("&", "&amp;").replaceAll("'", "&#39;");
}

describe("InviteCollaboratorForm", () => {
  it("shows the attestation sentence", () => {
    const paragraph = html.match(/<p[^>]*data-invite-attestation-text[^>]*>([\s\S]*?)<\/p>/);
    expect(paragraph?.[1]?.trim()).toBe(escaped(ACCOUNT_COPY["collaborator.attestation.text"]));
  });

  it("asks for a required, unchecked, labeled checkbox", () => {
    const box = tagWith("data-invite-attest");
    expect(box).toMatch(/type="checkbox"/);
    expect(box).toMatch(/\srequired[\s>]/);
    expect(box).not.toMatch(/\schecked[\s>=]/);
    expect(html).toMatch(
      /<label[^>]*>\s*<input[^>]*data-invite-attest[^>]*>\s*I attest to this\s*<\/label>/,
    );
  });

  it("names the attestation sentence as the checkbox's description", () => {
    const id = tagWith("data-invite-attestation-text").match(/\sid="([^"]+)"/)?.[1];
    expect(id).toBe("invite-attestation-nm000001");
    expect(tagWith("data-invite-attest")).toContain(`aria-describedby="${id}"`);
  });

  it("asks the browser not to restore the access or the attestation", () => {
    expect(tagWith("data-invite-form")).toMatch(/autocomplete="off"/);
    expect(tagWith("data-invite-attest")).toMatch(/autocomplete="off"/);
    for (const radio of html.match(/<input[^>]*data-invite-access[^>]*>/g) ?? []) {
      expect(radio).toMatch(/autocomplete="off"/);
    }
  });

  it("serves the submit button disabled", () => {
    expect(tagWith("data-invite-submit")).toMatch(/\sdisabled[\s>=]/);
  });

  it("offers read, checked, and write", () => {
    const radios = html.match(/<input[^>]*data-invite-access[^>]*>/g) ?? [];
    expect(radios).toHaveLength(2);
    const [read, write] = radios;
    expect(read).toMatch(/value="read"/);
    expect(read).toMatch(/\schecked[\s>=]/);
    expect(write).toMatch(/value="write"/);
    expect(write).not.toMatch(/\schecked[\s>=]/);
    expect(html).toContain("Read (download)");
    expect(html).toContain("Write (upload; needs their own service access)");
  });
});

describe("the collaborators page around the form", () => {
  it("describes both tiers, not push access alone", () => {
    // Read collaborators get GitHub's pull role (nemar-cli#1016); the old lede said "push".
    const ledes = [...COLLABORATORS_PAGE.matchAll(/collab-header__lede">([\s\S]*?)<\/p>/g)].map(
      ([, text]) => text.replace(/\s+/g, " ").trim(),
    );
    expect(ledes).toContain(
      "Manage who can use this dataset: read collaborators download it, and write collaborators can also upload to it.",
    );
    expect(ledes.filter((text) => /push/i.test(text))).toEqual([]);
  });
});
