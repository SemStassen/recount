import { Effect } from "effect";
import type { Exit, ManagedRuntime } from "effect";

import { appRuntime, reportUnexpectedFailure } from "./runtime.ts";

export type AppServices = ManagedRuntime.ManagedRuntime.Services<
  typeof appRuntime
>;

export const runEffect = async <A, E>(
  effect: Effect.Effect<A, E, AppServices>
): Promise<Exit.Exit<A, E>> =>
  await appRuntime.runPromiseExit(
    effect.pipe(
      Effect.tapCause((cause) =>
        Effect.sync(() => {
          reportUnexpectedFailure(cause);
        })
      )
    )
  );
