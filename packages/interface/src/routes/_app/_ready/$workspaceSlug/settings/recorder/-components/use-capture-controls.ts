import { useAtom, useAtomRefresh, useAtomValue } from "@effect/atom-react";
import { Effect } from "effect";
import { AsyncResult, Atom } from "effect/unstable/reactivity";

import { useAppPlatform } from "#platform/app-platform.tsx";
import type { RecordedActivity } from "#platform/recorded-activity.ts";

/** Each host gets its own status and mutation state, owned by atom subscribers. */
const captureControlsAtoms = Atom.family((operations: RecordedActivity) => {
  const captureStatus = Atom.make(
    Effect.suspend(operations.getCaptureStatus).pipe(
      Effect.tapDefect(Effect.logError)
    )
  ).pipe(Atom.withRefresh("5 seconds"));

  const setCaptureEnabled = Atom.fn((isEnabled: boolean, get) =>
    Effect.suspend(() => operations.setCaptureEnabled(isEnabled)).pipe(
      Effect.ensuring(
        Effect.sync(() => {
          get.refresh(captureStatus);
        })
      ),
      Effect.tapDefect(Effect.logError)
    )
  );

  const retryCapture = Atom.fn((_input: "retry", get) =>
    Effect.suspend(operations.retryCapture).pipe(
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
    setCaptureEnabled,
    retryCapture,
  };
});

/** Use within a host that supports recorded activity. */
export function useCaptureControls() {
  const { recordedActivity } = useAppPlatform();

  if (recordedActivity.kind === "unsupported") {
    throw new Error("Recorded Activity is not supported by this host.");
  }

  const atoms = captureControlsAtoms(recordedActivity.operations);
  const captureStatusResult = useAtomValue(atoms.captureStatus);

  const [updateCaptureResult, updateCaptureEnabled] = useAtom(
    atoms.setCaptureEnabled
  );

  const [retryStartupResult, retryStartup] = useAtom(atoms.retryCapture);
  const refreshCaptureStatus = useAtomRefresh(atoms.captureStatus);

  return {
    captureStatusResult,
    updateCaptureResult,
    retryStartupResult,
    isActionPending: updateCaptureResult.waiting || retryStartupResult.waiting,
    showRetryCapture:
      (AsyncResult.isSuccess(captureStatusResult) &&
        captureStatusResult.value.captureState === "failed") ||
      AsyncResult.isFailure(retryStartupResult) ||
      retryStartupResult.waiting,
    setCaptureEnabled: (isEnabled: boolean) => {
      if (!retryStartupResult.waiting) {
        retryStartup(Atom.Reset);
      }

      updateCaptureEnabled(isEnabled);
    },
    retryCapture: () => {
      updateCaptureEnabled(Atom.Reset);
      retryStartup("retry");
    },
    refreshCaptureStatus,
  };
}
