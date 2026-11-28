# Architecture Decision Records

Architecture Decision Records (ADRs) capture significant decisions that shape the project: choice of stack, structural patterns, trade-offs accepted, alternatives rejected. Tuck them all in here so they are easy to find later.

## Convention

- One file per decision: `NNNN-short-kebab-title.md`, zero-padded to four digits.
- `0000-template.md` is the template; copy it to start a new ADR. Do not edit `0000-template.md` itself.
- Number sequentially. The next ADR after `0007-...` is `0008-...`.
- Status flows `proposed` -> `accepted` -> (later) `superseded by ADR-NNNN`. Never delete an ADR; supersede it.
- **Amendments.** When the world moves under an accepted ADR but the Decision itself still
  holds — a factual correction, a narrowed or widened scope, a number that changed — append
  a section headed `## Update — YYYY-MM-DD` saying what changed and stating plainly that the
  decision stands. Do not edit the original Context, Decision or Alternatives sections: an
  ADR is worth keeping because it records what was decided *and on what basis*, and quietly
  rewriting either destroys the audit trail a reader came for. A change to the Decision is
  not an amendment; that needs a superseding ADR. See ADR 0013 for the shape.
- Keep each ADR short. If it grows past two screens, you are probably writing a design doc, not a decision.

## When to write an ADR

Write one when a decision:
- Will be hard or expensive to reverse.
- Cuts off other reasonable paths a future contributor might wonder about.
- Has been argued about more than once.
- Embeds a constraint (legal, performance, schedule) that is not obvious from the code.

Do not write one for routine choices that are obvious from reading the code.

## Index

Add new entries here as you create ADRs:

- ADR 0000 - template (do not edit)
- ADR 0001 - [Astro (server output + islands) as the frontend framework](0001-astro-ssr-islands-frontend.md) (accepted)
- ADR 0002 - [Cloudflare Pages as the deploy target](0002-cloudflare-pages-deploy-target.md) (accepted)
- ADR 0003 - [Bun as the package manager and runtime](0003-bun-package-manager-runtime.md) (accepted)
- ADR 0004 - [Vanilla CSS with design tokens (no Tailwind, no CSS-in-JS)](0004-vanilla-css-design-tokens.md) (accepted)
- ADR 0005 - [Reuse the api/data.nemar.org backends; never reimplement them](0005-reuse-backend-never-reimplement.md) (accepted)
- ADR 0006 - [Two-host model (marketing + authenticated) on one build with edge middleware](0006-two-host-marketing-app-model.md) (accepted)
- ADR 0007 - [Hand-rolled SVG charts (no chart library)](0007-hand-rolled-svg-charts.md) (accepted)
- ADR 0008 - [ORCID-primary authentication](0008-orcid-primary-authentication.md) (accepted)
- ADR 0009 - [Route-scoped CSP `'unsafe-eval'` for the zarr signal-viewer codecs](0009-route-scoped-csp-unsafe-eval-zarr-viewer.md) (accepted)
- ADR 0010 - [Tiered access: base (auto) vs service (admin-gated)](0010-tiered-access-base-service.md) (accepted; auto-approve half superseded by nemar-cli ADR 0040)
- ADR 0011 - [Soften the upload profile gate for existing service-access users](0011-soften-upload-profile-gate.md) (accepted; `block` branch superseded by ADR 0014)
- ADR 0012 - [Recording navigation detaches the viewer from its inline row](0012-viewer-navigation-detaches-inline-row.md) (accepted)
- ADR 0013 - [Viewer annotations are two BIDS kinds, stored locally only](0013-viewer-annotations-two-kinds-local-only.md) (accepted)
- ADR 0014 - [The website renders three account tiers, and every one of them has something to do](0014-account-tier-surfaces.md) (accepted)
- ADR 0015 - [Profile gaps come from one module, and their words from a mirrored copy contract](0015-profile-gaps-and-mirrored-copy.md) (accepted)
- ADR 0016 - [The CLI device-authorize page pins its own Origin and always ends in a redirect](0016-cli-device-authorize-page.md) (accepted)
- ADR 0017 - [Site-wide CSP allowances for the Open Science Assistant widget](0017-site-wide-csp-for-the-open-science-assistant.md) (accepted)
- ADR 0018 - [Embed the Open Science Assistant widget site-wide, pinned per environment](0018-embed-osa-widget-site-wide.md) (accepted)
- ADR 0019 - [Default-on anonymous analytics with a shared opt-out](0019-default-on-analytics-shared-opt-out.md) (accepted)
- ADR 0020 - [News images are site-relative, content-addressed, and served same-origin](0020-news-images-same-origin-content-addressed.md) (accepted)
- ADR 0021 - [A page-set `no-referrer` survives the middleware's security headers](0021-page-set-no-referrer-wins-in-middleware.md) (accepted)
- ADR 0022 - [Web approval is started by the backend and run by an executor, never driven by the page](0022-web-approval-is-dispatched-not-page-driven.md) (accepted)
- ADR 0023 - [An embeddable viewer route, the only route other sites may frame](0023-embeddable-viewer-route-scoped-framing.md) (accepted)
- ADR 0024 - [Embed calls are counted at the edge, from the request alone](0024-embed-calls-counted-at-the-edge.md) (accepted)
- ADR 0025 - [Catalog reads are cached for minutes to hours and fall back to a stale copy](0025-catalog-reads-cached-with-stale-if-error.md) (accepted)
- ADR 0026 - [Server-side calls to the API go over a service binding that names the visitor](0026-server-side-api-calls-go-over-a-service-binding.md) (accepted)
- ADR 0027 - [The admin approval page prints the API's review words and computes no verdict](0027-the-admin-approval-page-prints-the-apis-review-words.md) (accepted)
- ADR 0028 - [The BIDS validator runs in the browser from a vendored bundle, in a worker](0028-bids-validator-vendored-bundle-in-a-worker.md) (accepted)
- ADR 0029 - [The admin Mail tab renders email as inert text and sends every reply under one key per draft](0029-admin-mail-tab-untrusted-text-and-reply-keys.md) (accepted)
- ADR 0030 - [Compute pages are ADR 0010's Phase 3, behind a grant of their own, and decide nothing](0030-compute-pages-follow-adr-0010-phase-3.md) (accepted; addendum of 2026-11-23: the admin Pipelines tab)
- ADR 0031 - [The cross-site form check is the site's own, with one exemption: the authorization-request POST](0031-cross-site-form-check-is-the-sites-own-with-one-exemption.md) (accepted)
- ADR 0032 - [The search overview is a build-time setting, called from the browser](0032-the-search-overview-is-a-build-time-setting-called-from-the-browser.md) (accepted)
- ADR 0033 - [iEEG contacts use the site's own renderer, template anatomy only where the frame allows, and a credit to RAVE](0033-ieeg-contacts-use-the-sites-own-renderer-and-credit-rave.md) (accepted)
- ADR 0034 - [Subject anatomy comes from NEMAR's geometry index, in the contacts' own frame, never mixed with the template](0034-subject-anatomy-from-the-geometry-index-in-the-contacts-own-frame.md) (accepted)
- ADR 0035 - [Quality views are drawn in the browser from vendored view data](0035-quality-views-are-drawn-in-the-browser-from-vendored-view-data.md) (proposed; W6 "Where it lives" superseded in part by nemar-cli ADR 0146)
