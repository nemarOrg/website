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
    expect(claim).toContain("claimRefusalView(body, { codeSent })");
    expect(claim).not.toContain("ACCOUNT_COPY[");
    expect(claim).not.toMatch(/\.message\b/);
  });

  it("navigates only through claimNextHref on this origin", () => {
    expect(claim).toContain("location.assign(claimNextHref(verified.next, location.origin))");
    expect(claim).not.toMatch(/location\.href\s*=/);
    expect(claim.match(/location\.assign\(/g)).toHaveLength(1);
  });

  it("tells the refusal view whether a code was sent on this page", () => {
    expect(claim).toContain("claimRefusalView(body, { codeSent })");
    expect(claim).toMatch(/codeSent = true;\s*sentEl\.textContent = view\.sentence/);
  });

  it("keeps both status regions rendered and outside every hidden container", () => {
    const markup = claim.slice(0, claim.indexOf("<style>"));
    const form = markup.slice(markup.indexOf("<form"), markup.indexOf("</form>"));
    for (const region of ["data-claim-sent", "data-claim-done"]) {
      const tag = markup.match(new RegExp(`<p[^>]*${region}[^>]*>`))?.[0] ?? "";
      expect(tag, region).toContain('role="status"');
      expect(tag, region).not.toContain("hidden");
      expect(form, region).not.toContain(region);
    }
    // Both sit in the panel's header, which nothing ever hides.
    const header = markup.slice(
      markup.indexOf('<header class="claim__head"'),
      markup.indexOf("</header>"),
    );
    expect(header.slice(0, header.indexOf(">"))).not.toContain("hidden");
    expect(header).toContain("data-claim-sent");
    expect(header).toContain("data-claim-done");
    expect(claim).not.toMatch(/(sentEl|doneEl)\.hidden/);
  });

  it("moves the sent-code flag through nextCodeSent after each refusal", () => {
    expect(claim).toMatch(
      /claimRefusalView\(body, \{ codeSent \}\);\s*codeSent = nextCodeSent\(codeSent, view\);/,
    );
    // The only writes: the start, a sent code, and the transition after a refusal.
    expect(claim.match(/codeSent = [^;]*;/g)).toEqual([
      "codeSent = false;",
      "codeSent = nextCodeSent(codeSent, view);",
      "codeSent = true;",
    ]);
  });

  it("clears the sent line for every step but retry_code", () => {
    const apply = claim.slice(claim.indexOf("const apply ="), claim.indexOf("const readJson"));
    const retry = apply.indexOf('if (step === "retry_code")');
    const clear = apply.indexOf('sentEl.textContent = "";');
    expect(retry).toBeGreaterThan(-1);
    expect(clear).toBeGreaterThan(apply.indexOf("return;", retry));
  });

  it("marks the code field invalid on a code of the wrong shape", () => {
    expect(claim).toMatch(/showError\(CODE_SHAPE\);\s*markCode\(true\);/);
  });

  it("describes the code field by the sent status, and by the error on a wrong code", () => {
    expect(claim).toContain('aria-describedby="claim-sent"');
    expect(claim).toContain('id="claim-sent"');
    expect(claim).toContain('id="claim-error"');
    expect(claim).toContain('markCode(view.code === "code_incorrect")');
    expect(claim).toContain('codeEl.setAttribute("aria-invalid", "true")');
    expect(claim).toContain('codeEl.setAttribute("aria-describedby", `${SENT_ID} ${ERROR_ID}`)');
    expect(claim).toContain('codeEl.removeAttribute("aria-invalid")');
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
