import { describe, expect, it } from "vitest";
import { IDENTITY_CONFLICT_MESSAGES, identityConflictMessage } from "./identity-errors";

describe("identityConflictMessage", () => {
  it("resolves the deprecated alias to the exact same text as orcid_in_use", () => {
    expect(identityConflictMessage("orcid_already_linked")).toBe(
      identityConflictMessage("orcid_in_use"),
    );
    expect(IDENTITY_CONFLICT_MESSAGES.orcid_already_linked).toBe(
      IDENTITY_CONFLICT_MESSAGES.orcid_in_use,
    );
  });

  it("keeps orcid_linked_other a distinct message from orcid_in_use", () => {
    expect(IDENTITY_CONFLICT_MESSAGES.orcid_linked_other).not.toBe(
      IDENTITY_CONFLICT_MESSAGES.orcid_in_use,
    );
  });

  it("covers email_in_use and github_in_use with their own sentences", () => {
    expect(identityConflictMessage("email_in_use")).toMatch(/email address/i);
    expect(identityConflictMessage("github_in_use")).toMatch(/GitHub/);
    expect(IDENTITY_CONFLICT_MESSAGES.email_in_use).not.toBe(
      IDENTITY_CONFLICT_MESSAGES.github_in_use,
    );
  });

  it("no message sends a person to sign in to an account they cannot reach", () => {
    // nemar-cli #2691: the holder of an iD with no ORCID sign-in record has no way to "sign in to
    // that account", so that advice was a loop. nemar-cli's account-copy parity test holds its
    // own table to the same rule.
    for (const [code, message] of Object.entries(IDENTITY_CONFLICT_MESSAGES)) {
      expect(message, code).not.toMatch(/sign in to that account/i);
    }
  });

  it("every message names a fix: Settings, the ORCID sign-in, or support", () => {
    for (const [code, message] of Object.entries(IDENTITY_CONFLICT_MESSAGES)) {
      expect(message, code).toMatch(/settings|sign in with ORCID|support@nemar\.org/i);
    }
  });

  it("names the recovery route for an iD another account holds", () => {
    // ADR 0170: signing in with ORCID either signs the person in or offers the claim code.
    expect(IDENTITY_CONFLICT_MESSAGES.orcid_in_use).toContain("sign out and sign in with ORCID");
    expect(IDENTITY_CONFLICT_MESSAGES.orcid_in_use).toContain("support@nemar.org");
  });

  it("degrades to undefined for an unknown code", () => {
    expect(identityConflictMessage("something_else")).toBeUndefined();
    expect(identityConflictMessage(null)).toBeUndefined();
    expect(identityConflictMessage(undefined)).toBeUndefined();
    expect(identityConflictMessage("")).toBeUndefined();
  });

  it("is prototype-safe: a prototype-polluting key never resolves", () => {
    expect(identityConflictMessage("constructor")).toBeUndefined();
    expect(identityConflictMessage("toString")).toBeUndefined();
    expect(identityConflictMessage("__proto__")).toBeUndefined();
    expect(identityConflictMessage("hasOwnProperty")).toBeUndefined();
  });
});
