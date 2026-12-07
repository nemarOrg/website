/**
 * Wiring guard for the ORCID claim page (`pages/auth/orcid/claim.astro`; nemar-cli ADR 0170,
 * #2691) and the login page's two recovery refusals.
 *
 * The decisions are pure and tested in `src/lib/orcid-claim.test.ts`; this pins that the page asks
 * them, because a page that indexed the copy itself, or navigated to `next` as sent, would pass
 * every unit test. Source-level, as `test/orcid-complete-cookie.test.ts` is: an Astro page needs a
 * Workers runtime to run.
 */

import { describe, expect, it } from "vitest";
import CLAIM from "../src/pages/auth/orcid/claim.astro?raw";
import LOGIN from "../src/pages/login.astro?raw";

/** Drop comments so the assertions read code, not the prose explaining it. */
function withoutComments(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
}

const claim = withoutComments(CLAIM);
const login = withoutComments(LOGIN);

describe("the claim page", () => {
  it("bounces a visit without the pending cookie the way /auth/orcid/complete does", () => {
    expect(claim).toMatch(/if \(!hasOrcidPendingCookie\(Astro\.cookies\)\)/);
    expect(claim).toContain('Astro.redirect("/login?error=orcid_pending_expired")');
    expect(claim).not.toMatch(/nemar_orcid_pending/);
  });

  it("calls the two claim routes through the site's /api/v1 proxy", () => {
    expect(claim).toContain("CLAIM_REQUEST_PATH");
    expect(claim).toContain("CLAIM_VERIFY_PATH");
    expect(claim).toMatch(
      /fetch\(CLAIM_REQUEST_PATH, \{ method: "POST", credentials: "include" \}\)/,
    );
    expect(claim).toContain("body: JSON.stringify({ code })");
  });

  it("sends no body with the request, so nothing can name an account or an address", () => {
    const request = claim.slice(claim.indexOf("fetch(CLAIM_REQUEST_PATH"));
    expect(request.slice(0, request.indexOf(")"))).not.toContain("body");
  });

  it("decides every refusal through claimRefusalView", () => {
    expect(claim).toContain("claimRefusalView(body)");
    expect(claim).not.toContain("ACCOUNT_COPY[");
    expect(claim).not.toMatch(/\.message\b/);
  });

  it("navigates only through claimNextHref on this origin", () => {
    expect(claim).toContain("location.assign(claimNextHref(verified.next, location.origin))");
    expect(claim).not.toMatch(/location\.href\s*=/);
    expect(claim.match(/location\.assign\(/g)).toHaveLength(1);
  });

  it("writes sentences as text, never markup", () => {
    expect(claim).not.toContain("innerHTML");
    expect(claim).not.toContain("set:html");
  });

  it("keeps start over pointed at the sign-in, with a checked next", () => {
    expect(claim).toMatch(
      /const next = safeRedirectPath\(new URL\(Astro\.request\.url\)\.searchParams\.get\("next"\)\)/,
    );
    expect(claim).toContain("/auth/orcid/start");
  });
});

describe("the login page's recovery refusals", () => {
  it("renders the two callback codes with their claim sentences", () => {
    expect(login).toContain('orcid_claim_ambiguous: ACCOUNT_COPY["claim.ambiguous"]');
    expect(login).toContain('orcid_claim_unavailable: ACCOUNT_COPY["claim.unavailable"]');
  });
});
