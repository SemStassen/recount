import { Effect, Predicate } from "effect";
import type { Context } from "effect";

import type { CollectorDiagnostic } from "../collector-diagnostics.ts";
import { CollectorFailure } from "../collector-session.ts";
import type { ScreenpipeClient } from "./client.ts";

/** Session-owned observation. Three consecutive failures tolerate brief collector contention. */
export const observeScreenpipeHealth = (
  check: Context.Service.Shape<typeof ScreenpipeClient>["getHealth"],
  record: (event: CollectorDiagnostic) => Effect.Effect<void>,
  isCaptureRequired = true
) =>
  Effect.gen(function* () {
    let failures = 0;

    let previous:
      | "healthy"
      | "healthTimeout"
      | "healthRequestFailed"
      | "captureUnhealthy"
      | "databaseWriteIdle" = "healthy";

    return yield* Effect.gen(function* () {
      yield* Effect.sleep("10 seconds");

      const state = yield* check.pipe(
        Effect.timeout("5 seconds"),
        Effect.match({
          onFailure: (error) =>
            Predicate.isTagged(error, "TimeoutError")
              ? ("healthTimeout" as const)
              : ("healthRequestFailed" as const),
          onSuccess: (health) => {
            if (!isCaptureRequired) {
              return "healthy" as const;
            }

            if (health.frame_status === "ok") {
              return health.vision_db_write_stalled
                ? ("databaseWriteIdle" as const)
                : ("healthy" as const);
            }

            return "captureUnhealthy" as const;
          },
        })
      );

      const isFailing =
        state === "healthTimeout" ||
        state === "healthRequestFailed" ||
        state === "captureUnhealthy";

      failures = isFailing ? failures + 1 : 0;

      if (isFailing || state !== previous) {
        yield* record(
          state === "healthy"
            ? { event: "healthRecovered" }
            : {
                event: "healthWarning",
                reason: state,
                consecutiveFailures: failures,
              }
        );
        previous = state;
      }

      // No recent unique DB write can mean a static, deduplicated screen. Record it,
      // but do not restart a collector whose capture heartbeat remains healthy.
      if (isFailing && failures >= 3) {
        return yield* new CollectorFailure({
          reason: state,
          cause: "Collector failed three consecutive health checks",
        });
      }

      return yield* Effect.void;
    }).pipe(Effect.forever);
  });
