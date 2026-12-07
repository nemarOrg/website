/**
 * The claim page's logic (`/auth/orcid/claim`; nemar-cli ADR 0170, #2691, PR #2970).
 *
 * A person who signs in with ORCID as an iD that one existing account lists, with no ORCID sign-in
 * record behind it, is redirected by the API's callback to this page with the signed pending
 * cookie. The page makes two calls through the same-origin `/api/v1` proxy, which carries that
 * cookie; no body ever names an account or an address:
 *
 *   POST /api/v1/auth/orcid/claim/request   no body    -> { ok, masked_email, code_sent, message, dev_code?, dev_skip? }
 *   POST /api/v1/auth/orcid/claim/verify    { code }   -> { ok, user, next, message } plus the session cookie
 *
 * Every refusal is `{ error, message, attempts_left? }`. This module reads those bodies and decides
 * what the page shows; the page script only moves nodes. Sentences come from `./account-copy.ts`
 * (`claim.*`) and, for `orcid_in_use`, from `./identity-errors.ts`, the same mapping as nemar-cli's
 * `ACCOUNT_CLAIM_COPY_KEYS` (shared/contract/account-claim.ts). The server's own `message` is
 * never rendered: the code decides the sentence.
 */

import { ACCOUNT_COPY, type AccountCopyKey, fillCopy } from "./account-copy";
import { IDENTITY_CONFLICT_MESSAGES } from "./identity-errors";

/** The two routes, under the site's `/api/v1` proxy. */
export const CLAIM_REQUEST_PATH = "/api/v1/auth/orcid/claim/request";
export const CLAIM_VERIFY_PATH = "/api/v1/auth/orcid/claim/verify";

/** Where a claim lands when the API names no usable `next` (the API's own default). */
export const CLAIM_DEFAULT_NEXT = "/dashboard";

/**
 * Every refusal code of the two routes (nemar-cli `accountClaimErrorCodeSchema`).
 */
export const CLAIM_REFUSAL_CODES = [
  "orcid_claim_ambiguous",
  "orcid_claim_unavailable",
  "orcid_pending_expired",
  "claim_expired",
  "code_incorrect",
  "claim_too_many",
  "claim_send_failed",
  "claim_locked",
  "orcid_in_use",
] as const;
export type ClaimRefusalCode = (typeof CLAIM_REFUSAL_CODES)[number];

/**
 * The `claim.*` sentence for each refusal that has one; `orcid_in_use` reads the identity one.
 * The same table as nemar-cli's `ACCOUNT_CLAIM_COPY_KEYS`, which `test/identity-contract-drift.test.ts`
 * holds it to.
 */
export const CLAIM_REFUSAL_COPY: Readonly<
  Record<Exclude<ClaimRefusalCode, "orcid_in_use">, AccountCopyKey>
> = {
  orcid_claim_ambiguous: "claim.ambiguous",
  orcid_claim_unavailable: "claim.unavailable",
  orcid_pending_expired: "claim.expired",
  claim_expired: "claim.expired",
  code_incorrect: "claim.code_incorrect",
  claim_too_many: "claim.too_many",
  claim_send_failed: "claim.contact_support",
  claim_locked: "claim.contact_support",
};

/**
 * What the page offers after a refusal:
 *
 * - `retry_code`: the code form stays, with its "send a new code" button; the person types again.
 * - `request_again`: the send button comes back (the code is spent, or nothing was sent yet).
 * - `start_over`: the claim cannot be finished; sign in with ORCID again.
 * - `stop`: nothing on this page can help; the sentence names support.
 */
export type ClaimNextStep = "retry_code" | "request_again" | "start_over" | "stop";

export interface ClaimRefusalView {
  /** The refusal code as the API sent it, or `unknown` for anything else. */
  readonly code: ClaimRefusalCode | "unknown";
  readonly sentence: string;
  readonly step: ClaimNextStep;
}

const STEP: Readonly<Record<ClaimRefusalCode, ClaimNextStep>> = {
  // The cookie is gone or names no claim, or the account changed: only a new ORCID sign-in helps.
  orcid_pending_expired: "start_over",
  claim_expired: "start_over",
  // Overwritten below by attempts_left.
  code_incorrect: "retry_code",
  // Limits and a failed send leave the claim open: the button can be pressed again later. Once a
  // code was sent, the earlier code is still live, so the code form stays (`keepsEarlierCode`).
  claim_too_many: "request_again",
  claim_send_failed: "request_again",
  // Each of these sentences names support, and no click here changes the answer.
  orcid_claim_ambiguous: "stop",
  orcid_claim_unavailable: "stop",
  claim_locked: "stop",
  orcid_in_use: "stop",
};

function isRefusalCode(value: unknown): value is ClaimRefusalCode {
  return typeof value === "string" && (CLAIM_REFUSAL_CODES as readonly string[]).includes(value);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** What the page knows about its own session when a refusal arrives. */
export interface ClaimPageState {
  /** A code was sent earlier on this page (a request answered `code_sent: true`). */
  readonly codeSent: boolean;
}

/**
 * The step for a refusal that leaves the claim open but says nothing about the code already sent:
 * a limit (`claim_too_many`), a failed send (`claim_send_failed`), or anything the page cannot
 * read (a proxy 502, a 500 from verify). The API keeps an earlier code live in each of those
 * cases (a new code retires the old ones only once it is sent), so a page that already sent one
 * keeps the code form and its resend button; a page that has not offers the send button again.
 */
function keepsEarlierCode(state: ClaimPageState): ClaimNextStep {
  return state.codeSent ? "retry_code" : "request_again";
}

/**
 * The view of a refused call: the sentence for its `error`, and what the page offers next.
 *
 * `code_incorrect` fills `{count}` from `attempts_left` (an integer from 0); at 0 the code is spent
 * and the page offers a new one. A body that is not a refusal this contract declares (a proxy
 * error, `Origin not allowed`, an unreadable body) gets `claim.contact_support`, because the page
 * cannot tell what happened; see {@link keepsEarlierCode} for what stays on screen.
 */
export function claimRefusalView(
  body: unknown,
  state: ClaimPageState = { codeSent: false },
): ClaimRefusalView {
  const code = isRecord(body) ? body.error : undefined;
  if (!isRefusalCode(code)) {
    return {
      code: "unknown",
      sentence: ACCOUNT_COPY["claim.contact_support"],
      step: keepsEarlierCode(state),
    };
  }
  if (code === "orcid_in_use") {
    return { code, sentence: IDENTITY_CONFLICT_MESSAGES.orcid_in_use, step: STEP[code] };
  }
  if (code === "code_incorrect") {
    const left = isRecord(body) ? body.attempts_left : undefined;
    if (typeof left !== "number" || !Number.isInteger(left) || left < 0) {
      // The API always sends the count with this code; without it the sentence cannot be filled.
      return {
        code,
        sentence: ACCOUNT_COPY["claim.contact_support"],
        step: keepsEarlierCode(state),
      };
    }
    return {
      code,
      sentence: fillCopy(ACCOUNT_COPY[CLAIM_REFUSAL_COPY[code]], { count: String(left) }),
      step: left > 0 ? "retry_code" : "request_again",
    };
  }
  const step =
    code === "claim_too_many" || code === "claim_send_failed"
      ? keepsEarlierCode(state)
      : STEP[code];
  return { code, sentence: ACCOUNT_COPY[CLAIM_REFUSAL_COPY[code]], step };
}

/**
 * Whether the page still holds a live code after a refusal. Only `retry_code` keeps the code form
 * on screen, so only it keeps the flag; every other step (the code was spent, nothing was sent, or
 * the claim ended) clears it. Without the reset, a spent code's form would come back on the next
 * limit or unknown refusal, and typing into it could only end the claim with `claim_expired`.
 * A request that answers `code_sent: true` sets the flag again.
 */
export function nextCodeSent(previous: boolean, view: Pick<ClaimRefusalView, "step">): boolean {
  return view.step === "retry_code" ? previous : false;
}

/**
 * What the offer says before anything was sent. The masked address is known only from the request
 * route's answer, and that route sends the code, so the first offer cannot name it: `{label}` is
 * filled with these words, and the masked address is shown once the request answers.
 */
export const CLAIM_OFFER_UNSENT_LABEL = "the one on record";

/** The offer, with the masked address when it is known. */
export function claimOfferSentence(maskedEmail?: string): string {
  return fillCopy(ACCOUNT_COPY["claim.offer"], {
    label: maskedEmail && maskedEmail.length > 0 ? maskedEmail : CLAIM_OFFER_UNSENT_LABEL,
  });
}

/** A successful request, read. */
export type ClaimRequestView =
  /** A code was sent; `devCode` is the non-production echo for a synthetic address. */
  | { readonly kind: "sent"; readonly sentence: string; readonly devCode?: string }
  /** Outside production, an address that is not synthetic: nothing was stored or sent. */
  | { readonly kind: "skipped"; readonly sentence: string };

/**
 * Read a 200 answer of the request route. Null when the body is not that shape (the page then
 * shows the neutral refusal, rather than claiming a code was sent).
 */
export function readClaimRequest(body: unknown): ClaimRequestView | null {
  if (!isRecord(body) || body.ok !== true) return null;
  const masked = body.masked_email;
  if (typeof masked !== "string" || masked.length === 0) return null;
  if (body.code_sent === true) {
    const devCode =
      typeof body.dev_code === "string" && /^\d{6}$/.test(body.dev_code)
        ? body.dev_code
        : undefined;
    return {
      kind: "sent",
      sentence: fillCopy(ACCOUNT_COPY["claim.code_sent"], { label: masked }),
      ...(devCode ? { devCode } : {}),
    };
  }
  if (body.code_sent === false) {
    return { kind: "skipped", sentence: claimOfferSentence(masked) };
  }
  return null;
}

/** The code the verify route accepts: six digits (nemar-cli `accountClaimVerifyRequestSchema`). */
export function normalizeClaimCode(raw: string): string | null {
  const code = raw.replace(/\s+/g, "");
  return /^\d{6}$/.test(code) ? code : null;
}

/** C0 controls, DEL and the backslash. */
// biome-ignore lint/suspicious/noControlCharactersInRegex: matching control characters is the point.
const UNSAFE_PATH_CHARACTER = /[\u0000-\u001f\u007f\\]/;

/**
 * Where the browser goes after a claim: `next` from the verify answer when it is a same-origin
 * path, as an absolute URL on `origin`; `/dashboard` on `origin` otherwise.
 *
 * A usable `next` is a string that starts with exactly one `/`, holds no control character and no
 * backslash, raw or once decoded. The API's `safeNextPath` already
 * holds `next` to those rules; this is the page refusing to trust that, because the value decides
 * where a freshly signed-in browser is sent.
 */
export function claimNextHref(next: unknown, origin: string): string {
  const fallback = new URL(CLAIM_DEFAULT_NEXT, origin).href;
  if (typeof next !== "string" || !isSamePath(next)) return fallback;
  let decoded: string;
  try {
    decoded = decodeURIComponent(next);
  } catch {
    return fallback;
  }
  if (!isSamePath(decoded)) return fallback;
  // A single leading `/` with no backslash or control character is a path on `origin` by
  // construction, so the result needs no second origin check.
  return new URL(next, origin).href;
}

function isSamePath(value: string): boolean {
  return value.startsWith("/") && !value.startsWith("//") && !UNSAFE_PATH_CHARACTER.test(value);
}

/** Shown while the browser moves on after a claim succeeded. */
export const CLAIM_COMPLETED_SENTENCE = ACCOUNT_COPY["claim.completed"];

/** Read the `next` of a 200 verify answer; undefined when the body is not that shape. */
export function readClaimVerify(body: unknown): { readonly next: unknown } | undefined {
  if (!isRecord(body) || body.ok !== true) return undefined;
  return { next: body.next };
}
