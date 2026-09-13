import type {
  ActivitySummaryQuery,
  CapturePreference,
  ScreenObservationAuthorization,
} from "@recount/interface/platform";
import {
  ActivitySummary,
  ScreenObservationAuthorizationRequiredError,
  ScreenObservationStatus,
  ScreenObservationFailedError,
  ScreenObservationHistoryUnavailableError,
  ScreenRecordingPermissionRequiredError,
} from "@recount/interface/platform";
import { Schema } from "effect";

export const screenObservationIpc = {
  getActivitySummary: "screenObservation:getActivitySummary",
  getStatus: "screenObservation:getStatus",
  retryCollector: "screenObservation:retryCollector",
  setCapturePreference: "screenObservation:setCapturePreference",
  updateAuthorization: "screenObservation:updateAuthorization",
} as const;

export const ScreenObservationGetActivitySummaryReply = Schema.Union([
  Schema.Struct({ ok: Schema.Literal(true), value: ActivitySummary }),
  Schema.Struct({
    ok: Schema.Literal(false),
    error: Schema.Union([
      ScreenObservationFailedError,
      ScreenObservationAuthorizationRequiredError,
      ScreenObservationHistoryUnavailableError,
    ]),
  }),
]);

export type ScreenObservationGetActivitySummaryReply =
  typeof ScreenObservationGetActivitySummaryReply.Encoded;

export const ScreenObservationGetStatusReply = Schema.Union([
  Schema.Struct({ ok: Schema.Literal(true), value: ScreenObservationStatus }),
  Schema.Struct({
    ok: Schema.Literal(false),
    error: ScreenObservationFailedError,
  }),
]);

export type ScreenObservationGetStatusReply =
  typeof ScreenObservationGetStatusReply.Encoded;

export const ScreenObservationMutationReply = Schema.Union([
  Schema.Struct({ ok: Schema.Literal(true), value: ScreenObservationStatus }),
  Schema.Struct({
    ok: Schema.Literal(false),
    error: Schema.Union([
      ScreenObservationFailedError,
      ScreenRecordingPermissionRequiredError,
    ]),
  }),
]);

export type ScreenObservationMutationReply =
  typeof ScreenObservationMutationReply.Encoded;

export const ScreenObservationAuthorizationReply = Schema.Union([
  Schema.Struct({ ok: Schema.Literal(true), value: ScreenObservationStatus }),
  Schema.Struct({
    ok: Schema.Literal(false),
    error: ScreenObservationFailedError,
  }),
]);

export interface ScreenObservationPreloadApi {
  readonly getActivitySummary: (
    query?: typeof ActivitySummaryQuery.Encoded
  ) => Promise<unknown>;
  readonly getStatus: () => Promise<unknown>;
  readonly retryCollector: () => Promise<unknown>;
  readonly setCapturePreference: (
    preference: typeof CapturePreference.Encoded
  ) => Promise<unknown>;
  readonly updateAuthorization: (
    authorization: typeof ScreenObservationAuthorization.Encoded
  ) => Promise<unknown>;
}
