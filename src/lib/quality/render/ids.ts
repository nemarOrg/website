/** Ids unique on the page for one tab: a prefix and a counter per stem, and one anchor per element. */
export interface Ids {
  next(stem: string): string;
  /** The id of an element's row, which another row links to ("metadata.readme" under prefix "dq"
   *  is "dq-metadata-readme"). */
  anchor(elementId: string): string;
}

export function idMaker(prefix: string): Ids {
  const seen = new Map<string, number>();
  return {
    next(stem) {
      const n = (seen.get(stem) ?? 0) + 1;
      seen.set(stem, n);
      return `${prefix}-${stem}${n}`;
    },
    anchor(elementId) {
      return `${prefix}-${elementId.replace(/\./g, "-")}`;
    },
  };
}
