import { DateTime, Effect, Layer, Schedule } from "effect";

import { generateInBackground } from "./background-pass.ts";

/** Every 15 minutes from launch; settings and the active Workspace are read on every pass. */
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
