/**
 * OpenNeuro mirror status: the public `GET /stats/openneuro-mirror` (time to publish and
 * availability, aggregates only, cached 300 s by the API) that the landing page's status card
 * reads, and the admin `GET /admin/imports/held` (every held mirror publication request) that
 * `/admin/imports` lists. Epic nemarOrg/nemar-cli#2713, issue nemarOrg/nemar-cli#2718.
 *
 * The response shapes below are a hand copy of nemar-cli `shared/contract/publish-metrics.ts`
 * (`OpenNeuroMirrorStats`, `HeldImport`, `HeldImportsResponse`, `HELD_CAUSES`) as of commit
 * 5c8266ef on `feature/issue-2713-epic-openneuro-24h`. This site never imports nemar-cli code;
 * a change there is copied here by hand, and `test/publish-metrics-contract-drift.test.ts` fails
 * when the two differ.
 *
 * Every figure the backend cannot know is `null` there and renders as "unknown" here, never 0.
 * A 404 from either route means the API predates the routes: the card hides itself and the admin
 * section says the list is not yet available. Any other failure, or a body that does not have the
 * declared shape, throws, so it can never be drawn as zeros.
 *
 * Browser-safe: it imports nothing server-only. Server callers pass `apiFetch` (ADR 0026).
 */
import { apiBase, dashboardApiBase, readError } from "./api-base";
import { DashboardApiError } from "./dashboard-api";
import { resolveSignal } from "./request-deadline";

// ---------------------------------------------------------------------------
// Contract (hand copy, see the file header)
// ---------------------------------------------------------------------------

/** Ten counts: [0, 10%), [10%, 20%) ... [80%, 90%), [90%, 100%]. */
export type Deciles = [
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
];

export interface PublishBuckets {
  under_6h: number;
  "6h_to_24h": number;
  over_24h: number;
  /** Published in the window, but when its clock started is not known. Never zero hours. */
  unknown: number;
}

/** `GET /stats/openneuro-mirror`: aggregates only, over the mirrors that are public now. */
export interface OpenNeuroMirrorStats {
  generated_at: string;
  window_days: number;
  target_hours: number;
  measured_since: string | null;
  time_to_publish: {
    buckets: PublishBuckets;
    median_hours: number | null;
    p90_hours: number | null;
  };
  availability: {
    mirrors: number;
    complete: number;
    under_90_pct: number;
    incomplete_90_pct_or_more: number;
    unknown: number;
    pct_bytes_deciles: Deciles;
    generated_at_age_hours: { median: number | null; oldest: number | null };
  };
}

export const HELD_CAUSES = [
  "unread-format",
  "image-or-document",
  "dates",
  "bids-pending",
  "bids-failed",
  "scrub-needed",
  "direct-identifier",
  "photo-or-face",
  "no-rule",
  "release-gate",
  "screen-missing",
  "license-unknown",
  "pending",
] as const;
export type HeldCause = (typeof HELD_CAUSES)[number];

/** One held mirror request, as `GET /admin/imports/held` lists it. */
export interface HeldImport {
  dataset_id: string;
  request_id: number;
  source_id: string | null;
  status: "requested" | "blocked" | "denied";
  cause: HeldCause;
  /** The word behind the cause, as the server last stamped it; null when none was stamped. */
  held_detail: string | null;
  held_since: string;
  hours_held: number;
  snapshot_created_at: string | null;
  hours_since_snapshot: number | null;
  screen_state: string | null;
  acknowledged: boolean;
  acknowledged_automatically: boolean;
  job_status: string | null;
  data_verified: boolean;
}

/** `GET /admin/imports/held`: every held mirror request, longest held first. */
export interface HeldImportsResponse {
  generated_at: string;
  held: HeldImport[];
}

/**
 * A held row as this site reads it: the contract's `HeldImport`, except that `status` and `cause`
 * may be words added to the contract after this copy. They are shown as their wire word rather
 * than refusing the whole list.
 */
export type HeldImportRow = Omit<HeldImport, "status" | "cause"> & {
  status: string;
  cause: string;
};

export interface HeldImportsList {
  generated_at: string;
  held: HeldImportRow[];
}

/** The statuses the contract names, every one of them (checked at compile time below). */
export const HELD_STATUSES = [
  "requested",
  "blocked",
  "denied",
] as const satisfies readonly HeldImport["status"][];
// Fails to compile when the contract's status union gains a member this list lacks.
const heldStatusesExhaustive: Exclude<
  HeldImport["status"],
  (typeof HELD_STATUSES)[number]
> extends never
  ? true
  : never = true;
void heldStatusesExhaustive;

// ---------------------------------------------------------------------------
// Words (declared once; the card and the admin section read them from here)
// ---------------------------------------------------------------------------

export const UNKNOWN = "unknown";
export const OBSERVABILITY_URL = "https://dashboard.nemar.org/observability/";
export const HELD_NOT_AVAILABLE =
  "The held-import list is not yet available: the API does not serve it yet.";

/** Short admin labels for each held cause; the wire word is shown beside a cause not listed. */
export const HELD_CAUSE_LABELS: Readonly<Record<HeldCause, string>> = {
  "unread-format": "Unread format",
  "image-or-document": "Image or document files",
  dates: "Recording dates",
  "bids-pending": "BIDS validation running",
  "bids-failed": "BIDS validation failed",
  "scrub-needed": "Scrub needed",
  "direct-identifier": "Direct identifier",
  "photo-or-face": "Photo or face",
  "no-rule": "No rule covers it",
  "release-gate": "Release gate",
  "screen-missing": "No current screen",
  "license-unknown": "License unknown",
  pending: "Waiting for the release",
};

/** Short admin labels for each held request status; an unlisted status is shown as its word. */
export const HELD_STATUS_LABELS: Readonly<Record<(typeof HELD_STATUSES)[number], string>> = {
  requested: "Requested",
  blocked: "Blocked",
  denied: "Held by the importer",
};

export function heldStatusLabel(status: string): string {
  return (HELD_STATUS_LABELS as Readonly<Record<string, string>>)[status] ?? status;
}

export function heldCauseLabel(cause: string): string {
  return (HELD_CAUSE_LABELS as Readonly<Record<string, string>>)[cause] ?? cause;
}

// ---------------------------------------------------------------------------
// Guards
// ---------------------------------------------------------------------------

const isObj = (x: unknown): x is Record<string, unknown> =>
  typeof x === "object" && x !== null && !Array.isArray(x);
const isCount = (x: unknown): x is number => typeof x === "number" && Number.isInteger(x) && x >= 0;
const isNumOrNull = (x: unknown): x is number | null =>
  x === null || (typeof x === "number" && Number.isFinite(x));
const isStrOrNull = (x: unknown): x is string | null => x === null || typeof x === "string";

/** The stats body, or null when it does not have the declared shape. */
export function readMirrorStats(body: unknown): OpenNeuroMirrorStats | null {
  if (!isObj(body)) return null;
  const t = body.time_to_publish;
  const a = body.availability;
  if (typeof body.generated_at !== "string" || !isStrOrNull(body.measured_since)) return null;
  if (!isCount(body.window_days) || !isCount(body.target_hours)) return null;
  if (!isObj(t) || !isObj(t.buckets) || !isObj(a)) return null;
  const b = t.buckets;
  if (![b.under_6h, b["6h_to_24h"], b.over_24h, b.unknown].every(isCount)) return null;
  if (!isNumOrNull(t.median_hours) || !isNumOrNull(t.p90_hours)) return null;
  if (
    ![a.mirrors, a.complete, a.under_90_pct, a.incomplete_90_pct_or_more, a.unknown].every(isCount)
  )
    return null;
  // The four availability counts partition the mirrors; a body where they do not is not drawn.
  const n = a as Record<
    "mirrors" | "complete" | "under_90_pct" | "incomplete_90_pct_or_more" | "unknown",
    number
  >;
  if (n.complete + n.under_90_pct + n.incomplete_90_pct_or_more + n.unknown !== n.mirrors)
    return null;
  const d = a.pct_bytes_deciles;
  if (!Array.isArray(d) || d.length !== 10 || !d.every(isCount)) return null;
  const age = a.generated_at_age_hours;
  if (!isObj(age) || !isNumOrNull(age.median) || !isNumOrNull(age.oldest)) return null;
  return body as unknown as OpenNeuroMirrorStats;
}

/**
 * One held row, every field checked. The status and the cause are any non-empty word: one added
 * to the contract after this copy is shown as its wire word (`heldStatusLabel`,
 * `heldCauseLabel`) rather than refusing the whole list.
 */
function readHeldImport(x: unknown): HeldImportRow | null {
  if (!isObj(x)) return null;
  if (typeof x.dataset_id !== "string" || x.dataset_id === "") return null;
  if (!isCount(x.request_id)) return null;
  if (typeof x.status !== "string" || x.status === "") return null;
  if (typeof x.cause !== "string" || x.cause === "") return null;
  if (typeof x.held_since !== "string") return null;
  if (typeof x.hours_held !== "number" || !Number.isFinite(x.hours_held)) return null;
  if (
    ![x.source_id, x.held_detail, x.snapshot_created_at, x.screen_state, x.job_status].every(
      isStrOrNull,
    )
  )
    return null;
  if (!isNumOrNull(x.hours_since_snapshot)) return null;
  if (
    ![x.acknowledged, x.acknowledged_automatically, x.data_verified].every(
      (v) => typeof v === "boolean",
    )
  )
    return null;
  return x as unknown as HeldImportRow;
}

/** The held-list body, or null when it does not have the declared shape. */
export function readHeldImports(body: unknown): HeldImportsList | null {
  if (!isObj(body) || typeof body.generated_at !== "string" || !Array.isArray(body.held))
    return null;
  const held: HeldImportRow[] = [];
  for (const item of body.held) {
    const row = readHeldImport(item);
    if (!row) return null;
    held.push(row);
  }
  return { generated_at: body.generated_at, held };
}

// ---------------------------------------------------------------------------
// Fetch
// ---------------------------------------------------------------------------

type MirrorFetch = (url: string, init?: RequestInit) => Promise<Response>;

type Init = {
  readonly signal?: AbortSignal;
  readonly fetch?: MirrorFetch;
  readonly cookieHeader?: string;
  readonly timeoutMs?: number;
  readonly baseUrl?: string;
};

function headersFor(init: Init): Record<string, string> {
  const headers: Record<string, string> = { Accept: "application/json" };
  if (init.cookieHeader) headers.Cookie = init.cookieHeader;
  return headers;
}

async function failure(res: Response, action: string): Promise<DashboardApiError> {
  const detail = await readError(res);
  return new DashboardApiError(
    `Could not ${action}: ${detail.message ?? detail.code ?? res.statusText}`,
    res.status,
    detail.code,
  );
}

/**
 * The public mirror statistics, or null when the API does not serve the route yet (404).
 * Throws on any other failure and on a body without the declared shape.
 */
export async function fetchMirrorStats(init: Init = {}): Promise<OpenNeuroMirrorStats | null> {
  const fetchImpl = init.fetch ?? fetch;
  const res = await fetchImpl(`${init.baseUrl ?? apiBase()}/stats/openneuro-mirror`, {
    method: "GET",
    headers: headersFor(init),
    signal: resolveSignal(init),
  });
  if (res.status === 404) return null;
  if (!res.ok) throw await failure(res, "load the OpenNeuro mirror statistics");
  const stats = readMirrorStats(await res.json());
  if (!stats)
    throw new DashboardApiError(
      "Could not load the OpenNeuro mirror statistics: the response was unreadable.",
      502,
    );
  return stats;
}

/**
 * What the landing page's card read came to: `shown` (figures), `absent` (404: the API does not
 * serve the route yet, a steady state that may be cached as long as the rest of the page), or
 * `failed` (any other failure, logged; the page must not keep it at the edge for long).
 */
export type MirrorCardState = "shown" | "absent" | "failed";

export interface MirrorCardLoad {
  readonly stats: OpenNeuroMirrorStats | null;
  readonly state: MirrorCardState;
}

/** The landing page's read of the card: never throws; a failure is logged and hides the card. */
export async function loadMirrorCard(
  init: Init = {},
  log: (message: string) => void = console.warn,
): Promise<MirrorCardLoad> {
  try {
    const stats = await fetchMirrorStats(init);
    return stats ? { stats, state: "shown" } : { stats: null, state: "absent" };
  } catch (err) {
    log(
      `[index] OpenNeuro mirror card unavailable: ${err instanceof Error ? err.message : String(err)}`,
    );
    return { stats: null, state: "failed" };
  }
}

export type HeldImportsResult =
  | { readonly kind: "ok"; readonly response: HeldImportsList }
  | { readonly kind: "not-available" }
  | { readonly kind: "error"; readonly message: string };

/**
 * The held mirror requests, through the admin's own session (the cookie on the server, the
 * same-origin proxy in the browser). Never throws: a 404 is `not-available`, anything else that
 * fails is `error` with a sentence.
 */
export async function fetchHeldImports(init: Init = {}): Promise<HeldImportsResult> {
  const fetchImpl = init.fetch ?? fetch;
  try {
    const res = await fetchImpl(
      `${init.baseUrl ?? dashboardApiBase(init.cookieHeader)}/admin/imports/held`,
      {
        method: "GET",
        headers: headersFor(init),
        credentials: "include",
        signal: resolveSignal(init),
      },
    );
    if (res.status === 404) return { kind: "not-available" };
    if (!res.ok)
      return { kind: "error", message: (await failure(res, "list held imports")).message };
    const response = readHeldImports(await res.json());
    if (!response)
      return {
        kind: "error",
        message: "Could not list held imports: the response was unreadable.",
      };
    return { kind: "ok", response };
  } catch (err) {
    return {
      kind: "error",
      message: `Could not list held imports: ${err instanceof Error ? err.message : String(err)}`,
    };
  }
}

// ---------------------------------------------------------------------------
// View models
// ---------------------------------------------------------------------------

/** An ISO time as an absolute UTC date and time ("Dec 3, 2026, 8:00 PM UTC"); empty when unreadable. */
export function formatUtc(iso: string): string {
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return "";
  return `${d.toLocaleString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "UTC",
  })} UTC`;
}

/** Hours as people read them: one decimal under 10, whole hours above; unknown for null. */
export function formatHours(hours: number | null): string {
  if (hours === null || !Number.isFinite(hours) || hours < 0) return UNKNOWN;
  const value = hours < 10 ? hours.toFixed(1) : String(Math.round(hours));
  return `${value} ${value === "1.0" ? "hour" : "hours"}`;
}

/**
 * A share in words, the same string the observability dashboard prints for the same numbers (its
 * `partShare`, nemar-observability `src/routes/dashboard/format.ts`): one decimal, "<0.1%" for a
 * small nonzero part, ">99.9%" for a part short of the whole, no space before the sign. Unknown,
 * never 0, when nothing was measured (nemar-cli ADR 0054).
 */
export function formatShare(part: number, whole: number): string {
  if (!(whole > 0)) return UNKNOWN;
  if (Math.abs(whole - part) <= whole * 1e-9) return "100%";
  const p = (part / whole) * 100;
  if (part > 0 && p < 0.1) return "<0.1%";
  if (part < whole && p > 99.9) return ">99.9%";
  return `${(Math.round(p * 10) / 10).toLocaleString("en-US")}%`;
}

/** A count with thousands separators, as the observability dashboard prints one. */
function count(n: number): string {
  return n.toLocaleString("en-US");
}

export interface MirrorCardView {
  readonly windowDays: number;
  readonly targetHours: number;
  /** Share of the timed first imports published within the target. */
  readonly withinTarget: string;
  /** "1,120 of 1,130 published mirrors timed", the coverage beside the share. */
  readonly withinTargetCoverage: string;
  readonly medianHours: string;
  /** Share of the measured mirrors with every byte present. */
  readonly complete: string;
  /** "880 of 905 measured", the observability dashboard's phrase. */
  readonly completeCoverage: string;
  readonly generatedAt: string;
}

/** The card's words from the stats; names no dataset because the stats name none. */
export function mirrorCardView(stats: OpenNeuroMirrorStats): MirrorCardView {
  const b = stats.time_to_publish.buckets;
  const within = b.under_6h + b["6h_to_24h"];
  const timed = within + b.over_24h;
  const published = timed + b.unknown;
  const a = stats.availability;
  const measured = Math.max(0, a.mirrors - a.unknown);
  return {
    windowDays: stats.window_days,
    targetHours: stats.target_hours,
    withinTarget: formatShare(within, timed),
    withinTargetCoverage:
      published === 0
        ? `no mirrors published in the last ${stats.window_days} days`
        : `${count(timed)} of ${count(published)} published mirrors timed`,
    medianHours: formatHours(stats.time_to_publish.median_hours),
    complete: formatShare(a.complete, measured),
    completeCoverage: `${count(measured)} of ${count(a.mirrors)} measured`,
    generatedAt: stats.generated_at,
  };
}
