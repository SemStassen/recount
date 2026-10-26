import { Schema } from "effect";

/** A private HTTP or decoding failure. The session adapter maps it to the recorder contract. */
export class ScreenpipeError extends Schema.TaggedError<ScreenpipeError>()(
  "desktop/ScreenpipeError",
  { cause: Schema.Unknown }
) {}
