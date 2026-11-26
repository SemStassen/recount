import { Duration, Effect, Schedule } from "effect";
import type { AtomRegistry } from "effect/reactivity";

import { isDesktopOutdatedAtom } from "#runtime/is-desktop-outdated-atom.ts";

/**
 * Sends a write again while `isRetryable` holds for its error, up to three times, and stops once
 * the server has refused this desktop build.
 */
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
