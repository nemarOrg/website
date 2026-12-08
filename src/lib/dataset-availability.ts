import type { DatasetAvailability } from "./types";

const percent = new Intl.NumberFormat("en-US", {
  style: "percent",
  maximumFractionDigits: 0,
  roundingMode: "floor",
});

export function incompleteAvailability(availability: DatasetAvailability | undefined) {
  if (!availability) return null;
  const { keys_present_share, keys_missing, keys_total, measured_at } = availability;
  if (
    !Number.isFinite(keys_present_share) ||
    !Number.isFinite(keys_missing) ||
    !Number.isFinite(keys_total) ||
    keys_missing <= 0 ||
    keys_missing > keys_total ||
    typeof measured_at !== "string" ||
    !Number.isFinite(Date.parse(measured_at))
  ) {
    return null;
  }

  // Format the share directly so a decimal such as 0.29 stays 29%.
  // Missing keys cap the displayed share even if the wire share is 1.
  return {
    ...availability,
    percent: percent.format(Math.min(keys_present_share, 0.99)),
  };
}
