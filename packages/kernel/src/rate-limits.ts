import { Schema } from "effect";

export class TooManyRequestsError extends Schema.TaggedError<TooManyRequestsError>()(
  "rate-limits/TooManyRequestsError",
  {}
) {}
