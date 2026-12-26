# Changelog

All notable changes to the NEMAR website are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versioning follows
[Semantic Versioning](https://semver.org/).

This file starts at `0.2.15`. For prior releases, see
[GitHub Releases](https://github.com/nemarOrg/website/releases), which
`release.yml` has generated automatically for every tag since `v0.2.0`.

Each pull request adds its entry under `[Unreleased]`.
The release pull request from `staging` to `main` moves those entries under the new version heading, because `release.yml` does not edit this file.

## [Unreleased]

### Added

- **The measurements of a run's recordings on the admin quality page**.
  The page shows the selected recording's metrics as a table for every recipe whose record holds any, with each stored value, its unit, its possible range and the record's description; a null value reads "not measured".
  A sentence says when the channels were not fully assessed, and for `nemar-floor` whether its bad-channel check ran and how many channels were rejected as flat; a recipe that declares no views, such as `nemar-floor`, says so instead of leaving the page empty.

### Changed

- **Public pipeline results are called beta**.
  The About page, the Support page and the dataset page's quality panels, once they show a result, say that the results are checked automatically and spot-checked, that not every recording has been looked at by a person, and that a reader who sees something wrong should send a support ticket.

## [0.2.52] - 2026-12-18

### Added

- **Collaborator access and the owner's attestation on invites** ([#660](https://github.com/nemarOrg/website/pull/660), [#662](https://github.com/nemarOrg/website/pull/662); nemarOrg/nemar-cli#1016).
  Inviting a collaborator on nemar.org now asks the dataset owner to choose read or write access and to attest that they take responsibility for the collaborator's use of the data.
  The invite form on `/dataset/<id>/collaborators` offers Read (the default) or Write, shows the `collaborator.attestation.text` sentence above an "I attest to this" checkbox, and keeps its button disabled until the box is checked;
  the box starts unchecked on every load, including a page the browser restores, and is cleared when the username changes or an invite is refused.
  Every invite sends the tier and the attestation version, and the API's `attestation_required`, `collaborator_access_differs` and `grant_removed` refusals each show their sentence.
  The remaining `collaborator.access.*` sentences are mirrored for the account-copy parity check only; no page shows them.
  Pairs with nemar-cli 0.10.79, which records the tier and the attestation; release nemar-cli 0.10.79 to production first.
- **Links to the public derivative store** ([#657](https://github.com/nemarOrg/website/pull/657)).
  The dataset page links the dataset's folder list on `derivatives.nemar.org` (`derivatives-test.nemar.org` on staging) under the summary tabs only when the dataset is published, is not an anonymous deposit, has derivative recipes and an open license tier, and the store's listing of it (`<store>/<id>/`) names a folder.
  The line is served hidden and stays hidden without script.
  The Recording quality panel links a recording's derivative files only when the store's listing names that record's key;
  it stays hidden while the listing loads, when the listing fails, and when the store answers `not_found`.
  The About page says the store holds the products of NEMAR's direct processing runs on public datasets, that anyone may download, and that each folder states the source license and attribution.

### Changed

- The collaborators page subtitle describes both tiers instead of push access only ([#664](https://github.com/nemarOrg/website/pull/664); nemarOrg/nemar-cli#1016).
- **Recipes the current release does not offer stay visible** ([#659](https://github.com/nemarOrg/website/pull/659); nemarOrg/website#658, nemarOrg/nemar-cli#3269).
  The admin pipeline coverage view shows a recipe the current release does not offer as a muted "not offered" card, with no details link, trend or status links, instead of failing to load.
  Coverage answers from older Workers still parse.
- **Interrupted and held runs in the pipeline grid** ([#661](https://github.com/nemarOrg/website/pull/661); nemarOrg/nemar-cli#3291, nemarOrg/nemar-cli#3293).
  The admin compute pipeline grid shows runs interrupted by the platform (`I`) and dataset versions held from automatic dispatch after repeated interruptions (`H`), both in the warning tone, with their row pills and legend lines.
  A coverage card shows the trend's interrupted count only when the Worker reports it, and a status word the Worker did not count is left out rather than shown as 0.
  The `interrupted` and `held` filters and marks need nemar-cli 0.10.79.

## [0.2.51] - 2026-12-10

### Added

- **Dataset availability shown before the file list** ([#654](https://github.com/nemarOrg/website/pull/654); nemarOrg/website#646, nemar-cli ADR 0164).
  When the API's `availability` record (nemar-cli 0.10.74) reports missing keys, the dataset page shows a panel above the file list with the floored percentage of keys present, the exact file counts and the UTC measurement date, and Discover cards carry the percentage in a badge and in the link's accessible name.
  A complete dataset (no missing keys) shows no panel, and a dataset with missing keys never reads 100%; a malformed record (non-finite share or counts, a negative missing count or one above the total, a missing or unparseable date) shows nothing.
  When every key is missing, the heading says no data is available (from the source, for an OpenNeuro mirror), decided by the file counts even if the share disagrees.
  Cards keep the pending-modality label on sparse records.
- **Anonymous analytics for downloads, search, docs, and AI Mode** ([#635](https://github.com/nemarOrg/website/pull/635)).
  Counts download dialog opens, download and Compute command copy clicks, search submissions, clicks on the six documentation links in the download and Compute dialogs, AI Mode toggles, AI overviews shown, and follow-ups opened.
  Sends event names only, with the same fixed page path and title as page views.

## [0.2.50] - 2026-12-08

### Added

- **Recovering an account by the ORCID iD it lists** (`/auth/orcid/claim`; nemar-cli ADR 0170, nemarOrg/nemar-cli#2691).
  The page the API's ORCID callback sends a person to when the iD they proved is listed on one existing account with no ORCID sign-in behind it:
  it offers a code mailed to that account's address on record, names the masked address once the code is sent, redeems the code, and moves on only to a same-origin path.
  Every refusal is shown with its `claim.*` sentence, and the sign-in page shows `orcid_claim_ambiguous` and `orcid_claim_unavailable` with theirs.
  It must reach production before the nemar-cli release that carries the redirect.
- **What GitHub shows for each collaborator** (nemarOrg/nemar-cli#2196) on `/dataset/<id>/collaborators`:
  a column with the `collaborator.github.*` label for the stored state (accepted, pending with its day, expired, absent, not checked, no handle), a note when GitHub could not be read, and the invite form's `collaborator.invite.*` sentence for what an invite did.
  A collaborator with no GitHub handle is no longer linked to `github.com/null`.

### Changed

- **The identity refusals say what a person can do** (nemar-cli `IDENTITY_CONFLICT_MESSAGES`, nemarOrg/nemar-cli#2691), on `/login`, `/auth/orcid/complete` and Settings.
  `orcid_in_use` and its alias `orcid_already_linked` no longer send a person to sign in to an account they may not be able to reach:
  they name signing in with ORCID (which signs in or offers the claim code), the key holder's `nemar auth profile orcid link`, unlinking, and support@nemar.org.
  `orcid_linked_other` and `github_in_use` name the Settings address, and `email_in_use` names the CLI command and support.
  The five sentences are now nemar-cli's, word for word.

## [0.2.49] - 2026-12-05

### Added

- **Rules for data displays** (`.rules/ui-data-display.md`), linked from `AGENTS.md` and `.rules/design-language.md`.
  Binding rules, each with its reason, for charts, quality views and the signal viewer:
  augment the existing surfaces, one level per surface, human names and units declared once, typography, restraint, balance, chart keys, honest empty states with coverage, interaction patterns, accessibility and theming, and drawing from data.
  It adds a design-reasoning sequence, best practices from data-visualization guidance and a pre-merge checklist.
  Documentation only; no change to the site.

## [0.2.48] - 2026-11-27

### Fixed

- **Readable numbers on quality-view drawings** (nemar-cli ADR 0134 views).
  The Spectrum's axis ticks, the scalp maps' text rows, a heatmap's legend and a density histogram's top tick printed values at full binary64 precision (`-29.811042743271745`), and the long y ticks were clipped at the chart's left edge.
  A number on a drawing now keeps three significant digits of the range it sits in (`-29.8`, `3.48 dB`), and a stored text already that short prints as stored.
  The readouts, the data tables and the downloads keep the stored texts exactly.
- **A quality deep link opens Recording quality.**
  A fresh load of `/dataset/<id>#quality/<recording>/<view>` selected the inner view tab but left the page on Demographics, because the panel's script clicked the outer tab before the tab list had bound its click.
  The tab list now opens the tab that owns the hash itself, whichever script runs first.
- **Missing space on the admin Pipelines pages.**
  "This page showsone recipe's runs" and the run page's lede lost the space Astro drops between two expressions in a slotted Fragment; a test now refuses that pattern in every slotted Fragment.
- **Local backend in `astro dev`.**
  With `PUBLIC_API_BASE_URL` or `PUBLIC_DATA_BASE_URL` pointing at a local backend, the Content-Security-Policy refused every browser fetch to it.
  In dev only, their origins are added to `connect-src`; a production build's policy is unchanged.

## [0.2.47] - 2026-11-27

### Added

- **Export a quality view as PNG, SVG or its files** (website#588 phase W8, nemar-cli epic #2324).
  Each view on the Recording quality tab that has files to hand over gets an "Export this view" toggle; its code loads only when it first opens.
  Image (PNG) at 2, 3 or 4 times, in the light print palette even when the page is dark, with the caption, the drawing, every scalp map the view shows, and printed lines naming the view; the file's text chunks carry the view's digest, its kind and version, and a permalink to `https://nemar.org`, and the color maps' notice when a map or heatmap is shown.
  The Activations tab exports the window on show as a PNG, with its start, length and notes.
  Drawing (SVG) is offered for a line view or a histogram, with a title, a description and the same fields as metadata.
  Each file of the view, or a computed view's input files, is saved as the exact bytes NEMAR recorded, checked again against size and SHA-256 and never re-encoded; a mismatch is said and nothing is saved.
  A status line says what was saved or why not.

- **The Activations tab on the Recording quality tab** (website#588 phase W7, nemar-cli epic #2324).
  The browser computes a recording's independent component activations from the serving copy and the matrix the recipe wrote, with no preprocessing, and draws one stacked trace per component through a display-only high-pass at the view's declared cutoff (1 Hz in the current recipe), in windows of 10 seconds with Earlier and Later.
  Every input is checked first (sizes, SHA-256, rate, window, channels, units); a refusal draws nothing and says why in one sentence, with the input files offered.
  Repaired bad segments are shaded, and the notes say what was computed and how.
  The work runs in the map worker and loads only when the tab opens.

- **A run's quality views on the admin Pipelines tab** (website#588 phase W9; nemar-cli epic #2324, nemar-cli ADR 0137 decision 7).
  A run's page says where its quality derivative stands, one sentence per state (a run in progress, a canary, current, expired with its date, and the rest), whether the dataset is public now, and a run deferred for its serving index.
  `/admin/pipelines/runs/<id>/quality` lists the run's succeeded recordings and draws one recording's stored views (the spectrum, the component maps and the class histogram), read through a same-origin, administrator-only, never-cached proxy; computed views are listed as drawn on the dataset page once promoted.
  The dataset's public page is linked only for a current derivative of a dataset that is public now.

- **The Recording quality tab on dataset pages** (website#588 phase W6, nemar-cli epic #2324).
  Where a dataset's quality summary names a processing recipe, a Recording quality tab shows one recording's quality views: Spectrum, Components, Signal, and "Other views" for any other kind of view.
  The recording is picked from the signal viewer's list; tabs follow the keyboard pattern (arrows, Home and End).
  Every view offers a text alternative, a readout of its stored values that a pointer or the keyboard moves, a data table and each of its files to download; scalp maps say where the sensor positions came from and link the color maps' license notice.
  Each record and file is checked against its SHA-256 before it is read, and a view whose declaration does not match its recorded digest is not drawn.
  The record's checks are shown: the Signal tab opens the page's viewer on the view's window, with the recording's bad channels dimmed and its bad segments shaded, and "Hide bad" hides them too.
  A link of the form `#quality/<recording>/<view>` opens the tab on that view, and the address bar follows the visitor's choice.
  A "Turbo" toggle switches every scalp map and is remembered in this browser.
  After the page has loaded and the browser is idle, the default recording's first views are fetched ahead at low priority, so the tab opens without waiting; nothing is fetched while a viewer is open, when the browser asks to save data, or on a 2G connection.
  Every failure has a plain sentence; no raw error word is shown.

- **The Data quality tab on dataset pages** (website#588 phase W5, nemar-cli epic #2324).
  The "coming soon" placeholder is gone.
  A public, non-anonymous dataset with a promoted quality summary gets a Data quality tab: per recipe, its version, the dataset version, the counts of recordings discovered, succeeded, failed and skipped, the recordings not processed, and per metric its values, median, observed range, missing count, a histogram with a text alternative naming every bar, and a data table.
  Every number printed is the stored value's text, never a rounded one.
  A summary that fails a check draws nothing and says why in one sentence; a dataset without a summary has no tab.
  The summary is drawn on the server and adds no script; the embed page shows no quality data.

- **The admin Pipelines tab** (website#586; nemar-cli epic #2324 phase 4b, nemar-cli ADR 0134; website ADR 0030 addendum of 2026-11-23).
  `/admin/pipelines`, after Compute, shows NEMAR's own processing runs recipe by recipe: a coverage card per recipe (eligible datasets whose newest version has a succeeded run of the current recipe version, complete, and at any recipe version) with its failed runs per day, and a placeholder recipe marked as such.
  Each recipe's grid (`/admin/pipelines/<recipe>`) is the legacy pipeline status table: datasets as rows, the recipe's checkpoints as columns, each cell `passed/total` with the CLI's code (`F<n>`, `x`, `R`, `S`, `W`, `P`, `?`, `-`) and an icon, never color alone; filters by status, recipe version, executor, runner and dataset, and paging by dataset id.
  A run's page (`/admin/pipelines/runs/<id>`) shows each checkpoint's counts and the failed recordings it lists, with their codes and steps.
  The admin Overview gains a "Processing recipes" panel with the same cards for the recipes that dispatch.
  Read only: the pages never ask the API to sync, and say that ended runs and the coverage line can lag until a sync records them. Where the API predates these routes the tab says "not available on this server yet".

### Changed

- **The signal viewer's scalp map is drawn on the quality views' sensor field** (website#588 phases W3 and W2b, nemar-cli epic #2324).
  The map is drawn in the quality views' worker, on the sequential color map with a min-to-max color axis, EEGLAB's head, nose and ears, and a marker per sensor; a shared offset no longer ripples across the map.
  The thin-plate spline it used before is removed, so maps differ in shape as well as color.
  A recording's own positions are used when they are in a known scalp frame.
  Positions in a frame that is not the scalp (Pixels, ACPC, ScanRAS) are refused, never placed by name; only positions in an unknown frame, flat positions or positions that cover too little of the head fall back to placing the EEG channels by name on a standard montage or a recognized net, with the reason given in the toggle's title.
  A recording whose positioned channels are all typed `n/a` now gets no map; without positions, untyped channels are still placed by name.
  A map needs at least 8 sensors, from the recording's own positions or from names.
  Placement by name is stricter than before: a mix that fits two montages, bipolar names, or an EGI recording placed by name (its cap model is not yet recorded) now shows a sentence instead of a map, and a BioSemi recording goes to the smallest cap its names fill, or is refused when they cover too little of it.
  A map that cannot be drawn is withheld, and its stated reason stands in its place.
  The montages' license notices ship with the site.

### Fixed

- **The publication queue suggests the live approve command** (website#585, fixes website#582).
  It now suggests `nemar admin repo publish approve <id>` (with `--resume` for a stuck request) in place of `nemar admin publish approve <id>`, a stub that has exited 1 since nemar-cli 0.10.34.

## [0.2.46] - 2026-11-22

### Added

- **The admin Compute tab** (website#497, epic website#493 phase E4; nemar-cli epic #2021, website ADR 0030 addendum).
  `/admin/compute`, after Mail, shows the compute access requests awaiting a decision: a row per account with the stated country, affiliation, city, email, ORCID iD, request date, terms version and the purpose (shown as inert text, in full on request).
  An administrator can Grant, Deny, Suspend, Revoke, Lift a suspension or Grant again, each from its own dialog with an optional reason (500 characters).
  Grant needs a ticked reminder to review the person's name, affiliation and stated country against the export-control rules (the tick is not recorded), and Revoke needs a typed word.
  An administrator who is not an owner cannot Grant their own account; the button says why.
  A decision is never retried: after a lost answer the page says the result is not confirmed and reads the account again.
  After a decision the tab's count goes down and a card that no longer matches the filter moves to a "Decided on this page" group, and the result is announced to screen readers.
  Read-only views show the pools, the quarterly usage counts, flagged jobs (unreserved, unattributed, mismatch, overrun) and reconciliation status with the unmatched accounting rows; each read fails alone.
  A runner job (portable compute) in the flagged list shows its executor under the front door (`runner, local`), and a job with no service-unit accounting prints the word `none` for held and charged instead of zeros.
  Where the API serves nothing yet (platform usage by day, the difference between NEMAR's ledger and the scheduler's accounting) the section says so and links the tracking issue (nemar-cli#2083, #2084).
  The tab's badge is the number of requests in the first 50 rows (`50+` when there are more), fail-soft.
  The suspend and revoke dialogs and the mismatch flag explain how a partner reservation is handled.
  Policy, moving a charge, pool grants and adjustments, and canceling or advancing a job are not offered: they stay in `nemar admin compute`.
  Needs the nemar-cli API with the compute routes; an older API reads "Compute is not available on this server yet."

- **The compute job page** (website#496, epic website#493 phase E3; nemar-cli epic #2021 phase D3, website ADR 0030 addendum).
  `/compute/jobs/<id>` shows one job: its state on a timeline that claims only what the record carries (three times), its resources and charge (the same three-decimal digits as `nemar compute status`), a plain sentence for each of the 18 failure codes (a runner job that was lost or could never be claimed reads "NEMAR could not run this job to the end and ended it."), its log on request, its result links on request (renewable), and a cancel for a live job.
  A live job refreshes itself every 10 seconds, backing off to 60 while nothing changes, pausing in a hidden tab and stopping at an ended state.
  The log is shown as inert text with hostile characters written out (`\x1b`, `\u202e`) rather than silently dropped; a log cut at 1 MiB says so and points at `nemar compute logs` (the end of a long log cannot be read yet: nemar-cli#2094).
  Result links are bearer links: viewing the page mints none, only the button does, and they are never stored, logged or copied.
  The Actions card appears only when there is an action to take, and the "download everything" command line only while the job has results to download.
  The page is the one the "results ready" email links to, answers the same 404 for an absent, foreign or malformed id, and is never edge-cached (`/compute` joins `/oauth` in `routeBypassesEdgeCache`).
  The API proxy forwards one more response header, `X-Nemar-Truncated`.
  Backend gaps filed: nemar-cli#2094 (log tail), #2095 (links as attachments), #2096 (state when results are deleted), #2097 (per-stage times).
  `scripts/capture-compute-job-fixtures.mjs` captures nine fixture files from the real router, and `scripts/local-backend.mjs --seed-compute-jobs` seeds jobs through the real services and the Tapis stand-in.

- **The `/compute` dashboard** (website#495, epic website#493 phase E2; nemar-cli epic #2021 phase D2, website ADR 0030 addendum).
  A signed-in person sees their compute access, CPU and GPU balances (granted, held, charged, available, in the same three-decimal service units `nemar compute balance` prints), a daily usage chart per pool stacked by partition (hand-rolled SVG, themed by new `--chart-*` tokens, with the numbers in a table beside it), their jobs from every front door with "Load more", and the platform's recent queue waits ("Not enough data" with the count when fewer than five jobs started).
  A person without active access sees why and how to ask, not an error; a suspended or ended account keeps its history read-only; one failed read shows one notice that says the figures are missing, not zero.
  `/compute` is an app-host route, linked from the user menu for active, suspended and ended accounts and from the active Compute card in Settings.
  `compute_access.granted.body` now says jobs are submitted with the command line, and seven shared copy keys were added for the page (`compute_page.*`, `compute_access.granted.link`).
  The empty usage chart places "No charges in this period." between the gridlines.
  Needs the nemar-cli API with the compute routes: the site must not be promoted to production before the production API serves `GET /compute/me` (an API without it shows one "not available" notice).
  `scripts/local-backend.mjs --seed-compute` seeds the dashboard's data through the real backend helpers.

- **A compute access card in Settings** (website#494, epic website#493 phase E1; nemar-cli epic #2021 phase D1, ADR 0030).
  Beside the upload-access card, `#compute-access` shows the account's compute-access state (not requested, requested, active, suspended, not granted, ended) and, for a verified account that has never asked, a request form: a purpose of 20 to 1,000 characters, a required checkbox for the compute terms (with the version, linking the terms page), and the refusal list a refused request returns, as links to the fields to fix.
  Every sentence is a transcribed copy key, the same words the CLI prints.
  The card renders only when the backend reports a state; an older backend gets no card, never "Not requested".
  The production build shows "not open yet" in place of the form until the compute terms are published (`COMPUTE_REQUESTS_ENABLED`); a build pointed at another backend shows the form.
  The Affiliation field is tagged "needed to request compute access" where the request form is on offer (in the production build, once the terms are published), and carries the `#profile-affiliation` anchor.
  Affiliation is a new gap that stops compute access alone, so the dashboard nudge and Settings' account list leave it out.
  Until the compute terms are published, no account list or admin review card names compute access or raises the Affiliation gap, matching nemar-cli's `profile_gaps`.
  The upload card's refusal list and the new one share one renderer.
  Needs the nemar-cli backend with the compute epic.
  `scripts/local-backend.mjs` runs that backend locally with seeded accounts (see `.context/local-backend.md`); the `astro dev` login has seven compute personas (`@nemar.cnone`, `.creq`, `.cactive`, `.csusp`, `.cdenied`, `.crevoked`, `.cpending`).

### Changed

- **The dataset page's Compute dialog describes `nemar compute`** (website#498, epic website#493 phase E5; website ADR 0030 addendum).
  The "Compute instructions" dialog no longer shows an S3 prefix and a Neuroscience Gateway flow; that route is gone.
  For a published, non-anonymous `nm` or `on` dataset it gives copyable commands to request access, do a dry run, submit a job against the dataset's version, follow it and fetch its results, with links to Settings and `/compute`.
  Every command and flag is checked against the real `nemar` help.
  The dialog names no storage URL, machine, limit, price or allocation size, and does not say where a job reads or writes.
  It is state-agnostic (the page is cached and anonymous): it never claims the visitor has access.
  Until compute opens, the production build shows the shared "not open yet" sentence in place of the commands.
  Any other dataset gets one sentence saying NEMAR compute cannot read it.
  The old "coming soon" note and its link are removed.

- **The admin Compute tab's decision dialog asks for a notice to the person** (website#583; nemar-cli#2300).
  Suspend and Revoke require a "Notice to the person", which is emailed to them; Deny takes an optional one and Grant none.
  The confirm button stays disabled until the notice is at most 1,000 characters with no control characters (tabs and line breaks are allowed), and a refused notice is explained in the same words the CLI uses.

## [0.2.45] - 2026-11-22

### Added

- **The mail unsubscribe page and the Settings Email card** (website#580, website#573; nemar-cli epic #2260).
  `/unsubscribe/<token>` shows the mail category and masked address with two buttons, one for the category and one for all NEMAR community mail, explains why recalls cannot be turned off, and never acts on load; it is never cached, indexed or measured by analytics.
  Settings gains an "Email" card with switches for news, RFCs and maintenance mail and a locked "Recalls: always on" row.
  The labels and descriptions are the nine `mail.*` account copy keys, transcribed from nemar-cli.

## [0.2.44] - 2026-11-21

### Added

- **The Brain panel can draw this subject's own anatomy** (ADR 0034).
  When the dataset's geometry index has a verified surface for the electrodes file on screen, the Frame selector offers "Subject anatomy", the default for that file, and draws the subject's cortical surface under the contacts in their own frame, with the label "This subject's anatomy, from the dataset's own surfaces" (plus "approximate alignment (depth contacts)" for depth contacts), the source surfaces in the notes, and the same words in PNG and SVG exports.
  The index and meshes are checked (schema, version, hemisphere keys, SHA-256 before decoding); any mismatch hides the option with one console warning.
  Nothing is requested while the panel is closed.

### Changed

- **The Brain panel is ready for renamed iEEG channels** (#574).
  Corrections pending on some iEEG mirror datasets rename channels as the recording headers do (`EEG G_03-REF`, `EEGGA_01REF`, bipolar `POL B1-B2`), while `electrodes.tsv` keeps the contact names (`G03`, `GA01`, `B01`, `B02`).
  The panel and the live Activity view now also read `EEG` run straight into a shaft letter, more than one space after `EEG` or `POL`, an underscore between a shaft letter and its index, `REF` right after the index with no hyphen, and each half of a bipolar pair with or without leading zeros or that underscore, so those channels stay at their contacts once the corrections merge.
  An ambiguous name is still left unplaced rather than guessed, and the join note under the panel (and in saved PNG and SVG files) now words the zero and reference rules to cover them.

## [0.2.43] - 2026-11-20

### Added

- **The landing page shows that NEMAR is an NIH BRAIN Initiative data archive.**
  A badge beside the stat tiles, above the fold, carries the BRAIN Initiative logo, says that depositing here meets NIH BRAIN data sharing requirements and that the archive is open to all researchers, and links to NIH's BRAIN data repository requirements, which list NEMAR among the currently funded BRAIN data archives.

## [0.2.42] - 2026-11-20

### Changed

- **The landing page's introduction is reworded and easier to read.**
  It now describes NEMAR as a "data, tools, and compute resource" (set in bold) for finding, accessing, viewing, assessing, and analyzing data, including data mirrored from OpenNeuro, and its text is darker so it reads clearly over the brain image (#569).

## [0.2.41] - 2026-11-19

The signal viewer gets a spatial view for intracranial EEG (iEEG): a "Brain" panel that draws each recording's electrode contacts where the dataset's own files place them.
Before it, the 167 public iEEG datasets showed nothing about contact locations.
The panel's Activity overlay follows the pointer over the scope, and the EEG viewer's topomap says where its electrode positions came from.

### Added

- **A "Brain" panel for iEEG recordings in the signal viewer** (nemarOrg/website#561, the epic for #546 to #558 and #560).
  It draws contacts from the dataset's `_electrodes.tsv` and `_coordsystem.json`, in the dataset's own coordinate frame, with a small WebGL2 renderer (no new runtime dependency; the panel is its own lazy chunk and loads only for iEEG recordings).
  Where WebGL is off, or when "2D views" is chosen, it shows flat views of the same contacts, and both PNG and SVG exports are available.
  Channels join contacts by exact name first, then by named rules (each non-exact join says its kind and shows the recorded contact name beside the channel name); an ambiguous join is refused, and the recorded location is shown as the file wrote it.
  A recording that cannot be drawn says why: missing coordinates, names that join nothing (two sample names from each side are listed), or a units banner when the declared unit disagrees with the magnitudes (nothing is rescaled).
  A census on 2026-11-17 of the 167 datasets (35,818 recordings) found 36 datasets that reach a template frame, 57 that show contacts in their own frame, 64 that refuse (mostly for having no coordinates), and 10 with no recordings; the join rules open the panel in 14 more datasets.
  Not run: Firefox, Safari and a GPU-backed Chromium (the measurements are from software GL), and a run of the validation suite on the deployed test site.
- **An optional Activity overlay on the contacts** (nemarOrg/website#561).
  It is off by default and is computed in the browser from the samples the viewer already streams: RMS (root mean square), line length, band power and relative band power in dB.
  A measure it cannot give is refused with a reason (window too short, band above the Nyquist frequency, mixed units).
  One window's read takes 3 requests and 1.3 MB, down from 27 requests and 11.8 MB.
- **A template brain surface, for registered template frames only** (nemarOrg/website#561).
  The surface is a vendored MNI152NLin2009cAsym mesh, labeled "template, not this subject's anatomy", with "approximate" wherever a transform or a different MNI variant is involved.
  Fourteen coordinate-frame identifier families are placed with cited transforms and 8 are pending; native and unknown frames are never placed.
  The mesh is 532 KB as served, and its notice travels with it.
- **A credit to RAVE on every panel and inside every exported file** (nemarOrg/website#561, nemarOrg/website#563).
  It reads "Inspired by RAVE" and links https://rave.wiki.
  No RAVE code or assets ship.
- **An "At cursor" Activity measure** (nemarOrg/website#563).
  It is the default when Activity is switched on.
  The contact colors follow the pointer over the scope and change at mouse speed with no new network request, using RMS (or line length) over a window centered on the pointer: 50, 100, 200 (default) or 500 ms.
  The color scale is fixed once per read (2nd to 98th percentile of values at up to 64 positions across the window), so colors compare across pointer positions, and the legend says so.
  With the pointer off the scope, the panel shows the whole-window value of the same measure, labeled as such.
  Band power and relative band power stay whole-window measures.
  The 2D views follow the pointer too, and saved PNG and SVG files state the measure, window and cursor time they show.
  The contact list and the saved files catch up after the pointer rests for 150 ms.
  On a touch device, or with only the keyboard, there is no pointer, so the whole-window value shows; the arrow keys keep scrolling the window.
  Measured in headless Chromium with software GL: 60 pointer moves gave 59 recolor frames, a median of 0.10 ms and at worst 0.4 ms per frame, and no requests.
  After a window change, the panel shows the previous window's whole-window values ("Updating for the new window...") until the new read lands.
  The Activity controls sit directly under the stage and its buttons.
  While values show, contacts are drawn unlit at full color, a little larger, inside a thin outline, and the surface is more transparent, so the colors read on both themes; a click on a contact's visible rim still selects it.
- **Selection and view controls for the stage** (nemarOrg/website#563).
  A "Clear selection" button, a click on empty space, and the Escape key clear the highlighted channel.
  Escape acts in order: it dismisses a visible tooltip, then clears the selection, then closes the panel and returns focus to the toggle.
  Zoom, pan mode and reset buttons sit at the right of the Frame row above the 3D stage, each with a tooltip naming its key or gesture.
  With the stage focused, plus and minus zoom, arrow keys turn the view, Shift with an arrow key slides it, P toggles pan mode, and 0 resets; holding Shift before a drag also pans.
  The stage announces these keys to screen readers.
- **A note saying why no brain surface is drawn** (nemarOrg/website#563).
  When contacts are shown without the template, a sentence beginning "No brain surface" gives the reason: no declared frame, a template family whose transform is pending, no cited transform to the template, units that cannot be scaled to millimeters, or a declared unit that disagrees with the magnitudes.
- **A research note classifying the 167 public iEEG datasets by coordinate metadata** (nemarOrg/website#562).
  It sorts datasets into: no coordinates, coordinates elsewhere, `Other` with a free-text template, a native frame, a valid template frame, unit or identifier problems, and missing files.
  It samples up to 5 subjects per dataset, so it is not a census, and says so.
  It adds the note and its raw JSON under `.context/` and no code.
- **The topomap tooltip names where electrode positions came from** (nemarOrg/website#544).
  The EEG viewer's scalp topomap toggle says whether a store's positions came from the subject's own electrodes file or from one file shared by every subject, with the file in parentheses when the store names it.
  The tooltip never calls positions measured, digitized or template.
  A store converted before the converter wrote that attribute keeps the plain title, and the standard-montage fallback keeps its sentence.
  A file path is shown only if it is a single line of at most 200 characters, with no control or direction-changing character, and relative to the repository (no leading slash, backslash or `scheme:` prefix); otherwise the tooltip omits the file.

### Changed

- **The template brain surface is cached as immutable** (nemarOrg/website#566).
  `public/_headers` serves `/vendor/brain-templates/mni152nlin2009casym@1/*` with `Cache-Control: public, max-age=31536000, immutable`, so a reader who reopens the Brain panel does not download the 532 KB surface again.
  The folder is versioned, so a rebuilt surface goes in a new `@N` folder; a test pins the rule to the folder the panel fetches from.
- **CI no longer runs its own build job** (nemarOrg/website#567).
  Cloudflare's GitHub integration already builds every push, so `main` now requires `lint`, `typecheck`, `test` and the `Cloudflare Pages` check.
  A failed Cloudflare build cannot be rerun from GitHub: push again, or retry it in the Cloudflare dashboard.

### Fixed

- **BIDS's three ALS coordinate-system names are drawn the right way up** (nemarOrg/website#544).
  `EEGLAB-HJ`, `4DBti` and `KitYokogawa` were read as RAS and drawn rotated by 90 degrees on the topomap; they are now turned like `EEGLAB`, in any letter case.
  The five names already handled do not move.

## [0.2.40] - 2026-11-13

### Changed

- **Production's assistant widget pins OSA 0.8.22 (commit `4957bfd`)**: the widget on nemar.org is the 0.8.22 build, so the header's **Expand** button opens the AI Mode dialog in place of the pop-out window (OSA's NEMAR config sets `widget.expand: center`), and the dialog's header has a **New chat** button (OpenScience-Collective/osa#756, #759; release OpenScience-Collective/osa#764).
  `wrangler.toml` carries that commit and its integrity hash, computed from git's file and checked against jsDelivr's copy. Staging is not changed: it follows OSA's `develop`.

## [0.2.39] - 2026-11-13

### Changed

- **The AI overview reads the top 20 matches and lists up to ten picks** (nemarOrg/website#531, OpenScience-Collective/osa#748).
  On page 1 of a search, Discover asks the search endpoint for 20 hits though it still shows 10 cards; the overview reads the hydrated cards, then the hits after them (their snippet, or else their task names), with no extra dataset fetches.
  The panel now reads as a conversation: a short lead-in on what the search seems to be after, then up to ten picks, each with its dataset title and how it relates to the search, then a suggestion of where to start.
  The overview's rows follow the ranking, a match with a card read as the card, and a search row that is null or holds a field that is not text is skipped or read as empty instead of dropping the panel.
  The picks list keeps its list semantics in Safari (`role="list"`), is named "Top picks", names each dataset chip by id and title, and separates a title from its reason for screen readers.
  "Ask a follow-up" carries the same three parts; when they do not fit in the 2000 characters the assistant takes, picks go from the end before any loses its reason, and then the lead-in is cut at a sentence (keeping at least 120 characters) so the suggestion stays whole.
  In that message a web address glued to a word (`see2https://...`) is broken like any other, and a `|` becomes a space, so no line turns into a link or a table row.
  A pick named twice is listed once, and a `null` suggestion reads as none.
  An older OSA that sends no suggestion still works; OSA must accept 20 rows before this deploys, or the overview is refused with a 422.
- **The Home search field says "natural language"**: its AI Mode placeholder reads "Describe the data you need, in natural language".

## [0.2.38] - 2026-11-12

AI Mode ships in production.
That is the pill on the dataset page, the search toggle in Discover and Home (on by default, for a search of three words or more), the AI overview above Discover's results and "Ask a follow-up" into the assistant's dialog.
Production's `wrangler.toml` now sets `PUBLIC_OSA_OVERVIEW_URL` and pins the widget to the OSA 0.8.20 release (ADR 0032).
Visitors also get the corrected-query line on Discover and the narrow-screen fix.

### Added

- **Discover says when the search API fixed a typo** (nemarOrg/website#516, nemar-cli ADR 0116 item 5).
  When `GET /datasets/search` answers with `corrected_query`, a line under the search box reads "Showing results for `corrected words`", with a link "Search for `your words` instead" that keeps the other filters and adds `exact=1`.
  A correction that is the query again after trimming, collapsing spaces and folding case and accents shows nothing.
  `exact=1` is a new filter state: paging and filter changes carry it, a new query drops it (with JavaScript off the form keeps it, so new words typed there are searched as typed), and the search call sends `correct=0` in that mode.
  The API ignores `correct=0` until nemar-cli#2132 lands; until then an `exact` search whose answer still carries a correction shows the line without the link, so the page never claims words it did not search.
  The correction only runs in a catalog of at least 100 datasets, so test.nemar.org (the exemplar fleet) never shows the line.
- **An "AI Mode" pill on the dataset page** (nemarOrg/website#517).
  It sits after Download in the actions row, with the same shape and 44 px height as the other pills, in the brand teal with a sparkle, and opens the assistant as its centre-stage dialog (`OSAChatWidget.open({ mode: "center" })`).
  The pill shows only when the widget loaded and has an `open` method, so a build with no widget, a blocked script, and a widget without `open` keep it hidden.
  A one-time hint under the pill says what it is, with a "How it works" link to docs.nemar.org and a "Got it" button; it is dismissed by either, by using the pill, and is remembered in the browser (`nemar:ai-mode-hint:v1`).
  The logic is in `src/lib/osa-ai-mode.ts`, with the hint's colours as tokens for both themes.
- **An AI Mode toggle in Discover's search field and an AI overview above the results** (nemarOrg/website#518).
  The toggle is a 36 px pill with `aria-pressed` inside the 44 px field; on, the field gets a teal-to-purple ring and a panel above the results reads the top ten matches and answers in about a hundred words, with each dataset id a link, up to three picks, "Ask a follow-up" into the assistant's centre-stage dialog, and "Written by AI from these search results".
  The panel has loading, answer and error states (a rate limit is worded apart from other failures, and every error offers Try again); its text is set as plain text, and an answer that names a dataset the search did not return is shown as an error.
  AI Mode is on by default; an explicit off is remembered in the browser (`nemar:ai-mode-search:v1`) and carried as `ai=0`, which survives searching, filtering, sorting and paging; `ai=1` or `ai=0` in the address wins over the remembered choice (nemarOrg/website#525).
  Discover is cached at the edge for everyone, so the page embeds the request as a JSON data island, only for a successful search on page 1 with results, and the browser posts it to OSA's `/nemar/overview` when AI Mode is on.
  The toggle shows only when the assistant widget loaded and can be opened, and the build sets `PUBLIC_OSA_OVERVIEW_URL`.
  Staging (`deploy-test.yml`) sets it to the develop worker and production (`wrangler.toml`) to the production worker (ADR 0032).
- **The same toggle in the Home hero's search field** (nemarOrg/website#519).
  A 44 px pill with a 15 px label and a 22 px icon; on, the field gets the ring of the "Download" headline, the placeholder reads "Describe the data you need, in plain words", and a "Try" row offers three example searches that fill the field and submit it.
  AI Mode is on by default there too; submitting while on goes to `/discover?q=...`, and an off goes as `ai=0`; with no setting (a build without it), the form submits exactly what it did.
  The toggle's icon, a magnifier with a sparkle, is the only AI mark in the field.
  New colours are tokens with dark values (`--ai-toggle-*`, `--ai-try-*`, `--ai-panel-*`, `--ai-ring-*`).

### Changed

- **AI Mode search is on in production** (ADR 0032).
  `wrangler.toml` sets `PUBLIC_OSA_OVERVIEW_URL` to `https://widget.osc.earth/osa/nemar/overview`, so production shows the toggle in Discover and Home, the overview above Discover's results and "Ask a follow-up".
  The Privacy Policy already names the search overview (nemarOrg/docs#117, nemarOrg/website#523).
- **Production's assistant widget pin moves to the OSA 0.8.20 release, commit `ffdf7e33`** (`v0.8.20`; `PUBLIC_OSA_WIDGET_SRC` and `PUBLIC_OSA_WIDGET_INTEGRITY` in `wrangler.toml`, integrity `sha384-axZ+AmhWnYfIH2NaXqfef9J0TYbpt86O6Gq+3r04i4Ly+Q8RErT4VsLFejPSFcGG`, which matches the release notes and jsDelivr's bytes), from commit `0e966d6` (OSA 0.8.16) of 2026-10-01.
  The new widget has `open` and `seed`, so the AI Mode pill and "Ask a follow-up" show in production.
- **"OSA" in the AI Mode search disclosure links to the assistant's page, `osc.earth/osa/`** (nemarOrg/website#528), not to the Privacy Policy's section on it, so the linked name goes to what it names; the policy stays one click away in the footer.
- **The AI Mode pill's sparkle is 20 px, up from 16 px** (nemarOrg/website#528), so it reads at the weight of its semibold label.
- **AI Mode gives an overview only for a search of three words or more** (nemarOrg/website#518, OpenScience-Collective/osa#728).
  A one-word search such as "EEG" made OSA's overview endpoint fail.
  Under three words Discover sends no overview request and the panel stays hidden; the line under the search field says why (see below), the results show as usual, and the toggle, the remembered choice and `ai=0` are unchanged.
  Words are counted as OSA counts them: the trimmed query split on whitespace, counting tokens that hold a letter or digit, so "P300", "naïve" and "α-band" count and a lone "-" or "&" does not (`countQueryWords`, `OVERVIEW_MIN_WORDS`).
  If the endpoint still answers 422, the same line shows.
  The three example searches in Home's "Try" row already have three words or more, and a test now keeps it so (ADR 0032).
- **AI Mode is on by default** (nemarOrg/website#525).
  A reader who never chose, with no `ai` in the address, is on; an explicit off is remembered and survives a reload; `ai=1` forces on, and `ai=0` forces off and is written back, so a copied link says what the page shows.
  A page without `ai` therefore means on, and links the page writes carry only the off, as `ai=0`.
  The page is cached at the edge for everyone, so the server renders the on state and the browser switches it off for a reader who chose off; a search submitted without scripts keeps an off the address had, through a hidden `ai=0`.
  The stored value stays under `nemar:ai-mode-search:v1`; an absent or unreadable value (including blocked storage) is on.
- **One very small line under the search field for a search of one or two words** (nemarOrg/website#525).
  While AI Mode is on and the field holds one or two words, a line directly under it reads "AI Mode is on. Use three or more words to see an AI response.", in the smallest helper size the site has (`--fs-xs`) and a muted site colour (dark values included), never the error colour.
  It follows the field as the reader types, on Home and on Discover, and shows for a 422 too; it replaces the note that was in the panel, and the panel shows nothing in that state.
  A polite live region says it once each time it appears, set on the change and not on every keystroke (`aiHintShown`, `aiHintAnnouncement`).
- **AI Mode no longer moves the search field** (nemarOrg/website#525).
  The Try row, the disclosure and the new line were hidden and shown, which pushed the page around; each is now a slot the server renders whenever the overview endpoint is set, always laid out and drawn with `visibility`, so a switch moves nothing.
  Discover's field is 44 px in both states (it was 46 px off and 47 px on).
  `bun run test:e2e` loads Home and Discover at 1280 and 390 px, light and dark, and checks the field's top, its height and the content under it before and after each click, with the line shown and hidden, within 0.5 px, and that the page does not scroll sideways (`e2e/ai-mode-field.spec.ts`; run locally, not in CI).
- **"Ask a follow-up" opens the assistant with the overview as its own first reply and sends nothing** (nemarOrg/website#525, OpenScience-Collective/osa#730).
  It calls `OSAChatWidget.seed(text, {mode: "center"})`; the reader writes the next message.
  The text is Markdown that stands alone: **AI overview** for the quoted search, the summary with each dataset id a link to its page on this site, and the top picks; it is at most 2,000 characters (the most `seed` takes), shortened by dropping the picks' reasons, then the picks, then cutting the summary at a sentence, and the search, the overview's prose and a pick's reason cannot make a link, image, emphasis or code of their own (a heading, quote or list marker that opens the summary is dropped), and a web address in them is broken (`https://x` reads `https x`) so the dataset links are the only links (`seedText`).
  Where the widget has no `seed` (an older widget, or one that did not load) the button is not drawn.
  The old text, which phrased the overview as a question the reader had asked, is gone.

### Fixed

- **Discover no longer scrolls sideways at phone width.**
  The single column of the layout below 880 px was `1fr`, whose minimum is the content's, so the filter chips pushed it past a 390 px viewport; it is now `minmax(0, 1fr)`.

## [0.2.37] - 2026-11-11

This release must reach production before the nemar-cli API 0.10.33.
The API starts to write the `__Host-` ORCID flow cookies at that release, and this site reads the session cookie under its new name and accepts either name for the ORCID pending cookie.
It also sends the form POST that the API's account linking now needs.
The released API (0.10.32) accepts everything this site sends, so releasing the site first leaves no gap.
If the API reaches production first, new ORCID sign-ups fail at the email step and "Connect your ORCID" starts a sign-up instead of a link.

### Added

- **`/oauth/authorize`, the sign-in page of NEMAR's OpenID Connect provider** (nemarOrg/nemar-cli#2017, nemar-cli ADR 0119).
  A site registered with NEMAR sends a person here to sign in with their NEMAR account.
  The page forwards the request and the person's cookie to the API, which decides everything, and then redirects back to the site, asks for consent, or explains a refusal.
  It cannot be framed (`frame-ancestors 'none'`, `X-Frame-Options: DENY`), never enters the edge cache, sends no referrer (the consent screen sends one only to this site, so its form keeps its Origin), and carries no assistant widget.
  On the consent screen only, `form-action` also admits the one client origin the API returned, so the redirect after the form can reach it, and the screen names the host either answer goes to.
  While the provider is off, the page answers 503 with its unavailable panel.
  On `nemar.org` every `/oauth` path redirects to the app host (a `POST` with a 307, so its body survives), because the page needs the sign-in cookie that only the app host receives.
  The general `/api/v1` proxy answers 404 for the authorization routes (`auth/oidc`), whose answers only the page's server code may read; it decides on the path it would actually fetch.
  It also answers 400 for any path that holds a control character or a backslash.
  Needs the nemar-cli API with `POST /auth/oidc/authorize` and `POST /auth/oidc/consent`; until then, or while the provider is off (the API answers 404 until both `OIDC_SECRET` is set and `HOST_PREFIXED_SESSION_COOKIE` is `"1"`), the page shows its unavailable panel.
  Under `bun run dev` the page loops on sign-in, because the development login keeps the legacy cookie name (see the README).

### Changed

- **The site reads the session cookie under its host-prefixed name** (nemarOrg/website#499, nemar-cli ADR 0119 decision 10).
  The API is moving the session cookie from `nemar_session` to `__Host-nemar_session`, which no other `nemar.org` host can set.
  Every reader of the cookie on this site now asks for the new name first and falls back to the old one only when the new one is absent; a request with more than one `__Host-nemar_session` counts as signed out, as it does for the API.
  Sign-out clears both names.
  When the API cannot be reached or sends no cookie, the site clears them itself, and it also clears the legacy cookie set with a domain (the request's own host and `nemar.org`, on a `nemar.org` host only), which a clear without a domain never removes, so a browser that holds either cookie is signed out.
  The ORCID sign-up page accepts the pending cookie under either name (`__Host-nemar_orcid_pending` or `nemar_orcid_pending`), so a sign-up already under way does not bounce on the page; a sign-up in flight when the API deploys fails once at the email step and the person signs in with ORCID again.
  Any ORCID sign-in, link or sign-up that is on ORCID's own screen when the API deploys also fails once, at the callback, because API 0.10.33 reads the flow's state cookie only under `__Host-nemar_oauth_state` while 0.10.32 sets `nemar_oauth_state`; the person starts again.
  Nothing changes for anyone until the API issues the new cookie (behind a flag, the owner's step after the API release).

- **`/oauth/authorize` accepts an authorization request sent by POST from any site; every other form keeps its cross-site check** (nemarOrg/nemar-cli#2020, nemar-cli ADR 0119, website ADR 0031).
  OpenID Connect Core 3.1.2.1 requires the authorization endpoint to take a form POST, and Astro's built-in origin check refuses one from another site.
  That check is switched off (`security.checkOrigin: false`) and the middleware runs the site's own, which is the same rule with one exemption: a `POST` to exactly `/oauth/authorize` with `application/x-www-form-urlencoded`.
  The consent form posts to the same path, so the page refuses (403, as before) any POST that names a consent field unless its Origin is the site's own, and an authorization-request POST can only do what the same request in a GET does.
  A trailing slash, another case, an encoded path, `multipart/form-data`, `text/plain`, a missing content type and every other method or route are refused cross-site exactly as before.
  A visitor who is not signed in is sent to sign-in and returns by GET with the same request.

- **Settings' "Connect your ORCID" submits a form POST instead of following a link** (nemarOrg/nemar-cli#2017, nemar-cli ADR 0119 rule 10).
  The API now arms an ORCID link only from a POST that carries this site's Origin and a live session, as it already did for re-linking, and a GET start is always a plain sign-in.
  The button's copy and where it leads are unchanged, but it is now a button in a form, so it can no longer be opened in a new tab.
  Clicking it with an expired session lands on `/login?error=session_required` ("Sign in to continue.") instead of starting an ORCID sign-in.

## [0.2.36] - 2026-11-02

### Changed

- **The mirror chip follows the API's `mirror` flag, not the version number** (#478).
  The dataset page used to call every `vN.0.0` of an OpenNeuro dataset a mirror.
  It now reads the flag the landing carries on each version, `true`, `false` or `null` (nemar-cli ADR 0111, decision 5).
  The "mirror" chip in the version switcher and the "View as-imported mirror" action in the source toggle appear only for `true`, and the action opens the newest of those.
  A `null` version is an N.0.0 whose OpenNeuro snapshot NEMAR does not know or has not examined; it gets no chip and is never offered as the mirror.
  While a mirror's snapshot is unrecorded, its N.0.0 has no chip.
  A backend that omits the flag gets the old rule, every `vN.0.0`, until a later change removes it.

## [0.2.35] - 2026-10-26

This release needs nemar-cli API 0.10.25 or later, which adds the screening routes and fields.

### Added

- **The Mail tab can hide filtered mail and shows why a ticket was filed quietly.**
  Bulk and list mail, auto-replies, bounces and senders over the hourly cap are filed without an assignee or a notice, and the ticket list hides them unless you ask.
  A new Filtered mail filter chooses between hidden, included and only filtered, and a filtered ticket shows a quiet marker naming the reason in plain words.
  The ticket page shows the reason too, and the history reads "Filter cleared" when a person takes the ticket.
- **An admin can mark a ticket as spam and block its sender in one step.**
  The ticket page asks whether to block nothing, the sender's address or the sender's domain, with an optional reason, and confirms before it acts.
  If the API says the sender's first message did not pass DMARC, an address block can be repeated after a second confirmation, because that address may be forged.
  A domain block of such a sender is refused as the API says, and the API's own message is shown when an address or domain cannot be blocked.
- **A Blocklist page under the Mail tab lists blocked senders and lets an admin add or remove one.**
  An entry is an address or a domain with its subdomains, with the reason, who added it and when.
  Removing an entry asks first, and every value is shown as plain text, never as a link.
- **A queue can be run quietly.**
  The queue form has an "Email a notice for new tickets" toggle, and the queue list shows whether each queue emails a notice.
  A quiet queue still creates, assigns and lists tickets, and an escalation still sends its notice.

## [0.2.34] - 2026-10-26

### Added

- **Admins can work support tickets from the admin portal's new Mail tab** (#479, ADR 0029).
  The tab lists tickets with filters for status, queue, assignee and a search of the subject or sender, shows a ticket's thread oldest first with the sender's SPF, DKIM and DMARC results, and lets an admin reply, add an internal note, assign, set the status or escalate.
  Queues and each person's away window have their own pages, and an owner can edit queues and anyone's away window.
  The tab badge counts the open tickets assigned to you, up to `100+`.
  Which tickets and queues a person sees is decided by the API, and a ticket it will not show is a 404 whether or not it exists.
- **Email in a ticket is shown as plain text and nothing in it is active.**
  Subjects, addresses and bodies are escaped, never parsed as markup, never turned into links, and never load images or other remote content.
  Characters that hide or reorder text, such as control characters, bidirectional overrides and zero-width characters, are shown as visible escapes like `\u202e`.
- **A reply or a note is sent under one key per draft, so it cannot go out or be stored twice.**
  The draft and its `Idempotency-Key` are kept together in the browser session and survive a reload; a note has its own draft and key.
  If the connection drops or the server times out, the draft locks and Try again resends under the same key, which the API answers from what it already did.
  If the mail provider does not confirm a send, the page says the reply may or may not have been delivered and the old key will never send it again; writing a new reply is possible behind a warning that the requester may get two copies.
- **Closed tickets get a summary, and the retention purge keeps only that** (nemar-cli ADR 0112).
  A ticket shows its summary with who wrote it and when, and an admin can write or replace one (1 to 4,000 characters; names, addresses, account ids and quoted text do not belong in it, and an email address is refused).
  A ticket purged under the retention policy says so, shows only its summary and history, and offers no thread or action.
  The ticket list has a Needs summary filter for closed tickets with none yet, and marks purged tickets, whose subject reads "(purged)".
  If a note's outcome is unknown (connection lost, timeout, a 5xx), Try again resends it under the same key and it is stored once.
- **The API proxy forwards `Idempotency-Key`.**
- **Requires the nemar-cli API 0.10.24 or later,** which carries the mail routes (nemar-cli epic #1893).
  A drift test compares the tab's closed lists (statuses, queue strategies, error codes) with nemar-cli's `shared/contract/mail-admin.ts`, so a change to either side fails CI until both agree.

### Changed

- **The Mail tab badge counts tickets you have not opened, and the ticket list marks them.**
  It used to count open tickets assigned to you, so new unassigned mail showed no badge.
  Opening a ticket marks it read for you only, and an unread ticket shows a dot and a bolder title in the list.
- **The Mail filters sit on one aligned row.**
  Labels and controls share a line whatever a field's note says, selects are the same 40px height as the search box in every browser with a theme-aware chevron, and Apply and Clear filters sit at the end of the row.
  The other Mail pages' selects match.
- **The Mail tab follows the API's new reply errors and ticket references** (nemar-cli #1952).
  A reply the provider refused is now a 422 and a reply whose outcome is unknown a 409, because a 502's body was lost before it reached the page, which then showed a generic error instead of the API's reason.
  A sent reply's `header_message_id` may now be null, since the mail provider sets the Message-ID.
  New tickets carry a three-word reference such as `amber-falcon-river`; older tickets keep their ten-character one.

### Fixed

- **Confirmation dialogs open in the middle of the screen again.** The global reset's `margin: 0` removed the browser's centring of modal dialogs, so every confirm dialog in the admin portal opened in the top-left corner.

## [0.2.33] - 2026-10-21

### Added

- **The upload page validates the dropped folder with the BIDS validator before any file is sent** (#161, ADR 0028).
  Once the instant structure check passes, the page runs `@bids/validator` 3.0.2, the release nemar-cli pins and the repository check runs, over the folder in a Web Worker, so the page stays responsive and the validator is not fetched until a folder is validated.
  Findings are grouped by code, errors first, each with its file paths, and warnings are listed collapsed.
  An error stops the upload button and a warning never does, which is the repository check's rule, and like that check the page ignores errors on git-annex pointer files.
  One rule is more lenient than the check: when the browser's request for a HED schema gets no answer at all (offline, a failed lookup, a blocker), that error is listed with the warnings and the page says the HED annotations were not checked, never that no errors were found.
  Every other HED schema error stops the upload, as it does in the check: HED columns with no `HEDVersion`, an invalid or unmergeable specification, a version GitHub answers 404 for, and any other answer from GitHub.
  If the validator cannot run (no Web Worker, a failed download, a crash, no answer in 15 minutes) the page says so in a state of its own, never as a pass, and the upload stays possible, because the repository check is still the authority.
  The check runs on the person's computer and no file content is sent: a dataset whose HED schema ships with the validator makes no request at all, and one that names a version that does not downloads that public schema file from `raw.githubusercontent.com`, with no Referer, which is the only host the worker's own Content-Security-Policy (`public/_headers`) allows.
  The page's policy is unchanged and gains no `'unsafe-eval'`.
  The validator is a 10 MB file built with Deno and committed under `public/vendor/bids-validator/`; `/upload`'s own script grows by 11.2 KB (4.1 KB gzipped).
  The page's introduction now says the validation runs in the browser and again on the dataset repository.

### Changed

- **A `.bidsignore` file is uploaded with the dataset from the browser** (#161).
  The dropzone skipped every name that starts with a dot, so a dataset that lists its non-BIDS files in `.bidsignore` could not pass the BIDS check, on this page or in the repository, and had no way to fix it from the browser.
  Every other dotfile is still skipped, and the structure check no longer calls a root `.bidsignore` a file that does not look BIDS-shaped.
- **CI fails when `validator-version.json` differs from nemar-cli's** (#161, ADR 0028).
  The file is a copy of nemar-cli's pin, and `test/validator-pin-drift.test.ts` compares the two against nemar-cli `dev`, as the account-copy tests do for their contracts.
  When nemar-cli moves the pin, which its bump workflow does monthly, the website's CI fails until the copy is updated and `deno run -A scripts/vendor-bids-validator.ts --relock` has rebuilt the validator.

## [0.2.32] - 2026-10-16

### Added

- **The admin publication page shows the review and the identifier screen** (#459, ADR 0027; nemar-cli#1731).
  Each pending, approving or blocked request shows a review chip and a screen chip from the list.
  A review panel, fetched when an administrator opens it, shows the reasons in the API's own `statement` and neutral `cure` (never the terminal's sentences, whose `cure` carries commands), the identifier screen, and the model's summary and notes under a label that says the model wrote them.
  Approve is absent for a reason no override clears, needs an explicit confirmation to approve over a non-pass, and needs a recorded reason of 10 to 500 characters when the identifier screen found something to read.
  Every Approve and Deny now names the request it was for, and each refusal the API gives is shown in plain words.
  A review can be started from the panel when the API offers one.
  There is no fallback to the old click that sent nothing: if the review detail cannot be read, the page says so and withholds Approve, and if the API predates the page or sends an answer the page cannot trust, it says it is out of step.
  An approve that gets no answer, or only the proxy's own 502, says the approval may have started and asks for a refresh.
  A 401 or 403 for a signed-out or not-allowed account shows the page's own "sign in again" sentence, never the API's, because an inactive account's refusal can name a terminal command.
  The one exception is the origin guard's 403 (code `origin_not_allowed`), whose sentence names no terminal and is printed as the API words it.
  A result for a review panel that was closed meanwhile appears in the page's error region instead of a hidden panel.
  This needs the API side (nemar-cli#1731), which must be deployed to the API before the website: an older API sends no `statement`, so the page withholds the panel and Approve and says it is out of step.
- **A request blocked by the identifier screen has its own badge** (#459).
  The seventh block reason, `identifier_screen_findings`, reads "Identifiers found" instead of the neutral "Blocked".
  The badge also shows on the depositor's dashboard card.

### Changed

- **Account copy matches nemar-cli `dev` again** (#464).
  Three upload-access strings were reworded in nemar-cli (PR #1769): `upload_access.invite.body` and `upload_access.gate.body` now say that being added as a collaborator on someone else's dataset needs upload access too, and that the email address must be verified first, and `upload_access.request.form_body` now asks which dataset you want to collaborate on.
  The website's copy table was transcribed from the old wording, so the `account-copy-drift` test failed on every pull request; it is back in step and the test passes.

## [0.2.31] - 2026-10-13

### Changed

- **Server-side calls to the API can name the visitor** (#449, ADR 0026).
  A new `apiFetch` sends the catalog reads, the session lookup, the notices feed, and the sign-in, ORCID, news-media, device-authorization and `/api/v1` proxy calls over a Cloudflare service binding when the project declares one, with the visitor's address in `X-Forwarded-For`, so the API's rate limiter counts each visitor on their own instead of the site's few shared addresses as one.
  The project declares the binding in `wrangler.toml` (production, the `nemar-api` Worker) and `wrangler.test.toml` (staging, `nemar-api-dev`); previews go without, because a branch build must not be able to name a visitor at the production API.
  A production host with no binding logs one warning per isolate.
  This needs the API side (nemar-cli#1710), which reads the visitor from `X-Forwarded-For` for a call that arrives over a binding, to be deployed to the production API (`nemar-api`) before this release is promoted to `main`.
- **The news pages count each visitor on their own too** (#449, ADR 0026).
  The home page's news column, `/news`, each post, the RSS feed, the sitemap's news list and the social-card redirect still called the API from the shared addresses, so they drew on the shared allowance even once the binding was declared.
  They now go over the service binding with the visitor's address, as the other server calls do; for the feed, the sitemap and the card the visitor is the crawler.
  A test now fails if any caller of the public news reads passes plain `fetch`.
  The same gate applies: the production API must run nemar-cli#1710 before this release is promoted to `main`.

## [0.2.30] - 2026-10-12

### Changed

- **Catalog reads are cached for hours and kept for three days** (#439, #443, #444).
  The site's server-side calls to the API share a few Cloudflare addresses, and the API limits each address, so visitors were drawing on one budget together and Discover showed "Could not load datasets" for minutes at a time.
  A catalog response is now served from the edge cache for ten minutes without asking the API, served at once and refreshed behind the response for up to six hours, and, when the API is failing, served stale for up to three days.
  A 404 or 410 for a dataset drops its stored copy (the API answers 404 for one that went private), while any other 4xx, such as a gateway 403, keeps the copy and logs an error; a response that is not the shape an endpoint returns (`null`, an error envelope) is never stored over a good one.
  While the API is refusing requests it is left alone for a minute, concurrent calls for one URL share one request, and no caller waits past its own deadline for it.
  A page built from stale data answers with `x-nemar-data: stale` and stays at the edge for a minute instead of an hour.
  Discover pages are cached at the edge for an hour (thirty minutes for a search), so a new dataset reaches a page within about an hour and ten minutes.
  When there is nothing to show, Discover answers `503` with `Retry-After`, says the service is busy, and no longer repeats "Could not load datasets" twice in the banner (ADR 0025).
- **Signed-in pages are sent `private`, and the collaborators page reads past the cache** (#443).
  A browser no longer keeps a page that names the visitor, and the page that decides who may manage collaborators no longer acts on a copy that is hours old.
  That page now answers `503` with `Retry-After` when the API is limited or slow, instead of telling an owner their dataset does not exist.
  Discover no longer writes the visitor's search text to the logs when a search fails.
- **Discover search keeps its filters, and filters keep the search** (#440).
  The search box and the filter sidebar were two forms, so each submit dropped the other.
  They are one form now.
  Search sends license, HED, Zarr, and single-modality filters to the API and pages with it, so the count is the real number of matches (a search for "eeg" showed 100 results; the API reports 754), and the pager stops where the API stops.
  Channel density and electrode system stay off during a search, and Sort stays on Relevance, which the API does not change.
- **Filters apply as you select them** (#440).
  A short pause lets two quick clicks make one reload; Apply remains for a browser without JavaScript.
  The page keeps its scroll position and the focused control, and the address leaves out empty and default parameters.
- **The signal viewer's frame is a pale teal in light mode** (#441), where it was a neutral gray-blue. Dark mode is unchanged.
- **The landing page's brain is clearly visible in light mode** (#442).
  The dark image holds its line work in brightness under a constant faint alpha, which light mode inverted and multiplied down to about seven percent ink.
  Light mode now uses its own ink-on-transparent image, made by `scripts/make-hero-brain-light.py`.
- **Download guidance describes stable per-file URLs and byte-range downloads** (#437), and no longer says manifests carry presigned S3 URLs.
- **Bun is pinned to 1.4.3** (#438): every Bun setup step in the CI and staging deploy workflows, and `packageManager` in `package.json`. Dependencies and the lockfile are unchanged.

### Fixed

- **Selected filter chips could not be unselected** (#440).
  A chip the server had rendered as selected kept looking selected after it was unchecked.
- **A participant range typed into the filters could be silently dropped** (#447).
  Typing a minimum and tabbing through the maximum without editing it left the range unapplied, with the Apply button hidden.
  Applying now waits while a range field has focus and resumes when focus leaves the range fields.
- **Back after a live filter showed a control that did not match the page** (#447).
  A chip just clicked stayed checked over the unfiltered list; the filter form is now put back to what the server rendered when the page is restored.
- **A Discover page past the last page** (#447) answered "6 results" over "No datasets match", and was cached for an hour. It now redirects to the last page that has results.
- **A search carrying a leftover density, electrode, or channel filter** (#447) dropped to a 100-result window for a filter that does nothing during a search. It now pages the real results.
- **A search for one modality inside the 100-result window** (#447) let iEEG-only datasets through for EEG; the window now checks the exact modality. (The API's own `modality` is a substring match; that is filed upstream.)
- **The collaborators page** (#447) shows an explanation with a `503` when the dataset service is busy, instead of an empty response.
- **A catalog read that falls well short of the size the API reported** (#447), a markdown mirror built without its catalog row, and a paged read whose time is spent now keep their page out of the edge cache for long, and a consistency re-read no longer adds calls while the API is refusing.

## [0.2.29] - 2026-10-06

### Added

- **A Try again button when the signal viewer fails to open a recording**, on the dataset page's viewer dialog and in the embed (#416).
  Before, a failed first open left an error and a link and only a page reload recovered, which is the worst case in an embed, where a partner's visitor has nothing else on screen.
  The button re-runs the same open through the viewer session, so it is superseded and guarded like any other open.
  It is offered when the mount threw and when the recording's store would not open (an outage), not when the recording has no viewer yet.
  A failed retry says "Still couldn't open" ("still could not load", for an outage), and leaves the keyboard focus on the new button, which is described by the message so a screen reader reads both; when the retry ends in a message with no button (the recording's store is simply not there), the message takes the focus.
  When the viewer's own code failed to load (a network blip), the button reads "Reload page" and reloads with `?view=` naming the recording, so an embed reopens on the same one: Chromium and WebKit remember a failed dynamic import for the life of the document, and a re-run would fail again without asking the network.
  A failed in-place navigation is unchanged: it keeps its controls.

## [0.2.28] - 2026-10-05

### Added

- **An embeddable signal viewer** at `/dataset/<id>/embed`, for partner sites to put in an iframe.
  It takes the dataset page's `?view=` and `?v=`, plus `?theme=light|dark`; it has no nav, footer, notices, assistant widget or analytics, and carries a NEMAR mark on the plot that links back to the dataset.
  It is the only route another site may frame: `frame-ancestors *` and no `X-Frame-Options` there, `'self'` and `SAMEORIGIN` everywhere else (ADR 0023).
  Its privacy icon links to the privacy policy's "Embedded viewer" section (`/privacy#embedded-viewer`).
  Its toolbar hides the time readout, which the plot's time axis already shows: the readout's text grows with the window's start and in clock mode, which could add a toolbar row while paging and shrink the plot (#421), and without it a 360 px frame's toolbar takes two rows instead of three for a recording with one channel group.
  In a frame 560 px wide or less, the overview strip under the scrubber is hidden too, with the annotation ticks and preload progress bar drawn on it, which leaves a 360 x 480 frame about 270 px of plot.
  Refs #411, part of #410.
- **An Embed control in the signal viewer dialog**, next to Copy link, that copies the `<iframe>` snippet for the recording on screen; when the clipboard refuses, the snippet appears selected in a read-only box (Refs #411).
- **Embed calls are counted at the edge.**
  Each `GET /dataset/<id>/embed` answered with a 200 writes one Analytics Engine data point from the middleware, on every serve path: the dataset, the embedding site's hostname from `Referer`, and the kind of request from `Sec-Fetch-Dest` (`iframe`, `document`, `none` or `other`).
  Nothing runs on a partner's page or the visitor's device, and no IP address, user agent, country, cookie, query string or recording is recorded; `HEAD` requests and prefetches are not counted.
  The binding is `EMBED_ANALYTICS`: `nemar_website_embeds` on production and `nemar_website_embeds_dev` on previews and staging, and with no binding the count is skipped, with one logged warning per isolate on a production host (ADR 0024).
  Refs #412, part of #410.
- **A sign-in handoff page for `private.nemar.org`** at `/auth/private/authorize`.
  The private site sends a visitor there with a `state` it generated; the page checks the visitor is signed in, asks the backend for a one-time code bound to that `state`, and redirects to the private site's callback with the code alone.
  The target host comes from `PRIVATE_SITE_BASE` (`https://private-test.nemar.org` on staging); when it is unset, a deployment on the production API targets `https://private.nemar.org` and any other refuses with 501.
  Every response the page itself sends carries `no-store`, `no-referrer` and `noindex` (a cross-host redirect to it carries `no-store`), and a drift test pins the paths to nemar-cli's `shared/contract/private-site.ts` (#396).

### Changed

- **The dataset page's viewer dialog runs on a shared viewer session** (`src/lib/eeg-viewer/viewer-session.ts`), which the embed uses too, so a viewer feature is built once for both.
  Recording navigation, `?view=` links, Copy link and the units notice moved out of the dataset page's script unchanged, checked against characterization runs of the dialog recorded before the move, and the viewer's global styles moved out of `BidsTree.astro` into `src/styles/eeg-viewer.css` (#415, part of #410).
  The edge cache now ignores `?theme=` on every route, since nothing reads it on the server.
- **A recording whose Zarr copy exists but would not load now says "The viewer could not load this recording."**, on the dataset page and in the embed, instead of claiming the copy "may still be generating", which is now said only of a store that is not there (Refs #411; a retry control is #416).
- **The footer's "Privacy settings" control is now "Your Privacy Choices"**, with the standard toggle icon, and moves from the Project links to the end of the copyright line.
  It is still a button and opens the same analytics preference as before (ADR 0019).
  The icon is a shared component, `PrivacyChoicesIcon.astro`, for the embedded viewer page to reuse (#413, part of #410).
- **The middleware keeps a page-set `Referrer-Policy: no-referrer`** instead of overwriting it with the site-wide policy, whatever spelling of the path reached the page (ADR 0021, #396).
- **The docs handoff's grant call no longer follows redirects** (#396).
- **Approving a publication request on the web runs through a backend dispatch** (ADR 0022).
  Approval is not one request: after the DOI is published, S3 Object Lock runs in batches of 100 objects that the caller must keep requesting, which the page could not finish.
  Approve now calls `POST /admin/publish/:id/approve-dispatch`, a GitHub Action in `nemarDatasets/.github` carries the approval out, and the page only watches the request's `status` and `current_step`.
  A row shows Approve, Queued, or Running with its current step, and Resume or Retry when a run stalls; the page refreshes every 20 s while a row runs.
  A backend that does not report `approval_in_flight` gets the CLI command instead of a button, and `WEB_PUBLISH_APPROVE_ENABLED` is the kill switch (#408).
- **The publication queue shows 50 rows per page**, with Previous and Next, "Page 3 of 16", and "Showing 101 to 150 of 780".
  The page is `?page=N`; a malformed value is page 1 and one past the end is the last page, tab counts stay totals, and the 20-second refresh keeps the page you are on.
  The list is still fetched whole, so this cuts the Published tab's HTML from about 3.5 MB to 365 KB, not the fetch (#409).

### Fixed

- **The dataset page and the embed quote a link's `?view=` and `?v=` only when they look like a recording or a version.**
  The "no recording matches" notice and the embed's unknown-version note quoted the raw values, so anyone writing a link, or framing the embed, could put their own sentence on a nemar.org page.
  A `?view=` shaped like an entity string, filename or path, and a `?v=` shaped like a version token, are still quoted; anything else reads "a recording" or "That version" (#426, from the #424 release review).
- **The publication queue lists requests again.**
  `/admin/publication-requests` listed nothing, under every tab: it read the owner-side status object, while the admin list route returns the raw request row.
  It now reads the real row, and the All tab is gone: Pending (which includes a request mid-approval), Published, Denied and Blocked, each with a count.
  Each dataset appears once, under its latest request, and SQLite timestamps are read as UTC, so ages no longer shift by the viewer's time zone (#407).
- **The signal viewer's channel readout keeps its "· N hidden" count while a window loads.**
  With Hide bad on, the count was cleared at the start of every render and added back once the read landed; in the embed, where the plot is fitted to the frame, that flip could wrap and unwrap the toolbar and keep re-rendering for half a second or more per page step, with a brief scrollbar.
  The count now comes from the channels in view and is written once, before the read.
  A degraded view pyramid now reads "Some zoom levels failed to load" rather than "Overview incomplete", which also makes sense where the overview strip is hidden.
  Refs #421, part of #410.

## [0.2.27] - 2026-10-01

### Changed

- **Production's Open Science Assistant is pinned to OSA 0.8.16** (`v0.8.16`, `0e966d60`), with a new integrity value (ADR 0018, update 2026-10-01).
  It adds launcher position, size and offset settings; this site sets none of them, and NEMAR's community config in OSA writes out the desktop values at what the launcher already had, so nothing moves.
  The new test, "the production pin in wrangler.toml", fails CI if a repin leaves `wrangler.toml` malformed, where before that degraded silently to no widget.
  Staging follows OSA's `develop` and is unchanged (#398).

### Fixed

- **Sign in and the account menu show on phones.**
  At 880 px and below the header hid its whole actions group, so a phone had no Sign in link and a signed-in person could not reach Upload dataset, My datasets, Settings or Admin.
  The account control now stays in the header row, just left of the hamburger.
  On a phone (640 px and below) its panel spans the page gutters; from 641 to 880 px it is a 22 rem panel at the right edge.
  The hamburger panel and the account menu close each other, the controls are 44 px tall, and the Sign in label no longer wraps at 320 px.
  The theme toggle stays desktop-only; signed-out phones have no theme control (#401) (#397).
- **The phone header's panels hold up in two edge cases, and answer Escape.**
  A long email address no longer widens the account panel past the left edge of a 320 px screen, which it did from about 30 characters.
  On a short landscape phone the panel scrolls instead of running off the bottom, where "Sign out" was cut off.
  Escape closes either panel and hands focus back to its button (#404).

## [0.2.26] - 2026-09-30

### Added

- **The footer links the observability dashboard.**
  "Observability" sits under Explore, after Citations, and opens `dashboard.nemar.org/observability/` in a new tab like the other dashboards and the documentation (#394).

### Fixed

- **The three landing columns share one height.**
  The news, most cited and latest datasets columns under the hero were sized by item count: each list showed a fixed five rows while the news column, with its banner, ran about 650 px, so the columns ended at different heights and the three links at the bottom sat at three different positions.
  From 1024 px the three columns now share one grid row; from 720 to 1023 px the news column spans the top and the two lists share the row below.
  The lists fill the height they are given with as many whole rows as fit, and the links are pinned to the bottom so they line up; rows with no room are taken out of the tab order.
  Stacked on a phone each list still shows five rows (#394).

## [0.2.25] - 2026-09-30

### Fixed

- **The front page's "Most cited datasets" card ranks from the citation dashboard's own counts.**
  It read `num_citations` from the catalog, which nemar-cli copies in once a day and which trails a nightly run by most of a day; a dataset that left the dashboard's counts also kept its old count there, so the card still showed BCCWJ-MEG at 335 after the gate left it none.
  The page now reads `dashboard.nemar.org/citations/api/index.json` for the counts and takes the names from the catalog rows it already downloads for the hero stats (so a dataset that is not public cannot reach the card, and no extra request is made).
  When the dashboard cannot be read, the same rows rank by the catalog's own counts, and that render gets the short cache window (#390).

## [0.2.24] - 2026-09-30

### Fixed

- **A dataset card's "Updated" date is now the latest release date.**
  It read the catalog row's `updated_at`, which any write to the row bumps (an enrichment reindex, a DOI sync), so a catalog-wide sweep made every card read the day of the sweep.
  It now reads the `latest_version_at` field from api.nemar.org, which the API serves, and shows nothing when a row carries none (#384).
- **Signing out lands on the login page.**
  The sign-out form redirected to `/`, which the middleware sends to `https://nemar.org/` once the session cookie is gone.
  Chrome's documented behavior is to apply the CSP `form-action 'self'` to every hop of a form redirect chain, so that cross-host hop is refused and the person is signed out but the page does not move (inferred from that behavior, not reproduced in a signed-in browser).
  It now redirects to `/login`, an app route, so the chain ends on the app host, and a test pins the target (#385, #388).

## [0.2.23] - 2026-09-29

### Changed

- **The article banner sits beside the header, and the landing columns have more room.**
  From 900 px up, an article with a banner puts the header and the banner in one wide band, text on the left and the picture anchored right, each banner keeping its own shape inside a box up to 30 rem tall instead of a full-width picture.
  On the landing page the gutters between the three columns widen (4 rem, from 2.5 rem), the news column narrows a little (1.15fr, from 1.3fr), the lead banner is shorter (2:1, from 16:10), the column titles, lead title and summary, and briefs drop one type step, and the rows in the cited and latest lists are tighter (#382).

### Fixed

- **News social cards now render.**
  0.2.22 shipped with no news OG cards, so `/og/news/<slug>.png` fell back to the WebP banner, which several link-preview services do not show.
  The generator script declared two constants below the loop that used them, so every card threw before it was drawn.
  The declarations moved above the loop, a failed card now prints a WARNING, and a regression test renders five real 1200x630 cards (#380, #381).

## [0.2.22] - 2026-09-29

### Added

- **A news section.**
  `/news` lists posts and `/news/<slug>` shows one, with a banner, inline figures and an RSS feed at `/news/feed.xml`.
  Images are served same-origin through `/news/media/<file>` (ADR 0020).
  A post's social image is `/og/news/<slug>.png`, which redirects to a build-time card when one exists and otherwise to the post's banner; this release rendered no cards, which 0.2.23 fixes.
  News joins the header navigation, the footer's Explore list, the sitemap and `llms.txt`.
  Admins write posts at `/admin/news`, with a Markdown preview, banner and inline image upload by button, drop or paste, drafts, scheduling and backdating (#372).
- **Three live columns on the landing page.**
  They replace the two feature cards under the hero: the newest news with its banner, the most cited datasets (each linking to its citation dashboard page, with a bar against the top count), and the latest datasets.
  Each column loads alongside the hero stats and fails soft, so a failed or empty one is dropped and the rest widen; a partial render is edge-cached for 60 s instead of 10 min (#372).
- **A stopgap watchdog for pushes GitHub does not deliver.**
  `push-watchdog.yml` runs every ten minutes and, for a `staging` or `main` tip older than ten minutes with no workflow run, starts the runs its push would have and comments on #374.
  Auto Bump Staging can now be dispatched and checks the tip it checked out, so a replay cannot bump twice (#375).

### Changed

- **The cookie notice is shorter.**
  It ran to ten lines of implementation detail; it now says what is collected, that it is never sold, and that Strict only turns analytics off, with a link to the privacy policy.
  Settings' privacy card uses the same wording (#377).
- **Staging follows OSA's `develop` instead of a pinned commit.**
  `test.nemar.org` talks to OSA's dev backend, so a pinned release widget made the two halves of one page different versions.
  Staging drops its integrity hash for it; production stays pinned (ADR 0018, update 2026-09-29) (#378).

### Security

- **Markdown links are filtered by scheme.**
  The renderer behind dataset READMEs and news posts blocked `javascript:` and `data:` by prefix, so a control character inside the scheme, which browsers strip, slipped a script URL through.
  It now allows only `http`, `https` and `mailto` links, plus relative ones, and turns any other scheme into `#`.
  The same pass fixes doubled `&amp;` in query strings, emphasis inside URLs and a link nested in a link (#372).

## [0.2.21] - 2026-09-28

### Changed

- **The admin portal is restyled to match the public observability dashboard.**
  Light and dark follow the system theme.
  Overview leads with a "Needs attention" list (errors before warnings, including a stale snapshot), then headline figures with sparklines and deltas, a Storage card that reads "Not collected yet" until the observability `storage` section exists (nemar-observability#82), and a small usage panel for the last 30 UTC days.
  Users, user detail, imports, notices and publication requests get a visual pass only, with no change to behavior, endpoints, auth or actions.
  In the admin portal, byte figures now use SI units, as the public dashboard does (59.7 TB becomes 65.6 TB) (#366).

## [0.2.20] - 2026-09-28

### Added

- **Anonymous usage analytics.**
  Umami runs on production's public pages and the signed-in upload flow, on by default, with an opt-out in the first-visit notice and in Settings.
  Pageviews carry fixed route categories; citation, viewer and upload actions are a five-event allowlist with no dataset IDs.
  Test and preview hosts, Settings, admin and unlisted routes send nothing.
  The choice is shared between nemar.org and app.nemar.org by a first-party cookie, with per-site browser storage as the fallback, and the footer carries a Privacy settings control (ADR 0019).
  The Content-Security-Policy admits the tracker's host, `analytics.nemar.org`.
  The production website ID is set in `wrangler.toml` and staging builds carry none (#363, #365, #367).

## [0.2.19] - 2026-09-25

### Changed

- **The Open Science Assistant is pinned to OSA 0.8.15** (`v0.8.15`, `db53bcc5`) on production and staging, with a new integrity value (ADR 0018, update 2026-09-25).
  It brings Python in Safari, SciPy for NEMAR's spectra and ERPs, and Copy and Download for a run's code and figures (#361).

## [0.2.18] - 2026-09-24

### Added

- **The Open Science Assistant is on nemar.org.**
  The chat widget is embedded site-wide from `Base.astro`, switched on per environment by build variables, and production pins OSA 0.8.14 with an integrity hash.
  It is left off the pages that carry or grant a credential: `/cli/authorize`, `/login`, `/signup`, `/auth/*` and `/settings`.
  The script is deferred, so a slow or unreachable widget host no longer blocks the parser or the scripts after it (#350, #358, #360).
- **The assistant knows what is on screen.**
  A dataset page tells the widget the dataset, whether it has a Zarr copy, and the subject and task of the first recording in its Zarr index, and the reader's light or dark theme is passed to the widget too (#351, #352, #356).

### Changed

- **The Content-Security-Policy admits the assistant's notebook tab.**
  The policy gains a `frame-src` for the two notebook hosts, and `img-src` gains the two OSA edge hosts for the widget's logo (#350, #353).

### Fixed

- **Sandbox dataset pages read their catalog row.**
  An exemplar's page on test.nemar.org (an `xx` id) showed no Zarr tag although the dataset has a Zarr copy, because only `nm` and `on` ids were looked up.
  The dataset page, its Markdown twin, its Open Graph image and search hydration now read the row for `xx` ids too, and the sitemap keeps sandbox rows out by prefix (#355).

## [0.2.17] - 2026-09-22

### Changed

- **Discover has one viewer filter and a sort toolbar.**
  Features drops "Has Zarr viewer" and "Zarr viewer verified" for a single "Has viewer" flag (`?has_viewer=1`; old `?has_zarr_verified=1` links land on it).
  A green Zarr chip ends the Modality group, behind a divider (`?has_zarr=1`), and filters on its own, outside the modality OR/AND.
  Sort moves from the sidebar to a "Sort by" select beside the result count, which carries the sidebar's current filters when it re-sorts (#347).
- **The participants range sits on one line, and the data-quality pill reads "Coming soon"** instead of naming an internal roadmap phase (#348).

### Fixed

- **Every dataset with a Zarr copy shows the Zarr tag.**
  The tag keyed on the fidelity sweep's verdict, and the sweep skipped datasets with no GitHub repository, so no `on*` mirror ever got one (156 tagged against 635 with a copy).
  It now keys on having a Zarr copy; only a failed fidelity check changes the tag itself, to the amber warning kind, and the sweep's other verdicts moved into the tooltip (#347).

## [0.2.16] - 2026-09-22

### Changed

- **The Content-Security-Policy admits the Open Science Assistant.**
  `script-src` and `connect-src` for jsDelivr, `connect-src` for the assistant's edge hosts, and `worker-src 'self' blob:` for its runtime's worker, ahead of the embed itself (ADR 0017) (#342).

## [0.2.15] - 2026-09-21

### Added

- UCSD Library and EZID logos in the footer's sponsors and partners row,
  using the same colorable-on-hover treatment as the other partner marks
  (#336, #337).

### Changed

- All nine footer partner/maker logo links now open in a new tab
  (`target="_blank"`), so leaving to a partner site no longer navigates the
  visitor away from NEMAR; each link's accessible name now announces
  "(opens in a new tab)" to match (#336, #340).
- Higher-resolution AWS "Powered by AWS" asset (#336).

### Fixed

- The NIH footer logo was actually a mismatched NIH Intramural Research
  Program lockup with dead paths left over from editing, not the NIH
  institutional mark. Replaced with a clean vector of the correct mark
  (colors unchanged — #20558a / #616265 were already correct, verified
  against NIH's own NCBI style guide — only the extraneous wrong-lockup
  paths were removed), and switched to the same monochrome-by-default /
  true-color-on-hover behavior as the other partner logos (#337, #338).
- EZID's wordmark+tagline lockup is wider than the footer's shared logo
  sizing accommodated, so it rendered noticeably smaller than its
  neighbors; given a per-logo width allowance to fix it (#340).
