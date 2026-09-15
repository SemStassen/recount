import {
  ActivitySummaryQuery,
  CapturePreference,
  ScreenObservationAuthorization,
  ScreenObservationFailedError,
  ScreenObservationAuthorizationRequiredError,
  ScreenObservationHistoryUnavailableError,
  ScreenRecordingPermissionRequiredError,
} from "@recount/interface/platform";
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

const failedReply = {
  ok: false,
  error: { _tag: "platform/ScreenObservationFailedError" },
} as const;

const observationError = Schema.Union([
  ScreenObservationFailedError,
  ScreenObservationAuthorizationRequiredError,
  ScreenObservationHistoryUnavailableError,
  ScreenRecordingPermissionRequiredError,
]);

const recoverTransport = <A, E extends typeof observationError.Type, R>(
  message: string,
  operation: Effect.Effect<A, E | TrackerTransportError, R>
) =>
  operation.pipe(
    Effect.map((value) => ({ ok: true as const, value })),
    Effect.matchEffect({
      onSuccess: Effect.succeed,
      onFailure: (
        error
      ): Effect.Effect<
        | typeof failedReply
        | {
            readonly ok: false;
            readonly error: typeof observationError.Encoded;
          }
      > => {
        if (error instanceof TrackerTransportError) {
          return Effect.logError(message, error).pipe(Effect.as(failedReply));
        }

        return Effect.succeed({
          ok: false as const,
          error: Schema.encodeSync(observationError)(error),
        });
      },
    })
  );

/** Validates renderer payloads and proxies them to the independent tracker. */
export const createScreenObservationIpcHandlers = (
  tracker: TrackerConnectionShape,
  sessionCredential: Effect.Effect<string | undefined, TrackerTransportError>
) => ({
  [screenObservationIpc.getActivitySummary]: (query: unknown = {}) =>
    recoverTransport(
      "[desktop] tracker history request failed.",
      Schema.decodeUnknownEffect(ActivitySummaryQuery)(query).pipe(
        Effect.orDie,
        Effect.flatMap((decoded) =>
          tracker.getActivitySummary({ query: decoded })
        )
      )
    ),
  [screenObservationIpc.getStatus]: () =>
    recoverTransport(
      "[desktop] tracker status request failed.",
      tracker.getStatus()
    ),
  [screenObservationIpc.retryCollector]: () =>
    recoverTransport(
      "[desktop] tracker retry request failed.",
      tracker.retryCollector()
    ),
  [screenObservationIpc.setCapturePreference]: (preference: unknown) =>
    recoverTransport(
      "[desktop] tracker preference request failed.",
      Schema.decodeUnknownEffect(CapturePreference)(preference).pipe(
        Effect.orDie,
        Effect.flatMap((decoded) =>
          tracker.setCapturePreference({ preference: decoded })
        )
      )
    ),
  [screenObservationIpc.updateAuthorization]: (authorization: unknown) =>
    recoverTransport(
      "[desktop] tracker authorization request failed.",
      Schema.decodeUnknownEffect(ScreenObservationAuthorization)(
        authorization
      ).pipe(
        Effect.orDie,
        Effect.flatMap((decoded) =>
          Effect.gen(function* () {
            const credential =
              decoded.state === "authorized"
                ? yield* sessionCredential
                : undefined;

            return yield* tracker.updateAuthorization({
              authorization: decoded,
              ...(credential === undefined || credential === ""
                ? {}
                : { credential }),
            });
          })
        )
      )
    ),
});
