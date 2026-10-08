import { Schema } from "effect";

export class RecorderError extends Schema.TaggedError<RecorderError>()(
  "desktop/RecorderError",
  {
    reason: Schema.Literals([
      "historyUnavailableWhileDisabled",
      "screenpipeUnavailable",
      "queryCancelled",
      "shuttingDown",
    ]),
  }
) {}

export class RecorderPreferenceStoreError extends Schema.TaggedError<RecorderPreferenceStoreError>()(
  "desktop/RecorderPreferenceStoreError",
  { cause: Schema.Unknown }
) {}
