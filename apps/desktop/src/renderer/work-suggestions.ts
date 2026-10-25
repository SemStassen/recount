import { ActiveWorkspace, WorkSuggestionError } from "@recount/app-ui/host";
import type { WorkSuggestions } from "@recount/app-ui/host";
import { Effect, Schema } from "effect";

import type { DesktopBridge } from "../ipc/contracts.ts";
import { desktopIpc, desktopSignals } from "../ipc/contracts.ts";

const invoke = <A, E>(
  call: (bridge: DesktopBridge["workSuggestions"]) => Promise<Schema.Json>,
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

export const desktopWorkSuggestions: WorkSuggestions = {
  generate: (request) =>
    invoke(
      async (bridge) => await bridge.generate(request),
      desktopIpc.workSuggestions.generate
    ),
  progress: (runId) =>
    invoke(
      async (bridge) => await bridge.progress({ runId }),
      desktopIpc.workSuggestions.progress
    ),
  cancel: (runId) =>
    invoke(
      async (bridge) => await bridge.cancel({ runId }),
      desktopIpc.workSuggestions.cancel
    ),
  getDay: (key) =>
    invoke(
      async (bridge) => await bridge.getDay(key),
      desktopIpc.workSuggestions.getDay
    ),
  review: (key, review) =>
    invoke(
      async (bridge) => await bridge.review({ key, review }),
      desktopIpc.workSuggestions.review
    ),
  onDayChanged: (listener) => {
    const bridge = globalThis.window?.recount;

    if (!bridge) {
      throw new Error("The preload bridge is missing.");
    }

    return bridge.signals.subscribe(desktopSignals.dayChanged, listener);
  },
  getSettings: invoke(
    async (bridge) => await bridge.getSettings(),
    desktopIpc.workSuggestions.getSettings
  ),
  setSettings: (settings) =>
    invoke(
      async (bridge) => await bridge.setSettings(settings),
      desktopIpc.workSuggestions.setSettings
    ),
  setActiveWorkspace: (workspace) =>
    invoke(
      async (bridge) =>
        await bridge.setActiveWorkspace(
          Schema.encodeSync(ActiveWorkspace)(workspace)
        ),
      desktopIpc.workSuggestions.setActiveWorkspace
    ),
  takeRequestedDay: invoke(
    async (bridge) => await bridge.takeRequestedDay(),
    desktopIpc.workSuggestions.takeRequestedDay
  ),
  onDayRequested: (listener) => {
    const bridge = globalThis.window?.recount;

    if (!bridge) {
      throw new Error("The preload bridge is missing.");
    }

    return bridge.signals.subscribe(desktopSignals.dayRequested, listener);
  },
};
