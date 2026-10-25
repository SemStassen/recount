import { Schema } from "effect";

export class RecorderError extends Schema.TaggedError<RecorderError>()(
  "desktop/RecorderError",
  {
    reason: Schema.Literals([
      "recordingEngineUnavailable",
      "queryCancelled",
      "shuttingDown",
    ]),
  }
) {}
