import { Schema } from "effect";

export class Unexpected extends Schema.TaggedErrorClass<Unexpected>()(
  "repository/Unexpected",
  {
    cause: Schema.Unknown,
  }
) {}
