import { ScreenObservationFailedError } from "@recount/interface/platform";
import { Effect, Schema } from "effect";
import { session } from "electron";

import { TrackerTransportError } from "../../connection/client.ts";
import type { TrackerConnectionShape } from "../../connection/client.ts";
import { screenObservationIpc } from "./ipc-contract.ts";

/** Reads the HTTP-only credential in the dashboard main process, never the renderer. */
export const readSessionCredential = Effect.tryPromise({
  try: async () => {
    const cookies = await session.defaultSession.cookies.get({
      url: Schema.decodeUnknownSync(Schema.String)(
        import.meta.env.VITE_SERVER_URL
      ),
    });

    const cookie = cookies.find(
      (value) =>
        value.name === "recount.session_token" ||
        value.name === "__Secure-recount.session_token"
    );

    return cookie === undefined ? undefined : `${cookie.name}=${cookie.value}`;
  },
  catch: (cause) => new TrackerTransportError({ cause }),
});

const recoverTransport = <A, E extends { readonly _tag: string }, R>(
  operation: Effect.Effect<A, E | TrackerTransportError, R>
) =>
  operation.pipe(
    Effect.catchTag("desktop/TrackerTransportError", (cause) =>
      Effect.fail(new ScreenObservationFailedError()).pipe(
        Effect.tapError(() =>
          Effect.logError("[desktop] tracker request failed.", cause)
        )
      )
    )
  );

/** Capability handlers return Effects; operation contracts own IPC encoding. */
export const createScreenObservationIpcHandlers = (
  tracker: TrackerConnectionShape,
  sessionCredential: Effect.Effect<string | undefined, TrackerTransportError>
) => ({
  "screenObservation:getActivitySummary":
    screenObservationIpc.getActivitySummary.handle((query = {}) =>
      recoverTransport(tracker.getActivitySummary({ query }))
    ),
  "screenObservation:getStatus": screenObservationIpc.getStatus.handle(() =>
    recoverTransport(tracker.getStatus())
  ),
  "screenObservation:retryCapture": screenObservationIpc.retryCapture.handle(
    () => recoverTransport(tracker.retryCapture())
  ),
  "screenObservation:setCapturePreference":
    screenObservationIpc.setCapturePreference.handle((preference) =>
      recoverTransport(tracker.setCapturePreference({ preference }))
    ),
  "screenObservation:syncSession": screenObservationIpc.syncSession.handle(
    (authorization) =>
      recoverTransport(
        Effect.gen(function* () {
          const credential =
            authorization.state === "authorized"
              ? yield* sessionCredential
              : undefined;

          if (credential === undefined || credential === "") {
            return yield* tracker.syncSession({ authorization });
          }

          return yield* tracker.syncSession({ authorization, credential });
        })
      )
  ),
});
