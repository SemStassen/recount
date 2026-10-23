import { Schema } from "effect";

/** Kept apart from the client so failure copy can recognise it without loading Better Auth. */
export class BetterAuthClientError extends Schema.TaggedError<BetterAuthClientError>()(
  "BetterAuthClientError",
  {
    /** Better Auth's error code, such as `INVALID_OTP`; absent when no response arrived. */
    code: Schema.optional(Schema.String),
    /** The response's HTTP status; absent when the request never reached Recount. */
    status: Schema.optional(Schema.Int),
    cause: Schema.Unknown,
  }
) {}
