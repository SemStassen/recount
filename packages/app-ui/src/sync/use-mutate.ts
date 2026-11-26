import type { ActionCommand } from "@recount/domain/action";
import type { CommandResult } from "@recount/domain/command";
import type { SyncCommand } from "@recount/domain/sync";
import { Effect } from "effect";
import type { Array, Exit } from "effect";
import { useState } from "react";

import { useWorkspaceId } from "#hooks/use-workspace-id.ts";
import { appRuntime } from "#runtime/runtime.ts";

import type { ActionFailure, ActionSuccess } from "./action-command-client.ts";
import type {
  PushCommandFailure,
  SyncCommandResults,
} from "./command-outbox.ts";
import { WorkspaceCommands } from "./workspace-commands.ts";
import type { WorkspaceMutation } from "./workspace-commands.ts";

/**
 * Writes to the current Workspace: one Command of either lane, or the Sync Commands of one save as
 * one group that applies all or none. It answers with each Command's result. `isPending` is on
 * while a write of this caller has no outcome, so each caller sees only its own writes.
 */
export function useMutate() {
  const workspaceId = useWorkspaceId();

  // A write is a promise, not an atom, so the hook counts its own writes. Writes can overlap.
  const [pendingCount, setPendingCount] = useState(0);

  function mutate<Command extends ActionCommand>(
    command: Command
  ): Promise<
    Exit.Exit<ActionSuccess<Command["_tag"]>, ActionFailure<Command["_tag"]>>
  >;
  function mutate<Command extends SyncCommand>(
    command: Command
  ): Promise<Exit.Exit<CommandResult<Command>, PushCommandFailure<Command>>>;
  function mutate<Commands extends Array.NonEmptyReadonlyArray<SyncCommand>>(
    commands: Commands
  ): Promise<
    Exit.Exit<
      SyncCommandResults<Commands>,
      PushCommandFailure<Commands[number]>
    >
  >;
  async function mutate(
    mutation: WorkspaceMutation
  ): Promise<Exit.Exit<unknown, unknown>> {
    setPendingCount((count) => count + 1);

    try {
      return await appRuntime.runPromiseExit(
        Effect.gen(function* () {
          const workspaceCommands = yield* WorkspaceCommands;

          return yield* workspaceCommands.mutate(workspaceId, mutation);
        })
      );
    } finally {
      setPendingCount((count) => count - 1);
    }
  }

  return { mutate, isPending: pendingCount > 0 };
}
