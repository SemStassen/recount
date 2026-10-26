import { DateTime, Effect, Layer, Schedule } from "effect";

import { generateInBackground } from "./background-pass.ts";

/**
 * Runs every 15 minutes after launch. Each pass reads the settings and the active Workspace again.
 */
export const BackgroundGenerationLayer = Layer.effectDiscard(
  DateTime.now.pipe(
    Effect.flatMap(generateInBackground),
    Effect.catchCause((cause) =>
      Effect.logError("[desktop] background generation failed.", cause)
    ),
    Effect.repeat(Schedule.spaced("15 minutes")),
    Effect.forkScoped
  )
);
