import { Option } from "effect";
import { AsyncResult, Atom } from "effect/reactivity";
import type { AtomRegistry } from "effect/reactivity";

/** A query that accepts server-confirmed changes ahead of its next read. */
export type AcknowledgedQuery<A, E> = Atom.Writable<
  AsyncResult.AsyncResult<A, E>,
  (current: A) => A
>;

/** Applies one mutation response to a cached query. */
export type Acknowledgement = (registry: AtomRegistry.AtomRegistry) => void;

/**
 * Lets a mutation write the record the server returned into a query instead of waiting for
 * its refetch. The source stays authoritative: its next settled read replaces the value.
 */
export const acknowledgedQuery = <A, E>(
  source: Atom.Atom<AsyncResult.AsyncResult<A, E>>
): AcknowledgedQuery<A, E> => {
  const query: AcknowledgedQuery<A, E> = Atom.writable(
    (get) => {
      const result = get(source);
      const previous = get.self<AsyncResult.AsyncResult<A, E>>();

      // The refetch a mutation starts still carries the value from before that mutation.
      if (
        AsyncResult.isSuccess(result) &&
        result.waiting &&
        Option.isSome(previous) &&
        AsyncResult.isSuccess(previous.value)
      ) {
        return AsyncResult.success(previous.value.value, {
          waiting: true,
          timestamp: previous.value.timestamp,
        });
      }

      return result;
    },
    (ctx, update) => {
      const current = AsyncResult.value(ctx.get(query));

      if (Option.isSome(current)) {
        ctx.setSelf(AsyncResult.success(update(current.value)));
      }
    },
    (refresh) => {
      refresh(source);
    }
  );

  return query;
};

/** Updates a query that is already cached; reading an uncached one would start a fetch. */
export const acknowledge =
  <A, E>(
    query: AcknowledgedQuery<A, E>,
    update: (current: A) => A
  ): Acknowledgement =>
  (registry) => {
    if (registry.getNodes().has(query)) {
      registry.set(query, update);
    }
  };

interface Identified {
  readonly id: string;
}

/** Replaces the row with this id in place, or appends one; `toRow` receives the row it replaces. */
export const upsertById =
  <A extends Identified>(id: A["id"], toRow: (existing?: A) => A) =>
  (rows: ReadonlyArray<A>): ReadonlyArray<A> => {
    const existing = rows.find((row) => row.id === id);

    return existing === undefined
      ? [...rows, toRow()]
      : rows.map((row) => (row === existing ? toRow(existing) : row));
  };

export const removeById =
  <A extends Identified>(id: A["id"]) =>
  (rows: ReadonlyArray<A>): ReadonlyArray<A> =>
    rows.filter((row) => row.id !== id);
