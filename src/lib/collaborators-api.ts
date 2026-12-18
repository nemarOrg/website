/**
 * Collaborators API client: list per-dataset collaborators and invite a new
 * one. SSR callers pass `cookieHeader` and hit `api.nemar.org` directly;
 * browser callers go through the same-origin `/api/v1` proxy (see
 * `dashboardApiBase` in `./api-base.ts`) so the session cookie attaches
 * automatically without broadening it to other `*.nemar.org` hosts.
 */
import { ACCOUNT_COPY, type AccountCopyKey, fillCopy } from "./account-copy";
import { dashboardApiBase, readError } from "./api-base";
import type { AuthSession } from "./auth";
import {
  COLLABORATOR_ATTESTATION_REQUIRED,
  type CollaboratorGrant,
} from "./collaborator-attestation";
import { DashboardApiError } from "./dashboard-api";
import { resolveSignal } from "./request-deadline";
import type { Dataset } from "./types";

type Init = {
  readonly signal?: AbortSignal;
  readonly fetch?: typeof fetch;
  readonly cookieHeader?: string;
  /** Abort the request after this many ms. See {@link COLLABORATOR_TIMEOUTS_MS}. */
  readonly timeoutMs?: number;
};

/**
 * How long the API may spend refreshing a listing's GitHub states before it gives up and serves
 * the stored ones with `github_state_stale` (nemar-cli `LISTING_REFRESH_DEADLINE_MS`,
 * backend/src/services/collaborator-reconcile.ts, epic #2910). Written out, not imported: the two
 * repos share no package.
 */
export const BACKEND_LISTING_REFRESH_DEADLINE_MS = 5_000;

/**
 * The list read's deadline: the backend's refresh deadline plus as long again for the D1 reads and
 * the round trip around it. At the plain read's 5 s, a slow GitHub made this page abort at the very
 * moment the API was about to answer with the stored states and the stale note, so the owner saw
 * a load error instead of the list.
 */
export const COLLABORATOR_LIST_TIMEOUT_MS = 10_000;

/**
 * Per-operation request deadlines, exported so the difference between them is
 * a pinned contract rather than loose magic numbers.
 *
 * - `list`: SSRs `/dataset/:id/collaborators`, the page's primary content. Not
 *   a plain D1 read any more: before answering, the API may refresh the rows'
 *   GitHub states for up to {@link BACKEND_LISTING_REFRESH_DEADLINE_MS}, so its
 *   deadline is {@link COLLABORATOR_LIST_TIMEOUT_MS}.
 * - `invite`: grants repo access on the dataset's GitHub repo as well as
 *   writing the row, so it carries a third-party round-trip of its own.
 *   It is a user-initiated click with a spinner, so a longer wait degrades one
 *   form rather than the whole render.
 */
export const COLLABORATOR_TIMEOUTS_MS = {
  list: COLLABORATOR_LIST_TIMEOUT_MS,
  invite: 15_000,
} as const;

/**
 * What GitHub shows for one grant (nemar-cli `COLLABORATOR_GITHUB_STATES`, #2196): `accepted` (a
 * direct collaborator of the repository), `pending` (an open invitation), `expired` (GitHub
 * expired the invitation), `absent` (neither). There is no state for "GitHub could not be read":
 * that is never stored, so the row keeps NULL (never checked) or the last complete read.
 */
export type CollaboratorGithubState = "accepted" | "pending" | "expired" | "absent";

export interface Collaborator {
  readonly username: string;
  /** Null when the person has no GitHub handle on their profile. */
  readonly github_username: string | null;
  readonly access_type: "invited" | "requested";
  readonly granted_at: string;
  readonly granted_by_username: string | null;
  /**
   * As stored by the API (nemar-cli epic #2910). Absent from a backend older than the field; null
   * when never checked. A word this site does not know is passed through as the API sent it.
   */
  readonly github_state?: CollaboratorGithubState | string | null;
  /** When the open invitation was sent, SQLite's `YYYY-MM-DD HH:MM:SS` (UTC); null when unknown. */
  readonly github_invited_at?: string | null;
}

export interface CollaboratorListResponse {
  readonly dataset_id: string;
  readonly collaborators: readonly Collaborator[];
  readonly count: number;
  /**
   * True when GitHub could not be read for this listing: the states are the stored ones, from the
   * last check that completed. Absent from an older backend, read as false.
   */
  readonly github_state_stale?: boolean;
}

/**
 * The label for what GitHub shows about one collaborator, from `collaborator.github.*`: the same
 * rule as nemar-cli's `collaboratorGithubLabel` (src/commands/dataset.ts). A stored state is shown
 * whatever the profile holds now. A null state is "not checked yet", never "has access" or
 * "absent", unless the person has no GitHub handle, in which case there is nothing to check.
 * `pending` names the day the invitation was sent when it is stored, and drops the date otherwise:
 * a placeholder is never shown unfilled.
 *
 * Null when the API did not send the field at all (a backend from before it existed): the page
 * then shows no GitHub state rather than claiming one was never checked.
 */
export function collaboratorGithubLabel(collaborator: Collaborator): string | null {
  if (!Object.hasOwn(collaborator, "github_state")) return null;
  const state = collaborator.github_state ?? null;
  switch (state) {
    case "accepted":
      return ACCOUNT_COPY["collaborator.github.accepted"];
    case "pending": {
      const day = invitationDay(collaborator.github_invited_at);
      return day
        ? fillCopy(ACCOUNT_COPY["collaborator.github.pending"], { date: day })
        : ACCOUNT_COPY["collaborator.github.pending_undated"];
    }
    case "expired":
      return ACCOUNT_COPY["collaborator.github.expired"];
    case "absent":
      return ACCOUNT_COPY["collaborator.github.absent"];
    case null:
      return collaborator.github_username
        ? ACCOUNT_COPY["collaborator.github.unchecked"]
        : ACCOUNT_COPY["collaborator.github.no_handle"];
    default:
      return state;
  }
}

/**
 * The day of a stored invitation time, the way the API's invite answer fills the same `{date}`:
 * the first ten characters of SQLite's UTC timestamp. Undefined for anything that does not start
 * with a calendar date.
 */
function invitationDay(stored: string | null | undefined): string | undefined {
  if (typeof stored !== "string" || !/^\d{4}-\d{2}-\d{2}/.test(stored)) return undefined;
  return stored.slice(0, 10);
}

/** The line under the list when the states shown are the stored ones, or null when they are current. */
export function collaboratorStaleNote(
  response: Pick<CollaboratorListResponse, "github_state_stale">,
): string | null {
  return response.github_state_stale === true
    ? ACCOUNT_COPY["collaborator.github.stale_note"]
    : null;
}

/**
 * The sentence for each `code` of `POST /datasets/:id/invite`: nemar-cli's
 * `COLLABORATOR_INVITE_COPY`, plus its attestation refusal (`COLLABORATOR_ATTESTATION_REQUIRED`,
 * a 400 answered before any grant is looked at). Each invite sentence says whether anything was
 * sent, because GitHub mails the invitee.
 */
const INVITE_OUTCOME_COPY: Readonly<Record<string, AccountCopyKey>> = {
  sent: "collaborator.invite.sent",
  resent: "collaborator.invite.resent",
  still_pending: "collaborator.invite.still_pending",
  already_accepted: "collaborator.invite.already_accepted",
  github_unavailable: "collaborator.invite.github_unavailable",
  github_refused: "collaborator.invite.github_refused",
  github_handle_not_found: "collaborator.invite.handle_not_found",
  github_handle_changed: "collaborator.invite.handle_changed",
  user_no_github: "collaborator.invite.no_handle",
  collaborator_access_differs: "collaborator.access.differs",
  grant_removed: "collaborator.invite.grant_removed",
  // The 400 for an invite without the current attestation version (a page loaded before the
  // version moved, or a scripted request), shown in the form's status line.
  [COLLABORATOR_ATTESTATION_REQUIRED]: "collaborator.attestation.required",
};

/**
 * Another sentence a code may carry in its `message`: `collaborator_access_differs` says
 * `collaborator.access.missing` when the collaborator has no tier recorded (nemar-cli
 * `accessConflict`, backend/src/services/collaborator-grants.ts). Taken only when the message is
 * that sentence exactly.
 */
const INVITE_OUTCOME_ALTERNATES: Readonly<Record<string, readonly AccountCopyKey[]>> = {
  collaborator_access_differs: ["collaborator.access.missing"],
};

/**
 * The sentence for an invite answer's `code`, or undefined for a code this site does not know.
 *
 * `still_pending` carries the day the open invitation was sent, which the answer does not send on
 * its own: the API's `message` is that same sentence with the day filled, so it is used when it
 * has exactly the declared shape, and nothing is shown from it otherwise. A code with an
 * alternate sentence (`INVITE_OUTCOME_ALTERNATES`) shows it when the `message` is exactly it.
 */
export function inviteOutcomeSentence(
  code: string | null | undefined,
  serverMessage?: unknown,
): string | undefined {
  if (!code || !Object.hasOwn(INVITE_OUTCOME_COPY, code)) return undefined;
  const alternate = (INVITE_OUTCOME_ALTERNATES[code] ?? [])
    .map((key) => ACCOUNT_COPY[key])
    .find((sentence) => sentence === serverMessage);
  if (alternate) return alternate;
  const template = ACCOUNT_COPY[INVITE_OUTCOME_COPY[code]];
  if (!/\{\w+\}/.test(template)) return template;
  return typeof serverMessage === "string" && filledFrom(template, serverMessage)
    ? serverMessage
    : undefined;
}

/** Whether `text` is `template` with each `{name}` filled by a short run of non-empty text. */
function filledFrom(template: string, text: string): boolean {
  const pattern = template
    .split(/\{\w+\}/)
    .map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
    .join("[^\\n]{1,40}");
  return new RegExp(`^${pattern}$`).test(text);
}

export async function listCollaborators(
  datasetId: string,
  init: Init = {},
): Promise<CollaboratorListResponse> {
  const fetchImpl = init.fetch ?? fetch;
  const headers: Record<string, string> = { Accept: "application/json" };
  if (init.cookieHeader) headers.Cookie = init.cookieHeader;
  const res = await fetchImpl(
    `${dashboardApiBase(init.cookieHeader)}/datasets/${encodeURIComponent(datasetId)}/collaborators`,
    {
      method: "GET",
      headers,
      credentials: "include",
      signal: resolveSignal(init, COLLABORATOR_TIMEOUTS_MS.list),
    },
  );
  if (!res.ok) {
    const detail = await readError(res);
    throw new DashboardApiError(
      `Could not list collaborators: ${detail.message ?? res.statusText}`,
      res.status,
      detail.code,
    );
  }
  return (await res.json()) as CollaboratorListResponse;
}

export interface InviteResponse {
  readonly message: string;
  readonly dataset_id: string;
  readonly invitee: string;
  /** What the invite did on GitHub (nemar-cli epic #2910); absent from an older backend. */
  readonly code?: string;
  readonly github_state?: CollaboratorGithubState | null;
}

/**
 * Invite a collaborator by NEMAR username via POST /datasets/:id/invite, with the access tier and
 * the owner's attestation version (`inviteGrant` in ./collaborator-attestation.ts builds both).
 * The API refuses an invite without the current version: 400, `code: "attestation_required"`.
 */
export async function inviteCollaborator(
  datasetId: string,
  username: string,
  grant: CollaboratorGrant,
  init: Init = {},
): Promise<InviteResponse> {
  const fetchImpl = init.fetch ?? fetch;
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    Accept: "application/json",
  };
  if (init.cookieHeader) headers.Cookie = init.cookieHeader;
  const res = await fetchImpl(
    `${dashboardApiBase(init.cookieHeader)}/datasets/${encodeURIComponent(datasetId)}/invite`,
    {
      method: "POST",
      headers,
      credentials: "include",
      body: JSON.stringify({
        username,
        access: grant.access,
        attestation: { version: grant.attestation.version },
      }),
      signal: resolveSignal(init, COLLABORATOR_TIMEOUTS_MS.invite),
    },
  );
  if (!res.ok) throw await inviteRefusal(res);
  return (await res.json()) as InviteResponse;
}

/** A refused invite: the server's `code` and the sentence it sent, as read by `inviteRefusal`. */
export class InviteRefusedError extends DashboardApiError {
  /** The answer's `message`, else its `error` when that is a sentence; undefined when neither. */
  readonly serverMessage?: string;
  constructor(message: string, status: number, code?: string, serverMessage?: string) {
    super(message, status, code);
    this.name = "DashboardApiError";
    this.serverMessage = serverMessage;
  }
}

/**
 * Read a refused invite. The outcome word is in `code`; refusals from before the codes existed put
 * a word in `error` instead (`not_invitable`), and the route's own refusals (403, 404, the schema
 * 400) send only a sentence in `error`. The sentence is `message` when sent, else that `error`
 * sentence, else the status text.
 */
async function inviteRefusal(res: Response): Promise<InviteRefusedError> {
  let body: Record<string, unknown> = {};
  try {
    const parsed: unknown = await res.json();
    if (parsed && typeof parsed === "object") body = parsed as Record<string, unknown>;
  } catch (err) {
    if (!(err instanceof SyntaxError)) throw err;
  }
  const text = (key: string): string | undefined =>
    typeof body[key] === "string" && (body[key] as string).length > 0
      ? (body[key] as string)
      : undefined;
  const error = text("error");
  // A word (`not_invitable`) is a code; anything with a space is a sentence.
  const errorIsWord = error !== undefined && /^[a-z0-9_]+$/.test(error);
  const serverMessage = text("message") ?? (errorIsWord ? undefined : error);
  return new InviteRefusedError(
    `Invite failed: ${serverMessage ?? res.statusText}`,
    res.status,
    text("code") ?? (errorIsWord ? error : undefined),
    serverMessage,
  );
}

/**
 * True when the caller is allowed to add/remove collaborators on this
 * dataset. Mirrors the owner-or-admin gate enforced on the backend.
 *
 * Username is derived from the email local part because the backend session
 * payload does not yet expose a dedicated `username` field (nemar-cli#572).
 * When #572 ships, replace `session.user.email.split("@")[0]` with
 * `session.user.username`.
 */
export function isCollaboratorManager(
  session: AuthSession | null,
  dataset: Pick<Dataset, "owner_username">,
): boolean {
  if (!session) return false;
  if (session.user.role === "admin") return true;
  const username = session.user.email.split("@")[0] ?? "";
  return Boolean(dataset.owner_username) && username === dataset.owner_username;
}
