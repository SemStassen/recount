import type { Effect } from "effect";

import type * as Aggregate from "./aggregate.ts";
import type { Envelope } from "./envelope.ts";

/**
 * A read model built from the events of some aggregates. A store applies it
 * inline, in the transaction that records the events; a subscription applies
 * it later, in commit order. `handler` resolves the projection's services
 * once and returns the function applied to each event. It reports
 * infrastructure failures as defects.
 */
export interface Projection<Event, R> {
  readonly name: string;
  /** The aggregates it consumes, by stream type, so stored events can be decoded. */
  readonly aggregates: ReadonlyMap<string, Aggregate.Any>;
  readonly handler: Effect.Effect<
    (envelope: Envelope<Event>) => Effect.Effect<void>,
    never,
    R
  >;
}

/** A projection of any event type, as a store accepts them. */
// oxlint-disable-next-line typescript/no-explicit-any -- Projections of every event type.
export type Any<R> = Projection<any, R>;

export const make = <const Aggregates extends ReadonlyArray<Aggregate.Any>, R>(
  name: string,
  options: {
    readonly aggregates: Aggregates;
    readonly handler: Effect.Effect<
      (
        envelope: Envelope<Aggregate.EventOf<Aggregates[number]>>
      ) => Effect.Effect<void>,
      never,
      R
    >;
  }
): Projection<Aggregate.EventOf<Aggregates[number]>, R> => ({
  name,
  aggregates: new Map(
    options.aggregates.map((aggregate) => [aggregate.name, aggregate])
  ),
  handler: options.handler,
});
