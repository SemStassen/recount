import { Effect, Schema } from "effect";

import type { DesktopIpcChannel, DesktopSignal } from "../ipc/contracts.ts";
import type { IpcContract, PayloadArgs } from "../ipc/define-ipc-contract.ts";

const preloadBridge = () => {
  const bridge = globalThis.window.recount;

  if (!bridge) {
    throw new Error("The preload bridge is missing.");
  }

  return bridge;
};

/**
 * Sends one request through the preload bridge. A rejected call is a defect. A reply that breaks
 * its contract is also a defect. Expected failures come inside the reply.
 */
export const invokeBridge = Effect.fn("invokeBridge")(function* <
  P extends Schema.Codec<unknown, unknown>,
  A,
  E,
>(
  contract: IpcContract<DesktopIpcChannel, P, A, E>,
  ...payload: PayloadArgs<P>
) {
  const bridge = yield* Effect.sync(preloadBridge).pipe(
    Effect.onExit(() => Effect.annotateCurrentSpan("channel", contract.channel))
  );

  const args = yield* contract.encodeArgs(...payload);

  const raw = yield* Effect.promise(
    async () => await bridge.invoke(contract.channel, ...args)
  );

  return yield* contract
    .decode(raw)
    .pipe(Effect.catchIf(Schema.isSchemaError, Effect.die));
});

export const subscribeToSignal = (
  signal: DesktopSignal,
  listener: () => void
) => preloadBridge().signals.subscribe(signal, listener);
