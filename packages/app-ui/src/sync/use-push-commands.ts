import type { SyncCommand } from "@recount/domain/sync";
import { getRouteApi } from "@tanstack/react-router";
import { Effect } from "effect";
import type { Array, Exit } from "effect";
import { useState } from "react";

import { appRuntime } from "#runtime/runtime.ts";

import { CommandOutbox } from "./command-outbox.ts";
import type { PushCommandFailure } from "./command-outbox.ts";

const workspaceRoute = getRouteApi(
  "/_authenticated/_profileComplete/_workspace/$workspaceSlug"
);

/**
 * Pushes the Commands of one save in one request. `isPending` is on while a push of this caller has
 * no outcome, so each caller sees only its own writes.
 */
export function usePushCommands() {
  const workspaceId = workspaceRoute.useRouteContext({
    select: (context) => context.workspaceId,
  });

  // A push is a promise, not an atom, so the hook counts its own pushes. Pushes can overlap.
  const [pendingCount, setPendingCount] = useState(0);

  async function pushCommands<
    Commands extends Array.NonEmptyReadonlyArray<SyncCommand>,
  >(
    commands: Commands
  ): Promise<Exit.Exit<void, PushCommandFailure<Commands[number]>>> {
    setPendingCount((count) => count + 1);

    const exit = await appRuntime.runPromiseExit(
      Effect.gen(function* () {
        const commandOutbox = yield* CommandOutbox;

        return yield* commandOutbox.push(workspaceId, commands);
      })
    );

    setPendingCount((count) => count - 1);

    return exit;
  }

  return { pushCommands, isPending: pendingCount > 0 };
}

export type PushCommands = ReturnType<typeof usePushCommands>["pushCommands"];
