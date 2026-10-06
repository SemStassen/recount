import { WorkSuggestionError } from "@recount/interface/platform";
import type { WorkSuggestions } from "@recount/interface/platform";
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
  Effect.tryPromise({
    try: async () => {
      const bridge = globalThis.window?.recount;

      if (!bridge) {
        throw new Error("Application bridge unavailable");
      }

      return await call(bridge.workSuggestions);
    },
    catch: () => new WorkSuggestionError({ reason: "failed" }),
  }).pipe(
    Effect.flatMap(contract.decode),
    Effect.mapError((error) =>
      Schema.isSchemaError(error)
        ? new WorkSuggestionError({ reason: "failed" })
        : error
    )
  );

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
