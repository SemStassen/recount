import { Schema } from "effect";

/** Kept apart from the client so failure copy can recognise it without loading Better Auth. */
export class BetterAuthClientError extends Schema.TaggedError<BetterAuthClientError>()(
  "BetterAuthClientError",
  {
    code: Schema.optional(Schema.String),
    /** The response's HTTP status; absent when the request never reached Recount. */
    status: Schema.optional(Schema.Int),
    cause: Schema.Unknown,
  }
) {}
