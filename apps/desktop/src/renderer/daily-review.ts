import { ActiveWorkspace, DailyReviewError } from "@recount/app-ui/host";
import type { DailyReview } from "@recount/app-ui/host";
import { Effect, Schema } from "effect";

import type { DesktopBridge } from "../ipc/contracts.ts";
import { desktopIpc, desktopSignals } from "../ipc/contracts.ts";

const invoke = <A, E>(
  call: (bridge: DesktopBridge["dailyReview"]) => Promise<Schema.Json>,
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
      try: async () => await call(bridge.dailyReview),
      catch: () => new DailyReviewError(),
    });

    return yield* contract
      .decode(raw)
      .pipe(
        Effect.mapError((error) =>
          Schema.isSchemaError(error) ? new DailyReviewError() : error
        )
      );
  });

export const desktopDailyReview: DailyReview = {
  getSettings: invoke(
    async (bridge) => await bridge.getSettings(),
    desktopIpc.dailyReview.getSettings
  ),
  setSettings: (settings) =>
    invoke(
      async (bridge) => await bridge.setSettings(settings),
      desktopIpc.dailyReview.setSettings
    ),
  setActiveWorkspace: (workspace) =>
    invoke(
      async (bridge) =>
        await bridge.setActiveWorkspace(
          Schema.encodeSync(ActiveWorkspace)(workspace)
        ),
      desktopIpc.dailyReview.setActiveWorkspace
    ),
  listSessions: invoke(
    async (bridge) => await bridge.listSessions(),
    desktopIpc.dailyReview.listSessions
  ),
  takeRequestedDay: invoke(
    async (bridge) => await bridge.takeRequestedDay(),
    desktopIpc.dailyReview.takeRequestedDay
  ),
  onDayRequested: (listener) => {
    const bridge = globalThis.window?.recount;

    if (!bridge) {
      throw new Error("The preload bridge is missing.");
    }

    return bridge.signals.subscribe(desktopSignals.dayRequested, listener);
  },
};
