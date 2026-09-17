import { Effect } from "effect";
import { Atom } from "effect/unstable/reactivity";

import { useAppPlatform } from "#/platform/app-platform.tsx";
import type {
  CapturePreference,
  ScreenObservation,
} from "#/platform/screen-observation.ts";

/** Each host gets its own status and mutation state, owned by atom subscribers. */
export const screenObservationAtoms = Atom.family(
  (operations: ScreenObservation) => {
    const status = Atom.make(
      Effect.suspend(operations.getStatus).pipe(
        Effect.tapDefect(Effect.logError)
      )
    ).pipe(Atom.withRefresh("5 seconds"));

    const activitySummary = Atom.make(
      Effect.suspend(() => operations.getActivitySummary()).pipe(
        Effect.tapDefect(Effect.logError)
      )
    );

    const setCapturePreference = Atom.fn((preference: CapturePreference, get) =>
      Effect.gen(function* () {
        const exit = yield* Effect.exit(
          Effect.suspend(() => operations.setCapturePreference(preference))
        );

        get.refresh(status);

        return yield* exit;
      }).pipe(Effect.tapDefect(Effect.logError))
    );

    const retryCapture = Atom.fn((_input: "retry", get) =>
      Effect.gen(function* () {
        const exit = yield* Effect.exit(
          Effect.suspend(operations.retryCapture)
        );

        get.refresh(status);

        return yield* exit;
      }).pipe(Effect.tapDefect(Effect.logError))
    );

    return {
      status,
      activitySummary,
      setCapturePreference,
      retryCapture,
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
