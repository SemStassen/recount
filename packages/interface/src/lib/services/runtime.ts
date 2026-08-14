import { Layer, ManagedRuntime } from "effect";

import { BetterAuthClient } from "./better-auth.ts";
import { AppRpcClient } from "./rpc-client.ts";
import { TracerLayer } from "./telemetry.ts";

export const runtimeLayer = Layer.mergeAll(
  AppRpcClient.layer,
  BetterAuthClient.layer,
  TracerLayer
);

export const runtime = ManagedRuntime.make(runtimeLayer);
