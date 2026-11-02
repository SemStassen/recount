import { Effect } from "effect";
import { desktopCapturer, systemPreferences } from "electron";

import { RecordingEngineFailure } from "./recording-engine.ts";

/** Checks access in the background. It does not start a consent request. */
export const checkScreenCaptureAccess = Effect.gen(function* () {
  if (process.platform !== "darwin") {
    return yield* Effect.void;
  }

  const currentStatus = systemPreferences.getMediaAccessStatus("screen");

  if (currentStatus !== "granted") {
    return yield* new RecordingEngineFailure({
      reason: "permissionDenied",
      cause: `Screen Recording access is ${currentStatus}. Allow Recount in System Settings > Privacy & Security > Screen & System Audio Recording, then quit both the dashboard and recorder and reopen Recount.`,
    });
  }

  return yield* Effect.void;
});

/** Only an explicit Enable or Retry action can start a consent request. */
export const requestScreenCaptureAccess = Effect.gen(function* () {
  if (
    process.platform === "darwin" &&
    systemPreferences.getMediaAccessStatus("screen") !== "granted"
  ) {
    // Request consent without collecting thumbnails or exposing screen sources.
    yield* Effect.tryPromise(async () => {
      await desktopCapturer.getSources({
        types: ["screen"],
        thumbnailSize: { width: 0, height: 0 },
        fetchWindowIcons: false,
      });
    }).pipe(
      Effect.timeout("30 seconds"),
      Effect.mapError(
        (cause) =>
          new RecordingEngineFailure({ reason: "permissionDenied", cause })
      )
    );
  }

  yield* checkScreenCaptureAccess;
});
