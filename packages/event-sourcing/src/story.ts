import { Effect } from "effect";

import * as Aggregate from "./aggregate.ts";
import type * as Command from "./command.ts";
import { decideCommand } from "./internal/decision.ts";

export interface Outcome<State, Event> {
  /** The events the command decided to record. */
  readonly events: ReadonlyArray<Event>;
  /** The state after applying them. */
  readonly state: State;
}

/**
 * Tests a decision in the business's terms: given this history, when this
 * command, then these events or this rejection. Runs the aggregate's
 * decision directly, without a store.
 *
 * ```ts
 * const outcome = yield* Story.given(Account, [new AccountOpened({ owner: "sam" })])
 *   .when(DepositMoney, { amount: 100 });
 * ```
 */
export const given = <
  State,
  Commands extends ReadonlyArray<Command.Any>,
  Decisions extends Aggregate.Decide<State, Commands>,
>(
  aggregate: Aggregate.Aggregate<string, State, Commands, Decisions>,
  history: ReadonlyArray<Command.EventOf<Commands[number]>>
) => ({
  when: <C extends Commands[number]>(
    command: C,
    input: Command.InputOf<C>
  ): Effect.Effect<
    Outcome<State, Command.EventOf<Commands[number]>>,
    Command.RejectionOf<C>,
    Aggregate.ServicesOf<Decisions, C["name"]>
  > => {
    const state = Aggregate.fold(aggregate, history);

    return Effect.map(
      decideCommand(aggregate, command, state, input),
      (events) => ({ events, state: Aggregate.fold(aggregate, events, state) })
    );
  },
});
