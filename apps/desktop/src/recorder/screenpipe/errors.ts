import { Schema } from "effect";

/** Internal failures share one recovery path: stop the sidecar and retry. */
export class ScreenpipeError extends Schema.TaggedError<ScreenpipeError>()(
  "desktop/ScreenpipeError",
  { cause: Schema.Unknown }
) {}
