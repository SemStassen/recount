import type { SyncCommand } from "@recount/domain/sync";
import type { Array, Exit } from "effect";

import { useRunWorkspaceEffect } from "#hooks/use-run-workspace-effect.ts";

import { pushCommands } from "./command-outbox.ts";
import type { PushCommandFailure } from "./command-outbox.ts";

export function usePushCommands() {
  const runWorkspaceEffect = useRunWorkspaceEffect();

  return async <Commands extends Array.NonEmptyReadonlyArray<SyncCommand>>(
    commands: Commands
  ): Promise<Exit.Exit<void, PushCommandFailure<Commands[number]>>> =>
    await runWorkspaceEffect(pushCommands(commands));
}
