import { Layer, ManagedRuntime } from "effect";

import { BetterAuthClient } from "./lib/services/better-auth.ts";
import { AppRpcClient } from "./lib/services/rpc-client.ts";
import { TracerLayer } from "./lib/services/telemetry.ts";

const interfaceRuntimeLayer = Layer.mergeAll(
  AppRpcClient.layer,
  BetterAuthClient.layer,
  TracerLayer
);

/** Internal Effect runtime for shared interface dependencies. */
export const interfaceRuntime = ManagedRuntime.make(interfaceRuntimeLayer);
