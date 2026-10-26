import { Equal } from "effect";

function hasOwnKey<T extends object>(
  object: T,
  key: PropertyKey
): key is keyof T {
  return Object.hasOwn(object, key);
}

/**
 * Returns the own fields that changed, by Effect equality.
 *
 * `values` can hold only the edited fields, so a full entity can be the
 * `baseline`. Fields that are not in `values` are ignored, not deleted.
 */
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
