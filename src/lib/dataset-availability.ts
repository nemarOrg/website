import type { DatasetAvailability } from "./types";

const percent = new Intl.NumberFormat("en-US", {
  style: "percent",
  maximumFractionDigits: 0,
  roundingMode: "floor",
});

export function incompleteAvailability(availability: DatasetAvailability | undefined) {
  if (!availability || availability.keys_missing <= 0) return null;

  // Format the share directly so a decimal such as 0.29 stays 29%.
  // Missing keys cap the displayed share even if the wire share is 1.
  return {
    ...availability,
    percent: percent.format(Math.min(availability.keys_present_share, 0.99)),
  };
}
