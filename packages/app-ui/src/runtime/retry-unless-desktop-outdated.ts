import { Duration, Effect, Schedule } from "effect";
import type { AtomRegistry } from "effect/reactivity";

import { isDesktopOutdatedAtom } from "./is-desktop-outdated-atom.ts";

export const retryUnlessDesktopOutdated = <A, E, R>(
  effect: Effect.Effect<A, E, R>,
  {
    isRetryable,
    atomRegistry,
  }: {
    readonly isRetryable: (error: E) => boolean;
    readonly atomRegistry: AtomRegistry.AtomRegistry;
  }
) =>
  effect.pipe(
    Effect.retry({
      schedule: Schedule.exponential(Duration.seconds(1)).pipe(
        Schedule.jittered
      ),
      times: 3,
      while: (error) =>
        isRetryable(error) && !atomRegistry.get(isDesktopOutdatedAtom),
    })
  );
