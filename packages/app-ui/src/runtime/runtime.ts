import { Effect, Layer, ManagedRuntime } from "effect";

import { Analytics } from "./analytics.ts";
import type { AnalyticsEvent } from "./analytics.ts";
import { BetterAuthClient } from "./better-auth-client.ts";
import { AppRpcClient } from "./rpc-client.ts";
import { TracerLayer } from "./telemetry.ts";

const appRuntimeLayer = Layer.mergeAll(
  AppRpcClient.layer,
  BetterAuthClient.layer,
  Analytics.layer,
  TracerLayer
);

/** Shared entry point for running Effects from interface callbacks and handlers. */
export const appRuntime = ManagedRuntime.make(appRuntimeLayer);

/** Sends a product event without waiting for it. */
export const track = (event: AnalyticsEvent): void => {
  appRuntime.runFork(
    Analytics.pipe(Effect.flatMap((analytics) => analytics.track(event)))
  );
};

if (import.meta.hot) {
  // Release the old runtime's resources when HMR replaces this module.
  import.meta.hot.dispose(() => {
    void appRuntime.dispose();
  });
}
