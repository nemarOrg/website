/**
 * Capture the Metadata panel's fixtures from the REAL nemar-cli metadata route, its real metadata
 * checker and its real conformance reduction (nemar-cli ADR 0146 decisions 11 and 12; epic
 * nemarOrg/nemar-cli#2524 phase 1a; website#626).
 *
 *   NEMAR_CLI_DIR=<checkout of nemar-cli's quality epic branch> \
 *     bun scripts/capture-metadata-quality-fixtures.mjs
 *
 * The checkout needs `bun install` at its root and in `backend/`. Nothing is stood in for:
 *
 * - `metadata-*.json`: `GET /<id>/metadata.json` through the backend's own `dataRoutes` over a real
 *   migrated database. Each world's `metadataQuality` record is the real checker's document
 *   (`checkMetadata`) over a synthetic dataset tree of nemar-cli's own fixtures
 *   (test/fixtures/metadata-quality/) or over a small tree built here the way nemar-cli's rule tests
 *   build theirs, and its `conformance` record the real reduction (`reduceValidatorOutput`) of a
 *   captured validator output (test/fixtures/conformance/), each written with the result route's own
 *   insert (`storeQualityRecord`) and selected and checked again by the route on read.
 * - `verdicts.json`: quality documents and rows with the verdict of Ajv over nemar-cli's vendored
 *   neuroschema bundle and the findings of nemar-cli's own item and conformance checks
 *   (`shared/contract/quality-checks.ts`), for the site's hand-written guards to reproduce. The cases
 *   are the served documents, named changes of them, and neuroschema's own vendored vectors
 *   (`shared/contract/neuroschema/quality/vectors/`), each verdict recomputed here, never trusted.
 *
 * - `archive.json`: `GET /datasets/quality/metadata` through the backend's own `datasetRoutes` over
 *   the same database (the worlds above and two public datasets with no record), the archive-wide
 *   tally the page `/quality/metadata` draws, with the answer's cache headers.
 *
 * Dataset ids are in a band no live dataset uses. No real host, person or path appears.
 */

import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const NEMAR_CLI_DIR = process.env.NEMAR_CLI_DIR;
if (!NEMAR_CLI_DIR) {
  console.error("Set NEMAR_CLI_DIR to a checkout of nemar-cli's quality epic branch.");
  process.exit(1);
}
const root = resolve(NEMAR_CLI_DIR);
const here = dirname(fileURLToPath(import.meta.url));
const OUT = resolve(here, "..", "test", "fixtures", "quality-metadata");
const load = (path) => import(join(root, path));

const COMMIT = spawnSync("git", ["rev-parse", "--short=8", "HEAD"], {
  cwd: root,
  encoding: "utf8",
}).stdout.trim();

const { Hono } = await import(Bun.resolveSync("hono", join(root, "backend")));
const { dataRoutes } = await load("backend/src/routes/data.ts");
const { datasetRoutes } = await load("backend/src/routes/datasets/index.ts");
const { MetadataArchiveAnswerSchema, METADATA_ARCHIVE_PATH } = await load(
  "shared/contract/quality-archive.ts",
);
const { freshDb, realD1 } = await load("backend/test/helpers/d1.ts");
const { storeQualityRecord } = await load("backend/src/services/quality-records.ts");
const { checkMetadata, inputSha256 } = await load("shared/metadata-quality/index.ts");
const { fixtureFiles, inputFromFiles, inputFromFixture } = await load(
  "test/helpers/metadata-quality-fixture.ts",
);
const { conformanceInputSha256, listLines, reduceValidatorOutput } = await load(
  "shared/conformance/reduce.ts",
);
const { checkConformance, checkQualityItems } = await load("shared/contract/quality-checks.ts");
const { compileNeuroschemaValidator } = await load("test/contract/neuroschema-validator.ts");

const SCHEMAS = {
  metadataQuality: "nsc:/extensions/metadataQuality.schema.json",
  conformance: "nsc:/extensions/conformance.schema.json",
  itemResult: "nsc:/definitions/qualityItemResult.schema.json",
  provenance: "nsc:/definitions/qualityProvenance.schema.json",
};
const validators = Object.fromEntries(
  Object.entries(SCHEMAS).map(([name, id]) => [name, compileNeuroschemaValidator(id)]),
);
const validateExtensions = compileNeuroschemaValidator(
  "nsc:/extensions/extensionsContainer.schema.json",
);

const clone = (value) => JSON.parse(JSON.stringify(value));
const SOURCE_COMMIT = "c".repeat(40);
const TOOL_COMMIT = "7".repeat(40);
const VERSION = "1.0.0";

// --- 1. metadata.json, one world per case the panel draws -------------------------------------------

/** Six EEG recordings with nothing beside them, as nemar-cli's rule tests build a bare dataset. */
function bareEeg() {
  const files = {};
  for (let i = 1; i <= 6; i++) {
    const s = `sub-0${i}`;
    files[`${s}/eeg/${s}_task-rest_eeg.edf`] = "";
  }
  return files;
}

/** nemar-cli's complete EEG fixture with every recording sidecar made invalid JSON. */
function invalidSidecars() {
  const files = fixtureFiles("eeg-complete");
  for (const path of Object.keys(files)) {
    if (/_eeg\.json$/.test(path)) files[path] = "[1]";
  }
  return files;
}

const WORLDS = [
  // name, id, modalities, the tree, the conformance case (or null)
  ["eeg-full", "nm099701", "eeg", { fixture: "eeg-complete" }, "pass"],
  ["eeg-partial", "nm099702", "eeg", { fixture: "eeg-placeholders" }, "warnings-only"],
  ["mirror", "on099703", "eeg", { files: bareEeg }, "annex-mixed"],
  ["small-cell", "nm099704", "eeg", { fixture: "eeg-small-cells" }, null],
  ["unknown", "nm099705", "eeg", { files: invalidSidecars }, null],
  ["meg", "nm099706", "meg", { fixture: "meg-only" }, null],
  ["not-computable", "nm099707", "eeg", { files: bareEeg }, null],
  ["unreadable", "nm099708", "eeg", { fixture: "broken" }, null],
];

const db = freshDb();
const app = new Hono();
app.route("/", dataRoutes);
const env = () => ({ DB: realD1(db), ENVIRONMENT: "test" });

function seedDataset(id, modalities) {
  db.run(
    `INSERT INTO datasets (dataset_id, name, owner_user_id, status, visibility, is_sandbox, anonymous, modalities,
                           first_published_at)
     VALUES (?, ?, -1, 'active', 'public', 0, 0, ?, '2026-01-01 00:00:00')`,
    [id, `Metadata quality fixture ${id}`, modalities],
  );
  db.run(
    `INSERT INTO dataset_versions (dataset_id, version, doi, provider, created_at)
     VALUES (?, ?, ?, 'ezid', '2026-02-01 00:00:00')`,
    [id, VERSION, `10.0000/${id}.v${VERSION}`],
  );
}

/** The real checker's result for a world's tree, bound to the dataset, version and commit. */
async function checked(id, tree) {
  const base = tree.fixture
    ? await inputFromFixture(tree.fixture)
    : await inputFromFiles(tree.files());
  const input = {
    ...base,
    datasetId: id,
    datasetVersion: VERSION,
    sourceCommit: SOURCE_COMMIT,
    reader: null,
  };
  return checkMetadata(input, await inputSha256(input));
}

/** The real reduction of a captured validator output, bound the same way. */
async function reduced(name) {
  const dir = join(root, "test", "fixtures", "conformance", name);
  const base = {
    validationText: readFileSync(join(dir, "validation.json"), "utf8"),
    annexFiles: listLines(readFileSync(join(dir, "annex-files.txt"), "utf8")),
    annexUnresolved: listLines(readFileSync(join(dir, "annex-unresolved.txt"), "utf8")),
    validatorVersion: "3.0.2",
  };
  const out = reduceValidatorOutput({
    ...base,
    datasetVersion: VERSION,
    sourceCommit: SOURCE_COMMIT,
    computedAt: "2026-11-29T12:00:00Z",
    inputSha256: await conformanceInputSha256(base),
  });
  if (!out.ok) throw new Error(`conformance case ${name} does not reduce: ${out.reason}`);
  return out;
}

async function store(id, namespace, checkerName, document, facts) {
  const outcome = await storeQualityRecord(realD1(db), {
    datasetId: id,
    datasetVersion: VERSION,
    namespace,
    checkerName,
    checkerVersion: document.provenance.checker.version,
    sourceCommit: SOURCE_COMMIT,
    toolCommit: TOOL_COMMIT,
    inputSha256: document.provenance.input_sha256,
    document: JSON.stringify(document),
    facts: JSON.stringify(facts),
    computedAt: document.provenance.computed_at,
  });
  if (outcome !== "stored") throw new Error(`${id} ${namespace}: ${outcome}`);
}

const files = {};
const served = {};
for (const [name, id, modalities, tree, conformance] of WORLDS) {
  seedDataset(id, modalities);
  const result = await checked(id, tree);
  await store(id, "metadataQuality", "nemar-metadata", result.document, {
    recordings: result.recordings,
    reader: result.reader,
    profiles: result.profiles,
  });
  if (conformance !== null) {
    const out = await reduced(conformance);
    await store(id, "conformance", "nemar-conformance", out.document, out.facts);
  }
  const res = await app.request(`/${id}/metadata.json`, {}, env());
  const text = await res.text();
  if (res.status !== 200) throw new Error(`${name}: status ${res.status}`);
  const body = JSON.parse(text);
  if (!validateExtensions(body.extensions)) {
    throw new Error(`${name}: the extensions do not validate`);
  }
  if (body.extensions.metadataQuality === undefined) {
    throw new Error(`${name}: the route did not serve the metadataQuality record`);
  }
  if ((conformance !== null) !== (body.extensions.conformance !== undefined)) {
    throw new Error(`${name}: the conformance record is not served as stored`);
  }
  served[name] = body.extensions;
  files[`metadata-${name}.json`] = {
    _provenance: {
      command:
        "NEMAR_CLI_DIR=<nemar-cli checkout> bun scripts/capture-metadata-quality-fixtures.mjs",
      nemar_cli_commit: COMMIT,
      route: `GET /${id}/metadata.json`,
      world: {
        modalities,
        tree: tree.fixture ?? tree.files.name,
        conformance,
      },
      note: "The real dataRoutes over a real migrated database; the records are the real checker's and the real conformance reduction's, written with the result route's own insert. `text` is the body as served, byte for byte.",
    },
    status: res.status,
    text,
  };
}

// --- 1b. The archive-wide tally over the same database ----------------------------------------------

for (const id of ["nm099711", "nm099712"]) seedDataset(id, "eeg");
{
  const api = new Hono();
  api.route("/datasets", datasetRoutes);
  const res = await api.request(METADATA_ARCHIVE_PATH, {}, env());
  const text = await res.text();
  if (res.status !== 200) throw new Error(`archive: status ${res.status}`);
  const answer = MetadataArchiveAnswerSchema.parse(JSON.parse(text));
  if (answer.datasets_public !== WORLDS.length + 2 || answer.datasets_counted !== WORLDS.length) {
    throw new Error("archive: the tally does not count the seeded datasets");
  }
  files["archive.json"] = {
    _provenance: {
      command:
        "NEMAR_CLI_DIR=<nemar-cli checkout> bun scripts/capture-metadata-quality-fixtures.mjs",
      nemar_cli_commit: COMMIT,
      route: `GET ${METADATA_ARCHIVE_PATH}`,
      note: "The real datasetRoutes over the database of the metadata-*.json worlds and two public datasets with no record. `text` is the body as served, byte for byte.",
    },
    status: res.status,
    cache_control: res.headers.get("Cache-Control"),
    text,
  };
}

// --- 2. The guards' verdicts ------------------------------------------------------------------------

/** Ajv's verdict for one kind of instance, and nemar-cli's own check findings when it is valid. */
function verdictOf(kind, instance) {
  const validate = validators[kind];
  const valid = validate(instance) === true;
  let checks = null;
  if (valid && kind === "metadataQuality") {
    checks = checkQualityItems(instance.items, instance.level).map((f) => f.word);
  } else if (valid && kind === "conformance") {
    checks = checkConformance(instance).map((f) => f.word);
  }
  return { valid, checks };
}

const FULL = served["eeg-full"].metadataQuality;
const PASS = served["eeg-full"].conformance;
const FAILS = served.mirror.conformance;

/** A copy of `base` with `edit` applied; a member set to `undefined` is left out, as JSON has it. */
const changed = (base, edit) => () => {
  const d = clone(base);
  edit(d);
  return clone(d);
};
const item = (edit) => changed(FULL, (d) => edit(d.items[3]));
const prov = (edit) => changed(FULL, (d) => edit(d.provenance));

const CASES = [
  ...Object.entries(served).flatMap(([name, ext]) => [
    [
      `served_${name}`,
      "The document the route served.",
      "metadataQuality",
      () => ext.metadataQuality,
    ],
    ...(ext.conformance
      ? [
          [
            `served_${name}_conformance`,
            "The conformance document the route served.",
            "conformance",
            () => ext.conformance,
          ],
        ]
      : []),
  ]),
  // The root and the level.
  ["mq_not_object", "A document is an object.", "metadataQuality", () => []],
  [
    "mq_no_level",
    "level is required.",
    "metadataQuality",
    changed(FULL, (d) => {
      d.level = undefined;
    }),
  ],
  [
    "mq_level_other",
    "level is dataset or record.",
    "metadataQuality",
    changed(FULL, (d) => {
      d.level = "archive";
    }),
  ],
  [
    "mq_no_items",
    "items is required.",
    "metadataQuality",
    changed(FULL, (d) => {
      d.items = undefined;
    }),
  ],
  [
    "mq_items_object",
    "items is an array.",
    "metadataQuality",
    changed(FULL, (d) => {
      d.items = {};
    }),
  ],
  [
    "mq_no_provenance",
    "provenance is required.",
    "metadataQuality",
    changed(FULL, (d) => {
      d.provenance = undefined;
    }),
  ],
  [
    "mq_extra_member",
    "The root is closed.",
    "metadataQuality",
    changed(FULL, (d) => {
      d.stale = true;
    }),
  ],
  [
    "mq_profiles_member",
    "The legacy profile is not a member.",
    "metadataQuality",
    changed(FULL, (d) => {
      d.profiles = {};
    }),
  ],
  [
    "mq_item_set_null",
    "A metadata document names its item set.",
    "metadataQuality",
    prov((p) => {
      p.item_set_version = null;
    }),
  ],
  [
    "mq_empty_items",
    "No rows is a valid document.",
    "metadataQuality",
    changed(FULL, (d) => {
      d.items = [];
    }),
  ],
  [
    "mq_too_many_items",
    "At most 256 rows.",
    "metadataQuality",
    changed(FULL, (d) => {
      d.items = Array.from({ length: 257 }, () => d.items[0]);
    }),
  ],
  // Provenance.
  [
    "prov_checker_string",
    "checker is an object.",
    "metadataQuality",
    prov((p) => {
      p.checker = "nemar-metadata";
    }),
  ],
  [
    "prov_checker_extra",
    "checker is closed.",
    "metadataQuality",
    prov((p) => {
      p.checker.commit = "abc";
    }),
  ],
  [
    "prov_checker_name_upper",
    "A checker name is lowercase.",
    "metadataQuality",
    prov((p) => {
      p.checker.name = "Nemar";
    }),
  ],
  [
    "prov_dataset_version_null",
    "An unrecorded dataset version is null.",
    "metadataQuality",
    prov((p) => {
      p.dataset_version = null;
    }),
  ],
  [
    "prov_dataset_version_space",
    "A version has no space.",
    "metadataQuality",
    prov((p) => {
      p.dataset_version = "1.0 beta";
    }),
  ],
  [
    "prov_commit_short",
    "A source commit is 40 hexadecimal digits.",
    "metadataQuality",
    prov((p) => {
      p.source_commit = "abc123";
    }),
  ],
  [
    "prov_commit_null",
    "An unrecorded source commit is null.",
    "metadataQuality",
    prov((p) => {
      p.source_commit = null;
    }),
  ],
  [
    "prov_digest_upper",
    "A digest is lowercase hexadecimal.",
    "metadataQuality",
    prov((p) => {
      p.input_sha256 = p.input_sha256.toUpperCase();
    }),
  ],
  [
    "prov_no_validator",
    "validator is required, null when none.",
    "metadataQuality",
    prov((p) => {
      p.validator = undefined;
    }),
  ],
  [
    "prov_validator_object",
    "A validator has a name and a version.",
    "metadataQuality",
    prov((p) => {
      p.validator = { name: "@bids/validator", version: "3.0.2" };
    }),
  ],
  [
    "prov_validator_no_version",
    "A validator's version is required.",
    "metadataQuality",
    prov((p) => {
      p.validator = { name: "@bids/validator" };
    }),
  ],
  [
    "prov_computed_at_offset",
    "computed_at is UTC with Z.",
    "metadataQuality",
    prov((p) => {
      p.computed_at = "2026-12-01T00:00:00+00:00";
    }),
  ],
  [
    "prov_computed_at_fraction",
    "computed_at may carry a fraction.",
    "metadataQuality",
    prov((p) => {
      p.computed_at = "2026-12-01T00:00:00.123Z";
    }),
  ],
  [
    "prov_computed_at_newline",
    "computed_at ends at the Z.",
    "metadataQuality",
    prov((p) => {
      p.computed_at = "2026-12-01T00:00:00Z\n";
    }),
  ],
  [
    "prov_extra_member",
    "provenance is closed.",
    "metadataQuality",
    prov((p) => {
      p.host = "x";
    }),
  ],
  // Rows: the schema's cross-member rules.
  [
    "item_measured_null_value",
    "A measured row has a value.",
    "metadataQuality",
    item((i) => {
      i.value = null;
    }),
  ],
  [
    "item_value_other",
    "A value is present, placeholder or absent.",
    "metadataQuality",
    item((i) => {
      i.value = "partial";
    }),
  ],
  [
    "item_state_other",
    "A state is one of the eight.",
    "metadataQuality",
    item((i) => {
      i.state = "stale";
    }),
  ],
  [
    "item_measured_reason",
    "A measured row has no reason.",
    "metadataQuality",
    item((i) => {
      i.reason = "small_cell";
    }),
  ],
  [
    "item_unknown_value",
    "A row that is not measured has no value.",
    "metadataQuality",
    item((i) => {
      i.state = "unknown";
      i.reason = "invalid_json";
      i.counts = undefined;
    }),
  ],
  [
    "item_unknown_no_reason",
    "An unknown row has a reason.",
    "metadataQuality",
    item((i) => {
      i.state = "unknown";
      i.value = null;
      i.counts = undefined;
    }),
  ],
  [
    "item_unknown",
    "An unknown row with its reason.",
    "metadataQuality",
    item((i) => {
      i.state = "unknown";
      i.value = null;
      i.reason = "invalid_json";
      i.counts = undefined;
    }),
  ],
  [
    "item_unknown_counts",
    "Only a measured row carries counts.",
    "metadataQuality",
    item((i) => {
      i.state = "unknown";
      i.value = null;
      i.reason = "invalid_json";
    }),
  ],
  [
    "item_not_processed_reason",
    "A not processed row has no reason.",
    "metadataQuality",
    item((i) => {
      i.state = "not_processed";
      i.value = null;
      i.reason = "reader_pending";
      i.counts = undefined;
    }),
  ],
  [
    "item_not_supported_reason",
    "A not supported row may carry a reason.",
    "metadataQuality",
    item((i) => {
      i.state = "not_supported";
      i.value = null;
      i.reason = "no_checker";
      i.counts = undefined;
    }),
  ],
  [
    "item_not_supported_bare",
    "A not supported row may carry none.",
    "metadataQuality",
    item((i) => {
      i.state = "not_supported";
      i.value = null;
      i.with = null;
      i.of = null;
      i.counts = undefined;
    }),
  ],
  [
    "item_withheld_counted",
    "A withheld row has no coverage.",
    "metadataQuality",
    item((i) => {
      i.state = "withheld";
      i.value = null;
      i.reason = "small_cell";
      i.counts = undefined;
    }),
  ],
  [
    "item_withheld",
    "A withheld row with its rule.",
    "metadataQuality",
    item((i) => {
      i.state = "withheld";
      i.value = null;
      i.reason = "small_cell";
      i.with = null;
      i.of = null;
      i.counts = undefined;
    }),
  ],
  [
    "item_reason_upper",
    "A reason is a lowercase word.",
    "metadataQuality",
    item((i) => {
      i.state = "failed";
      i.value = null;
      i.reason = "Checker Failed";
      i.counts = undefined;
    }),
  ],
  [
    "item_with_negative",
    "with is not negative.",
    "metadataQuality",
    item((i) => {
      i.with = -1;
    }),
  ],
  [
    "item_with_fraction",
    "with is an integer.",
    "metadataQuality",
    item((i) => {
      i.with = 1.5;
    }),
  ],
  [
    "item_of_string",
    "of is an integer or null.",
    "metadataQuality",
    item((i) => {
      i.of = "6";
    }),
  ],
  [
    "item_no_reason_member",
    "reason is required, null when none.",
    "metadataQuality",
    item((i) => {
      i.reason = undefined;
    }),
  ],
  [
    "item_id_no_axis",
    "An id is its axis, a dot and a name.",
    "metadataQuality",
    item((i) => {
      i.id = "readme";
    }),
  ],
  [
    "item_id_upper_axis",
    "An id's axis is lowercase.",
    "metadataQuality",
    item((i) => {
      i.id = "Metadata.readme";
    }),
  ],
  [
    "item_extra_member",
    "A row is closed.",
    "metadataQuality",
    item((i) => {
      i.stale = true;
    }),
  ],
  [
    "item_counts_missing_class",
    "counts names all four classes.",
    "metadataQuality",
    item((i) => {
      i.counts.unknown = undefined;
    }),
  ],
  [
    "item_counts_extra_class",
    "counts is closed.",
    "metadataQuality",
    item((i) => {
      i.counts.not_computable = 0;
    }),
  ],
  [
    "item_counts_negative",
    "A count is not negative.",
    "metadataQuality",
    item((i) => {
      i.counts.absent = -1;
    }),
  ],
  // Rows: the item checks no schema states.
  [
    "check_row_repeated",
    "A second row for an id.",
    "metadataQuality",
    changed(FULL, (d) => {
      d.items.push(clone(d.items[0]));
    }),
  ],
  [
    "check_coverage_missing",
    "A measured dataset row without coverage.",
    "metadataQuality",
    item((i) => {
      i.with = null;
      i.of = null;
      i.counts = undefined;
    }),
  ],
  [
    "check_with_exceeds_of",
    "with above of.",
    "metadataQuality",
    item((i) => {
      i.with = i.of + 1;
    }),
  ],
  [
    "check_with_without_of",
    "with without of.",
    "metadataQuality",
    item((i) => {
      i.of = null;
      i.counts = undefined;
    }),
  ],
  [
    "check_counts_exceed_of",
    "Counts that sum above of.",
    "metadataQuality",
    item((i) => {
      i.counts.unknown = i.of + 1;
    }),
  ],
  [
    "check_record_level_counts",
    "A record-level row with coverage.",
    "metadataQuality",
    changed(FULL, (d) => {
      d.level = "record";
    }),
  ],
  // Conformance.
  [
    "conf_no_passed",
    "passed is required.",
    "conformance",
    changed(PASS, (d) => {
      d.passed = undefined;
    }),
  ],
  [
    "conf_level_record",
    "A conformance document is dataset level.",
    "conformance",
    changed(PASS, (d) => {
      d.level = "record";
    }),
  ],
  [
    "conf_passed_with_errors",
    "Errors and passed true.",
    "conformance",
    changed(FAILS, (d) => {
      d.passed = true;
    }),
  ],
  [
    "conf_failed_without_errors",
    "No error and passed false.",
    "conformance",
    changed(PASS, (d) => {
      d.passed = false;
    }),
  ],
  [
    "conf_no_validator",
    "A conformance document names its validator.",
    "conformance",
    changed(PASS, (d) => {
      d.provenance.validator = null;
    }),
  ],
  [
    "conf_no_bids_schema",
    "A conformance document names the BIDS schema version.",
    "conformance",
    changed(PASS, (d) => {
      d.provenance.bids_schema_version = null;
    }),
  ],
  [
    "conf_counts_extra",
    "counts is closed.",
    "conformance",
    changed(PASS, (d) => {
      d.counts.ignored = 0;
    }),
  ],
  [
    "conf_counts_negative",
    "A count is not negative.",
    "conformance",
    changed(PASS, (d) => {
      d.counts.warning = -1;
    }),
  ],
  [
    "conf_issue_code_lower",
    "An issue code is uppercase.",
    "conformance",
    changed(FAILS, (d) => {
      d.issues[0].code = "json_invalid";
    }),
  ],
  [
    "conf_issue_severity_other",
    "A severity is error or warning.",
    "conformance",
    changed(FAILS, (d) => {
      d.issues[0].severity = "ignore";
    }),
  ],
  [
    "conf_issue_count_zero",
    "A listed issue occurred at least once.",
    "conformance",
    changed(FAILS, (d) => {
      d.issues[0].count = 0;
    }),
  ],
  [
    "conf_issue_path",
    "An issue carries no path.",
    "conformance",
    changed(FAILS, (d) => {
      d.issues[0].location = "/sub-01";
    }),
  ],
  [
    "conf_issue_no_sub_code",
    "sub_code is required, null when none.",
    "conformance",
    changed(FAILS, (d) => {
      d.issues[0].sub_code = undefined;
    }),
  ],
  [
    "conf_issue_sub_code_space",
    "A sub code has no space.",
    "conformance",
    changed(FAILS, (d) => {
      d.issues[0].sub_code = "two words";
    }),
  ],
  [
    "conf_no_truncated",
    "issues_truncated is required.",
    "conformance",
    changed(PASS, (d) => {
      d.issues_truncated = undefined;
    }),
  ],
  [
    "conf_extra_member",
    "The root is closed.",
    "conformance",
    changed(PASS, (d) => {
      d.stale = true;
    }),
  ],
  [
    "check_conf_counts_mismatch",
    "Listed issues that do not add up to the counts.",
    "conformance",
    changed(FAILS, (d) => {
      d.issues[0].count += 1;
    }),
  ],
  [
    "check_conf_truncated_no_room",
    "Issues left out with no count left for them.",
    "conformance",
    changed(FAILS, (d) => {
      d.issues_truncated = 3;
    }),
  ],
  [
    "check_conf_truncated",
    "Issues left out, their counts unexplained.",
    "conformance",
    changed(FAILS, (d) => {
      d.issues.pop();
      d.issues_truncated = 1;
    }),
  ],
];

const cases = CASES.map(([name, covers, kind, build]) => ({
  name,
  covers,
  kind,
  instance: build(),
  ...verdictOf(kind, build()),
}));

// neuroschema's own vectors for the same schemas, each verdict recomputed.
const vectorsDir = join(root, "shared", "contract", "neuroschema", "quality", "vectors");
const readVector = (name) => JSON.parse(readFileSync(join(vectorsDir, name), "utf8"));
const KIND_OF_SCHEMA = {
  "extensions/metadataQuality.schema.json": "metadataQuality",
  "extensions/conformance.schema.json": "conformance",
  "definitions/qualityItemResult.schema.json": "itemResult",
  "definitions/qualityProvenance.schema.json": "provenance",
};
for (const c of readVector("quality-verdicts.v1.json").cases) {
  const kind = KIND_OF_SCHEMA[c.schema];
  if (kind === undefined) continue;
  const verdict = verdictOf(kind, c.instance);
  if (verdict.valid !== c.valid) {
    throw new Error(`neuroschema's vector ${c.name} and Ajv disagree`);
  }
  cases.push({
    name: `neuroschema_${c.name}`,
    covers: c.covers,
    kind,
    instance: c.instance,
    ...verdict,
  });
}

const itemChecks = readVector("item-checks.v1.json").cases.map((c) => {
  const findings = checkQualityItems(c.items, c.level);
  if (JSON.stringify(findings) !== JSON.stringify(c.findings)) {
    throw new Error(`neuroschema's item check vector ${c.name} and nemar-cli disagree`);
  }
  return { name: c.name, covers: c.covers, level: c.level, items: c.items, findings };
});
const conformanceChecks = readVector("conformance-checks.v1.json").cases.map((c) => {
  const findings = checkConformance(c.document);
  if (JSON.stringify(findings) !== JSON.stringify(c.findings)) {
    throw new Error(`neuroschema's conformance check vector ${c.name} and nemar-cli disagree`);
  }
  return { name: c.name, covers: c.covers, document: c.document, findings };
});

for (const name of ["served_eeg-full", "served_mirror_conformance"]) {
  const c = cases.find((x) => x.name === name);
  if (!c?.valid || c.checks.length > 0)
    throw new Error(`${name} is not a document the route keeps`);
}

files["verdicts.json"] = {
  _provenance: {
    command: "NEMAR_CLI_DIR=<nemar-cli checkout> bun scripts/capture-metadata-quality-fixtures.mjs",
    nemar_cli_commit: COMMIT,
    note: "valid is Ajv's verdict over nemar-cli's vendored neuroschema bundle for the schema of `kind` (metadataQuality, conformance, itemResult: definitions/qualityItemResult, provenance: definitions/qualityProvenance); checks lists the words of nemar-cli's checkQualityItems or checkConformance on a valid document (null for a row, a provenance block or an invalid document). item_checks and conformance_checks are neuroschema's vectors with nemar-cli's findings.",
  },
  format: "nemar.website-metadata-quality-verdicts.v1",
  cases,
  item_checks: itemChecks,
  conformance_checks: conformanceChecks,
};

await mkdir(OUT, { recursive: true });
/** Pretty, except that each case is one line. */
function serialize(content) {
  if (!Array.isArray(content.cases)) return `${JSON.stringify(content, null, 2)}\n`;
  const { cases: list, item_checks, conformance_checks, ...head } = content;
  const lines = (rows) => rows.map((c) => `    ${JSON.stringify(c)}`).join(",\n");
  const top = JSON.stringify(head, null, 2).replace(/\n}$/, "");
  return `${top},\n  "cases": [\n${lines(list)}\n  ],\n  "item_checks": [\n${lines(item_checks)}\n  ],\n  "conformance_checks": [\n${lines(conformance_checks)}\n  ]\n}\n`;
}
for (const [name, content] of Object.entries(files)) {
  await writeFile(join(OUT, name), serialize(content));
}
console.log(`wrote ${Object.keys(files).join(", ")} to ${OUT} from nemar-cli ${COMMIT}`);
process.exit(0);
