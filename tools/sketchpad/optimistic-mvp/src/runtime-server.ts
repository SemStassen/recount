import type { Result } from "effect";
import { Effect, Schema } from "effect";

import type { MemoryTrackedTimeStore } from "./memory-store";
import type {
  TimeTrackingChangeset,
  TimeTrackingCommandError,
  TimeTrackingCommandResult,
  TimeTrackingCommandType as TimeTrackingCommand,
} from "./time-tracking";
import { handleTimeTrackingCommand } from "./time-tracking";

export interface Actor {
  readonly id: string;
  readonly permissions: ReadonlySet<TimeTrackingCommand["type"]>;
}

export class UnauthorizedCommandError extends Schema.TaggedErrorClass<UnauthorizedCommandError>()(
  "runtime-server/UnauthorizedCommandError",
  {
    actorId: Schema.String,
    commandType: Schema.String,
  }
) {}

export type ServerCommandError =
  | TimeTrackingCommandError
  | UnauthorizedCommandError;

export type ServerCommandResult = Result.Result<
  TimeTrackingCommandResult,
  ServerCommandError
>;

const authorizeCommand = (params: {
  readonly actor: Actor;
  readonly command: TimeTrackingCommand;
}) =>
  params.actor.permissions.has(params.command.type)
    ? Effect.void
    : Effect.fail(
        new UnauthorizedCommandError({
          actorId: params.actor.id,
          commandType: params.command.type,
        })
      );

export class RuntimeServer {
  readonly store: MemoryTrackedTimeStore;

  constructor(store: MemoryTrackedTimeStore) {
    this.store = store;
  }

  async handle(
    command: TimeTrackingCommand,
    actor: Actor
  ): Promise<ServerCommandResult> {
    return await Effect.runPromise(this.handleEffect(command, actor));
  }

  handleEffect(command: TimeTrackingCommand, actor: Actor) {
    const { store } = this;

    return Effect.gen(function* () {
      yield* Effect.sleep("350 millis");
      yield* authorizeCommand({ actor, command });

      const commandResult = yield* handleTimeTrackingCommand(command).pipe(
        Effect.provide(store.layer)
      );

      yield* Effect.sync(() => {
        store.apply(commandResult.changeset);
      });

      return commandResult;
    }).pipe(Effect.result);
  }

  forceApply(changeset: TimeTrackingChangeset): void {
    this.store.apply(changeset);
  }
}
