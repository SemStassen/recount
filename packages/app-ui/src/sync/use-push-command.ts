import type { WorkspaceCommand } from "@recount/domain/sync";
import { getRouteApi } from "@tanstack/react-router";
import type { Effect } from "effect";

import { appRuntime } from "#runtime/runtime.ts";
import { pushCommand } from "#sync/push-command.ts";

const workspaceRoute = getRouteApi(
  "/_authenticated/_profileComplete/_workspace/$workspaceSlug"
);

/** The failures of a push: a rejection that a Command declares, or a transport failure. */
export type PushCommandError = Effect.Error<ReturnType<typeof pushCommand>>;

/** Returns a function that pushes a Command to the current Workspace and resolves to its Exit. */
export function usePushCommand() {
  const workspaceId = workspaceRoute.useRouteContext({
    select: ({ workspace }) => workspace.id,
  });

  return async (command: WorkspaceCommand) =>
    await appRuntime.runPromiseExit(pushCommand(workspaceId, command));
}
