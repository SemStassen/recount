import type { SyncCommand } from "@recount/domain/sync";
import type { Array, Exit } from "effect";

import { useRunEffect } from "#hooks/use-run-effect.ts";
import { useWorkspaceId } from "#hooks/use-workspace-id.ts";

import { pushCommands } from "./command-outbox.ts";
import type { PushCommandFailure } from "./command-outbox.ts";

export function usePushCommands() {
  const workspaceId = useWorkspaceId();
  const runEffect = useRunEffect();

  return async <Commands extends Array.NonEmptyReadonlyArray<SyncCommand>>(
    commands: Commands
  ): Promise<Exit.Exit<void, PushCommandFailure<Commands[number]>>> =>
    await runEffect(pushCommands(workspaceId, commands));
}
