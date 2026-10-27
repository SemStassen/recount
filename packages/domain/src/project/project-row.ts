import { Schema } from "effect";

import { Project } from "./project.ts";

export const ProjectRow = Schema.Struct({
  ...Project.fields,
  archivedAt: Schema.NullOr(Schema.DateTimeUtcFromDate),
});
