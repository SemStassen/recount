import { Layer, ManagedRuntime } from "effect";

import { BetterAuthClient } from "./better-auth-client.ts";
import { AppRpcClient } from "./rpc-client.ts";
import { TracerLayer } from "./telemetry.ts";

const appRuntimeLayer = Layer.mergeAll(
  AppRpcClient.layer,
  BetterAuthClient.layer,
  TracerLayer
);

/** Shared entry point for running Effects from interface callbacks and handlers. */
export const appRuntime = ManagedRuntime.make(appRuntimeLayer);

if (import.meta.hot) {
  // Release the old runtime's resources when HMR replaces this module.
  import.meta.hot.dispose(() => {
    void appRuntime.dispose();
  });
}
