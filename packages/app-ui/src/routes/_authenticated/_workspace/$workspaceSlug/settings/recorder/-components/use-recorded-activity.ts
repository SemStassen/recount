import { useAtomRefresh, useAtomValue } from "@effect/atom-react";
import { DateTime, Duration, Effect } from "effect";
import { Atom } from "effect/reactivity";

import { useAppHost } from "#host/app-host.tsx";
import type { RecordedActivity } from "#host/recorded-activity.ts";

const recordedActivitySummaryAtom = Atom.family(
  (operations: RecordedActivity) =>
    Atom.make(
      Effect.gen(function* () {
        const now = yield* DateTime.now;

        return yield* operations.getRecordedActivitySummary({
          start: DateTime.subtractDuration(now, Duration.hours(24)),
          end: now,
        });
      }).pipe(Effect.tapDefect(Effect.logError))
    )
);

/** Subscribe only while recorded activity history is available. */
export function useRecordedActivitySummary() {
  const { recordedActivity } = useAppHost();

  if (recordedActivity.kind === "unsupported") {
    throw new Error("Recorded Activity is not supported by this host.");
  }

  const atom = recordedActivitySummaryAtom(recordedActivity.operations);

  return {
    recordedActivitySummary: useAtomValue(atom),
    refresh: useAtomRefresh(atom),
  };
}
