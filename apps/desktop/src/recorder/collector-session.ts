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

/** Local acquisition failures; only transient failures spend the recovery budget. */
export class CollectorStartError extends Schema.TaggedError<CollectorStartError>()(
  "desktop/CollectorStartError",
  {
    reason: Schema.Literals([
      "permissionDenied",
      "missingExecutable",
      "configuration",
      "spawnFailed",
      "readinessTimeout",
      "processExited",
      "unavailable",
    ]),
    cause: Schema.Unknown,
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
export interface CollectorSession {
  readonly getRecordedActivitySummary: (
    query: RecordedActivitySummaryQuery
  ) => Effect.Effect<RecordedActivitySummary, CollectorSessionError>;
  readonly getRecordedActivityEvidence: (
    query: RecordedActivityEvidenceQuery
  ) => Effect.Effect<
    RecordedActivityEvidence,
    CollectorSessionError | RecordedActivityEvidenceError
  >;
  readonly waitForExit: Effect.Effect<number, CollectorSessionError>;
}

export class CollectorSessionSource extends Context.Service<
  CollectorSessionSource,
  {
    readonly open: (
      access: CaptureAccessMode
    ) => Effect.Effect<CollectorSession, CollectorStartError, Scope.Scope>;
  }
>()("@recount/desktop/CollectorSessionSource") {}
