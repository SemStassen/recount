import { Equal } from "effect";

/**
 * Returns changed own fields using Effect equality.
 *
 * `values` may contain only the fields being edited, so a full entity can be
 * passed as `baseline`. Fields omitted from `values` are ignored, not deleted.
 */
function hasOwnKey<T extends object>(
  object: T,
  key: PropertyKey
): key is keyof T {
  return Object.hasOwn(object, key);
}

export function changedValues<T extends object, U extends Partial<T>>(
  baseline: T,
  values: U
): Partial<U> {
  const changes: Partial<U> = {};

  for (const key in values) {
    if (
      hasOwnKey(values, key) &&
      hasOwnKey(baseline, key) &&
      !Equal.equals(baseline[key], values[key])
    ) {
      changes[key] = values[key];
    }
  }

  return changes;
}
