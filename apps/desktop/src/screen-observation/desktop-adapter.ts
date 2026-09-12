import { ScreenObservationFailedError } from "@recount/interface/platform";
import type { ScreenObservationAdapter } from "@recount/interface/platform";
import { Effect, Schema } from "effect";

import {
  ScreenObservationAuthorizationReply,
  ScreenObservationGetActivitySummaryReply,
  ScreenObservationGetStatusReply,
  ScreenObservationMutationReply,
} from "./ipc-contract.ts";
import type { ScreenObservationPreloadApi } from "./ipc-contract.ts";

const invoke = <A, E = never>(
  operation: (bridge: ScreenObservationPreloadApi) => Promise<unknown>,
  replySchema: Schema.Decoder<
    | { readonly ok: true; readonly value: A }
    | { readonly ok: false; readonly error: E }
  >
) =>
  Effect.gen(function* () {
    const bridge = globalThis.window?.recount;
    if (!bridge) {
      return yield* Effect.die(
        new Error("The desktop preload bridge is missing.")
      );
    }
    const raw = yield* Effect.tryPromise(
      async () => await operation(bridge.screenObservation)
    ).pipe(
      Effect.tapError(Effect.logError),
      Effect.mapError(() => new ScreenObservationFailedError({}))
    );
    const reply = yield* Schema.decodeUnknownEffect(replySchema)(raw).pipe(
      Effect.orDie
    );
    return yield* reply.ok
      ? Effect.succeed(reply.value)
      : Effect.fail(reply.error);
  });

/** Adapts the desktop preload bridge to the shared capability contract. */
export const screenObservationDesktop = {
  getActivitySummary: (query = {}) =>
    invoke(
      async (bridge) => await bridge.getActivitySummary(query),
      ScreenObservationGetActivitySummaryReply
    ),
  getStatus: () =>
    invoke(
      async (bridge) => await bridge.getStatus(),
      ScreenObservationGetStatusReply
    ),
  retryCollector: () =>
    invoke(
      async (bridge) => await bridge.retryCollector(),
      ScreenObservationMutationReply
    ),
  setCapturePreference: (preference) =>
    invoke(
      async (bridge) => await bridge.setCapturePreference(preference),
      ScreenObservationMutationReply
    ),
  updateAuthorization: (authorization) =>
    invoke(
      async (bridge) => await bridge.updateAuthorization(authorization),
      ScreenObservationAuthorizationReply
    ),
} satisfies ScreenObservationAdapter;
