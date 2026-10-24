import { Schema } from "effect";

/** Private HTTP/decoding failure; the session adapter maps it to the recorder contract. */
export class ScreenpipeError extends Schema.TaggedError<ScreenpipeError>()(
  "desktop/ScreenpipeError",
  { cause: Schema.Unknown }
) {}
