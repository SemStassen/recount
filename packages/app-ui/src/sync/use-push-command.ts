import type { SyncCommand } from "@recount/domain/sync";
import { getRouteApi } from "@tanstack/react-router";
import { Effect } from "effect";
import type { Array, Exit } from "effect";

import { appRuntime } from "#runtime/runtime.ts";
import { CommandOutbox } from "#sync/command-outbox.ts";
import type { PushCommandFailure } from "#sync/command-outbox.ts";

const workspaceRoute = getRouteApi(
  "/_authenticated/_profileComplete/_workspace/$workspaceSlug"
);

/** Pushes the Commands of one save in one request. */
export function usePushCommands() {
  const workspaceId = workspaceRoute.useRouteContext({
    select: ({ workspace }) => workspace.id,
  });

  return async <Commands extends Array.NonEmptyReadonlyArray<SyncCommand>>(
    commands: Commands
  ): Promise<Exit.Exit<void, PushCommandFailure<Commands[number]>>> =>
    await appRuntime.runPromiseExit(
      Effect.gen(function* () {
        const commandOutbox = yield* CommandOutbox;

        return yield* commandOutbox.push(workspaceId, commands);
      })
    );
}

export function usePushCommand() {
  const pushCommands = usePushCommands();

  return async <Command extends SyncCommand>(command: Command) =>
    await pushCommands([command]);
}
