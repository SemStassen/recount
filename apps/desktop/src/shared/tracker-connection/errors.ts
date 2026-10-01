import { Schema } from "effect";

export class TrackerTransportError extends Schema.TaggedError<TrackerTransportError>()(
  "desktop/TrackerTransportError",
  { cause: Schema.Unknown }
) {}
