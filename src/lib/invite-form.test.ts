import { describe, expect, it } from "vitest";
import { ACCOUNT_COPY } from "./account-copy";
import { COLLABORATOR_ATTESTATION_VERSION } from "./collaborator-attestation";
import { InviteRefusedError, inviteCollaborator } from "./collaborators-api";
import {
  type InviteFormControls,
  InviteFormState,
  type SendInvite,
  inviteStatus,
} from "./invite-form";

/**
 * The form's controls as the component's script hands them over: the same properties an
 * `<input>` and a `<button>` expose, here as plain records the test can read back.
 */
function controls(
  restored: { access?: "read" | "write"; attested?: boolean; username?: string } = {},
) {
  const attributes = new Map<string, string>();
  const read = { value: "read", checked: restored.access !== "write" };
  const write = { value: "write", checked: restored.access === "write" };
  const c = {
    username: { value: restored.username ?? "" },
    access: [read, write],
    attest: { checked: restored.attested ?? false },
    submit: {
      disabled: false,
      setAttribute: (name: string, value: string) => void attributes.set(name, value),
    },
  } satisfies InviteFormControls;
  return { c, read, write, attributes };
}

/** `inviteCollaborator` against a stand-in API that records each body and answers `answer`. */
function sender(answer: () => Response): { send: SendInvite; bodies: unknown[] } {
  const bodies: unknown[] = [];
  const fetchImpl = (async (_url: string, init: RequestInit) => {
    bodies.push(JSON.parse(init.body as string));
    return answer();
  }) as unknown as typeof fetch;
  return {
    bodies,
    send: (username, grant) =>
      inviteCollaborator("nm000001", username, grant, { fetch: fetchImpl }),
  };
}

const ok = () =>
  new Response(
    JSON.stringify({ message: "ok", dataset_id: "nm000001", invitee: "bob", code: "sent" }),
    {
      status: 200,
    },
  );

describe("InviteFormState", () => {
  it("resets a restored form: read checked, the attestation unchecked, the button disabled", () => {
    // What Firefox's form restore or the back-forward cache can bring back after the reload.
    const { c, read, write, attributes } = controls({ access: "write", attested: true });
    new InviteFormState(c);
    expect(read.checked).toBe(true);
    expect(write.checked).toBe(false);
    expect(c.attest.checked).toBe(false);
    expect(c.submit.disabled).toBe(true);
    expect(attributes.get("aria-busy")).toBe("false");
  });

  it("resets again on reset(), the page's pageshow from the back-forward cache", () => {
    const { c, read } = controls();
    const state = new InviteFormState(c);
    c.access[1].checked = true;
    read.checked = false;
    c.attest.checked = true;
    state.sync();
    expect(c.submit.disabled).toBe(false);
    state.reset();
    expect(read.checked).toBe(true);
    expect(c.attest.checked).toBe(false);
    expect(c.submit.disabled).toBe(true);
  });

  it("enables the button once the owner attests", () => {
    const { c } = controls();
    const state = new InviteFormState(c);
    c.attest.checked = true;
    state.sync();
    expect(c.submit.disabled).toBe(false);
  });

  it("sends the chosen radio's access and the attestation version", async () => {
    const { c, read, write } = controls();
    const state = new InviteFormState(c);
    c.username.value = " bob ";
    read.checked = false;
    write.checked = true;
    c.attest.checked = true;
    const { send, bodies } = sender(ok);
    const result = await state.submit(send);
    expect(result.kind).toBe("sent");
    expect(bodies).toEqual([
      {
        username: "bob",
        access: "write",
        attestation: { version: COLLABORATOR_ATTESTATION_VERSION },
      },
    ]);
  });

  it("sends read when the access is untouched", async () => {
    const { c } = controls();
    const state = new InviteFormState(c);
    c.username.value = "bob";
    c.attest.checked = true;
    const { send, bodies } = sender(ok);
    await state.submit(send);
    expect(bodies).toEqual([
      {
        username: "bob",
        access: "read",
        attestation: { version: COLLABORATOR_ATTESTATION_VERSION },
      },
    ]);
  });

  it("sends nothing while the attestation box is unchecked, whatever enabled the button", async () => {
    const { c } = controls();
    const state = new InviteFormState(c);
    c.username.value = "bob";
    c.submit.disabled = false;
    const { send, bodies } = sender(ok);
    expect(await state.submit(send)).toEqual({ kind: "unattested" });
    expect(bodies).toEqual([]);
    expect(c.submit.disabled).toBe(true);
  });

  it("sends once when submitted twice while the first is out", async () => {
    const { c } = controls();
    const state = new InviteFormState(c);
    c.username.value = "bob";
    c.attest.checked = true;
    const { send, bodies } = sender(ok);
    const first = state.submit(send);
    expect(c.submit.disabled).toBe(true);
    expect(await state.submit(send)).toEqual({ kind: "busy" });
    await first;
    expect(bodies).toHaveLength(1);
  });

  it("clears the attestation when the username changes", () => {
    const { c } = controls();
    const state = new InviteFormState(c);
    c.attest.checked = true;
    state.sync();
    c.username.value = "carol";
    state.usernameChanged();
    expect(c.attest.checked).toBe(false);
    expect(c.submit.disabled).toBe(true);
  });

  it("clears the attestation after a refused invite", async () => {
    const { c } = controls();
    const state = new InviteFormState(c);
    c.username.value = "bob";
    c.attest.checked = true;
    const { send } = sender(
      () => new Response(JSON.stringify({ code: "grant_removed", message: "x" }), { status: 409 }),
    );
    const result = await state.submit(send);
    expect(result.kind).toBe("refused");
    expect(c.attest.checked).toBe(false);
    expect(c.submit.disabled).toBe(true);
  });
});

describe("inviteStatus", () => {
  it("shows the no-tier sentence the API sends with collaborator_access_differs", () => {
    const error = new InviteRefusedError(
      "Invite failed",
      409,
      "collaborator_access_differs",
      ACCOUNT_COPY["collaborator.access.missing"],
    );
    expect(inviteStatus({ kind: "refused", error })).toEqual({
      message: ACCOUNT_COPY["collaborator.access.missing"],
      tone: "error",
    });
  });

  it("asks for the attestation when it was not given, and shows nothing for a second click", () => {
    expect(inviteStatus({ kind: "unattested" })?.message).toBe(
      "Check “I attest to this” before inviting.",
    );
    expect(inviteStatus({ kind: "busy" })).toBeNull();
  });
});
