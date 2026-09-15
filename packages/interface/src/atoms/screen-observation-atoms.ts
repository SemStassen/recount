import { Effect } from "effect";
import { Atom } from "effect/unstable/reactivity";

import { useInterfaceHost } from "#/platform/host.tsx";
import type {
  CapturePreference,
  ScreenObservationAdapter,
} from "#/platform/screen-observation.ts";

/** Each host gets its own status and mutation state, owned by atom subscribers. */
export const screenObservationAtoms = Atom.family(
  (adapter: ScreenObservationAdapter) => {
    const status = Atom.make(
      Effect.suspend(adapter.getStatus).pipe(Effect.tapDefect(Effect.logError))
    ).pipe(Atom.withRefresh("5 seconds"));

    const activitySummary = Atom.make(
      Effect.suspend(() => adapter.getActivitySummary()).pipe(
        Effect.tapDefect(Effect.logError)
      )
    );

    const setCapturePreference = Atom.fn((preference: CapturePreference, get) =>
      Effect.suspend(() => adapter.setCapturePreference(preference)).pipe(
        Effect.tap(() => {
          get.refresh(status);

          return Effect.void;
        }),
        Effect.tapDefect(Effect.logError)
      )
    );

    const retryCollector = Atom.fn((_input: "retry", get) =>
      Effect.suspend(adapter.retryCollector).pipe(
        Effect.tap(() => {
          get.refresh(status);

          return Effect.void;
        }),
        Effect.tapDefect(Effect.logError)
      )
    );

    return {
      status,
      activitySummary,
      setCapturePreference,
      retryCollector,
    };
  }
);

/** Use within a host that supports screen observation. */
export const useScreenObservationAtoms = () => {
  const { screenObservation } = useInterfaceHost();

  if (screenObservation.kind === "unsupported") {
    throw new Error("Screen observation is not supported by this host.");
  }

  return screenObservationAtoms(screenObservation.adapter);
};
