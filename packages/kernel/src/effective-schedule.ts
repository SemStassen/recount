import { Array, Equivalence, Option, Order } from "effect";

interface EffectiveEntry<Point> {
  readonly effectiveFrom: Point | null;
}

export type EffectiveEntryStatus = "upcoming" | "current" | "past";

export interface EffectiveSchedule<Point> {
  readonly toSorted: {
    <Entry extends EffectiveEntry<Point>>(
      entries: Array.NonEmptyReadonlyArray<Entry>
    ): Array.NonEmptyArray<Entry>;
    <Entry extends EffectiveEntry<Point>>(
      entries: ReadonlyArray<Entry>
    ): globalThis.Array<Entry>;
  };
  readonly atSorted: <Entry extends EffectiveEntry<Point>>(
    sortedEntries: ReadonlyArray<Entry>,
    point: Point
  ) => Option.Option<Entry>;
  readonly at: <Entry extends EffectiveEntry<Point>>(
    entries: ReadonlyArray<Entry>,
    point: Point
  ) => Option.Option<Entry>;
  readonly nextAfter: <Entry extends EffectiveEntry<Point>>(
    entries: ReadonlyArray<Entry>,
    afterPoint: Point
  ) => Option.Option<Entry>;
  readonly hasFrom: <Entry extends EffectiveEntry<Point>>(
    entries: ReadonlyArray<Entry>,
    fromPoint: Point | null,
    predicate: (entry: Entry) => boolean
  ) => boolean;
  readonly statusesAt: <Entry extends EffectiveEntry<Point>>(
    entries: ReadonlyArray<Entry>,
    atPoint: Point
  ) => (entry: Entry) => EffectiveEntryStatus;
}

/**
 * Pure effective-dated schedule operations bound to one point `Order`.
 * `effectiveFrom: null` orders before every point ("from the beginning").
 * When two entries share an equivalent point under `order`, the later entry wins consistently across all queries.
 */
export function makeEffectiveSchedule<Point>(
  order: Order.Order<Point>
): EffectiveSchedule<Point> {
  const effectiveFromOrder: Order.Order<Point | null> = Order.mapInput(
    Option.makeOrder(order),
    Option.fromNullOr
  );

  const isEffectiveOnOrBefore = Order.isLessThanOrEqualTo(effectiveFromOrder);
  const isStrictlyAfter = Order.isGreaterThan(effectiveFromOrder);

  const entryOrder: Order.Order<EffectiveEntry<Point>> = Order.mapInput(
    effectiveFromOrder,
    (entry) => entry.effectiveFrom
  );

  const sameEntryPoint: Equivalence.Equivalence<EffectiveEntry<Point>> =
    Equivalence.mapInput(
      Equivalence.make<Point | null>(
        (self, that) => effectiveFromOrder(self, that) === 0
      ),
      (entry) => entry.effectiveFrom
    );

  function toSorted<Entry extends EffectiveEntry<Point>>(
    entries: Array.NonEmptyReadonlyArray<Entry>
  ): Array.NonEmptyArray<Entry>;
  function toSorted<Entry extends EffectiveEntry<Point>>(
    entries: ReadonlyArray<Entry>
  ): globalThis.Array<Entry>;
  function toSorted<Entry extends EffectiveEntry<Point>>(
    entries: ReadonlyArray<Entry>
  ): globalThis.Array<Entry> {
    return Array.sort(entries, entryOrder);
  }

  const atSorted = <Entry extends EffectiveEntry<Point>>(
    sortedEntries: ReadonlyArray<Entry>,
    point: Point
  ): Option.Option<Entry> =>
    Array.findLast(sortedEntries, ({ effectiveFrom }) =>
      isEffectiveOnOrBefore(effectiveFrom, point)
    );

  const at = <Entry extends EffectiveEntry<Point>>(
    entries: ReadonlyArray<Entry>,
    point: Point
  ): Option.Option<Entry> => {
    const eligible = Array.filter(entries, ({ effectiveFrom }) =>
      isEffectiveOnOrBefore(effectiveFrom, point)
    );

    return Array.isArrayNonEmpty(eligible)
      ? Option.some(Array.max(Array.reverse(eligible), entryOrder))
      : Option.none();
  };

  const nextAfter = <Entry extends EffectiveEntry<Point>>(
    entries: ReadonlyArray<Entry>,
    afterPoint: Point
  ): Option.Option<Entry> => {
    const future = Array.filter(entries, ({ effectiveFrom }) =>
      isStrictlyAfter(effectiveFrom, afterPoint)
    );

    return Array.isArrayNonEmpty(future)
      ? Option.some(Array.min(Array.reverse(future), entryOrder))
      : Option.none();
  };

  // Reversing before dedupeAdjacentWith keeps the winning (last) entry for each equivalent point.
  const normalize = <Entry extends EffectiveEntry<Point>>(
    entries: ReadonlyArray<Entry>
  ): ReadonlyArray<Entry> =>
    Array.reverse(
      Array.dedupeAdjacentWith(Array.reverse(toSorted(entries)), sameEntryPoint)
    );

  const hasFrom = <Entry extends EffectiveEntry<Point>>(
    entries: ReadonlyArray<Entry>,
    fromPoint: Point | null,
    predicate: (entry: Entry) => boolean
  ): boolean => {
    const normalized = normalize(entries);

    if (fromPoint === null) {
      return normalized.some(predicate);
    }

    return (
      Option.exists(atSorted(normalized, fromPoint), predicate) ||
      normalized.some(
        (entry) =>
          isStrictlyAfter(entry.effectiveFrom, fromPoint) && predicate(entry)
      )
    );
  };

  const statusesAt = <Entry extends EffectiveEntry<Point>>(
    entries: ReadonlyArray<Entry>,
    atPoint: Point
  ): ((entry: Entry) => EffectiveEntryStatus) => {
    const active = at(entries, atPoint);
    const entrySet = new Set<Entry>(entries);

    return (entry) => {
      if (isStrictlyAfter(entry.effectiveFrom, atPoint)) {
        return "upcoming";
      }

      return Option.exists(active, (winning) =>
        entrySet.has(entry) ? winning === entry : sameEntryPoint(winning, entry)
      )
        ? "current"
        : "past";
    };
  };

  return { toSorted, atSorted, at, nextAfter, hasFrom, statusesAt };
}
