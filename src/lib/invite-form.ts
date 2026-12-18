/**
 * The invite form's behavior (src/components/InviteCollaboratorForm.astro), apart from the page so
 * it is tested: what the form starts as, when its button is usable, what one submit sends, and the
 * status line it leaves. The component's script only finds the elements and wires the events.
 *
 * The attestation is for the person being invited, so it never outlives them: the box starts
 * unchecked, including on a page a browser restores with its old form state (Firefox's form
 * restore, the back-forward cache), and is cleared when the username changes and after a refusal.
 */
import {
  type CollaboratorGrant,
  inviteGrant,
  inviteSubmitDisabled,
} from "./collaborator-attestation";
import {
  InviteRefusedError,
  type InviteResponse,
  inviteOutcomeSentence,
} from "./collaborators-api";
import { DashboardApiError } from "./dashboard-api";

/** The part of an `<input>` the form reads and writes. */
export interface Checkable {
  checked: boolean;
}

export interface InviteFormControls {
  readonly username: { value: string };
  /** The access radios, each with its `value` (`read`, `write`). */
  readonly access: readonly (Checkable & { readonly value: string })[];
  readonly attest: Checkable;
  readonly submit: { disabled: boolean; setAttribute(name: string, value: string): void };
}

export type InviteSubmitResult =
  | { readonly kind: "busy" }
  | { readonly kind: "empty" }
  | { readonly kind: "unattested" }
  | { readonly kind: "sent"; readonly username: string; readonly response: InviteResponse }
  | { readonly kind: "refused"; readonly error: unknown };

export type SendInvite = (username: string, grant: CollaboratorGrant) => Promise<InviteResponse>;

/** One form's state. Constructing it resets the controls, whatever the browser restored. */
export class InviteFormState {
  private sending = false;

  constructor(private readonly controls: InviteFormControls) {
    this.reset();
  }

  /** Read checked, the attestation unchecked, nothing in flight. */
  reset(): void {
    this.sending = false;
    for (const radio of this.controls.access) radio.checked = radio.value === "read";
    this.controls.attest.checked = false;
    this.sync();
  }

  /** The button follows the attestation box and the request in flight. */
  sync(): void {
    const { submit, attest } = this.controls;
    submit.disabled = inviteSubmitDisabled(attest.checked === true, this.sending);
    submit.setAttribute("aria-busy", this.sending ? "true" : "false");
  }

  /** A different person: the attestation given for the last one does not carry over. */
  usernameChanged(): void {
    this.controls.attest.checked = false;
    this.sync();
  }

  /** One submit. Sends nothing while a send is out, without a username, or without the attestation. */
  async submit(send: SendInvite): Promise<InviteSubmitResult> {
    if (this.sending) return { kind: "busy" };
    const username = this.controls.username.value.trim();
    if (username.length === 0) return { kind: "empty" };
    const chosen = this.controls.access.find((radio) => radio.checked)?.value;
    const grant = inviteGrant(chosen, this.controls.attest.checked === true);
    if (!grant) {
      this.sync();
      return { kind: "unattested" };
    }
    this.sending = true;
    this.sync();
    try {
      // Still "sending" after success: the page reloads, and the button stays down until it does.
      return { kind: "sent", username, response: await send(username, grant) };
    } catch (error) {
      this.sending = false;
      this.controls.attest.checked = false;
      this.sync();
      return { kind: "refused", error };
    }
  }
}

/** Refusal words from before the invite outcome codes, as the form has always shown them. */
const FRIENDLY: Readonly<Record<string, string>> = {
  not_invitable: "Couldn't invite this user.",
  forbidden: "Only the owner or an admin can invite collaborators.",
  missing_field: "Enter a username before submitting.",
  not_found: "Dataset not found.",
  internal_error: "Server error. Try again in a moment.",
};

/** The status line a submit leaves, or null when it shows nothing new (a second click in flight). */
export function inviteStatus(
  result: InviteSubmitResult,
): { readonly message: string; readonly tone: "error" | "success" } | null {
  switch (result.kind) {
    case "busy":
      return null;
    case "empty":
      return { message: "Enter a username before submitting.", tone: "error" };
    case "unattested":
      return { message: "Check “I attest to this” before inviting.", tone: "error" };
    case "sent": {
      // What the invite did on GitHub, from the answer's `code` (collaborator.invite.*); an
      // older backend sends no code and keeps the old line.
      const outcome = inviteOutcomeSentence(result.response.code, result.response.message);
      return {
        message: outcome
          ? `${outcome} The list will refresh.`
          : `Invited ${result.username}. The list will refresh.`,
        tone: "success",
      };
    }
    case "refused": {
      const { error } = result;
      const serverMessage = error instanceof InviteRefusedError ? error.serverMessage : undefined;
      const outcome =
        error instanceof DashboardApiError
          ? inviteOutcomeSentence(error.code, serverMessage)
          : undefined;
      const message = outcome
        ? outcome
        : error instanceof DashboardApiError && error.code && Object.hasOwn(FRIENDLY, error.code)
          ? FRIENDLY[error.code]
          : error instanceof Error
            ? error.message
            : "Invite failed.";
      return { message, tone: "error" };
    }
  }
}
