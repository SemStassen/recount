import { Effect, Result } from "effect";

import type { MemoryTrackedTimeStore, StoreSnapshot } from "./memory-store";
import type {
  Actor,
  RuntimeServer,
  ServerCommandResult,
} from "./runtime-server";
import {
  getTimeTrackingCommandExecution,
  handleTimeTrackingCommand,
} from "./time-tracking";
import type { TimeTrackingCommandType as TimeTrackingCommand } from "./time-tracking";

interface PendingCommand {
  readonly command: TimeTrackingCommand;
  status: "pending" | "confirmed" | "rejected" | "server-only";
  readonly before: StoreSnapshot;
}

export class RuntimeClient {
  #pending: Array<PendingCommand> = [];
  readonly params: {
    readonly actor: Actor;
    readonly localStore: MemoryTrackedTimeStore;
    readonly serverRuntime: RuntimeServer;
    readonly onEvent: (
      label: string,
      command: TimeTrackingCommand,
      detail?: unknown
    ) => void;
  };

  constructor(params: RuntimeClient["params"]) {
    this.params = params;
  }

  get localStore(): MemoryTrackedTimeStore {
    return this.params.localStore;
  }

  get serverRuntime(): RuntimeServer {
    return this.params.serverRuntime;
  }

  get pendingCommands() {
    return this.#pending.map((pending) => ({
      commandId: pending.command.commandId,
      type: pending.command.type,
      status: pending.status,
    }));
  }

  async dispatch(command: TimeTrackingCommand): Promise<ServerCommandResult> {
    return await Effect.runPromise(this.dispatchEffect(command));
  }

  dispatchEffect(command: TimeTrackingCommand) {
    const { actor, localStore, onEvent } = this.params;
    const { serverRuntime } = this;
    const addPending = (pending: PendingCommand): void => {
      this.#pending.push(pending);
    };
    const findPending = (): PendingCommand | undefined =>
      this.#pending.find(
        (pending) => pending.command.commandId === command.commandId
      );
    const removePending = (pending: PendingCommand): void => {
      this.#pending = this.#pending.filter((item) => item !== pending);
    };

    return Effect.gen(function* () {
      const execution = getTimeTrackingCommandExecution(command);

      if (execution !== "optimistic") {
        yield* Effect.sync(() => {
          addPending({
            command,
            status: "server-only",
            before: localStore.snapshot(),
          });
        });

        const result = yield* serverRuntime.handleEffect(command, actor);

        if (Result.isSuccess(result)) {
          yield* Effect.sync(() => {
            localStore.apply(result.success.changeset);
          });
          onEvent("server-only apply", command, result.success.changeset);
        } else {
          onEvent("server-only rejected", command, result.failure);
        }

        const pending = findPending();

        if (pending !== undefined) {
          yield* Effect.sync(() => {
            removePending(pending);
          });
        }

        return result;
      }

      const before = localStore.snapshot();
      const optimistic = yield* Effect.result(
        handleTimeTrackingCommand(command).pipe(
          Effect.provide(localStore.layer)
        )
      );

      if (Result.isFailure(optimistic)) {
        onEvent("client rejected", command, optimistic.failure);
        return optimistic;
      }

      yield* Effect.sync(() => {
        localStore.apply(optimistic.success.changeset);
        addPending({ command, status: "pending", before });
      });
      onEvent("optimistic apply", command, optimistic.success.changeset);

      const serverResult = yield* serverRuntime.handleEffect(command, actor);
      const pending = findPending();

      if (pending === undefined) {
        return serverResult;
      }

      if (Result.isFailure(serverResult)) {
        yield* Effect.sync(() => {
          localStore.restore(pending.before);
          pending.status = "rejected";
        });
        onEvent("server rejected rollback", command, serverResult.failure);
        yield* Effect.sync(() => {
          removePending(pending);
        });
        return serverResult;
      }

      yield* Effect.sync(() => {
        pending.status = "confirmed";
      });
      onEvent("server confirmed", command, serverResult.success.changeset);
      yield* Effect.sync(() => {
        removePending(pending);
      });
      return serverResult;
    });
  }

  clearLocalOnly(): void {
    this.localStore.clear();
    this.#pending = [];
  }
}
