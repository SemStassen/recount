import { WorkSuggestionError } from "@recount/app-ui/host";
import type { WorkSuggestions } from "@recount/app-ui/host";
import { Effect, Schema } from "effect";

import type { ApplicationBridge } from "../bridge/application-bridge.ts";
import { applicationIpc } from "../bridge/application-bridge.ts";

const invoke = <A, E>(
  call: (bridge: ApplicationBridge["workSuggestions"]) => Promise<Schema.Json>,
  contract: {
    readonly decode: (
      raw: Schema.Json
    ) => Effect.Effect<A, E | Schema.SchemaError>;
  }
) =>
  Effect.gen(function* () {
    const bridge = globalThis.window?.recount;

    if (!bridge) {
      return yield* Effect.die(
        new Error("The application preload bridge is missing.")
      );
    }

    const raw = yield* Effect.tryPromise({
      try: async () => await call(bridge.workSuggestions),
      catch: () => new WorkSuggestionError({ reason: "failed" }),
    });

    return yield* contract
      .decode(raw)
      .pipe(
        Effect.mapError((error) =>
          Schema.isSchemaError(error)
            ? new WorkSuggestionError({ reason: "failed" })
            : error
        )
      );
  });

export const applicationWorkSuggestions: WorkSuggestions = {
  generate: (request) =>
    invoke(
      async (bridge) => await bridge.generate(request),
      applicationIpc.workSuggestions.generate
    ),
  progress: (runId) =>
    invoke(
      async (bridge) => await bridge.progress({ runId }),
      applicationIpc.workSuggestions.progress
    ),
  cancel: (runId) =>
    invoke(
      async (bridge) => await bridge.cancel({ runId }),
      applicationIpc.workSuggestions.cancel
    ),
};
