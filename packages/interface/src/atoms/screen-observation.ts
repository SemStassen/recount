import { DateTime, Duration, Effect } from "effect";
import { Atom } from "effect/unstable/reactivity";

import { useAppPlatform } from "#platform/app-platform.tsx";
import type {
  CapturePreference,
  ScreenObservation,
} from "#platform/screen-observation.ts";

/** Each host gets its own status and mutation state, owned by atom subscribers. */
export const screenObservationAtoms = Atom.family(
  (operations: ScreenObservation) => {
    const captureStatus = Atom.make(
      Effect.suspend(operations.getCaptureStatus).pipe(
        Effect.tapDefect(Effect.logError)
      )
    ).pipe(Atom.withRefresh("5 seconds"));

    const activitySummary = Atom.make(
      Effect.gen(function* () {
        const now = yield* DateTime.now;

        return yield* operations.getActivitySummary({
          start: DateTime.subtractDuration(now, Duration.hours(24)),
          end: now,
        });
      }).pipe(Effect.tapDefect(Effect.logError))
    );

    const setCapturePreference = Atom.fn((preference: CapturePreference, get) =>
      Effect.suspend(() => operations.setCapturePreference(preference)).pipe(
        Effect.ensuring(
          Effect.sync(() => {
            get.refresh(captureStatus);
          })
        ),
        Effect.tapDefect(Effect.logError)
      )
    );

    const retryScreenpipeStartup = Atom.fn((_input: "retry", get) =>
      Effect.suspend(operations.retryScreenpipeStartup).pipe(
        Effect.ensuring(
          Effect.sync(() => {
            get.refresh(captureStatus);
          })
        ),
        Effect.tapDefect(Effect.logError)
      )
    );

    return {
      captureStatus,
      activitySummary,
      setCapturePreference,
      retryScreenpipeStartup,
    };
  }
);

/** Use within a host that supports screen observation. */
export const useScreenObservationAtoms = () => {
  const { screenObservation } = useAppPlatform();

  if (screenObservation.kind === "unsupported") {
    throw new Error("Screen observation is not supported by this host.");
  }

  return screenObservationAtoms(screenObservation.operations);
};
