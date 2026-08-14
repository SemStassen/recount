import { Schema } from "effect";

export class Unexpected extends Schema.TaggedError<Unexpected>()(
  "repository/Unexpected",
  {
    cause: Schema.Unknown,
  }
) {}
