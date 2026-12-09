import { Array, Option, Order } from "effect";

interface EffectiveEntry<Point> {
  readonly effectiveFrom: Point | null;
}

export type EffectiveEntryStatus = "upcoming" | "current" | "past";

function makeEffectiveFromOrder<Point>(
  order: Order.Order<Point>
): Order.Order<Point | null> {
  return Order.make((self, that) => {
    if (self === that) {
      return 0;
    }

    if (self === null) {
      return -1;
    }

    if (that === null) {
      return 1;
    }

    return order(self, that);
  });
}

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
  const effectiveFromOrder = makeEffectiveFromOrder(order);
  const isLessThanOrEqual = Order.isLessThanOrEqualTo(order);
  const isGreaterThan = Order.isGreaterThan(order);

  const entryOrder = Order.mapInput(
    effectiveFromOrder,
    (entry: EffectiveEntry<Point>) => entry.effectiveFrom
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
    Array.findLast(
      sortedEntries,
      ({ effectiveFrom }) =>
        effectiveFrom === null || isLessThanOrEqual(effectiveFrom, point)
    );

  const at = <Entry extends EffectiveEntry<Point>>(
    entries: ReadonlyArray<Entry>,
    point: Point
  ): Option.Option<Entry> =>
    Array.reduce(entries, Option.none<Entry>(), (latest, entry) => {
      if (
        entry.effectiveFrom !== null &&
        !isLessThanOrEqual(entry.effectiveFrom, point)
      ) {
        return latest;
      }

      return Option.match(latest, {
        onNone: () => Option.some(entry),
        onSome: (current) =>
          effectiveFromOrder(entry.effectiveFrom, current.effectiveFrom) >= 0
            ? Option.some(entry)
            : latest,
      });
    });

  const nextAfter = <Entry extends EffectiveEntry<Point>>(
    entries: ReadonlyArray<Entry>,
    afterPoint: Point
  ): Option.Option<Entry> =>
    Array.reduce(entries, Option.none<Entry>(), (next, entry) => {
      if (
        entry.effectiveFrom === null ||
        !isGreaterThan(entry.effectiveFrom, afterPoint)
      ) {
        return next;
      }

      return Option.match(next, {
        onNone: () => Option.some(entry),
        onSome: (current) =>
          effectiveFromOrder(entry.effectiveFrom, current.effectiveFrom) <= 0
            ? Option.some(entry)
            : next,
      });
    });

  // Keeps only the winning (last) entry for each equivalent point in ascending order.
  const normalize = <Entry extends EffectiveEntry<Point>>(
    entries: ReadonlyArray<Entry>
  ): ReadonlyArray<Entry> => {
    const initial: globalThis.Array<Entry> = [];

    return Array.reduce(toSorted(entries), initial, (acc, entry) => {
      const previous = acc.at(-1);

      if (
        previous !== undefined &&
        effectiveFromOrder(previous.effectiveFrom, entry.effectiveFrom) === 0
      ) {
        acc[acc.length - 1] = entry;
      } else {
        acc.push(entry);
      }

      return acc;
    });
  };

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
          entry.effectiveFrom !== null &&
          isGreaterThan(entry.effectiveFrom, fromPoint) &&
          predicate(entry)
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
      if (
        entry.effectiveFrom !== null &&
        isGreaterThan(entry.effectiveFrom, atPoint)
      ) {
        return "upcoming";
      }

      return Option.exists(active, (winning) =>
        entrySet.has(entry)
          ? winning === entry
          : effectiveFromOrder(winning.effectiveFrom, entry.effectiveFrom) === 0
      )
        ? "current"
        : "past";
    };
  };

  return { toSorted, atSorted, at, nextAfter, hasFrom, statusesAt };
}
