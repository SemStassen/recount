import { Project } from "@recount/domain/project";
import { Schema } from "effect";

export const ProjectRow = Schema.Struct({
  ...Project.fields,
  archivedAt: Schema.NullOr(Schema.DateTimeUtcFromDate),
});
