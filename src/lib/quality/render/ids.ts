/** Ids unique on the page for one tab: a prefix and a counter per stem. */
export interface Ids {
  next(stem: string): string;
}

export function idMaker(prefix: string): Ids {
  const seen = new Map<string, number>();
  return {
    next(stem) {
      const n = (seen.get(stem) ?? 0) + 1;
      seen.set(stem, n);
      return `${prefix}-${stem}${n}`;
    },
  };
}
