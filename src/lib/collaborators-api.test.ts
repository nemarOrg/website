import { afterEach, describe, expect, it, vi } from "vitest";
import { ACCOUNT_COPY } from "./account-copy";
import type { AuthSession } from "./auth";
import {
  COLLABORATOR_ATTESTATION_VERSION,
  type CollaboratorGrant,
  inviteGrant,
  inviteSubmitDisabled,
} from "./collaborator-attestation";
import {
  BACKEND_LISTING_REFRESH_DEADLINE_MS,
  COLLABORATOR_TIMEOUTS_MS,
  type Collaborator,
  InviteRefusedError,
  collaboratorGithubLabel,
  collaboratorStaleNote,
  inviteCollaborator,
  inviteOutcomeSentence,
  isCollaboratorManager,
  listCollaborators,
} from "./collaborators-api";
import type { DashboardApiError } from "./dashboard-api";
import type { Dataset } from "./types";

/** The grant an untouched, attested form sends. */
const READ: CollaboratorGrant = {
  access: "read",
  attestation: { version: COLLABORATOR_ATTESTATION_VERSION },
};

function session(role: AuthSession["user"]["role"], email = "alice@example.com"): AuthSession {
  return { user: { id: "u1", email, role, status: "active" } };
}

function ds(owner: string | null = "alice"): Pick<Dataset, "owner_username"> {
  return { owner_username: owner };
}

function collab(username: string): Collaborator {
  return {
    username,
    github_username: username,
    access_type: "invited",
    granted_at: "2026-05-22T00:00:00Z",
    granted_by_username: "alice",
  };
}

describe("isCollaboratorManager", () => {
  it("true when the caller is the dataset owner", () => {
    expect(isCollaboratorManager(session("user"), ds("alice"))).toBe(true);
  });
  it("true when the caller is an admin (even if not the owner)", () => {
    expect(isCollaboratorManager(session("admin", "boss@example.com"), ds("alice"))).toBe(true);
  });
  it("false when the caller is a regular user who is not the owner", () => {
    expect(isCollaboratorManager(session("user", "bob@example.com"), ds("alice"))).toBe(false);
  });
  it("false when there is no session at all", () => {
    expect(isCollaboratorManager(null, ds("alice"))).toBe(false);
  });
  it("false when the dataset has no recorded owner_username", () => {
    expect(isCollaboratorManager(session("user"), ds(null))).toBe(false);
  });
  it("false when the email local part doesn't match owner_username (no SSO username yet)", () => {
    // Pins the mock-era behavior that username is derived from email.
    // Once nemar-cli#572 ships a real `username` field on the session, the
    // implementation switches to using that field directly and this test
    // should be revisited.
    expect(
      isCollaboratorManager(session("user", "alice.smith@example.com"), ds("alicesmith")),
    ).toBe(false);
  });
});

describe("listCollaborators", () => {
  it("hits /api/datasets/:id/collaborators with credentials", async () => {
    const fakeFetch = vi.fn(async (url: string, init: RequestInit) => {
      expect(url).toBe("/api/v1/datasets/nm-xyz/collaborators");
      expect(init.method).toBe("GET");
      expect(init.credentials).toBe("include");
      return new Response(
        JSON.stringify({ dataset_id: "nm-xyz", collaborators: [collab("bob")], count: 1 }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }) as unknown as typeof fetch;
    const out = await listCollaborators("nm-xyz", { fetch: fakeFetch });
    expect(out.count).toBe(1);
    expect(out.collaborators[0].username).toBe("bob");
  });

  it("forwards the cookie header for SSR callers", async () => {
    const fakeFetch = vi.fn(async (_url: string, init: RequestInit) => {
      const headers = init.headers as Record<string, string>;
      expect(headers.Cookie).toBe("nemar_session=abc.def");
      return new Response(JSON.stringify({ dataset_id: "nm-xyz", collaborators: [], count: 0 }), {
        status: 200,
      });
    }) as unknown as typeof fetch;
    await listCollaborators("nm-xyz", { fetch: fakeFetch, cookieHeader: "nemar_session=abc.def" });
    expect(fakeFetch).toHaveBeenCalledOnce();
  });

  it("propagates forbidden on 403", async () => {
    const fakeFetch = vi.fn(
      async () =>
        new Response(JSON.stringify({ error: "forbidden" }), {
          status: 403,
          headers: { "Content-Type": "application/json" },
        }),
    ) as unknown as typeof fetch;
    await expect(listCollaborators("nm-xyz", { fetch: fakeFetch })).rejects.toMatchObject({
      name: "DashboardApiError",
      status: 403,
      code: "forbidden",
    });
  });
});

describe("inviteCollaborator", () => {
  it("POSTs to /datasets/:id/invite with the username body", async () => {
    const fakeFetch = vi.fn(async (url: string, init: RequestInit) => {
      expect(url).toBe("/api/v1/datasets/nm-xyz/invite");
      expect(init.method).toBe("POST");
      expect((init.headers as Record<string, string>)["Content-Type"]).toBe("application/json");
      expect(JSON.parse(init.body as string)).toEqual({
        username: "bob",
        access: "read",
        attestation: { version: COLLABORATOR_ATTESTATION_VERSION },
      });
      return new Response(JSON.stringify({ message: "ok", dataset_id: "nm-xyz", invitee: "bob" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }) as unknown as typeof fetch;
    const out = await inviteCollaborator("nm-xyz", "bob", READ, { fetch: fakeFetch });
    expect(out.invitee).toBe("bob");
  });

  it("propagates not_invitable on 409 (duplicate)", async () => {
    const fakeFetch = vi.fn(
      async () =>
        new Response(
          JSON.stringify({ error: "not_invitable", message: "Already a collaborator" }),
          { status: 409, headers: { "Content-Type": "application/json" } },
        ),
    ) as unknown as typeof fetch;
    await expect(
      inviteCollaborator("nm-xyz", "bob", READ, { fetch: fakeFetch }),
    ).rejects.toMatchObject({
      name: "DashboardApiError",
      status: 409,
      code: "not_invitable",
    });
  });

  it("encodes the dataset id and uses the body verbatim", async () => {
    const fakeFetch = vi.fn(async (url: string, init: RequestInit) => {
      expect(url).toBe("/api/v1/datasets/nm%2Fweird/invite");
      expect(JSON.parse(init.body as string)).toMatchObject({ username: "carol" });
      return new Response(
        JSON.stringify({ message: "ok", dataset_id: "nm/weird", invitee: "carol" }),
        { status: 200 },
      );
    }) as unknown as typeof fetch;
    await inviteCollaborator("nm/weird", "carol", READ, { fetch: fakeFetch });
    expect(fakeFetch).toHaveBeenCalledOnce();
  });

  it("sends the access the owner chose and the attestation version", async () => {
    const bodies: unknown[] = [];
    const fakeFetch = vi.fn(async (_url: string, init: RequestInit) => {
      bodies.push(JSON.parse(init.body as string));
      return new Response(JSON.stringify({ message: "ok", dataset_id: "nm-xyz", invitee: "dee" }), {
        status: 200,
      });
    }) as unknown as typeof fetch;
    await inviteCollaborator("nm-xyz", "dee", inviteGrant("write", true) as CollaboratorGrant, {
      fetch: fakeFetch,
    });
    expect(bodies).toEqual([
      { username: "dee", access: "write", attestation: { version: "2026-12-1" } },
    ]);
  });

  it("names the attestation sentence on a 400 attestation_required", async () => {
    // The API's answer (nemar-cli backend/src/routes/datasets/collaborators.ts): the code and the
    // contract's sentence in `error`.
    const fakeFetch = vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            code: "attestation_required",
            error: ACCOUNT_COPY["collaborator.attestation.required"],
          }),
          { status: 400, headers: { "Content-Type": "application/json" } },
        ),
    ) as unknown as typeof fetch;
    const err = await inviteCollaborator("nm-xyz", "bob", READ, { fetch: fakeFetch }).catch(
      (e: unknown) => e,
    );
    expect(err).toMatchObject({
      name: "DashboardApiError",
      status: 400,
      code: "attestation_required",
    });
    expect(inviteOutcomeSentence((err as DashboardApiError).code)).toBe(
      ACCOUNT_COPY["collaborator.attestation.required"],
    );
  });
});

describe("invite refusals", () => {
  function refusing(status: number, body: unknown): typeof fetch {
    return (async () =>
      new Response(JSON.stringify(body), {
        status,
        statusText: "Status Text",
      })) as unknown as typeof fetch;
  }

  it("shows the route's own error sentence when it sends no message (403, 404, schema 400)", async () => {
    for (const [status, error] of [
      [403, "Only dataset owner or admin can invite collaborators"],
      [404, "Dataset not found"],
      [400, "Invalid request body"],
    ] as const) {
      const err = await inviteCollaborator("nm-xyz", "bob", READ, {
        fetch: refusing(status, { error }),
      }).catch((e: unknown) => e);
      expect(err).toMatchObject({ status, message: `Invite failed: ${error}`, code: undefined });
    }
  });

  it("keeps a legacy word in error as the code, and the message as the sentence", async () => {
    const err = await inviteCollaborator("nm-xyz", "bob", READ, {
      fetch: refusing(409, { error: "not_invitable", message: "Already a collaborator" }),
    }).catch((e: unknown) => e);
    expect(err).toMatchObject({
      code: "not_invitable",
      message: "Invite failed: Already a collaborator",
      serverMessage: "Already a collaborator",
    });
  });

  it("falls back to the status text when the body carries no sentence", async () => {
    const err = await inviteCollaborator("nm-xyz", "bob", READ, {
      fetch: refusing(500, {}),
    }).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(InviteRefusedError);
    expect((err as Error).message).toBe("Invite failed: Status Text");
  });

  it("names the tier and removed-grant refusals", async () => {
    // As the route answers them (nemar-cli grantBody): `error` and `message` both the sentence.
    for (const [code, key] of [
      ["collaborator_access_differs", "collaborator.access.differs"],
      ["grant_removed", "collaborator.invite.grant_removed"],
    ] as const) {
      const sentence = ACCOUNT_COPY[key];
      const err = (await inviteCollaborator("nm-xyz", "bob", READ, {
        fetch: refusing(409, { error: sentence, code, message: sentence }),
      }).catch((e: unknown) => e)) as InviteRefusedError;
      expect(err.code).toBe(code);
      expect(inviteOutcomeSentence(err.code, err.serverMessage)).toBe(sentence);
    }
  });

  it("names a missing tier when collaborator_access_differs carries that sentence", () => {
    const missing = ACCOUNT_COPY["collaborator.access.missing"];
    expect(inviteOutcomeSentence("collaborator_access_differs", missing)).toBe(missing);
    expect(inviteOutcomeSentence("collaborator_access_differs", "something else")).toBe(
      ACCOUNT_COPY["collaborator.access.differs"],
    );
    // The alternate belongs to its code only.
    expect(inviteOutcomeSentence("grant_removed", missing)).toBe(
      ACCOUNT_COPY["collaborator.invite.grant_removed"],
    );
  });
});

describe("inviteSubmitDisabled", () => {
  it("stays disabled until the owner attests, and while an invite is out", () => {
    expect(inviteSubmitDisabled(false, false)).toBe(true);
    expect(inviteSubmitDisabled(true, false)).toBe(false);
    expect(inviteSubmitDisabled(true, true)).toBe(true);
    expect(inviteSubmitDisabled(false, true)).toBe(true);
  });
});

describe("inviteGrant", () => {
  it("is read with the current attestation version when the access is untouched", () => {
    expect(inviteGrant("read", true)).toEqual({
      access: "read",
      attestation: { version: COLLABORATOR_ATTESTATION_VERSION },
    });
    expect(inviteGrant(null, true)?.access).toBe("read");
  });

  it("is write only for the write value", () => {
    expect(inviteGrant("write", true)?.access).toBe("write");
    expect(inviteGrant("admin", true)?.access).toBe("read");
    expect(inviteGrant("WRITE", true)?.access).toBe("read");
  });

  it("is nothing when the owner has not attested", () => {
    expect(inviteGrant("read", false)).toBeNull();
    expect(inviteGrant("write", false)).toBeNull();
  });
});

// A fetch that never settles on its own — it only rejects when its signal
// aborts. This is the failure mode a plain try/catch cannot cover: a
// connection that opens and then never writes a response.
// `/dataset/:id/collaborators` awaits listCollaborators during SSR, so without
// a deadline a hung api.nemar.org stalls the render itself.
const hangingFetch = ((_url: string, requestInit: RequestInit) =>
  new Promise((_resolve, reject) => {
    requestInit.signal?.addEventListener("abort", () => reject(requestInit.signal?.reason));
  })) as unknown as typeof fetch;

describe("request deadlines", () => {
  it("aborts a hung list rather than stalling the SSR render", async () => {
    await expect(
      listCollaborators("nm-xyz", { fetch: hangingFetch, timeoutMs: 10 }),
    ).rejects.toMatchObject({ name: "TimeoutError" });
  });

  it("aborts a hung invite rather than leaving the form stuck", async () => {
    await expect(
      inviteCollaborator("nm-xyz", "carol", READ, { fetch: hangingFetch, timeoutMs: 10 }),
    ).rejects.toMatchObject({ name: "TimeoutError" });
  });

  // A caller-supplied signal must still abort even though a deadline is also
  // in play — AbortSignal.any() combines them, it doesn't replace one.
  it("honours a caller-supplied signal alongside the deadline", async () => {
    const controller = new AbortController();
    const pending = listCollaborators("nm-xyz", {
      fetch: hangingFetch,
      signal: controller.signal,
    });
    controller.abort(new Error("caller went away"));
    await expect(pending).rejects.toThrow("caller went away");
  });

  // The list read waits on the API's GitHub refresh of the listing (nemar-cli
  // LISTING_REFRESH_DEADLINE_MS). A deadline no longer than that one aborts the
  // page just as the API answers with the stored states and the stale note.
  it("outlasts the backend's listing refresh with room for the reads around it", () => {
    expect(BACKEND_LISTING_REFRESH_DEADLINE_MS).toBe(5_000);
    expect(COLLABORATOR_TIMEOUTS_MS.list).toBeGreaterThanOrEqual(
      2 * BACKEND_LISTING_REFRESH_DEADLINE_MS,
    );
  });

  // Invite carries a GitHub round-trip the read does not, so it must stay
  // strictly slower than the list read.
  it("gives invite a longer deadline than the list read", () => {
    expect(COLLABORATOR_TIMEOUTS_MS.invite).toBeGreaterThan(COLLABORATOR_TIMEOUTS_MS.list);
  });
});

// The suite above proves a deadline EXISTS, not which constant a call site
// passes — every case there supplies an explicit `timeoutMs`, which
// `resolveSignal` always prefers over the fallback. Spy on the static instead,
// with no override, so the fallback becomes observable.
describe("deadline wiring", () => {
  function okFetch(body: unknown): typeof fetch {
    return (async () =>
      new Response(JSON.stringify(body), { status: 200 })) as unknown as typeof fetch;
  }

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("passes the list deadline when listing collaborators", async () => {
    const spy = vi.spyOn(AbortSignal, "timeout");
    await listCollaborators("nm-xyz", {
      fetch: okFetch({ dataset_id: "nm-xyz", collaborators: [], count: 0 }),
    });
    expect(spy).toHaveBeenCalledWith(COLLABORATOR_TIMEOUTS_MS.list);
  });

  // The regression this exists for: invite carries a GitHub round-trip, so
  // inheriting the read deadline would abort healthy invites.
  it("passes the invite deadline when inviting", async () => {
    const spy = vi.spyOn(AbortSignal, "timeout");
    await inviteCollaborator("nm-xyz", "carol", READ, {
      fetch: okFetch({ message: "ok", dataset_id: "nm-xyz", invitee: "carol" }),
    });
    expect(spy).toHaveBeenCalledWith(COLLABORATOR_TIMEOUTS_MS.invite);
  });
});

/**
 * One listed row as nemar-cli's `GET /datasets/:id/collaborators` returns it on epic #2910
 * (`collaboratorListItemSchema`, shared/contract/collaborators.ts at d60448961).
 */
function listed(overrides: Partial<Collaborator> = {}): Collaborator {
  return {
    username: "bob",
    github_username: "bob-gh",
    access_type: "invited",
    granted_at: "2026-11-30 10:00:00",
    granted_by_username: "alice",
    github_state: null,
    github_invited_at: null,
    ...overrides,
  };
}

describe("collaboratorGithubLabel", () => {
  it.each([
    ["accepted", ACCOUNT_COPY["collaborator.github.accepted"]],
    ["expired", ACCOUNT_COPY["collaborator.github.expired"]],
    ["absent", ACCOUNT_COPY["collaborator.github.absent"]],
  ])("labels %s with its sentence", (state, label) => {
    expect(collaboratorGithubLabel(listed({ github_state: state }))).toBe(label);
  });

  it("names the day a pending invitation was sent", () => {
    expect(
      collaboratorGithubLabel(
        listed({ github_state: "pending", github_invited_at: "2026-12-01 08:30:00" }),
      ),
    ).toBe("Invited on GitHub on 2026-12-01; not accepted yet");
  });

  it.each([[null], [undefined], ["yesterday"]])(
    "drops the date of a pending invitation with no usable time (%j), never leaving {date}",
    (stored) => {
      expect(
        collaboratorGithubLabel(listed({ github_state: "pending", github_invited_at: stored })),
      ).toBe(ACCOUNT_COPY["collaborator.github.pending_undated"]);
    },
  );

  it("calls a never-checked row with a handle unchecked, not absent or accepted", () => {
    expect(collaboratorGithubLabel(listed({ github_state: null }))).toBe(
      ACCOUNT_COPY["collaborator.github.unchecked"],
    );
  });

  it("says there is nothing to check for a person with no handle", () => {
    expect(collaboratorGithubLabel(listed({ github_state: null, github_username: null }))).toBe(
      ACCOUNT_COPY["collaborator.github.no_handle"],
    );
  });

  it("shows a stored state whatever the profile holds now", () => {
    expect(
      collaboratorGithubLabel(listed({ github_state: "accepted", github_username: null })),
    ).toBe(ACCOUNT_COPY["collaborator.github.accepted"]);
  });

  it("passes an unknown state word through as the API sent it", () => {
    expect(collaboratorGithubLabel(listed({ github_state: "suspended" }))).toBe("suspended");
  });

  it("says nothing for a backend that does not send the field", () => {
    const { github_state: _s, github_invited_at: _i, ...older } = listed();
    expect(collaboratorGithubLabel(older)).toBeNull();
  });
});

describe("collaboratorStaleNote", () => {
  it("is the stale note only when the listing says so", () => {
    expect(collaboratorStaleNote({ github_state_stale: true })).toBe(
      ACCOUNT_COPY["collaborator.github.stale_note"],
    );
    expect(collaboratorStaleNote({ github_state_stale: false })).toBeNull();
    expect(collaboratorStaleNote({})).toBeNull();
  });
});

describe("inviteOutcomeSentence", () => {
  it.each([
    ["sent", "collaborator.invite.sent"],
    ["resent", "collaborator.invite.resent"],
    ["already_accepted", "collaborator.invite.already_accepted"],
    ["github_unavailable", "collaborator.invite.github_unavailable"],
    ["github_refused", "collaborator.invite.github_refused"],
    ["github_handle_not_found", "collaborator.invite.handle_not_found"],
    ["github_handle_changed", "collaborator.invite.handle_changed"],
    ["user_no_github", "collaborator.invite.no_handle"],
  ] as const)("renders %s with its sentence", (code, key) => {
    expect(inviteOutcomeSentence(code)).toBe(ACCOUNT_COPY[key]);
  });

  it("takes the still-pending sentence from the API only when it has the declared shape", () => {
    const filled =
      "An invitation sent on 2026-12-01 is still open on GitHub; nothing new was sent.";
    expect(inviteOutcomeSentence("still_pending", filled)).toBe(filled);
    expect(inviteOutcomeSentence("still_pending", "<img src=x onerror=alert(1)>")).toBeUndefined();
    expect(inviteOutcomeSentence("still_pending")).toBeUndefined();
  });

  it("is undefined for a code it does not know, a prototype key included", () => {
    expect(inviteOutcomeSentence("not_invitable")).toBeUndefined();
    expect(inviteOutcomeSentence("constructor")).toBeUndefined();
    expect(inviteOutcomeSentence(undefined)).toBeUndefined();
  });
});

describe("inviteCollaborator outcome codes", () => {
  it("returns the code of a successful invite", async () => {
    const fakeFetch = (async () =>
      new Response(
        JSON.stringify({
          code: "sent",
          message: ACCOUNT_COPY["collaborator.invite.sent"],
          github_state: "pending",
          dataset_id: "nm-xyz",
          invitee: "bob",
        }),
        { status: 200 },
      )) as unknown as typeof fetch;
    const out = await inviteCollaborator("nm-xyz", "bob", READ, { fetch: fakeFetch });
    expect(out.code).toBe("sent");
  });

  it("reads a refusal's word from code, not the sentence in error", async () => {
    // nemar-cli's `grantBody`: a refusal carries the sentence in `error` for a released CLI.
    const sentence = ACCOUNT_COPY["collaborator.invite.github_unavailable"];
    const fakeFetch = (async () =>
      new Response(
        JSON.stringify({
          error: sentence,
          code: "github_unavailable",
          message: sentence,
          github_state: null,
          dataset_id: "nm-xyz",
          invitee: "bob",
        }),
        { status: 503, headers: { "Content-Type": "application/json" } },
      )) as unknown as typeof fetch;
    await expect(
      inviteCollaborator("nm-xyz", "bob", READ, { fetch: fakeFetch }),
    ).rejects.toMatchObject({
      name: "DashboardApiError",
      status: 503,
      code: "github_unavailable",
    });
  });
});
