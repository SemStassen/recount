import { Schema, Struct } from "effect";

import { Project } from "./project.ts";

export const ProjectRow = Schema.Struct({
  ...Project.fields,
  archivedAt: Schema.NullOr(Schema.DateTimeUtcFromDate),
});

/** What an update may change: never the id. */
export const ProjectValues = Schema.Struct(
  Struct.omit(ProjectRow.fields, ["id"])
);
