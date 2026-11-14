import { Effect, Layer, ManagedRuntime } from "effect";
import type { Cause } from "effect";
import { AtomRegistry, Reactivity } from "effect/reactivity";

import { appAtomRegistry } from "#atoms/registry.ts";
import { env } from "#env.ts";
import { CommandOutbox } from "#sync/command-outbox.ts";

import type { AnalyticsEvent } from "./analytics-event.ts";
import { Analytics } from "./analytics.ts";
import { appMemoMap } from "./atom-runtime.ts";
import { BetterAuthClient } from "./better-auth-client.ts";
import { posthogLayer } from "./posthog.ts";
import { AppRpcClient } from "./rpc-client.ts";

function telemetryLayer() {
  if (
    env.VITE_POSTHOG_KEY === undefined ||
    env.VITE_POSTHOG_HOST === undefined
  ) {
    return Analytics.noopLayer;
  }

  return posthogLayer({
    key: env.VITE_POSTHOG_KEY,
    host: env.VITE_POSTHOG_HOST,
  });
}

const appRuntimeLayer = Layer.mergeAll(
  CommandOutbox.layer.pipe(Layer.provideMerge(AppRpcClient.layer)),
  BetterAuthClient.layer,
  telemetryLayer()
).pipe(
  Layer.provideMerge(
    Layer.mergeAll(
      Reactivity.layer,
      Layer.succeed(AtomRegistry.AtomRegistry, appAtomRegistry)
    )
  )
);

export const appRuntime = ManagedRuntime.make(appRuntimeLayer, {
  memoMap: appMemoMap,
});

/** Sends a product event in the background, so the caller does not wait for it. */
export const track = (event: AnalyticsEvent): void => {
  appRuntime.runFork(
    Analytics.pipe(Effect.flatMap((analytics) => analytics.track(event)))
  );
};

/** Logs a failure the app did not expect. With PostHog configured, the log also becomes an error report. */
export const logUnexpectedFailure = (cause: Cause.Cause<unknown>): void => {
  appRuntime.runFork(Effect.logError(cause));
};

if (import.meta.hot) {
  // Release the old runtime's resources when HMR replaces this module.
  import.meta.hot.dispose(() => {
    void appRuntime.dispose();
  });
}
