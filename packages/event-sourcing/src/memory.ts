import { Effect, Layer, Ref, Semaphore } from "effect";

import type * as Aggregate from "./aggregate.ts";
import { EventStore } from "./event-store.ts";
import {
  checkReceiptStream,
  decide,
  decodeEvents,
  duplicateReceipt,
  project,
  resolveProjections,
  toHistory,
} from "./internal/decision.ts";
import type { StoredEvent, StoredReceipt } from "./internal/decision.ts";
import type * as Projection from "./projection.ts";

interface Store {
  readonly events: ReadonlyArray<StoredEvent>;
  readonly receipts: ReadonlyMap<string, StoredReceipt>;
}

/**
 * An event store held in memory. Commands run one at a time, and events are
 * kept encoded, so they round-trip through their schemas as they do in
 * Postgres. A failing projection discards the command's events, but writes
 * that earlier projections made to their own stores are not undone.
 */
export const layer = <R = never>({
  projections = [],
}: {
  readonly projections?: ReadonlyArray<Projection.Any<R>>;
} = {}): Layer.Layer<EventStore, never, R> =>
  Layer.effect(
    EventStore,
    Effect.gen(function* () {
      const resolved = yield* resolveProjections(projections);
      const store = yield* Ref.make<Store>({ events: [], receipts: new Map() });
      const semaphore = yield* Semaphore.make(1);

      const readHistory = <State, Event extends { readonly _tag: string }>(
        { events }: Store,
        aggregate: Aggregate.Definition<State, Event>,
        streamId: string
      ) =>
        decodeEvents(
          aggregate,
          events.filter(
            (event) =>
              event.streamType === aggregate.name && event.streamId === streamId
          )
        ).pipe(
          Effect.map((envelopes) => toHistory(aggregate, streamId, envelopes))
        );

      return EventStore.of({
        execute: (aggregate, command, options) =>
          Effect.gen(function* () {
            const current = yield* Ref.get(store);

            const history = yield* readHistory(
              current,
              aggregate,
              options.streamId
            );

            const existing = current.receipts.get(options.commandId);

            if (existing !== undefined) {
              yield* checkReceiptStream(
                existing,
                aggregate.name,
                options.streamId
              );

              return duplicateReceipt(aggregate, existing, history);
            }

            const { receipt, stored } = yield* decide(
              aggregate,
              command,
              options,
              history
            );

            yield* project(resolved, receipt.events);

            yield* Ref.set(store, {
              events: [...current.events, ...stored],
              receipts: new Map(current.receipts).set(options.commandId, {
                commandId: options.commandId,
                streamType: aggregate.name,
                streamId: options.streamId,
                version: receipt.version,
              }),
            });

            return receipt;
          }).pipe(
            semaphore.withPermits(1),
            Effect.withSpan(
              `EventStore.execute ${aggregate.name}.${command.name}`
            )
          ),
        read: (aggregate, streamId) =>
          Ref.get(store).pipe(
            Effect.flatMap((current) =>
              readHistory(current, aggregate, streamId)
            ),
            Effect.withSpan(`EventStore.read ${aggregate.name}`)
          ),
      });
    })
  );
