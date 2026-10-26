/** The parts of `interval` that none of `removed` covers, in order. */
export function subtractIntervals(
  interval: { readonly start: number; readonly end: number },
  removed: ReadonlyArray<{ readonly start: number; readonly end: number }>
): Array<{ start: number; end: number }> {
  let parts = [{ start: interval.start, end: interval.end }];

  for (const covered of removed) {
    parts = parts.flatMap((part) =>
      covered.end <= part.start || covered.start >= part.end
        ? [part]
        : [
            { start: part.start, end: covered.start },
            { start: covered.end, end: part.end },
          ].filter(({ start, end }) => end > start)
    );
  }

  return parts;
}
