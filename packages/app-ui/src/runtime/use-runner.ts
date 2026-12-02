import type { WorkspaceId } from "@recount/kernel";
import { useRouter } from "@tanstack/react-router";
import { Effect } from "effect";
import type { Exit } from "effect";
import { useState } from "react";

import { useWorkspaceId } from "#hooks/use-workspace-id.ts";

import { CurrentWorkspace } from "./current-workspace.ts";
import { appRuntime } from "./runtime.ts";
import { toUserRun } from "./to-user-run.ts";
import type { RunRouter } from "./to-user-run.ts";
import type { UserUiServices, WorkspaceUiServices } from "./ui-services.ts";
import type { ToastedFailure } from "./with-exit-toast.ts";

const runUserEffect = async <A>(
  effect: Effect.Effect<A, ToastedFailure, UserUiServices>,
  router: RunRouter
): Promise<Exit.Exit<A, ToastedFailure>> =>
  await appRuntime.runPromiseExit(toUserRun(effect, router));

export const runWorkspaceEffect = async <A>(
  effect: Effect.Effect<A, ToastedFailure, WorkspaceUiServices>,
  router: RunRouter,
  workspaceId: WorkspaceId
): Promise<Exit.Exit<A, ToastedFailure>> =>
  await runUserEffect(
    effect.pipe(Effect.provideService(CurrentWorkspace, { id: workspaceId })),
    router
  );

type RunEffect<Services> = <A>(
  effect: Effect.Effect<A, ToastedFailure, Services>
) => Promise<Exit.Exit<A, ToastedFailure>>;

function usePendingRunner<Services>(
  run: RunEffect<Services>
): readonly [RunEffect<Services>, boolean] {
  const [pendingCount, setPendingCount] = useState(0);

  const runEffect: RunEffect<Services> = async (effect) => {
    setPendingCount((count) => count + 1);

    try {
      return await run(effect);
    } finally {
      setPendingCount((count) => count - 1);
    }
  };

  return [runEffect, pendingCount > 0];
}

export function useRunUserEffect(): readonly [
  RunEffect<UserUiServices>,
  boolean,
] {
  const router = useRouter();

  return usePendingRunner<UserUiServices>(
    async (effect) => await runUserEffect(effect, router)
  );
}

export function useRunWorkspaceEffect(): readonly [
  RunEffect<WorkspaceUiServices>,
  boolean,
] {
  const router = useRouter();
  const workspaceId = useWorkspaceId();

  return usePendingRunner<WorkspaceUiServices>(
    async (effect) => await runWorkspaceEffect(effect, router, workspaceId)
  );
}
