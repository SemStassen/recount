import { Effect, Schema } from "effect";

import type { DesktopBridge } from "../ipc/contracts.ts";

/**
 * Calls the preload bridge and decodes the reply. A rejected call or a reply that breaks its
 * contract is a defect: expected failures arrive inside the reply.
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
    const bridge = globalThis.window?.recount;

    if (!bridge) {
      return yield* Effect.die(new Error("The preload bridge is missing."));
    }

    const raw = yield* Effect.promise(async () => await call(bridge));

    return yield* contract
      .decode(raw)
      .pipe(Effect.catchIf(Schema.isSchemaError, Effect.die));
  });
