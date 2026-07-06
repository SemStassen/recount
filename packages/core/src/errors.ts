import { Schema } from "effect";

export class RepositoryError extends Schema.TaggedErrorClass<RepositoryError>()(
  "core/RepositoryError",
  {
    cause: Schema.Unknown,
  }
) {}
