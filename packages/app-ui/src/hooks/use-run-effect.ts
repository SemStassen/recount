import type { Effect, Exit, ManagedRuntime } from "effect";

import { appRuntime } from "#runtime/runtime.ts";

type AppServices = ManagedRuntime.ManagedRuntime.Services<typeof appRuntime>;

export function useRunEffect() {
  return async <A, E>(
    effect: Effect.Effect<A, E, AppServices>
  ): Promise<Exit.Exit<A, E>> => await appRuntime.runPromiseExit(effect);
}
