import { Schema } from "effect";

/** The API's rate limiter refused the request. No capability owns this refusal. */
export class TooManyRequestsError extends Schema.TaggedError<TooManyRequestsError>()(
  "rpc/TooManyRequestsError",
  {}
) {}
