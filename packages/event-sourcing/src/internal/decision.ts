import { DateTime, Effect, Schema } from "effect";

import * as Aggregate from "../aggregate.ts";
import type * as Command from "../command.ts";
import type { Envelope, Metadata } from "../envelope.ts";
import type { ExecuteOptions, History, Receipt } from "../event-store.ts";
import type * as Projection from "../projection.ts";

/** A projection whose services are resolved, ready to apply events. */
export interface ResolvedProjection {
  readonly name: string;
  readonly aggregates: ReadonlyMap<string, Aggregate.Any>;
  readonly apply: (envelope: Envelope<unknown>) => Effect.Effect<void>;
}

/** An event row as a store keeps it, with the event still encoded. */
export interface StoredEvent {
  readonly streamType: string;
  readonly streamId: string;
  readonly version: number;
  readonly eventType: string;
  readonly payload: Schema.Json;
  readonly commandId: string;
  readonly metadata: Metadata;
  readonly recordedAt: DateTime.Utc;
}

/** Where a command id first committed. */
export interface StoredReceipt {
  readonly commandId: string;
  readonly streamType: string;
  readonly streamId: string;
  readonly version: number;
}

/** Decodes stored events. An event that no longer decodes is a defect. */
export const decodeEvents = <State, Event extends { readonly _tag: string }>(
  aggregate: Aggregate.Definition<State, Event>,
  rows: ReadonlyArray<StoredEvent>
): Effect.Effect<ReadonlyArray<Envelope<Event>>> => {
  const decode = Schema.decodeUnknownEffect(aggregate.events);

  // oxlint-disable-next-line unicorn/no-array-method-this-argument -- Effect.forEach is not Array.forEach.
  return Effect.forEach(rows, (row) =>
    decode(row.payload).pipe(
      Effect.map((event): Envelope<Event> => ({
        streamType: row.streamType,
        streamId: row.streamId,
        version: row.version,
        commandId: row.commandId,
        metadata: row.metadata,
        recordedAt: row.recordedAt,
        event,
      })),
      Effect.orDie
    )
  );
};

/** Runs the aggregate's decision for a command. */
export const decideCommand = <
  State,
  Commands extends ReadonlyArray<Command.Any>,
  Decisions extends Aggregate.Decide<State, Commands>,
  C extends Commands[number],
>(
  aggregate: Aggregate.Aggregate<string, State, Commands, Decisions>,
  command: C,
  state: State,
  input: Command.InputOf<C>
): Effect.Effect<
  ReadonlyArray<Command.EventOf<Commands[number]>>,
  Command.RejectionOf<C>,
  Aggregate.ServicesOf<Decisions, C["name"]>
> => {
  // SAFETY: `Aggregate.make` keys each decision by the name of the command it decides.
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- TypeScript can't relate a remapped key to the command it came from.
  const decisions = aggregate.decide as Partial<
    Record<
      string,
      (
        state: State,
        input: Command.InputOf<C>
      ) => Effect.Effect<
        ReadonlyArray<Command.EventOf<Commands[number]>>,
        Command.RejectionOf<C>,
        Aggregate.ServicesOf<Decisions, C["name"]>
      >
    >
  >;

  const decision = decisions[command.name];

  return decision === undefined
    ? Effect.die(new Error(`${aggregate.name} does not decide ${command.name}`))
    : decision(state, input);
};

export const toHistory = <State, Event extends { readonly _tag: string }>(
  aggregate: Aggregate.Definition<State, Event>,
  streamId: string,
  events: ReadonlyArray<Envelope<Event>>
): History<State, Event> => ({
  streamId,
  version: events.at(-1)?.version ?? 0,
  events,
  state: Aggregate.fold(
    aggregate,
    events.map((envelope) => envelope.event)
  ),
});

/**
 * Decides a command against a stream's history and prepares the events it
 * returns at the versions after the history.
 */
export const decide = Effect.fnUntraced(function* <
  State,
  Commands extends ReadonlyArray<Command.Any>,
  Decisions extends Aggregate.Decide<State, Commands>,
  C extends Commands[number],
>(
  aggregate: Aggregate.Aggregate<string, State, Commands, Decisions>,
  command: C,
  options: ExecuteOptions<Command.InputOf<C>>,
  history: History<State, Command.EventOf<Commands[number]>>
) {
  type Event = Command.EventOf<Commands[number]>;

  const events = yield* decideCommand(
    aggregate,
    command,
    history.state,
    options.input
  );

  const recordedAt = yield* DateTime.now;
  const encode = Schema.encodeEffect(aggregate.events);

  // oxlint-disable-next-line unicorn/no-array-method-this-argument -- Effect.forEach is not Array.forEach.
  const recorded = yield* Effect.forEach(events, (event, index) =>
    encode(event).pipe(
      Effect.orDie,
      Effect.map((payload) => {
        const row = {
          streamType: aggregate.name,
          streamId: options.streamId,
          version: history.version + index + 1,
          commandId: options.commandId,
          metadata: options.metadata ?? {},
          recordedAt,
        };

        const envelope: Envelope<Event> = { ...row, event };
        const stored: StoredEvent = { ...row, eventType: event._tag, payload };

        return { envelope, stored };
      })
    )
  );

  const receipt: Receipt<State, Event> = {
    streamId: options.streamId,
    version: history.version + events.length,
    events: recorded.map(({ envelope }) => envelope),
    state: Aggregate.fold(aggregate, events, history.state),
    isDuplicate: false,
  };

  return {
    receipt,
    stored: recorded.map(({ stored }) => stored),
  };
});

/** Rebuilds a stored receipt from the stream history up to its version. */
export const duplicateReceipt = <
  State,
  Event extends { readonly _tag: string },
>(
  aggregate: Aggregate.Definition<State, Event>,
  receipt: StoredReceipt,
  history: History<State, Event>
): Receipt<State, Event> => {
  const committed = history.events.filter(
    (envelope) => envelope.version <= receipt.version
  );

  return {
    streamId: receipt.streamId,
    version: receipt.version,
    events: committed.filter(
      (envelope) => envelope.commandId === receipt.commandId
    ),
    state: Aggregate.fold(
      aggregate,
      committed.map((envelope) => envelope.event)
    ),
    isDuplicate: true,
  };
};

/** A reused command id must name the same stream it first committed to. */
export const checkReceiptStream = (
  receipt: StoredReceipt,
  streamType: string,
  streamId: string
): Effect.Effect<void> =>
  receipt.streamType === streamType && receipt.streamId === streamId
    ? Effect.void
    : Effect.die(
        new Error(
          `Command ${receipt.commandId} already committed to ${receipt.streamType}/${receipt.streamId}`
        )
      );

/**
 * Resolves each projection's services once, when a store or subscription is
 * built, so that applying events requires nothing more. Applications run in
 * the caller's fiber, so they join its transaction.
 */
export const resolveProjections = <R>(
  projections: ReadonlyArray<Projection.Any<R>>
): Effect.Effect<ReadonlyArray<ResolvedProjection>, never, R> =>
  // oxlint-disable-next-line unicorn/no-array-method-this-argument -- Effect.forEach is not Array.forEach.
  Effect.forEach(projections, (projection) =>
    projection.handler.pipe(
      Effect.map((apply): ResolvedProjection => ({
        name: projection.name,
        aggregates: projection.aggregates,
        apply,
      }))
    )
  );

/** Runs every projection that consumes these events, in event order. */
export const project = (
  projections: ReadonlyArray<ResolvedProjection>,
  envelopes: ReadonlyArray<Envelope<unknown>>
): Effect.Effect<void> =>
  Effect.forEach(
    envelopes,
    (envelope) =>
      Effect.forEach(
        projections.filter((projection) =>
          projection.aggregates.has(envelope.streamType)
        ),
        (projection) => projection.apply(envelope),
        { discard: true }
      ),
    { discard: true }
  );
