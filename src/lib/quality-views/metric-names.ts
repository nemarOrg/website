/**
 * The display names of the metrics NEMAR's recipes record, the one place they are spelled
 * (`.rules/ui-data-display.md`, rule 3): `nemar-floor`'s, those `nemar-ica` adds, and
 * `nemar-quality`'s. A metric with no name here is shown by its recorded name.
 */
const METRIC_NAMES: Readonly<Record<string, string>> = {
  nChannelsInput: "Channels in the recording",
  nSignalChannels: "Signal channels",
  nGoodChannels: "Number of good channels",
  nNoiseOnlyChannels: "Channels judged on noise only",
  nNotAssessedChannels: "Channels not judged",
  percentGoodChannels: "Good channels",
  percentGoodSamples: "Clean data",
  durationS: "Duration",
  samplingRateHz: "Sampling rate",
  lineNoiseBeforeDb: "Line noise before removal",
  lineNoiseAfterDb: "Line noise after removal",
  lineNoiseResidualDb: "Line-noise peak left after removal",
  asrBurstFraction: "Repaired data",
  icaIterations: "Decomposition iterations",
  icaRank: "Decomposition rank",
  "nemar-quality:percentBrainComponents": "Brain components",
};

/** The display name of a recorded metric, or null when this site has none for it. */
export const metricDisplayName = (name: string): string | null =>
  Object.hasOwn(METRIC_NAMES, name) ? METRIC_NAMES[name] : null;
