import { Effect } from "effect";
import type { Exit } from "effect";

import { CurrentWorkspace } from "#runtime/current-workspace.ts";
import { runEffect } from "#runtime/run-effect.ts";
import type { AppServices } from "#runtime/run-effect.ts";

import { useWorkspaceId } from "./use-workspace-id.ts";

export function useRunWorkspaceEffect() {
  const workspaceId = useWorkspaceId();

  return async <A, E>(
    effect: Effect.Effect<A, E, AppServices | CurrentWorkspace>
  ): Promise<Exit.Exit<A, E>> =>
    await runEffect(
      effect.pipe(Effect.provideService(CurrentWorkspace, { id: workspaceId }))
    );
}
