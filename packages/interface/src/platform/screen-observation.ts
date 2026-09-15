import type { Effect } from "effect";
import { Schema } from "effect";

export const CapturePreference = Schema.Literals(["enabled", "paused"]);

export type CapturePreference = typeof CapturePreference.Type;

export const ScreenObservationAuthorization = Schema.Union([
  Schema.Struct({ state: Schema.Literal("signedOut") }),
  Schema.Struct({
    state: Schema.Literal("authorized"),
    userId: Schema.String,
    expiresAt: Schema.String,
  }),
]);

export type ScreenObservationAuthorization =
  typeof ScreenObservationAuthorization.Type;

export const ScreenObservationStatus = Schema.Struct({
  capturePreference: CapturePreference,
  authorization: Schema.Literals(["authorized", "signedOut"]),
  collector: Schema.Literals(["stopped", "starting", "running", "failed"]),
  historyAvailability: Schema.Literals([
    "available",
    "unavailableWhilePaused",
    "collectorFailed",
    "unauthorized",
  ]),
});

export type ScreenObservationStatus = typeof ScreenObservationStatus.Type;

export const ActivitySummaryQuery = Schema.Struct({
  start: Schema.optionalKey(Schema.String),
  end: Schema.optionalKey(Schema.String),
});

export type ActivitySummaryQuery = typeof ActivitySummaryQuery.Type;

export const ActivitySummary = Schema.Struct({
  apps: Schema.Array(
    Schema.Struct({
      name: Schema.String,
    })
  ),
});

export type ActivitySummary = typeof ActivitySummary.Type;

export class ScreenObservationFailedError extends Schema.TaggedError<ScreenObservationFailedError>()(
  "platform/ScreenObservationFailedError",
  {}
) {}

export class ScreenRecordingPermissionRequiredError extends Schema.TaggedError<ScreenRecordingPermissionRequiredError>()(
  "platform/ScreenRecordingPermissionRequiredError",
  {}
) {}

export class ScreenObservationAuthorizationRequiredError extends Schema.TaggedError<ScreenObservationAuthorizationRequiredError>()(
  "platform/ScreenObservationAuthorizationRequiredError",
  {}
) {}

export class ScreenObservationHistoryUnavailableError extends Schema.TaggedError<ScreenObservationHistoryUnavailableError>()(
  "platform/ScreenObservationHistoryUnavailableError",
  {
    reason: Schema.Literals(["paused", "collectorFailed"]),
  }
) {}

export interface ScreenObservationAdapter {
  readonly getStatus: () => Effect.Effect<
    ScreenObservationStatus,
    ScreenObservationFailedError
  >;
  readonly setCapturePreference: (
    preference: CapturePreference
  ) => Effect.Effect<
    ScreenObservationStatus,
    ScreenObservationFailedError | ScreenRecordingPermissionRequiredError
  >;
  readonly retryCollector: () => Effect.Effect<
    ScreenObservationStatus,
    ScreenObservationFailedError | ScreenRecordingPermissionRequiredError
  >;
  readonly updateAuthorization: (
    authorization: ScreenObservationAuthorization
  ) => Effect.Effect<ScreenObservationStatus, ScreenObservationFailedError>;
  readonly getActivitySummary: (
    query?: ActivitySummaryQuery
  ) => Effect.Effect<
    ActivitySummary,
    | ScreenObservationFailedError
    | ScreenObservationAuthorizationRequiredError
    | ScreenObservationHistoryUnavailableError
  >;
}

export type ScreenObservationHost =
  | { readonly kind: "unsupported" }
  | {
      readonly kind: "supported";
      readonly adapter: ScreenObservationAdapter;
    };
