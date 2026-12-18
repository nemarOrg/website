/**
 * The owner's attestation and the collaborator's access tier on an invite, as nemar-cli's API
 * accepts them on `POST /datasets/:id/invite` (nemar-cli `shared/contract/collaborators.ts`, ADR
 * "A collaborator grant records what GitHub confirmed"). Written out, not imported: the two repos
 * share no package, and `test/account-copy-drift.test.ts` compares each of the three constants
 * with the contract file.
 *
 * The version names the attestation sentence (`collaborator.attestation.text`); the API refuses an
 * invite whose version is missing or not the current one with 400 and
 * {@link COLLABORATOR_ATTESTATION_REQUIRED}.
 */

/** nemar-cli `COLLABORATOR_ATTESTATION_VERSION`. */
export const COLLABORATOR_ATTESTATION_VERSION = "2026-12-1";

/** nemar-cli `COLLABORATOR_ATTESTATION_REQUIRED`: the `code` of a refused, unattested invite. */
export const COLLABORATOR_ATTESTATION_REQUIRED = "attestation_required";

/** nemar-cli `COLLABORATOR_ACCESS`: read (download) or write (upload). */
export const COLLABORATOR_ACCESS = ["read", "write"] as const;
export type CollaboratorAccess = (typeof COLLABORATOR_ACCESS)[number];

/** What an invite carries besides the username. */
export interface CollaboratorGrant {
  readonly access: CollaboratorAccess;
  readonly attestation: { readonly version: typeof COLLABORATOR_ATTESTATION_VERSION };
}

/**
 * The grant the invite form sends, or null when the owner has not attested: the form's handler
 * sends nothing then, whatever enabled the button. An access value that is not one of
 * {@link COLLABORATOR_ACCESS} (none chosen, or a tampered radio) is read, the lesser tier.
 */
export function inviteGrant(access: unknown, attested: boolean): CollaboratorGrant | null {
  if (attested !== true) return null;
  return {
    access: access === "write" ? "write" : "read",
    attestation: { version: COLLABORATOR_ATTESTATION_VERSION },
  };
}

/**
 * Whether the invite form's button is disabled: until the owner checks the attestation box, and
 * while an invite is in flight. The server renders it disabled (the box starts unchecked).
 */
export function inviteSubmitDisabled(attested: boolean, sending: boolean): boolean {
  return sending || attested !== true;
}
