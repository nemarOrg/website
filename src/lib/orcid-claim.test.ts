import { describe, expect, it } from "vitest";
import { ACCOUNT_COPY } from "./account-copy";
import { IDENTITY_CONFLICT_MESSAGES } from "./identity-errors";
import {
  CLAIM_COMPLETED_SENTENCE,
  CLAIM_OFFER_UNSENT_LABEL,
  CLAIM_REFUSAL_CODES,
  claimNextHref,
  claimOfferSentence,
  claimRefusalView,
  nextCodeSent,
  normalizeClaimCode,
  readClaimRequest,
  readClaimVerify,
} from "./orcid-claim";

const ORIGIN = "https://app.nemar.org";

/**
 * The refusal bodies as nemar-cli's claim routes send them (`claimRefusal` in
 * backend/src/routes/auth-orcid.ts, epic #2910 at d60448961): `{ error, message }`, plus
 * `attempts_left` for `code_incorrect`. The `message` is the API's sentence; the page never reads
 * it, so a wrong one here must not change what is shown.
 */
function refusal(error: string, extra: Record<string, unknown> = {}): Record<string, unknown> {
  return { error, message: "the API's own words, never shown", ...extra };
}

describe("claimRefusalView", () => {
  it.each([
    ["orcid_claim_ambiguous", ACCOUNT_COPY["claim.ambiguous"], "stop"],
    ["orcid_claim_unavailable", ACCOUNT_COPY["claim.unavailable"], "stop"],
    ["orcid_pending_expired", ACCOUNT_COPY["claim.expired"], "start_over"],
    ["claim_expired", ACCOUNT_COPY["claim.expired"], "start_over"],
    ["claim_too_many", ACCOUNT_COPY["claim.too_many"], "request_again"],
    ["claim_send_failed", ACCOUNT_COPY["claim.contact_support"], "request_again"],
    ["claim_locked", ACCOUNT_COPY["claim.contact_support"], "stop"],
    ["orcid_in_use", IDENTITY_CONFLICT_MESSAGES.orcid_in_use, "stop"],
  ])("renders %s with its sentence", (code, sentence, step) => {
    expect(claimRefusalView(refusal(code))).toEqual({ code, sentence, step });
  });

  it("covers every declared refusal code", () => {
    // A code added to the list without a sentence would fall through to `unknown`.
    for (const code of CLAIM_REFUSAL_CODES) {
      const body = code === "code_incorrect" ? refusal(code, { attempts_left: 2 }) : refusal(code);
      expect(claimRefusalView(body).code).toBe(code);
    }
    expect(CLAIM_REFUSAL_CODES).toHaveLength(9);
  });

  it("fills the attempts left on a wrong code and keeps the code form", () => {
    expect(claimRefusalView(refusal("code_incorrect", { attempts_left: 3 }))).toEqual({
      code: "code_incorrect",
      sentence: "That code is not correct. Attempts left: 3.",
      step: "retry_code",
    });
  });

  it("offers a new code when the last guess was spent", () => {
    expect(claimRefusalView(refusal("code_incorrect", { attempts_left: 0 }))).toEqual({
      code: "code_incorrect",
      sentence: "That code is not correct. Attempts left: 0.",
      step: "request_again",
    });
  });

  it.each([[undefined], [-1], [1.5], ["3"]])(
    "never shows an unfilled count (attempts_left %j)",
    (left) => {
      const view = claimRefusalView(refusal("code_incorrect", { attempts_left: left }));
      expect(view.sentence).not.toContain("{count}");
      expect(view.sentence).toBe(ACCOUNT_COPY["claim.contact_support"]);
      expect(view.step).toBe("request_again");
    },
  );

  it.each([
    ["a proxy failure", { error: "upstream_unreachable" }],
    ["the Origin refusal", { error: "Origin not allowed" }],
    ["a prototype key", { error: "constructor" }],
    ["no body", undefined],
    ["an array", ["claim_expired"]],
    ["null", null],
  ])("falls back to the neutral sentence for %s", (_name, body) => {
    expect(claimRefusalView(body)).toEqual({
      code: "unknown",
      sentence: ACCOUNT_COPY["claim.contact_support"],
      step: "request_again",
    });
  });

  describe("once a code was sent on this page", () => {
    // The API keeps the earlier code live on a limit, a failed send and anything the page cannot
    // read (a new code retires the old ones only once it is sent), so the code form and its
    // resend button stay.
    const sent = { codeSent: true };

    it.each([
      ["claim_too_many", refusal("claim_too_many"), ACCOUNT_COPY["claim.too_many"]],
      ["claim_send_failed", refusal("claim_send_failed"), ACCOUNT_COPY["claim.contact_support"]],
      [
        "a 502 from the proxy",
        { error: "upstream_unreachable" },
        ACCOUNT_COPY["claim.contact_support"],
      ],
      ["a 500 from verify", { error: "Claim failed" }, ACCOUNT_COPY["claim.contact_support"]],
      ["an unreadable body", undefined, ACCOUNT_COPY["claim.contact_support"]],
    ])("keeps the code form after %s", (_name, body, sentence) => {
      const view = claimRefusalView(body, sent);
      expect(view.sentence).toBe(sentence);
      expect(view.step).toBe("retry_code");
    });

    it("still offers a new code when the last guess spent the code", () => {
      expect(claimRefusalView(refusal("code_incorrect", { attempts_left: 0 }), sent).step).toBe(
        "request_again",
      );
    });

    it.each([
      ["claim_expired", "start_over"],
      ["orcid_pending_expired", "start_over"],
      ["claim_locked", "stop"],
      ["orcid_claim_unavailable", "stop"],
      ["orcid_claim_ambiguous", "stop"],
      ["orcid_in_use", "stop"],
    ])("still ends the claim on %s", (code, step) => {
      expect(claimRefusalView(refusal(code), sent).step).toBe(step);
    });
  });

  it.each([
    ["claim_too_many", refusal("claim_too_many")],
    ["claim_send_failed", refusal("claim_send_failed")],
    ["an unknown refusal", { error: "Claim failed" }],
  ])("offers the send button again after %s when nothing was sent yet", (_name, body) => {
    expect(claimRefusalView(body, { codeSent: false }).step).toBe("request_again");
  });

  it("never shows the API's message in place of the code's sentence", () => {
    for (const code of CLAIM_REFUSAL_CODES) {
      const view = claimRefusalView(refusal(code, { attempts_left: 1 }));
      expect(view.sentence).not.toContain("never shown");
    }
  });
});

describe("nextCodeSent", () => {
  it("keeps the flag only while the code form stays", () => {
    expect(nextCodeSent(true, { step: "retry_code" })).toBe(true);
    expect(nextCodeSent(false, { step: "retry_code" })).toBe(false);
    for (const step of ["request_again", "start_over", "stop"] as const) {
      expect(nextCodeSent(true, { step }), step).toBe(false);
    }
  });

  /** The page's own loop: each refusal is read with the flag, then the flag moves on. */
  function run(bodies: readonly unknown[]): string[] {
    let codeSent = true; // a request answered code_sent: true
    return bodies.map((body) => {
      const view = claimRefusalView(body, { codeSent });
      codeSent = nextCodeSent(codeSent, view);
      return view.step;
    });
  }

  it.each([
    ["claim_too_many", refusal("claim_too_many")],
    ["claim_send_failed", refusal("claim_send_failed")],
    ["an unknown refusal", { error: "Claim failed" }],
  ])("shows the send button, not a spent code's form, after the last guess and %s", (_n, body) => {
    expect(run([refusal("code_incorrect", { attempts_left: 0 }), body])).toEqual([
      "request_again",
      "request_again",
    ]);
  });

  it("keeps a live code's form through a wrong guess and a limit", () => {
    expect(
      run([refusal("code_incorrect", { attempts_left: 3 }), refusal("claim_too_many")]),
    ).toEqual(["retry_code", "retry_code"]);
  });
});

describe("the offer", () => {
  it("says the address is the one on record before anything was sent", () => {
    expect(claimOfferSentence()).toBe(
      "This ORCID iD is listed on an existing NEMAR account. We can send a code to that account’s address, the one on record, to finish linking your ORCID iD.",
    );
    expect(claimOfferSentence("")).toContain(CLAIM_OFFER_UNSENT_LABEL);
  });

  it("names the masked address once the API has given it", () => {
    expect(claimOfferSentence("a****@example.org")).toContain("address, a****@example.org, to");
  });
});

describe("readClaimRequest", () => {
  it("reads a sent code as claim.code_sent with the masked address", () => {
    expect(
      readClaimRequest({
        ok: true,
        masked_email: "a****@example.org",
        code_sent: true,
        message: "We sent a code to a****@example.org. Enter it to finish linking your ORCID iD.",
      }),
    ).toEqual({
      kind: "sent",
      sentence: "We sent a code to a****@example.org. Enter it to finish linking your ORCID iD.",
    });
  });

  it("carries the non-production code echo, and only a six-digit one", () => {
    const base = { ok: true, masked_email: "a****@example.org", code_sent: true, message: null };
    expect(readClaimRequest({ ...base, dev_code: "123456" })).toMatchObject({ devCode: "123456" });
    expect(readClaimRequest({ ...base, dev_code: "<b>1</b>" })).not.toHaveProperty("devCode");
  });

  it("reads a skipped send (outside production) as the offer naming the masked address", () => {
    expect(
      readClaimRequest({
        ok: true,
        masked_email: "a****@example.org",
        code_sent: false,
        message: null,
        dev_skip: "not_allowlisted",
      }),
    ).toEqual({ kind: "skipped", sentence: claimOfferSentence("a****@example.org") });
  });

  it.each([
    ["no ok", { masked_email: "a****@example.org", code_sent: true }],
    ["no masked address", { ok: true, code_sent: true }],
    ["an empty masked address", { ok: true, masked_email: "", code_sent: true }],
    ["no code_sent", { ok: true, masked_email: "a****@example.org" }],
    ["a refusal", { error: "claim_too_many", message: "x" }],
    ["nothing", undefined],
  ])("refuses a body with %s", (_name, body) => {
    expect(readClaimRequest(body)).toBeNull();
  });
});

describe("readClaimVerify", () => {
  it("reads next from a success", () => {
    expect(
      readClaimVerify({
        ok: true,
        user: { id: 1, email: "x", role: "user", status: "verified" },
        next: "/settings",
        message: "x",
      }),
    ).toEqual({ next: "/settings" });
  });

  it("is undefined for anything but a success", () => {
    expect(readClaimVerify({ error: "claim_expired", message: "x" })).toBeUndefined();
    expect(readClaimVerify(null)).toBeUndefined();
  });

  it("shows claim.completed on success", () => {
    expect(CLAIM_COMPLETED_SENTENCE).toBe(ACCOUNT_COPY["claim.completed"]);
  });
});

describe("normalizeClaimCode", () => {
  it("accepts six digits, spaces dropped", () => {
    expect(normalizeClaimCode("123456")).toBe("123456");
    expect(normalizeClaimCode(" 123 456 ")).toBe("123456");
  });

  it.each(["12345", "1234567", "12345a", "", "１２３４５６"])("refuses %j", (raw) => {
    expect(normalizeClaimCode(raw)).toBeNull();
  });
});

describe("claimNextHref", () => {
  it.each([
    ["/dashboard", `${ORIGIN}/dashboard`],
    ["/cli/authorize?user_code=ABCD-EFGH", `${ORIGIN}/cli/authorize?user_code=ABCD-EFGH`],
    ["/settings#compute-access", `${ORIGIN}/settings#compute-access`],
  ])("keeps the same-origin path %s", (next, href) => {
    expect(claimNextHref(next, ORIGIN)).toBe(href);
  });

  it.each([
    ["a protocol-relative URL", "//evil.example/x"],
    ["an absolute URL", "https://evil.example/x"],
    ["a javascript: URL", "javascript:alert(1)"],
    ["a relative path", "dashboard"],
    ["a backslash", "/\\evil.example"],
    ["a leading backslash", "\\\\evil.example"],
    ["an encoded second slash", "/%2Fevil.example"],
    ["an encoded backslash", "/%5Cevil.example"],
    ["a tab", "/\t/evil.example"],
    ["a line break", "/\n/evil.example"],
    ["an encoded line break", "/%0A/evil.example"],
    ["DEL", "/\u007f"],
    ["a malformed escape", "/%E0%A4%A"],
    ["the empty string", ""],
    ["a number", 42],
    ["null", null],
    ["undefined", undefined],
    ["an object", { toString: () => "/dashboard" }],
  ])("lands on /dashboard for %s", (_name, next) => {
    expect(claimNextHref(next, ORIGIN)).toBe(`${ORIGIN}/dashboard`);
  });

  it("always answers on the given origin", () => {
    for (const next of ["/x", "//y", "https://z.example/", null]) {
      expect(new URL(claimNextHref(next, ORIGIN)).origin).toBe(ORIGIN);
    }
  });
});
