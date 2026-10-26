import { Effect, Schema } from "effect";

import type { DesktopBridge, DesktopSignal } from "../ipc/contracts.ts";

const preloadBridge = () => {
  const bridge = globalThis.window?.recount;

  if (!bridge) {
    throw new Error("The preload bridge is missing.");
  }

  return bridge;
};

/**
 * Calls the preload bridge and decodes the reply. A rejected call is a defect. A reply that breaks
 * its contract is also a defect. Expected failures come inside the reply.
 */
export const invokeBridge = <A, E>(
  call: (bridge: DesktopBridge) => Promise<Schema.Json>,
  contract: {
    readonly decode: (
      raw: Schema.Json
    ) => Effect.Effect<A, E | Schema.SchemaError>;
  }
) =>
  Effect.gen(function* () {
    const bridge = yield* Effect.sync(preloadBridge);
    const raw = yield* Effect.promise(async () => await call(bridge));

    return yield* contract
      .decode(raw)
      .pipe(Effect.catchIf(Schema.isSchemaError, Effect.die));
  });

/** Calls `listener` on each `signal` from the main process. Returns an unsubscribe function. */
export const subscribeToSignal = (
  signal: DesktopSignal,
  listener: () => void
) => preloadBridge().signals.subscribe(signal, listener);
