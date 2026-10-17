import type {
  RecordedActivitySummary,
  RecordedActivitySummaryQuery,
} from "@recount/app-ui/host";
import type { Scope, Effect } from "effect";
import { Context, Schema } from "effect";

import type {
  RecordedActivityEvidence,
  RecordedActivityEvidenceError,
  RecordedActivityEvidenceQuery,
} from "../shared/recorded-activity-contracts.ts";

/** Local startup and runtime failures; only transient failures spend the recovery budget. */
export class CollectorFailure extends Schema.TaggedError<CollectorFailure>()(
  "desktop/CollectorFailure",
  {
    reason: Schema.Literals([
      "permissionDenied",
      "missingExecutable",
      "configuration",
      "spawnFailed",
      "readinessTimeout",
      "processExited",
      "unavailable",
      "captureUnhealthy",
      "healthTimeout",
      "healthRequestFailed",
    ]),
    cause: Schema.Unknown,
    exitCode: Schema.optionalKey(Schema.Finite),
  }
) {
  get retryable(): boolean {
    return (
      this.reason !== "permissionDenied" &&
      this.reason !== "missingExecutable" &&
      this.reason !== "configuration"
    );
  }
}

export class CollectorSessionError extends Schema.TaggedError<CollectorSessionError>()(
  "desktop/CollectorSessionError",
  { cause: Schema.Unknown }
) {}

/** Only explicit capture actions may request consent during acquisition. */
export type CaptureAccessMode = "check" | "request";

/** The recorder owns this interface; native collectors implement it. */
export interface CaptureSession {
  readonly waitForFailure: Effect.Effect<never, CollectorFailure>;
}

export interface CollectorSession {
  /** Starts capture within the caller's scope; releasing it stops capture, not history. */
  readonly acquireCapture: (
    access: CaptureAccessMode
  ) => Effect.Effect<CaptureSession, CollectorFailure, Scope.Scope>;
  readonly getRecordedActivitySummary: (
    query: RecordedActivitySummaryQuery
  ) => Effect.Effect<RecordedActivitySummary, CollectorSessionError>;
  readonly getRecordedActivityEvidence: (
    query: RecordedActivityEvidenceQuery
  ) => Effect.Effect<
    RecordedActivityEvidence,
    CollectorSessionError | RecordedActivityEvidenceError
  >;
  /** Observes query-service availability and process exit independently of capture. */
  readonly waitForFailure: Effect.Effect<never, CollectorFailure>;
}

export class CollectorSessionSource extends Context.Service<
  CollectorSessionSource,
  {
    readonly open: Effect.Effect<
      CollectorSession,
      CollectorFailure,
      Scope.Scope
    >;
  }
>()("@recount/desktop/CollectorSessionSource") {}
