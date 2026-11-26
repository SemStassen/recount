import { Effect } from "effect";
import { useState } from "react";

import { useWorkspaceId } from "#hooks/use-workspace-id.ts";
import { appRuntime } from "#runtime/runtime.ts";

import { CommandClient } from "./command-client.ts";
import type { WorkspaceMutation } from "./command-client.ts";

/**
 * Writes to the current Workspace: one Command of either lane, or the Sync Commands of one save as
 * one group that applies all or none. It answers with each Command's result. `isPending` is on
 * while a write of this caller has no outcome, so each caller sees only its own writes.
 */
export function useMutate() {
  const workspaceId = useWorkspaceId();

  // A write is a promise, not an atom, so the hook counts its own writes. Writes can overlap.
  const [pendingCount, setPendingCount] = useState(0);

  async function mutate<const Mutation extends WorkspaceMutation>(
    mutation: Mutation
  ) {
    setPendingCount((count) => count + 1);

    try {
      return await appRuntime.runPromiseExit(
        Effect.gen(function* () {
          const commandClient = yield* CommandClient;

          return yield* commandClient.mutate(workspaceId, mutation);
        })
      );
    } finally {
      setPendingCount((count) => count - 1);
    }
  }

  return { mutate, isPending: pendingCount > 0 };
}
