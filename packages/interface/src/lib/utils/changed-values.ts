/** Returns changed own fields using shallow equality. Omitted fields are not deletions. */
export function changedValues<T extends object>(
  baseline: T,
  values: T
): Partial<T> {
  const changes: Partial<T> = {};

  for (const key in values) {
    if (Object.hasOwn(values, key) && !Object.is(baseline[key], values[key])) {
      changes[key] = values[key];
    }
  }

  return changes;
}
