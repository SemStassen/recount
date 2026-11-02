import { Effect, Layer, ManagedRuntime } from "effect";
import { AtomRegistry, Reactivity } from "effect/reactivity";

import { appAtomRegistry } from "#atoms/registry.ts";
import { env } from "#env.ts";
import { CommandOutbox } from "#sync/command-outbox.ts";

import type { AnalyticsEvent } from "./analytics-event.ts";
import { Analytics } from "./analytics.ts";
import { appMemoMap } from "./atom-runtime.ts";
import { BetterAuthClient } from "./better-auth-client.ts";
import { AppRpcClient } from "./rpc-client.ts";
import { tracerLayer } from "./telemetry.ts";

const appRuntimeLayer = Layer.mergeAll(
  CommandOutbox.layer.pipe(Layer.provideMerge(AppRpcClient.layer)),
  BetterAuthClient.layer,
  env.VITE_POSTHOG_KEY === undefined || env.VITE_POSTHOG_HOST === undefined
    ? Analytics.noopLayer
    : Analytics.posthogLayer({
        key: env.VITE_POSTHOG_KEY,
        host: env.VITE_POSTHOG_HOST,
      }),
  tracerLayer
).pipe(
  Layer.provideMerge(
    Layer.mergeAll(
      Reactivity.layer,
      Layer.succeed(AtomRegistry.AtomRegistry, appAtomRegistry)
    )
  )
);

/** Shared entry point for running Effects from interface callbacks and handlers. */
export const appRuntime = ManagedRuntime.make(appRuntimeLayer, {
  memoMap: appMemoMap,
});

/** Sends a product event in the background, so the caller does not wait for it. */
export const track = (event: AnalyticsEvent): void => {
  appRuntime.runFork(
    Analytics.pipe(Effect.flatMap((analytics) => analytics.track(event)))
  );
};

if (import.meta.hot != null) {
  // Release the old runtime's resources when HMR replaces this module.
  import.meta.hot.dispose(() => {
    void appRuntime.dispose();
  });
}
