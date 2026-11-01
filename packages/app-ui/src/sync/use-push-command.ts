import type { WorkspaceCommand } from "@recount/domain/sync";
import { getRouteApi } from "@tanstack/react-router";
import { Effect } from "effect";
import type { Exit } from "effect";

import { appRuntime } from "#runtime/runtime.ts";
import { CommandOutbox } from "#sync/command-outbox.ts";
import type { PushCommandFailure } from "#sync/command-outbox.ts";

const workspaceRoute = getRouteApi(
  "/_authenticated/_profileComplete/_workspace/$workspaceSlug"
);

/** Returns a function that pushes a Command to the current Workspace and resolves to its Exit. */
export function usePushCommand() {
  const workspaceId = workspaceRoute.useRouteContext({
    select: ({ workspace }) => workspace.id,
  });

  return async <Command extends WorkspaceCommand>(
    command: Command
  ): Promise<Exit.Exit<void, PushCommandFailure<Command>>> =>
    await appRuntime.runPromiseExit(
      Effect.gen(function* () {
        const commandOutbox = yield* CommandOutbox;

        return yield* commandOutbox.push(workspaceId, command);
      })
    );
}
