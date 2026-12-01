import { Effect } from "effect";
import { useState } from "react";

import { useWorkspaceId } from "#hooks/use-workspace-id.ts";
import { appRuntime } from "#runtime/runtime.ts";

import { CommandClient } from "./command-client.ts";
import type { WorkspaceMutation } from "./command-client.ts";

export function useMutate() {
  const workspaceId = useWorkspaceId();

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
