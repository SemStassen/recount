import { Schema } from "effect";
import type { Effect } from "effect";

import type * as Command from "./command.ts";

/** The decision for each command an aggregate lists, keyed by command name. */
export type Decide<State, Commands extends ReadonlyArray<Command.Any>> = {
  readonly [C in Commands[number] as C["name"]]: (
    state: State,
    input: Command.InputOf<C>
  ) => Effect.Effect<
    ReadonlyArray<Command.EventOf<C>>,
    Command.RejectionOf<C>,
    unknown
  >;
};

/** What reading and folding a stream needs from an aggregate. */
export interface Definition<State, Event extends { readonly _tag: string }> {
  readonly name: string;
  readonly initial: State;
  /** The JSON codec of every event the aggregate records. */
  readonly events: Schema.Codec<Event, Schema.Json>;
  /** Applies one recorded fact. Never refuses and never decides. */
  readonly evolve: (state: State, event: Event) => State;
}

/**
 * The consistency boundary for one stream of events. It holds the state its
 * rules need, decides each command it lists against that state, and folds
 * the events those commands declare.
 */
export interface Aggregate<
  Name extends string,
  State,
  Commands extends ReadonlyArray<Command.Any>,
  Decisions extends Decide<State, Commands>,
> extends Definition<State, Command.EventOf<Commands[number]>> {
  readonly name: Name;
  readonly commands: Commands;
  readonly decide: Decisions;
}

// oxlint-disable-next-line typescript/no-explicit-any -- Matches aggregates of every state, command, and decision.
export type Any = Aggregate<string, any, any, any>;

export type StateOf<A extends Any> = A["initial"];

export type EventOf<A extends Any> = Command.EventOf<A["commands"][number]>;

/** The services the decision for command `Name` reads. */
export type ServicesOf<
  Decisions,
  Name extends string,
> = Name extends keyof Decisions
  ? Decisions[Name] extends (
      ...args: ReadonlyArray<never>
    ) => Effect.Effect<infer _A, infer _E, infer R>
    ? R
    : never
  : never;

/**
 * Declares an aggregate. Its events are those its commands declare. Write
 * `evolve` with `Match.valueTags`, which fails to compile when an event has
 * no case.
 */
export const make = <
  const Name extends string,
  State,
  const Commands extends ReadonlyArray<Command.Any>,
  const Decisions extends Decide<NoInfer<State>, Commands>,
>(
  name: Name,
  options: {
    readonly initial: State;
    readonly commands: Commands;
    readonly evolve: (
      state: NoInfer<State>,
      event: Command.EventOf<Commands[number]>
    ) => NoInfer<State>;
    readonly decide: Decisions;
  }
): Aggregate<Name, State, Commands, Decisions> => {
  const events = new Set(
    options.commands.flatMap(
      (command): Commands[number]["events"] => command.events
    )
  );

  return {
    name,
    initial: options.initial,
    commands: options.commands,
    events: Schema.toCodecJson(Schema.Union([...events])),
    evolve: options.evolve,
    decide: options.decide,
  };
};

/** Applies events to a state, starting from the aggregate's initial state. */
export const fold = <State, Event extends { readonly _tag: string }>(
  aggregate: Definition<State, Event>,
  events: Iterable<Event>,
  state: State = aggregate.initial
): State => {
  let current = state;

  for (const event of events) {
    current = aggregate.evolve(current, event);
  }

  return current;
};
