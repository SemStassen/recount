import {
  SyncCommand,
  SyncCommandOperations,
  WorkspaceCommandEnvelope,
} from "@recount/domain/sync";
import type {
  WorkspaceCommandSchema,
  WorkspacePermission,
} from "@recount/kernel";
import { Context, Effect, Layer } from "effect";

import { CommandLog } from "./command-log.ts";

/**
 * Dispatches only the Sync Commands that these permissions cover, so code that holds it and
 * dispatches more does not compile. A rejection is a defect, because the work is all or nothing.
 */
export type DispatchWithin<Permission extends WorkspacePermission> = <
  Command extends PermittedSyncCommand<Permission>,
>(
  command: Command
) => Effect.Effect<void>;

type PermittedSyncCommand<Permission extends WorkspacePermission> = {
  [
    Tag in keyof typeof SyncCommand.cases
  ]: (typeof SyncCommand.cases)[Tag]["access"][number] extends Permission
    ? (typeof SyncCommand.cases)[Tag]["Type"]
    : never;
}[keyof typeof SyncCommand.cases];

interface NestedDispatchShape {
  /**
   * Lets a Command that runs other Commands, such as an Import, log and apply them in its own
   * transaction, each with a Command id of its own.
   */
  readonly within: <Command extends WorkspaceCommandSchema>(
    command: Command
  ) => DispatchWithin<Command["access"][number]>;
}

export class NestedDispatch extends Context.Service<
  NestedDispatch,
  NestedDispatchShape
>()("@recount/runtime-server/NestedDispatch") {
  static readonly layer = Layer.effect(
    NestedDispatch,
    Effect.gen(function* () {
      const commandLog = yield* CommandLog;
      const syncCommandOperations = yield* SyncCommandOperations;

      const dispatch = Effect.fnUntraced(function* (command: SyncCommand) {
        yield* commandLog.append(WorkspaceCommandEnvelope.make({ command }));

        const apply = yield* SyncCommand.match(command, syncCommandOperations);

        yield* apply;
      }, Effect.orDie);

      return NestedDispatch.of({ within: () => dispatch });
    })
  );
}
