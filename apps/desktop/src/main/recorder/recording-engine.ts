import type {
  RecordedActivitySummary,
  RecordedActivitySummaryQuery,
} from "@recount/app-ui/host";
import { WorkSuggestionError } from "@recount/app-ui/host";
import type { Scope, Effect } from "effect";
import { Context, Schema } from "effect";

export const WorkEvidence = Schema.Struct({
  id: Schema.String,
  timestamp: Schema.Finite,
  app: Schema.String,
  window: Schema.String,
  url: Schema.NullOr(Schema.String),
  text: Schema.String,
  focused: Schema.NullOr(Schema.Boolean),
  display: Schema.String,
});

export type WorkEvidence = typeof WorkEvidence.Type;

/** Chronological observations for local Work Suggestions, not a renderer capability. */
export interface RecordedActivityEvidenceQuery {
  readonly start: number;
  readonly end: number;
}

export interface RecordedActivityEvidence {
  readonly start: number;
  readonly end: number;
  readonly observations: ReadonlyArray<WorkEvidence>;
}

export class RecordedActivityEvidenceError extends Schema.TaggedError<RecordedActivityEvidenceError>()(
  "desktop/RecordedActivityEvidenceError",
  {
    reason: WorkSuggestionError.fields.reason.pick([
      "evidenceChanged",
      "limitExceeded",
      "invalidResult",
    ]),
  }
) {}

/** Local startup and runtime failures; only transient failures spend the recovery budget. */
export class RecordingEngineFailure extends Schema.TaggedError<RecordingEngineFailure>()(
  "desktop/RecordingEngineFailure",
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

export class RecordingEngineSessionError extends Schema.TaggedError<RecordingEngineSessionError>()(
  "desktop/RecordingEngineSessionError",
  { cause: Schema.Unknown }
) {}

/** Only explicit capture actions may request consent during acquisition. */
export type CaptureAccessMode = "check" | "request";

/** The recorder owns this interface; native recording engines implement it. */
export interface CaptureSession {
  readonly waitForFailure: Effect.Effect<never, RecordingEngineFailure>;
}

/** One acquired engine lifetime, serving history even while capture is stopped. */
export interface RecordingEngineSession {
  /** Starts capture within the caller's scope; releasing it stops capture, not history. */
  readonly acquireCapture: (
    access: CaptureAccessMode
  ) => Effect.Effect<CaptureSession, RecordingEngineFailure, Scope.Scope>;
  readonly getRecordedActivitySummary: (
    query: RecordedActivitySummaryQuery
  ) => Effect.Effect<RecordedActivitySummary, RecordingEngineSessionError>;
  readonly getRecordedActivityEvidence: (
    query: RecordedActivityEvidenceQuery
  ) => Effect.Effect<
    RecordedActivityEvidence,
    RecordingEngineSessionError | RecordedActivityEvidenceError
  >;
  /** Observes query-service availability and process exit independently of capture. */
  readonly waitForFailure: Effect.Effect<never, RecordingEngineFailure>;
}

interface RecordingEngineShape {
  readonly open: Effect.Effect<
    RecordingEngineSession,
    RecordingEngineFailure,
    Scope.Scope
  >;
}

/** Recorder-owned port for acquiring the capture and local-history engine. */
export class RecordingEngine extends Context.Service<
  RecordingEngine,
  RecordingEngineShape
>()("@recount/desktop/RecordingEngine") {}
