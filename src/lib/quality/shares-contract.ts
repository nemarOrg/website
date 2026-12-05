/**
 * The archive-wide metadata tally's path, format and buckets: a hand copy of nemar-cli's
 * `shared/contract/quality-archive.ts` (nemar-cli ADR 0146, epic nemarOrg/nemar-cli#2524 phase 1a.3),
 * the part the page `/quality/metadata` reads. `test/quality-shares-contract-drift.test.ts` holds it
 * to nemar-cli, value for value.
 *
 *   GET <API>/datasets/quality/metadata
 *
 * Public, no parameters. Counts only, over the public datasets: for each metadata element of the
 * inventory, how many datasets fall in each bucket of its selected record. The buckets of one
 * element add up to `datasets_public`. No percentage, ranking or score: the reader divides. A
 * degraded answer is 503 `{ "error": "quality_archive_unavailable" }`. Import-free.
 */

export const METADATA_ARCHIVE_FORMAT = "nemar.metadata-quality-archive.v1";
export const METADATA_ARCHIVE_PATH = "/datasets/quality/metadata";

/**
 * The buckets of one element, in nemar-cli's order: present in every applicable recording (`all`),
 * in some (`some`), absent (`none`), a placeholder (`placeholder_only`); every other state its own
 * bucket; a public dataset without a record is `not_processed`.
 */
export const METADATA_ARCHIVE_BUCKETS = [
  "all",
  "some",
  "none",
  "placeholder_only",
  "not_applicable",
  "not_supported",
  "not_computable",
  "unknown",
  "withheld",
  "not_processed",
  "failed",
] as const;
export type MetadataArchiveBucket = (typeof METADATA_ARCHIVE_BUCKETS)[number];

/** The legacy profile the answer counts beside the items. */
export const LEGACY_PROFILE_ID = "eeg-bids-metadata-stats-2024";

export type MetadataArchiveItem = Readonly<Record<MetadataArchiveBucket, number>>;

/** The answer, as far as the page reads it (nemar-cli's schema passes unknown members through). */
export interface MetadataShares {
  readonly format: typeof METADATA_ARCHIVE_FORMAT;
  /** Public datasets (without the fixture band and the sandbox prefix). */
  readonly datasets_public: number;
  /** Of those, with a metadata record. */
  readonly datasets_counted: number;
  /** Selected records by checker version. */
  readonly checker_versions: Readonly<Record<string, number>>;
  readonly item_set_versions: Readonly<Record<string, number>>;
  /** Keyed by inventory id. */
  readonly items: Readonly<Record<string, MetadataArchiveItem>>;
  readonly profiles: {
    readonly [LEGACY_PROFILE_ID]: {
      /** Datasets whose record carries the profile: its denominator. */
      readonly datasets: number;
      readonly true_counts: Readonly<Record<string, number>>;
      readonly null_counts: Readonly<Record<string, number>>;
    };
  };
}
