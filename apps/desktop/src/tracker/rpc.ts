import {
  ActivitySummaryQuery,
  CapturePreference,
  ScreenObservationAuthorization,
} from "@recount/interface/platform";
import type { ActivitySummary } from "@recount/interface/platform";
import { Cause, Effect, Exit, Schema } from "effect";

import type {
  CapturePreference as TrackerCapturePreference,
  TrackerAuthorization,
  TrackerStatus,
} from "./controller.ts";
import { TrackerError } from "./controller.ts";

export interface TrackerCapability {
  readonly getStatus: Effect.Effect<TrackerStatus, unknown>;
  readonly setCapturePreference: (
    preference: TrackerCapturePreference
  ) => Effect.Effect<TrackerStatus, unknown>;
  readonly updateAuthorization: (
    authorization: TrackerAuthorization
  ) => Effect.Effect<TrackerStatus, unknown>;
  readonly retryCollector: Effect.Effect<TrackerStatus, unknown>;
  readonly getActivitySummary: (
    query?: typeof ActivitySummaryQuery.Type
  ) => Effect.Effect<ActivitySummary, unknown>;
  readonly shutdown: Effect.Effect<void, unknown>;
}

export const TrackerRpcRequest = Schema.Union([
  Schema.Struct({
    method: Schema.Literal("getStatus"),
    payload: Schema.Struct({}),
  }),
  Schema.Struct({
    method: Schema.Literal("setCapturePreference"),
    payload: Schema.Struct({ preference: CapturePreference }),
  }),
  Schema.Struct({
    method: Schema.Literal("updateAuthorization"),
    payload: Schema.Struct({ authorization: ScreenObservationAuthorization }),
  }),
  Schema.Struct({
    method: Schema.Literal("retryCollector"),
    payload: Schema.Struct({}),
  }),
  Schema.Struct({
    method: Schema.Literal("getActivitySummary"),
    payload: Schema.Struct({ query: ActivitySummaryQuery }),
  }),
  Schema.Struct({
    method: Schema.Literal("shutdown"),
    payload: Schema.Struct({}),
  }),
]);
export type TrackerRpcRequest = typeof TrackerRpcRequest.Type;

export interface TrackerRpcResponse {
  readonly status: number;
  readonly body: unknown;
}

const success = (value: unknown): TrackerRpcResponse => ({
  status: 200,
  body: { ok: true, value },
});

const trackerFailure = (error: TrackerError): TrackerRpcResponse => {
  switch (error.reason) {
    case "authorizationRequired": {
      return {
        status: 409,
        body: {
          ok: false,
          error: {
            _tag: "platform/ScreenObservationAuthorizationRequiredError",
          },
        },
      };
    }
    case "historyUnavailableWhilePaused": {
      return {
        status: 409,
        body: {
          ok: false,
          error: {
            _tag: "platform/ScreenObservationHistoryUnavailableError",
            reason: "paused",
          },
        },
      };
    }
    case "collectorUnavailable": {
      return {
        status: 409,
        body: {
          ok: false,
          error: {
            _tag: "platform/ScreenObservationHistoryUnavailableError",
            reason: "collectorFailed",
          },
        },
      };
    }
    case "queryCancelled": {
      return {
        status: 500,
        body: {
          ok: false,
          error: { _tag: "platform/ScreenObservationFailedError" },
        },
      };
    }
    default: {
      return error.reason satisfies never;
    }
  }
};

/** Runtime-validates and authenticates every operation before invoking the tracker. */
export const createTrackerRpcHandler =
  (controller: TrackerCapability, ipcToken: string) =>
  (
    authorizationHeader: string | undefined,
    input: unknown
  ): Effect.Effect<TrackerRpcResponse> =>
    Effect.gen(function* () {
      if (authorizationHeader !== `Bearer ${ipcToken}`) {
        return {
          status: 401,
          body: { ok: false, error: "unauthorized" },
        };
      }

      const decoded = yield* Schema.decodeUnknownEffect(TrackerRpcRequest)(
        input
      ).pipe(Effect.exit);
      if (Exit.isFailure(decoded)) {
        return {
          status: 400,
          body: { ok: false, error: "invalidRequest" },
        };
      }

      const request = decoded.value;
      const operation = (() => {
        switch (request.method) {
          case "getStatus": {
            return controller.getStatus.pipe(Effect.map(success));
          }
          case "setCapturePreference": {
            return controller
              .setCapturePreference(request.payload.preference)
              .pipe(Effect.map(success));
          }
          case "updateAuthorization": {
            return controller
              .updateAuthorization(request.payload.authorization)
              .pipe(Effect.map(success));
          }
          case "retryCollector": {
            return controller.retryCollector.pipe(Effect.map(success));
          }
          case "getActivitySummary": {
            return controller
              .getActivitySummary(request.payload.query)
              .pipe(Effect.map(success));
          }
          case "shutdown": {
            return controller.shutdown.pipe(Effect.as(success(null)));
          }
          default: {
            return Effect.die(new Error("Unsupported tracker operation."));
          }
        }
      })();

      return yield* operation.pipe(
        Effect.catchCause((cause) => {
          const error = Cause.squash(cause);
          if (error instanceof TrackerError) {
            return Effect.succeed(trackerFailure(error));
          }
          return Effect.logError("[tracker] RPC operation failed.", cause).pipe(
            Effect.as<TrackerRpcResponse>({
              status: 500,
              body: {
                ok: false,
                error: { _tag: "platform/ScreenObservationFailedError" },
              },
            })
          );
        })
      );
    });
